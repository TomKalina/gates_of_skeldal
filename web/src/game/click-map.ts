export const MS_EVENT_MOUSE_MOVE = 1;
export const MS_EVENT_MOUSE_LPRESS = 2;
export const MS_EVENT_MOUSE_LRELEASE = 4;
export const MS_EVENT_MOUSE_RPRESS = 8;
export const MS_EVENT_MOUSE_RRELEASE = 16;

const MS_GAME_WIN = 0;

export type ClkProc = (id: number, xa: number, ya: number, xr: number, yr: number) => boolean;

export interface ClkEntry<P extends string = string> {
  id: number;
  xlu: number;
  ylu: number;
  xrb: number;
  yrb: number;
  proc: P | null;
  mask: number;
  cursor: number;
}

function clk<P extends string>(id: number, xlu: number, ylu: number, xrb: number, yrb: number, proc: P, mask: number, cursor: number): ClkEntry<P> {
  return { id, xlu, ylu, xrb, yrb, proc, mask, cursor };
}

export const H_SIPKY_S = 0;
export const H_SIPKY_SZ = 1;
export const H_SIPKY_Z = 2;
export const H_SIPKY_J = 3;
export const H_SIPKY_SV = 4;
export const H_SIPKY_V = 5;

export type MainViewProc = 'clk_step' | 'clk_enter' | 'clk_fly_cursor' | 'pick_item_' | 'clk_touch' | 'clk_throw' | 'clk_mob_alter' | 'sing_song_clk' | 'start_invetory' | 'spell_casting';
export type GameProc = 'clk_group_all' | 'go_map' | 'go_book' | 'game_setup' | 'konec' | 'clk_saveload' | 'clk_sleep';

export function clkMainView(cursor: number): ClkEntry<MainViewProc>[] {
  return [
    clk(H_SIPKY_S, 561, 378, 598, 407, 'clk_step', 2, cursor),
    clk(H_SIPKY_SZ, 530, 387, 560, 418, 'clk_step', 2, cursor),
    clk(H_SIPKY_Z, 529, 419, 555, 453, 'clk_step', 2, cursor),
    clk(H_SIPKY_J, 560, 446, 598, 474, 'clk_step', 2, cursor),
    clk(H_SIPKY_SV, 599, 387, 628, 418, 'clk_step', 2, cursor),
    clk(H_SIPKY_V, 605, 420, 632, 454, 'clk_step', 2, cursor),
    clk(-1, 565, 408, 593, 447, 'clk_enter', 2, cursor),
    clk(MS_GAME_WIN, 0, 17, 639, 377, 'clk_fly_cursor', 8, -1),
    clk(1, 320, 303, 639, 376, 'pick_item_', 2, -1),
    clk(0, 0, 303, 320, 376, 'pick_item_', 2, -1),
    clk(3, 0, 200, 320, 340, 'pick_item_', 2, -1),
    clk(2, 320, 200, 639, 340, 'pick_item_', 2, -1),
    clk(MS_GAME_WIN, 0, 17, 639, 377, 'clk_touch', 2, -1),
    clk(MS_GAME_WIN, 0, 17, 639, 377, 'clk_throw', 2, -1),
    clk(MS_GAME_WIN, 0, 17, 639, 250, 'clk_mob_alter', 2, -1),
    clk(-1, 0, 378, 639, 479, 'sing_song_clk', 0xff, -1),
    clk(-1, 54, 378, 497, 479, 'start_invetory', 2 + 8, -1),
    clk(-1, 315, 0, 335, 14, 'spell_casting', 2, -1),
  ];
}

export function gameClkMap(cursor: number): ClkEntry<GameProc>[] {
  return [
    clk(-1, 499, 379, 518, 390, 'clk_group_all', 2, -1),
    clk(-1, 337, 0, 357, 14, 'go_map', 2, cursor),
    clk(-1, 291, 0, 313, 14, 'go_book', 2, cursor),
    clk(-1, 87, 0, 142, 14, 'game_setup', 2, cursor),
    clk(-1, 30, 0, 85, 14, 'konec', 2, cursor),
    clk(1, 147, 0, 205, 14, 'clk_saveload', 2, cursor),
    clk(0, 207, 0, 265, 14, 'clk_saveload', 2, cursor),
    clk(-1, 267, 0, 289, 15, 'clk_sleep', 2, cursor),
  ];
}

