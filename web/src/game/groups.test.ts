import { describe, expect, it } from 'vitest';
import { addToGroup, autoGroup, checkEndGame, chodSPostavama, enterMap, groupAll, mrtvaSkupina, sortGroups, vyberHrace, zmenSkupinu, type GroupMember } from './groups';

function m(groupnum: number, sektor: number, lives = 10, direction = 0): GroupMember & { kondice: number; utek: number; actions: number; inmap: string } {
  return { groupnum, sektor, direction, lives, kondice: 20, utek: 3, actions: 0, inmap: 'A.MAP' };
}

describe('sort_groups', () => {
  it('keeps slot order without enable_sort', () => {
    expect(sortGroups([m(2, 1), m(1, 1), m(0, 1)], false)).toEqual([0, 1, 2]);
  });

  it('orders by group number and puts ungrouped members last', () => {
    expect(sortGroups([m(2, 1), m(0, 1, 0), m(1, 1), m(2, 3)], true)).toEqual([2, 0, 3, 1]);
  });
});

describe('add_to_group', () => {
  it('moves a member into the current group, then into a fresh group on the second press', () => {
    const list = [m(1, 5), m(2, 5), m(1, 5)];
    addToGroup(list, 1, 1, false);
    expect(list[1]!.groupnum).toBe(1);
    addToGroup(list, 1, 1, false);
    expect(list[1]!.groupnum).toBe(2);
  });

  it('drops a dead member out of the current group and refuses on a boat', () => {
    const list = [m(1, 5), m(1, 5, 0)];
    addToGroup(list, 1, 1, true);
    expect(list[1]!.groupnum).toBe(1);
    addToGroup(list, 1, 1, false);
    expect(list[1]!.groupnum).toBe(0);
  });
});

describe('zmen_skupinu', () => {
  it('switches to the member group and view and ungroups dead members of other groups', () => {
    const list = [m(1, 5, 10, 1), m(2, 9, 10, 3), m(1, 5, 0)];
    expect(zmenSkupinu(list, list[1]!)).toEqual({ curGroup: 2, view: { sector: 9, dir: 3 } });
    expect(list[2]!.groupnum).toBe(0);
    expect(zmenSkupinu(list, list[2]!)).toBeNull();
  });

  it('ignores members on another map', () => {
    const list = [m(1, -5)];
    expect(zmenSkupinu(list, list[0]!)).toBeNull();
  });
});

describe('chod_s_postavama and group_all', () => {
  it('moves the current group with the view and charges the weight defect', () => {
    const list = [m(1, 5), m(2, 9)];
    chodSPostavama(list, 1, { sector: 6, dir: 2 }, () => 3);
    expect(list[0]).toMatchObject({ sektor: 6, direction: 2, kondice: 17, utek: 0 });
    expect(list[1]).toMatchObject({ sektor: 9, kondice: 20 });
  });

  it('moves only the battle mover while moving', () => {
    const list = [m(1, 5), m(1, 5)];
    chodSPostavama(list, 1, { sector: 6, dir: 1 }, () => 3, 1);
    expect(list.map((x) => x.sektor)).toEqual([5, 6]);
    expect(list[1]!.kondice).toBe(20);
  });

  it('joins everyone on the view sector and falls back to group 1 when it is all here', () => {
    const list = [m(1, 5), m(2, 5), m(3, 7)];
    expect(groupAll(list, 2, { sector: 5, dir: 0 }, () => 0)).toBe(1);
    expect(list.map((x) => x.groupnum)).toEqual([1, 1, 3]);
    const split = [m(1, 7), m(2, 5)];
    expect(groupAll(split, 2, { sector: 5, dir: 0 }, () => 0)).toBe(2);
  });
});

describe('auto_group', () => {
  it('numbers groups by sector and picks the group facing the view', () => {
    const list = [m(5, 3, 10, 0), m(5, 4, 10, 1), m(5, 3, 10, 0), m(5, 4, 0)];
    expect(autoGroup(list, { sector: 4, dir: 1 }, 1)).toBe(2);
    expect(list.map((x) => x.groupnum)).toEqual([1, 2, 1, 0]);
  });
});

describe('check_end_game, vyber_hrace, mrtva_skupina', () => {
  it('reports the whole party dead, another group alive, or play on', () => {
    expect(checkEndGame([m(1, 3, 0), m(2, 4, 0)], 1)).toBe(1);
    expect(checkEndGame([m(1, 3, 0), m(2, 4)], 1)).toBe(2);
    expect(checkEndGame([m(1, 3), m(2, 4)], 1)).toBe(0);
    expect(checkEndGame([m(1, 3, 0), m(2, -4)], 1)).toBe(1);
  });

  it('prefers the attacked group member with actions', () => {
    const list = [m(1, 3), m(2, 4), m(2, 4)];
    list[2]!.actions = 2;
    expect(vyberHrace(list, 1, 1)).toBe(2);
    expect(vyberHrace(list, 0xff, 1)).toBe(0);
  });

  it('switches to the first grouped member on the map', () => {
    expect(mrtvaSkupina([m(0, 3, 0), m(2, -4), m(3, 5)])).toBe(2);
  });
});

describe('game_big_circle map entry', () => {
  it('moves the current group to the new map and hides the others', () => {
    const list = [m(1, 5), m(2, 9)];
    enterMap(list, 1, 'B.MAP');
    expect(list.map((x) => [x.inmap, x.sektor])).toEqual([
      ['B.MAP', 5],
      ['A.MAP', -9],
    ]);
    enterMap(list, 2, 'A.MAP');
    expect(list.map((x) => x.sektor)).toEqual([-5, 9]);
  });
});
