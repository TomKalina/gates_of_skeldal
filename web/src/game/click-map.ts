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

const MAP_LEFT = 520;
const MAP_BOTT = 378;

export type MapViewProc = 'psani_poznamek' | 'start_invetory' | 'go_map' | 'map_menu' | 'return_game';

export function clkMapView(cursor: number): ClkEntry<MapViewProc>[] {
  return [
    clk(MS_GAME_WIN, 0, 17, 639, 377, 'psani_poznamek', 2, cursor),
    clk(-1, 54, 378, 497, 474, 'start_invetory', 2 + 8, -1),
    clk(-1, 337, 0, 357, 14, 'go_map', 2, cursor),
    clk(-1, MAP_LEFT, MAP_BOTT, 639, 479, 'map_menu', 2, cursor),
    clk(-1, 0, 0, 639, 479, 'return_game', 8, -1),
  ];
}

export type GlobMapProc = 'start_invetory' | 'go_map' | 'map_menu' | 'map_menu_glob_map';

export function clkGlobMap(cursor: number): ClkEntry<GlobMapProc>[] {
  return [
    clk(-1, 54, 378, 497, 474, 'start_invetory', 2 + 8, -1),
    clk(-1, 337, 0, 357, 14, 'go_map', 2, cursor),
    clk(-1, MAP_LEFT, MAP_BOTT, 639, 479, 'map_menu', 2, cursor),
    clk(-1, 0, 0, 639, 479, 'map_menu_glob_map', 8, -1),
  ];
}

export type TeleportViewProc = 'map_target_select' | 'map_target_cancel' | 'empty_clk';

export function clkTeleportView(cursor: number): ClkEntry<TeleportViewProc>[] {
  return [
    clk(MS_GAME_WIN, 0, 17, 639, 377, 'map_target_select', 2, cursor),
    clk(-1, MAP_LEFT, MAP_BOTT, 639, 479, 'map_target_cancel', 2, cursor),
    clk(-1, 0, 0, 639, 479, 'map_target_cancel', 8, -1),
    clk(-1, 0, 0, 639, 479, 'empty_clk', 0xff, -1),
  ];
}

export type KnihaProc = 'page_change' | 'exit_kniha';

export function clkKniha(): ClkEntry<KnihaProc>[] {
  return [
    clk(2, 320, 0, 639, 479, 'page_change', 2, -1),
    clk(-2, 0, 0, 319, 479, 'page_change', 2, -1),
    clk(-1, 0, 0, 639, 479, 'exit_kniha', 8, -1),
  ];
}

export type SetupProc = 'exit_setup';

export function clkSetup(cursor: number): ClkEntry<SetupProc>[] {
  return [
    clk(-1, 0, 0, 639, 14, 'exit_setup', 2, cursor),
    clk(-1, 0, 15, 639, 479, 'exit_setup', 0x8, cursor),
  ];
}

const SCREEN_OFFLINE = 17;
const SAVE_SLOT_S = 34;
const LOAD_SLOT_S = 372 + 34;
const SAVE_SLOT_E = 34 + 203;
const LOAD_SLOT_E = 372 + 34 + 203;

export type SaveLoadProc = 'clk_load_proc' | 'clk_save_proc' | 'clk_load_proc_menu' | 'updown_scroll' | 'start_invetory' | 'go_map' | 'go_book' | 'game_setup' | 'konec' | 'clk_saveload' | 'clk_sleep' | 'close_saveload' | 'clk_load_konec' | 'empty_clk';

export function clkLoadError(zare: number, cursor: number): ClkEntry<SaveLoadProc>[] {
  return [
    clk(-1, 59, 14 + SCREEN_OFFLINE, 306, 46 + SCREEN_OFFLINE, 'updown_scroll', 2, zare),
    clk(1, 59, 310 + SCREEN_OFFLINE, 306, 332 + SCREEN_OFFLINE, 'updown_scroll', 2, zare),
    clk(-1, LOAD_SLOT_S, SCREEN_OFFLINE, LOAD_SLOT_E, 350, 'clk_load_proc', 3, cursor),
    clk(-1, 30, 0, 85, 14, 'clk_load_konec', 2, cursor),
    clk(-1, 0, 0, 639, 479, 'empty_clk', 0xff, cursor),
  ];
}