export type SoubojeProc = 'go_map' | 'game_setup' | 'konec' | 'clk_saveload' | 'go_book' | 'mask_click' | 'pick_item_' | 'mask_click_help' | 'mask_click_help_clear' | 'souboje_clk_throw' | 'clk_fly_cursor' | 'start_invetory';

export function clkSouboje(cursor: number): ClkEntry<SoubojeProc>[] {
  return [
    clk(-1, 337, 0, 357, 14, 'go_map', 2, cursor),
    clk(-1, 87, 0, 142, 14, 'game_setup', 2, cursor),
    clk(-1, 30, 0, 85, 14, 'konec', 2, cursor),
    clk(1, 147, 0, 205, 14, 'clk_saveload', 2, cursor),
    clk(0, 207, 0, 265, 14, 'clk_saveload', 2, cursor),
    clk(-1, 291, 0, 313, 14, 'go_book', 2, cursor),
    clk(-1, 528, 378, 630, 479, 'mask_click', 2, -1),
    clk(1, 320, 303, 639, 376, 'pick_item_', 2, -1),
    clk(0, 0, 303, 320, 376, 'pick_item_', 2, -1),
    clk(3, 0, 200, 320, 340, 'pick_item_', 2, -1),
    clk(2, 320, 200, 639, 340, 'pick_item_', 2, -1),
    clk(-1, 528, 378, 630, 479, 'mask_click_help', 1, -1),
    clk(-1, 0, 0, 640, 480, 'mask_click_help_clear', 1, -1),
    clk(MS_GAME_WIN, 0, 17, 639, 377, 'souboje_clk_throw', 2, -1),
    clk(MS_GAME_WIN, 0, 17, 639, 377, 'clk_fly_cursor', 8, -1),
    clk(-1, 54, 378, 497, 479, 'start_invetory', 2 + 8, -1),
  ];
}

export type PresunProc = 'clk_step' | 'clk_battle_touch' | 'clk_saveload' | 'konec' | 'clk_enter' | 'empty_clk';

export function clkPresun(cursor: number): ClkEntry<PresunProc>[] {
  return [
    clk(H_SIPKY_S, 561, 378, 598, 407, 'clk_step', 2, cursor),
    clk(H_SIPKY_SZ, 530, 387, 560, 418, 'clk_step', 2, cursor),
    clk(H_SIPKY_Z, 529, 419, 555, 453, 'clk_step', 2, cursor),
    clk(H_SIPKY_J, 560, 446, 598, 474, 'clk_step', 2, cursor),
    clk(H_SIPKY_SV, 599, 387, 628, 418, 'clk_step', 2, cursor),
    clk(H_SIPKY_V, 605, 420, 632, 454, 'clk_step', 2, cursor),
    clk(MS_GAME_WIN, 0, 17, 639, 377, 'clk_battle_touch', 2, -1),
    clk(1, 147, 0, 205, 14, 'clk_saveload', 2, cursor),
    clk(0, 207, 0, 265, 14, 'clk_saveload', 2, cursor),
    clk(-1, 30, 0, 85, 14, 'konec', 2, cursor),
    clk(-1, 565, 408, 593, 447, 'clk_enter', 2, cursor),
    clk(-1, 0, 0, 640, 480, 'empty_clk', 0xff, -1),
  ];
}

export type RunesProc = 'runes_mask' | 'cancel_runes' | 'empty_clk';

export function clkRunes(cursor: number): ClkEntry<RunesProc>[] {
  return [
    clk(-1, 520, 378, 639, 479, 'runes_mask', 2 + 1, cursor),
    clk(-1, 0, 0, 639, 479, 'cancel_runes', 0x8, cursor),
    clk(-1, 0, 0, 639, 479, 'empty_clk', 0xff, cursor),
  ];
}

export type PowerProc = 'power_info' | 'power' | 'cancel_power' | 'ask_who_proc' | 'empty_clk';

