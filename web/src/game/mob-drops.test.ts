import { describe, expect, it } from 'vitest';
import { SD_PLAY_IMPS, SD_PRIM_VIS, SD_TRANSPARENT, type DungeonMap, type MapSector, type MapSide } from '../formats/map-file';
import { checkMobStoned, loadEnemies, mobCheckDeath, mobLive, mobReload, MOB_LIVE, type MobDrops, type MobWorld } from './mob-world';
import { callMobEvent, SMPR_ATTACK, SMPR_KNOCK, SMPR_WALK } from './mob-procs';
import { createRandomScaledItem, mobItemScalePct } from './map-script';
import { createMob, type Mob } from './mobs';
import type { ItemDef } from './items';

const WALL = SD_PLAY_IMPS | 0x4 | SD_PRIM_VIS;

function side(flags: number): MapSide {
  return { prim: 0, sec: 0, oblouk: 0, sectorTag: 0, sideTag: 0, flags, primAnim: 0, secAnim: 0, action: 0, lclip: 0 };
}

function corridor(length: number): DungeonMap {
  const sectors: MapSector[] = [{ floor: 0, ceil: 0, sectorType: 0, stepNext: [0, 0, 0, 0], shaded: false }];
  const sides: MapSide[] = [side(0), side(0), side(0), side(0)];
  for (let i = 1; i <= length; i++) {
    sectors.push({ floor: 0, ceil: 0, sectorType: 1, stepNext: [i < length ? i + 1 : 0, 0, i > 1 ? i - 1 : 0, 0], shaded: false, x: 5, y: 20 - i, layer: 0 });
    sides.push(side(i < length ? SD_TRANSPARENT : WALL), side(WALL), side(i > 1 ? SD_TRANSPARENT : WALL), side(WALL));
  }
  return { mapName: 'T', startSector: 1, startDirection: 0, sectors, sides, mainTextures: [], leftTextures: [], rightTextures: [], ceilTextures: [], floorTextures: [], archLeftTextures: [], archRightTextures: [], fadeColor: { r: 0, g: 0, b: 0 }, placedItems: new Map(), mapTransitions: new Map(), textTriggers: new Map(), touchTextTriggers: new Map() };
}

function mob(fields: Partial<Mob> = {}): Mob {
  return createMob({ name: 'Skret', sector: 0, cisloVzoru: 0, locx: 128, locy: 128, headx: 128, heady: 128, speed: 8, animCounts: [6, 6, 6, 6, 4, 3], lives: 0, ...fields });
}

function world(fields: Partial<Mob> = {}, rnd: (n: number) => number = () => 0): MobWorld {
  return loadEnemies(corridor(4), [{ sector: 2, templateNumber: 0, dir: 2 }], [mob(fields)], { sector: 1, direction: 0, members: 0 }, rnd);
}

function drops(log: string[], destroyed: number[] = []): MobDrops {
  return {
    money: (z) => {
      log.push(`money ${z}`);
      return 900;
    },
    randomScaled: () => 901,
    push: (sector, pos, items) => log.push(`push ${sector}:${pos} ${items.join(',')}`),
    pop: () => undefined,
    destroyed: () => destroyed.pop() ?? 0,
  };
}

describe('mob_check_death drops', () => {
  it('drops money, the inventory, the oldest destroyed item and a random item', () => {
    const rolls = [25, 3];
    const w = world({ money: 100 }, () => rolls.shift() ?? 0);
    const log: string[] = [];
    w.drops = drops(log, [70, 71]);
    const m = w.mobs[0]!;
    m.inv[0] = 7;
    m.locx = 200;
    m.locy = 100;
    let paused = false;
    w.pozdrz = () => {
      paused = true;
    };
    mobCheckDeath(w, 0, m);
    expect(log).toEqual(['money 105', 'push 2:1 900', 'push 2:1 7', 'push 2:1 71', 'push 2:1 901']);
    expect(m.vlajky & MOB_LIVE).toBe(0);
    expect(m.inv[0]).toBe(0);
    expect(paused).toBe(true);
  });

  it('reads the spell word before the inventory like inv[-1]', () => {
    const w = world({ money: 0 }, () => 50);
    const log: string[] = [];
    w.drops = drops(log);
    w.mobs[0]!.vlastnosti[23] = 0x2000;
    mobCheckDeath(w, 0, w.mobs[0]!);
    expect(log[0]).toBe('money 0');
  });
});