export function clkLoadMenu(zare: number, cursor: number): ClkEntry<SaveLoadProc>[] {
  return [
    clk(-1, 59, 14 + SCREEN_OFFLINE, 306, 46 + SCREEN_OFFLINE, 'updown_scroll', 2, zare),
    clk(1, 59, 310 + SCREEN_OFFLINE, 306, 332 + SCREEN_OFFLINE, 'updown_scroll', 2, zare),
    clk(-1, LOAD_SLOT_S, SCREEN_OFFLINE, LOAD_SLOT_E, 350, 'clk_load_proc_menu', 3, cursor),
    clk(-1, 0, 0, 639, 479, 'clk_load_konec', 8, cursor),
    clk(-1, 0, 0, 639, 479, 'empty_clk', 0xff, cursor),
  ];
}

export function clkLoad(zare: number, cursor: number): ClkEntry<SaveLoadProc>[] {
  return [
    clk(-1, LOAD_SLOT_S, SCREEN_OFFLINE, LOAD_SLOT_E, 350, 'clk_load_proc', 3, cursor),
    clk(-1, 59, 14 + SCREEN_OFFLINE, 306, 46 + SCREEN_OFFLINE, 'updown_scroll', 2, zare),
    clk(1, 59, 310 + SCREEN_OFFLINE, 306, 332 + SCREEN_OFFLINE, 'updown_scroll', 2, zare),
    clk(-1, 54, 378, 497, 479, 'start_invetory', 2 + 8, -1),
    clk(-1, 337, 0, 357, 14, 'go_map', 2, cursor),
    clk(-1, 291, 0, 313, 14, 'go_book', 2, cursor),
    clk(-1, 87, 0, 142, 14, 'game_setup', 2, cursor),
    clk(-1, 30, 0, 85, 14, 'konec', 2, cursor),
    clk(1, 147, 0, 205, 14, 'clk_saveload', 2, cursor),
    clk(-1, 267, 0, 289, 15, 'clk_sleep', 2, cursor),
    clk(-1, 0, 0, 639, 479, 'close_saveload', 9, cursor),
  ];
}

export function clkSave(zare: number, cursor: number): ClkEntry<SaveLoadProc>[] {
  return [
    clk(-1, SAVE_SLOT_S, SCREEN_OFFLINE, SAVE_SLOT_E, 350, 'clk_save_proc', 3, cursor),
    clk(-1, 59 + 274, 14 + SCREEN_OFFLINE, 306 + 274, 46 + SCREEN_OFFLINE, 'updown_scroll', 2, zare),
    clk(1, 59 + 274, 310 + SCREEN_OFFLINE, 306 + 274, 332 + SCREEN_OFFLINE, 'updown_scroll', 2, zare),
    clk(-1, 54, 378, 497, 479, 'start_invetory', 2 + 8, -1),
    clk(-1, 337, 0, 357, 14, 'go_map', 2, cursor),
    clk(-1, 291, 0, 313, 14, 'go_book', 2, cursor),
    clk(-1, 87, 0, 142, 14, 'game_setup', 2, cursor),
    clk(-1, 30, 0, 85, 14, 'konec', 2, cursor),
    clk(0, 207, 0, 265, 14, 'clk_saveload', 2, cursor),
    clk(-1, 267, 0, 289, 15, 'clk_sleep', 2, cursor),
    clk(-1, 0, 0, 639, 479, 'close_saveload', 9, cursor),
  ];
}

export type EndGameProc = 'clk_goon' | 'empty_clk';

export function clkEndGame(cursor: number): ClkEntry<EndGameProc>[] {
  return [
    clk(-1, 0, 0, 639, 479, 'clk_goon', 8 + 2, cursor),
    clk(-1, 0, 0, 639, 479, 'empty_clk', 0xff, cursor),
  ];
}