const CLK_POWER_WHO = 7;

export function clkPower(who: boolean): ClkEntry<PowerProc>[] {
  const map = [
    clk(-1, 500, 376, 637, 480, 'power_info', 1, -1),
    clk(0, 535, 391, 637, 411, 'power', 2, -1),
    clk(1, 535, 421, 637, 441, 'power', 2, -1),
    clk(2, 535, 451, 637, 471, 'power', 2, -1),
    clk(-1, 0, 0, 639, 377, 'cancel_power', 2 + 8, -1),
    clk(-1, 0, 378, 639, 479, 'cancel_power', 8, -1),
    clk(-1, 54, 378, 497, 479, 'ask_who_proc', 2, -1),
    clk(-1, 0, 0, 639, 479, 'empty_clk', 0xff, -1),
  ];
  return who ? map.slice(0, CLK_POWER_WHO) : map;
}

const INV_X = 285;
const INV_Y = 17 + 29;
const INV_XS = 55;
const INV_YS = 60;

export type InvViewProc = 'bag_click' | 'ring_place' | 'uloz_sip' | 'human_click' | 'inv_swap_desk' | 'start_invetory' | 'go_map' | 'game_setup' | 'konec' | 'exit_inv';

export function clkInvView(cursor: number): ClkEntry<InvViewProc>[] {
  return [
    clk(-1, INV_X, INV_Y, INV_X + INV_XS * 6, INV_Y + INV_YS * 5, 'bag_click', 2, -1),
    clk(0, 236, 185, 255, 204, 'ring_place', 2, -1),
    clk(1, 236, 220, 255, 239, 'ring_place', 2, -1),
    clk(2, 236, 255, 255, 274, 'ring_place', 2, -1),
    clk(3, 236, 290, 255, 309, 'ring_place', 2, -1),
    clk(0, 0, 200, 29, 309, 'uloz_sip', MS_EVENT_MOUSE_LPRESS, -1),
    clk(-1, 37, 34, 225, 336, 'human_click', 2, -1),
    clk(-1, 45, 339, 212, 358, 'inv_swap_desk', 2, cursor),
    clk(-1, 54, 378, 497, 479, 'start_invetory', 2 + 8, -1),
    clk(-1, 337, 0, 357, 14, 'go_map', 2, cursor),
    clk(-1, 87, 0, 142, 14, 'game_setup', 2, cursor),
    clk(-1, 30, 0, 85, 14, 'konec', 2, cursor),
    clk(-1, 0, 0, 639, 479, 'exit_inv', 8, -1),
  ];
}

export interface ClickResult {
  cursor: number;
  evtype: number;
}

export function findInClickMap<P extends string>(x: number, y: number, map: readonly ClkEntry<P>[], evtype: number, procs?: Partial<Record<P, ClkProc>>): ClickResult {
  let mscur = -1;
  let ev = evtype;
  for (const pt of map) {
    if (x >= pt.xlu && x <= pt.xrb && y >= pt.ylu && y <= pt.yrb) {
      if (mscur === -1) mscur = pt.cursor;
      const proc = pt.proc !== null ? procs?.[pt.proc] : undefined;
      if (ev & pt.mask && proc && proc(pt.id, x, y, x - pt.xlu, y - pt.ylu)) {
        ev &= ~pt.mask;
        if (!ev) break;
      }
    }
  }
  return { cursor: mscur, evtype: ev };
}

export function msClicker<P extends string, G extends string>(x: number, y: number, evtype: number, map: readonly ClkEntry<P>[], global: readonly ClkEntry<G>[], defaultCursor: number, procs?: Partial<Record<P, ClkProc>>, globalProcs?: Partial<Record<G, ClkProc>>): ClickResult {
  const r = findInClickMap(x, y, map, evtype, procs);
  let msc = -1;
  let ev = r.evtype;
  if (ev) {
    const g = findInClickMap(x, y, global, ev, globalProcs);
    msc = g.cursor;
    ev = g.evtype;
  }
  const mscur = r.cursor === -1 ? msc : r.cursor;
  return { cursor: mscur !== -1 ? mscur : defaultCursor, evtype: ev };
}
