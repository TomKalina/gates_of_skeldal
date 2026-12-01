import { describe, expect, it } from 'vitest';
import { clkMainView, findInClickMap, gameClkMap, msClicker, MS_EVENT_MOUSE_LPRESS, MS_EVENT_MOUSE_MOVE, MS_EVENT_MOUSE_RPRESS } from './click-map';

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