export function mapDisabled(): ClkEntry<'empty_clk'>[] {
  return [clk(-1, 0, 0, 639, 479, 'empty_clk', 0xff, -1)];
}

const TEXT_X = 17;
const TEXT_Y = 270;
const TEXT_XS = 606;
const TEXT_YS = 94;

export type DialogProc = 'case_click' | 'konec' | 'game_setup' | 'clk_saveload' | 'empty_clk';

export function clkDialog(cursor: number): ClkEntry<DialogProc>[] {
  return [
    clk(0, TEXT_X, TEXT_Y, TEXT_X + TEXT_XS, TEXT_Y + TEXT_YS, 'case_click', 3, cursor),
    clk(-1, 30, 0, 85, 14, 'konec', 2, cursor),
    clk(-1, 87, 0, 142, 14, 'game_setup', 2, cursor),
    clk(0, 207, 0, 265, 14, 'clk_saveload', 2, cursor),
    clk(0, 0, 0, 639, 479, 'empty_clk', 0xff, cursor),
  ];
}

export type DlgWhoProc = 'ask_who_proc' | 'empty_clk';

export function clkDlgWho(): ClkEntry<DlgWhoProc>[] {
  return [
    clk(1, 54, 378, 497, 479, 'ask_who_proc', 2, -1),
    clk(2, 0, 0, 639, 479, 'ask_who_proc', 8, -1),
    clk(-1, 0, 0, 639, 479, 'empty_clk', 0xff, -1),
  ];
}

const BUYBOX_X = 0;
const BUYBOX_Y = 197;
const SHP_ICSIZX = 54;
const SHP_ICSIZY = 60;
const SHP_ICPLCX = 30;
const SHP_ICPLCY = 29;

export type ShopProc = 'shop_change_player' | 'shop_bag_click' | 'shop_block_click' | 'shop_keeper_click' | 'go_map' | 'game_setup' | 'konec' | '_exit_shop';

export function clkShop(cursor: number): ClkEntry<ShopProc>[] {
  return [
    clk(-1, 54, 378, 497, 479, 'shop_change_player', 2 + 8, -1),
    clk(-1, INV_X, INV_Y, INV_X + INV_XS * 6, INV_Y + INV_YS * 5, 'shop_bag_click', MS_EVENT_MOUSE_LPRESS, -1),
    clk(1, 2 + BUYBOX_X, 39 + BUYBOX_Y, 22 + BUYBOX_X, 76 + BUYBOX_Y, 'shop_block_click', 2, cursor),
    clk(2, 246 + BUYBOX_X, 39 + BUYBOX_Y, 266 + BUYBOX_X, 76 + BUYBOX_Y, 'shop_block_click', 2, cursor),
    clk(-1, BUYBOX_X + SHP_ICPLCX, 17, BUYBOX_X + SHP_ICPLCX + 4 * SHP_ICSIZX, BUYBOX_Y + SHP_ICPLCY + 2 * SHP_ICSIZY, 'shop_keeper_click', MS_EVENT_MOUSE_LPRESS, -1),
    clk(-1, 0, 17, BUYBOX_X + SHP_ICPLCX, BUYBOX_Y, 'shop_keeper_click', 2, -1),
    clk(-1, 337, 0, 357, 14, 'go_map', 2, cursor),
    clk(-1, 87, 0, 142, 14, 'game_setup', 2, cursor),
    clk(-1, 30, 0, 85, 14, 'konec', 2, cursor),
    clk(-1, 0, 0, 639, 479, '_exit_shop', 8, -1),
  ];
}

export function messageWin(x1: number, y1: number, x2: number, y2: number, cursor: number): ClkEntry<'empty_clk'>[] {
  return [
    { id: -1, xlu: x1, ylu: y1, xrb: x1 + x2, yrb: y1 + y2, proc: null, mask: 0, cursor },
    clk(-1, 0, 0, 639, 479, 'empty_clk', 0xff, cursor),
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
