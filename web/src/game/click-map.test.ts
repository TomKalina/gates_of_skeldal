import { describe, expect, it } from 'vitest';
import { clkDialog, clkGlobMap, clkInvView, clkKniha, clkLoad, clkLoadMenu, clkMainView, clkMapView, clkSave, clkSetup, clkShop, clkTeleportView, messageWin, clkPower, clkPresun, clkSouboje, findInClickMap, gameClkMap, msClicker, MS_EVENT_MOUSE_LPRESS, MS_EVENT_MOUSE_MOVE, MS_EVENT_MOUSE_RPRESS } from './click-map';

const CUR = 7;

describe('click maps', () => {
  it('calls the procs in table order until one consumes the event, like find_in_click_map', () => {
    const log: string[] = [];
    const r = findInClickMap(100, 320, clkMainView(CUR), MS_EVENT_MOUSE_LPRESS, {
      pick_item_: (id) => {
        log.push(`pick${id}`);
        return id === 3;
      },
      clk_touch: () => {
        log.push('touch');
        return true;
      },
    });
    expect(log).toEqual(['pick0', 'pick3']);
    expect(r.evtype).toBe(0);
  });

  it('falls through to the next region when a proc refuses', () => {
    const log: string[] = [];
    findInClickMap(100, 100, clkMainView(CUR), MS_EVENT_MOUSE_LPRESS, {
      clk_touch: () => (log.push('touch'), false),
      clk_throw: () => (log.push('throw'), false),
      clk_mob_alter: () => (log.push('alter'), true),
    });
    expect(log).toEqual(['touch', 'throw', 'alter']);
  });

  it('skips procs whose mask does not match the event', () => {
    const log: string[] = [];
    findInClickMap(100, 100, clkMainView(CUR), MS_EVENT_MOUSE_RPRESS, {
      clk_fly_cursor: () => (log.push('fly'), true),
      clk_touch: () => (log.push('touch'), true),
    });
    expect(log).toEqual(['fly']);
  });

  it('picks the first non -1 cursor of the main map, then of the global map', () => {
    expect(msClicker(570, 390, MS_EVENT_MOUSE_MOVE, clkMainView(CUR), gameClkMap(CUR), -1).cursor).toBe(CUR);
    expect(msClicker(340, 5, MS_EVENT_MOUSE_MOVE, clkMainView(CUR), gameClkMap(CUR), -1).cursor).toBe(CUR);
    expect(msClicker(320, 5, MS_EVENT_MOUSE_MOVE, clkMainView(CUR), gameClkMap(CUR), -1).cursor).toBe(-1);
    expect(msClicker(505, 385, MS_EVENT_MOUSE_MOVE, clkMainView(CUR), gameClkMap(CUR), -1).cursor).toBe(-1);
    expect(msClicker(200, 100, MS_EVENT_MOUSE_MOVE, clkMainView(CUR), gameClkMap(CUR), 3).cursor).toBe(3);
  });

  it('only tries the global map while the event is unconsumed', () => {
    const log: string[] = [];
    msClicker(505, 385, MS_EVENT_MOUSE_LPRESS, clkMainView(CUR), gameClkMap(CUR), -1, { sing_song_clk: () => (log.push('song'), true) }, { clk_group_all: () => (log.push('group'), true) });
    expect(log).toEqual(['song']);
    msClicker(505, 385, MS_EVENT_MOUSE_LPRESS, clkMainView(CUR), gameClkMap(CUR), -1, { sing_song_clk: () => false }, { clk_group_all: () => (log.push('group'), true) });
    expect(log).toEqual(['song', 'group']);
  });
});