describe('create_random_scaled_item', () => {
  it('scales the stats and price by the monster strength', () => {
    expect(mobItemScalePct([40, 40, 0, 40, 40])).toBe(80);
    expect(mobItemScalePct([0, 0, 0, 0, 0])).toBe(50);
    const base = { druh: 1, umisteni: 8, flags: 0, cena: 1000, zmeny: [10, -3, 1, 0] } as unknown as ItemDef;
    const items: ItemDef[] = [{ ...base, druh: 11 }, base];
    const n = createRandomScaledItem(items, 2, [40, 40, 0, 40, 40], () => 0);
    expect(n).toBe(3);
    expect(items[2]).toMatchObject({ cena: 800, zmeny: [8, -2, 1, 0] });
  });
});

describe('MOB_PICK', () => {
  it('fills the backpack from a pile and pushes back what does not fit', () => {
    const w = world({ stayStrategy: 0x20 });
    const piles: number[][] = [[4, 5]];
    w.drops = { ...drops([]), pop: (_s, pos) => (pos === 0 ? piles.pop() : undefined) };
    const m = w.mobs[0]!;
    mobLive(w, 0);
    expect(m.inv.slice(0, 2)).toEqual([4, 5]);
  });

  it('robs a corpse after the piles are empty', () => {
    const w = world({ stayStrategy: 0x20 });
    w.drops = drops([]);
    let loot = 9;
    w.corpseItem = (_s, take) => {
      const it = loot;
      if (take) loot = 0;
      return it;
    };
    const m = w.mobs[0]!;
    mobLive(w, 0);
    expect(m.inv[0]).toBe(9);
    mobLive(w, 0);
    expect(m.stayStrategy & 0x20).toBe(0);
  });
});

describe('mob_reload and CheckMobStoned', () => {
  it('respawns a dead MOB_RELOAD monster at home every 11 spell rounds', () => {
    const w = world({ vlajky: 0x10 });
    const m = w.mobs[0]!;
    m.vlajky &= ~MOB_LIVE;
    w.mobMap[2] = 0;
    m.sector = 3;
    m.inv[0] = 5;
    m.vlastnosti[4] = 33;
    const st = { counter: 0, last: 0 };
    for (let i = 0; i < 10; i++) mobReload(w, st, false);
    expect(m.vlajky & MOB_LIVE).toBe(0);
    mobReload(w, st, false);
    expect(m).toMatchObject({ sector: 2, lives: 33, locx: 128 });
    expect(m.vlajky & MOB_LIVE).toBe(MOB_LIVE);
    expect(m.inv[0]).toBe(0);
  });

  it('freezes a stoned monster where it was first drawn', () => {
    const w = world({ lives: 5 });
    const m = w.mobs[0]!;
    m.vlastnosti[23] = 0x2000;
    m.animCounter = 3;
    checkMobStoned(w, 0);
    m.animCounter = 7;
    m.headx = 0;
    checkMobStoned(w, 0);
    expect(m.animCounter).toBe(3);
    expect(m.headx).toBe(m.locx);
  });
});

describe('special mob procs', () => {
  const host = (w: MobWorld) => ({ world: w, aTouch: () => undefined, flagMap: () => 0 });

  it('mob_dokola turns clockwise on every walk decision', () => {
    const w = world({ specproc: 2 });
    const m = w.mobs[0]!;
    m.dir = 3;
    expect(callMobEvent(host(w), SMPR_WALK, m)).toBe(true);
    expect(m.dir).toBe(0);
    expect(m.heady).toBe(0);
  });

  it('mob_stoji stops and leaves the battle when nobody is adjacent and refuses knock back', () => {
    const w = world({ specproc: 9, stayStrategy: 0x5 });
    const m = w.mobs[0]!;
    m.vlajky |= 1;
    expect(callMobEvent(host(w), SMPR_ATTACK, m)).toBe(true);
    expect(m.stayStrategy & 0x5).toBe(0);
    expect(m.vlajky & 1).toBe(0);
    expect(callMobEvent(host(w), SMPR_KNOCK, m)).toBe(true);
  });

  it('mob_open_door_battle switches to mob_open_door when attacking', () => {
    const w = world({ specproc: 6 });
    const m = w.mobs[0]!;
    expect(callMobEvent(host(w), SMPR_ATTACK, m)).toBe(false);
    expect(m.specproc).toBe(5);
  });
});