describe('battle click maps', () => {
  it('runs the battle panel before the pick regions and the throw before the turn', () => {
    const log: string[] = [];
    findInClickMap(560, 400, clkSouboje(CUR), MS_EVENT_MOUSE_LPRESS, { mask_click: () => (log.push('mask'), true), start_invetory: () => (log.push('inv'), true) });
    findInClickMap(100, 100, clkSouboje(CUR), MS_EVENT_MOUSE_LPRESS, { souboje_clk_throw: () => (log.push('throw'), false), clk_fly_cursor: () => (log.push('fly'), true) });
    findInClickMap(100, 100, clkSouboje(CUR), MS_EVENT_MOUSE_RPRESS, { souboje_clk_throw: () => (log.push('throw'), true), clk_fly_cursor: () => (log.push('fly'), true) });
    expect(log).toEqual(['mask', 'throw', 'fly']);
  });

  it('swallows every other click while moving through empty_clk', () => {
    const log: string[] = [];
    const r = msClicker(300, 420, MS_EVENT_MOUSE_LPRESS, clkPresun(CUR), gameClkMap(CUR), -1, { empty_clk: () => (log.push('empty'), true) }, { clk_group_all: () => (log.push('group'), true) });
    expect(log).toEqual(['empty']);
    expect(r.evtype).toBe(0);
  });

  it('lets the who mode of the power bar reach the global map', () => {
    expect(clkPower(false).map((e) => e.proc)).toContain('empty_clk');
    expect(clkPower(true).map((e) => e.proc)).not.toContain('empty_clk');
    const log: string[] = [];
    msClicker(505, 385, MS_EVENT_MOUSE_LPRESS, clkPower(true), gameClkMap(CUR), -1, {}, { clk_group_all: () => (log.push('group'), true) });
    expect(log).toEqual(['group']);
  });
});

describe('inventory click map', () => {
  it('falls through to exit_inv when start_invetory refuses a right click', () => {
    const log: string[] = [];
    const procs = { start_invetory: () => (log.push('inv'), false), exit_inv: () => (log.push('exit'), true) };
    expect(findInClickMap(100, 400, clkInvView(CUR), MS_EVENT_MOUSE_RPRESS, procs).evtype).toBe(0);
    expect(log).toEqual(['inv', 'exit']);
  });

  it('reaches the global book, save and sleep buttons through game_clk_map', () => {
    const log: string[] = [];
    msClicker(300, 5, MS_EVENT_MOUSE_LPRESS, clkInvView(CUR), gameClkMap(CUR), -1, {}, { go_book: () => (log.push('book'), true) });
    msClicker(340, 5, MS_EVENT_MOUSE_LPRESS, clkInvView(CUR), gameClkMap(CUR), -1, { go_map: () => (log.push('map'), true) }, { go_map: () => (log.push('global map'), true) });
    msClicker(510, 385, MS_EVENT_MOUSE_LPRESS, clkInvView(CUR), gameClkMap(CUR), -1, {}, { clk_group_all: () => (log.push('group'), true) });
    expect(log).toEqual(['book', 'map', 'group']);
  });

  it('takes the swap desk and top bar cursors from the inventory map', () => {
    expect(msClicker(100, 345, MS_EVENT_MOUSE_MOVE, clkInvView(CUR), gameClkMap(CUR), -1).cursor).toBe(CUR);
    expect(msClicker(300, 100, MS_EVENT_MOUSE_MOVE, clkInvView(CUR), gameClkMap(CUR), -1).cursor).toBe(-1);
    expect(msClicker(300, 5, MS_EVENT_MOUSE_MOVE, clkInvView(CUR), gameClkMap(CUR), -1).cursor).toBe(CUR);
  });
});

describe('screen click maps', () => {
  it('lets exit_setup fall through to the global top bar like C', () => {
    const log: string[] = [];
    msClicker(345, 5, MS_EVENT_MOUSE_LPRESS, clkSetup(CUR), gameClkMap(CUR), -1, { exit_setup: () => (log.push('exit'), false) }, { go_map: () => (log.push('map'), true) });
    msClicker(345, 5, MS_EVENT_MOUSE_RPRESS, clkSetup(CUR), gameClkMap(CUR), -1, { exit_setup: () => (log.push('exit'), false) }, {});
    msClicker(345, 100, MS_EVENT_MOUSE_RPRESS, clkSetup(CUR), gameClkMap(CUR), -1, { exit_setup: () => (log.push('right exit'), false) }, {});
    expect(log).toEqual(['exit', 'map', 'right exit']);
  });

  it('reaches the other save/load button and group-all through the global map', () => {
    const log: string[] = [];
    const g = { clk_saveload: (id: number) => (log.push(`saveload${id}`), true), clk_group_all: () => (log.push('group'), true) };
    msClicker(220, 5, MS_EVENT_MOUSE_LPRESS, clkLoad(9, CUR), gameClkMap(CUR), -1, { close_saveload: () => (log.push('close'), true) }, g);
    msClicker(160, 5, MS_EVENT_MOUSE_LPRESS, clkSave(9, CUR), gameClkMap(CUR), -1, { close_saveload: () => (log.push('close'), true) }, g);
    msClicker(505, 385, MS_EVENT_MOUSE_LPRESS, clkLoad(9, CUR), gameClkMap(CUR), -1, {}, g);
    msClicker(505, 385, MS_EVENT_MOUSE_RPRESS, clkLoad(9, CUR), gameClkMap(CUR), -1, { close_saveload: () => (log.push('close'), true) }, g);
    expect(log).toEqual(['saveload0', 'saveload1', 'group', 'close']);
    expect(msClicker(100, 40, MS_EVENT_MOUSE_MOVE, clkLoad(9, CUR), gameClkMap(CUR), -1).cursor).toBe(9);
    expect(msClicker(400, 40, MS_EVENT_MOUSE_MOVE, clkSave(9, CUR), gameClkMap(CUR), -1).cursor).toBe(9);
  });

  it('keeps the menu and teleport screens away from the global map', () => {
    const log: string[] = [];
    const g = { go_book: () => (log.push('book'), true) };
    msClicker(300, 5, MS_EVENT_MOUSE_LPRESS, clkLoadMenu(9, CUR), gameClkMap(CUR), -1, { empty_clk: () => true }, g);
    msClicker(100, 400, MS_EVENT_MOUSE_LPRESS, clkTeleportView(CUR), gameClkMap(CUR), -1, { map_target_cancel: () => (log.push('cancel'), true), empty_clk: () => true }, g);
    msClicker(600, 400, MS_EVENT_MOUSE_LPRESS, clkTeleportView(CUR), gameClkMap(CUR), -1, { map_target_cancel: () => (log.push('cancel'), true), empty_clk: () => true }, g);
    msClicker(300, 5, MS_EVENT_MOUSE_LPRESS, clkDialog(CUR), gameClkMap(CUR), -1, { empty_clk: () => true }, g);
    msClicker(300, 5, MS_EVENT_MOUSE_LPRESS, messageWin(100, 100, 200, 80, CUR), gameClkMap(CUR), -1, { empty_clk: () => true }, g);
    expect(log).toEqual(['cancel']);
  });

  it('opens the book from the automap, the global map and the shop', () => {
    const log: string[] = [];
    const g = { go_book: () => (log.push('book'), true) };
    msClicker(300, 5, MS_EVENT_MOUSE_LPRESS, clkMapView(CUR), gameClkMap(CUR), -1, {}, g);
    msClicker(300, 5, MS_EVENT_MOUSE_LPRESS, clkGlobMap(CUR), gameClkMap(CUR), -1, {}, g);
    msClicker(300, 5, MS_EVENT_MOUSE_LPRESS, clkShop(CUR), gameClkMap(CUR), -1, {}, g);
    expect(log).toEqual(['book', 'book', 'book']);
  });

  it('turns pages on both halves of the book and leaves on a right click', () => {
    const log: number[] = [];
    const procs = { page_change: (id: number) => (log.push(id), true), exit_kniha: () => (log.push(0), true) };
    findInClickMap(500, 200, clkKniha(), MS_EVENT_MOUSE_LPRESS, procs);
    findInClickMap(100, 200, clkKniha(), MS_EVENT_MOUSE_LPRESS, procs);
    findInClickMap(100, 200, clkKniha(), MS_EVENT_MOUSE_RPRESS, procs);
    expect(log).toEqual([2, -2, 0]);
  });
});
