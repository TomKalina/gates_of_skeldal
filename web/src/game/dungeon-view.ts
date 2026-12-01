import { behind, canStep, computeVisibleGrid, stepToward, passageTextTrigger, pendingTransition, pickUpFloorItem, putBackFloorItem, runConfiguredAction, stepBackward, stepForward, touchFrontWall, turnLeft, turnRight, type DungeonState, type FloorItem, type ViewCell } from './dungeon';
import { createSoundTable } from '../audio/sound-bank';
import { sanitizeMap, SD_PLAY_IMPS, SD_PRIM_VIS, SD_SEC_VIS, type DungeonMap } from '../formats/map-file';
import { BAG_RECT, drawInventoryScreen, INV_X, INV_Y, QUIVER_RECT, wornSlotAt, type InfoBox, type InventoryAssets } from './inventory-view';
import { bagClick, bagSlotAt, canWear, computeVlastnosti, humanClick, itemRequirements, ringClick, ulozSipAction, VLS, type CombRule, type InventoryResult, type ItemUse } from './inventory';
import type { ItemDef } from './items';
import { primaryWallRect, secondaryWallRect, type WallRect } from './wall-textures';
import { defaultGameName, doAutosaveCleanup, getAllSavegames, getCurrentCampaign, getSaveGameSlotId, getSavegameName, loadGameFile, loadSettingsInto, readSaveFile, removeSaveFile, restoreGlobals, saveGameFile, saveSettingsOf, type DungeonSave } from './save';
import { drawSaveLoad, openSaveLoad, saveLoadHoldTick, brightSlot, saveLoadKey, saveLoadMouseMove, saveLoadMouseUp, SAVELOAD_ERROR, SAVELOAD_LOAD, SAVELOAD_SAVE, updownScroll, type SaveLoadAction, type SaveLoadScreen } from './saveload-screen';
import { depositItems, spendBonusPoint, type Character } from './party';
import { faceThumbnail, imageDataToCanvas } from './portraits';
import { barEmpty, drawPartyBar, faceFrameForLives, partySlotRect, type PartyBarMember } from './party-bar';
import { BG_BLEND, drawAlignedText, drawGlyphs16, fontColors, rgb555, type BitmapFont, type FontColors } from '../gfx/bitmap-font';
import { stepAllAnimations } from './animation';
import { pumpTick } from '../platform/events';
import { clkDialog, clkDlgWho, clkEndGame, clkGlobMap, clkInvView, clkKniha, clkLoad, clkLoadError, clkMainView, clkMapView, clkPower, clkSave, clkSetup, clkShop, clkTeleportView, mapDisabled, messageWin, clkPresun, clkRunes, clkSouboje, findInClickMap, gameClkMap, H_SIPKY_J, H_SIPKY_S, H_SIPKY_SV, H_SIPKY_SZ, H_SIPKY_V, H_SIPKY_Z, msClicker, MS_EVENT_MOUSE_LPRESS, MS_EVENT_MOUSE_MOVE, MS_EVENT_MOUSE_RPRESS, type ClkEntry, type ClkProc, type DialogProc, type DlgWhoProc, type EndGameProc, type GameProc, type GlobMapProc, type InvViewProc, type KnihaProc, type MainViewProc, type MapViewProc, type SaveLoadProc, type SetupProc, type ShopProc, type TeleportViewProc, type PowerProc, type PresunProc, type RunesProc, type SoubojeProc } from './click-map';
import { addToTimer, createTimerTree, deleteFromTimer, findTimer, holdTimer, timming, TM_BOTT_MESSAGE, TM_CHECKBOX, TM_CLEAR_ZASAHY, TM_DELAIER, TM_FAST_TIMER, TM_FLETNA, TM_FLY, TM_REGEN, TM_SCENE, TM_SCENE2, TM_VZPLANUTI, userTimer } from '../platform/timer-tree';
import { calcPoints, floorCeilBand, mapPos, wallCellBounds, VIEW_SIZE_X, VIEW_SIZE_Y, type Edge } from './perspective';
import { aliveMobs, healMember, mobsInSector, partyAlive, partyAttack, tickEncounter, type Encounter, type EncounterEvent } from './encounter';
import { afterPending, loadMacros, MA, MC, runMacros, textIndex, twoParms, type MacroAction, type MacroFireball, type MacroHost, type MacroLoadLevel, type MacroSound, type MacroTable } from './macros';
import { aPass, aTouch, bagScoop, buildPlayerMap, callMacro, canStepSide, checkPlayersPlace, checkPostavyTeleport, createMapScript, destroyItems, doDelayActions, doItemsSpecs, emptyGlobalEvents, globEvent, MAGLOB_ONROUND, MAGLOB_ONSTEP, MAGLOB_ONTURN, MAX_SLEEP, moveLodka, popItem, postavyPropadnout, pushItem, recheckButton, S_DIRA, S_LAVA, S_SCHODY, S_VIR, S_VODA, specialItems, startLevel, timerEvents, type GlobalEventDef, type MapScript, type MapScriptHost, type ScriptGlobals } from './map-script';
import { applyMobState, applyScriptState, capturePristine, deserializeStore, loadMapState, saveMapState, serializeStore, type MapStore, type Pristine } from './map-state';
import { FLY_DESTROY, FLY_IN_FLY, FLY_NEDULEZITA, FLY_NEHMOTNA } from './fly';
import { parseLegacyMobTable, parseMobPlacements, type Mob } from './mobs';
import { calcMobs, calcSpecTextures, checkAllMobs, loadEnemies, mobAlter, spreadNoise, stopMob, type MobWorld } from './mob-world';
import { AC, addPcAction, addThrow, battleTick, createBattle, endMoving, fearTick, hratSouboj, jadroReady, jadroSouboje, moverCanStep, moverStepped, nextFighterUser, startBattle, type Battle, type StepResult } from './battle';
import { buildFlyMap, calcFly, throwFly, type Fly, type FlyContext } from './fly';
import { createFighter, fighterToCharacter, recalcFighter, weightDefect, type Fighter } from './fighters';
import { addSleepTicks, endSleep, realRegeneration, REGEN_TIMER, sleepStep, startSleep, tickTack, type RegenHost, type SleepHost, type SleepState, type SurvivalContext } from './survival';
import { FX_BOOK, FX_SAVE, MAGLOB_ENDSLEEP, MAGLOB_STARTSLEEP, ME_MESTO } from './map-script';
import { sleepEnemy } from './mob-world';
import { drawPlusPressed, plusButtonRects } from './chargen-sheet';
import { drawBitmapText, transBar } from '../gfx/bitmap-font';
import { Frame, FRAME_ROWS, renderScene, VIEW_HEIGHT, VIEW_WIDTH, type View3dTextures } from '../engine/view3d';
import { automapClock, automapLayerExists, drawAutomap, initialAutomapView, type AutomapFonts, type AutomapView, type BackmapTexture } from '../engine/automap';
import type { HotspotMask } from '../gui/hotspot-mask';
import type { SoundMapView, SoundSystem } from '../audio/sndandmus';
import { applySoundSettings } from '../audio/sound-device';
import { checkFletna, checkGlobalFletna, createFlute, FLUTE_SOUNDS, fletnaCanAddTimer, fletnaGlobAddNote, fletnaPridejNotu, S_FLT_SMER, TM_FLETNA_DELAY } from './flute';
import { transitionBlits, transitionPhase, type TransitionKind } from '../engine/view-transition';
import type { SpellDef } from './spells';
import { addMagicAction } from './battle';
import { LIANA_HOLD_MS, LIANA_ROTATE_MS, lianaPhase, otocObrazPodleMatice } from './liana';
import { areaCast, askWho, cast, createMagicState, getRuneEnable, getRuneName, getSpellColor, getSpellInfo, kouzlaAnm, kouzlaKola, loadSpells, magicTimers, mobCast, removeAllMobSpells, saveSpells, thingCast as magicThingCast, unaffectDemon, type FlySpec, type Magic, type MagicHost, type SavedSpell } from './magic';
import { drawPowerBar, drawRuneBar, drawSpellDef, extractByMask, fillRune, powerRowAt, runeMaskAt, RUNE_PANEL, type RuneAssets } from './rune-bar';
import { getSpellTeleport, getSpellTrack } from './spells';
import { checkNewLevel, demonDeath, EX_BAG_EXTENDED, playerCheckDeath, playerEvents, playerHit, SPL_DEMON, SPL_STONED } from './fighters';
import { addSpecTexture, checkNext, labyrinthFindPath, mobHit, refreshMobMap } from './mob-world';
import { tracePath } from './fly';
import { globEvents, postavyTeleportEffect } from './map-script';
import { automappedOf, mapPos as view3dMapPos, nicheTouchOffset } from '../engine/view3d';
import { klicovaniAnm, mgifPlay, openMgif, type MgifPlayer } from '../video/mgif-play';
import { pushFloorItemGroup } from '../formats/map-file';
import { putIndexed, type IndexedImage } from '../gui/primitives';
import { Book, drawBookPage, layoutBook } from './book';
import { automapOrigin, drawMediumMap, hledejPoznamku, saveTextToMap, type MapNote } from '../engine/automap';
import { findLeavePlace, runGlobMap, type GlobMapResult } from './globmap';
import { MAGLOB_AFTERMAPOPEN, MAGLOB_BEFOREMAPOPEN, MAGLOB_LEAVEMAP } from './map-script';
import { testFlag } from './dialogs';
import { FONT_TSHADOW, textHeight, textWidth } from '../gfx/bitmap-font';
import { SPL_BLIND, SPL_INVIS } from './fighters';
import { fingerCursor, H_MS_DEFAULT, H_MS_SOUBOJ, H_MS_WHO, H_MS_ZARE, itemCursor, mouseSetCursor, type CursorImage } from '../platform/mouse-cursor';
import { kamenickyToUnicode, unicodeToKamenicky } from '../formats/enc-file';
import { MOB_START } from './mobs';
import { MOB_PASSABLE } from './mob-world';
import { MAGLOB_AFTERBOOK, MAGLOB_BEFOREBOOK, MAGLOB_CLICKSAVE } from './map-script';
const MAGLOB_ONDEADALL = 16;
const MAGLOB_ONDEADMAN = 14;
const MAGLOB_ONHITMAN = 17;
const MAGLOB_AFTERBATTLE = 10;
const MAGLOB_BEFOREBATTLE = 9;
const MOB_LIVE_FLAG = 0x80;
const EX_ALWAYS_MINIMAP = 256;
import { changeTurnGui, changeZoomGui, defaultSettings, doSetupChange, newSetupWindow, TIMERSPEED, unwireSetupGui, type GameSettings, type SetupAssets } from './setup-screen';
import { animateCheckbox, askSaveWindow, message as runMessage, smlouvatWindow } from './interfac-gui';
import { keyboardCode, keyText, mergeMsEvent } from '../gui/dom-input';
import { createKeyboardDevice, getBiosCode, keyboardDevice, SDL_SCANCODE_DOWN, SDL_SCANCODE_UP } from '../platform/keyboard-map';
import { getCapslockState, getShiftKeyState, updateKeyState } from '../platform/input-context';
import { globalKbd } from '../platform/dump';
import { isJoystickUsed } from '../platform/joystick';
import { applyBytes, Gui, MS_EVENT_MOUSE_LPRESS as GUI_LPRESS, MS_EVENT_MOUSE_LRELEASE as GUI_LRELEASE, MS_EVENT_MOUSE_MOVE as GUI_MOVE, MS_EVENT_MOUSE_MPRESS as GUI_MPRESS, MS_EVENT_MOUSE_MRELEASE as GUI_MRELEASE, MS_EVENT_MOUSE_RPRESS as GUI_RPRESS, MS_EVENT_MOUSE_RRELEASE as GUI_RRELEASE, type GuiEventProc, type GuiMsg, type GuiWindow, type MsEvent } from '../gui/gui';
import { E_IDLE as GUI_E_IDLE, E_KEYBOARD as GUI_E_KEYBOARD, E_MOUSE as GUI_E_MOUSE, E_TIMER as GUI_E_TIMER, E_WATCH as GUI_E_WATCH, type EvProc } from '../gui/event-tree';
import { BOTT_Y, drawBottText, MSG_DELAY } from './status-line';
import { callDialog, caseClick, createDialog, darkScreenRegen, darkScreenTime, dialogCont, dialogKey, doDialog, exitDialog, loadDialogInfo, resumeAskWho, saveDialogInfo, type Dialog, type DialogData, type DialogHost, type DialogStop } from './dialogs';
import { createBackPic, dialogTextAt, drawDialogScreen, type DialogAssets } from './dialog-screen';
import { blockBack, blockNext, buyItem, getSellPrice, haggleResult, keeperPrice, loadSavedShops, makeOffer, productIndex, rebuildKeepersItems, rerollAllShops, saveShops, sellItem, shopPriceSuffix, SHOP_SLOTS, type HaggleResult, type Shop } from './shops';
import { displayKeepersItems, keeperHoverAt, keeperSlotAt, showBuble, SHOP_KEEPER_LEFT, SHOP_KEEPER_RECT, SHOP_PICTURE_X, SHOP_PICTURE_Y, type ShopAssets } from './shop-screen';
import { drawBag, drawInfoBox } from './inventory-view';
import { HODINA, maxHlad, maxZizen } from './inventory';
import { WEAPON_SKILL } from './fighters';
import { MAX_PARTY_SIZE } from './party';
import { MOB_IN_BATTLE } from './mob-world';
import { delayAction } from './map-script';
import { addSpell, isDemon, spellTeleport } from './magic';
import { bar32, createFrame, zalamovani } from '../gui/primitives';
import { ANIM_HEIGHT, ANIM_WIDTH } from '../video/mgif-play';
import { addToGroup, autoGroup as groupsAutoGroup, checkEndGame, chodSPostavama as groupsChod, enterMap, groupAll, mrtvaSkupina, onMap, sortGroups, zmenSkupinu, type GroupMember } from './groups';
import { groupSortOf, zmenSkupinuBattle } from './battle';
import { buildItemsWearing } from './human-sprite';
import { shadedTexture, stonedPalette, type SceneLabel, type ScenePlayers, type ShadedTexture } from '../engine/view3d';
import { checkMobStoned, mobReload, regenAllMobs } from './mob-world';
import { callMobEvent } from './mob-procs';
import { createItemMoney, createRandomScaledItem } from './map-script';
import { flagMapOf } from '../formats/map-file';
import { konecKola, pozdrzAkci } from './battle';

const SD_THING_IMPS = 0x8;
const VIEW3D_MIDDLE_X = 320;
const VIEW3D_MIDDLE_Y = 112;
const SD_ITPUSH = 0x80;

export interface DungeonTextureSet {
  main: ReadonlyMap<number, ImageData>;
  left: ReadonlyMap<number, ImageData>;
  right: ReadonlyMap<number, ImageData>;
  floor: ReadonlyMap<number, ImageData>;
  ceil: ReadonlyMap<number, ImageData>;
  // OBL_NUM/OBL2_NUM decorative arch overlay banks (see dungeon.ts's
  // archTextureIndex). archRight is pre-flipped horizontally at load time
  // (main.ts) to match show_cel2's rev==2 mirrored-write behavior.
  archLeft: ReadonlyMap<number, ImageData>;
  archRight: ReadonlyMap<number, ImageData>;
  // A_MAPITEM floor items (game/builder.c: draw_placed_items_normal), keyed
  // by the raw 1-based item number (see dungeon.ts's FloorItem) — resolved
  // from ITEMS.DAT's TITEM.vzhled via items-file.ts.
  item: ReadonlyMap<number, ImageData>;
  mob?: ReadonlyMap<number, ImageData>;
  raster?: View3dTextures;
}

export interface Consumable {
  heal?: number;
  gold?: number;
}

export interface DungeonWorld {
  encounter?: Encounter;
  macros?: { table: MacroTable; states: Uint8Array };
  consumables?: ReadonlyMap<number, Consumable>;
  endings?: { victory: string; defeat: string };
  items?: readonly ItemDef[];
  enemyTemplates?: readonly Mob[];
  mobControl?: { frozen: boolean; paused?: boolean };
  sounds?: { system: SoundSystem; table: readonly string[] };
  script?: ScriptWorld;
  combinations?: readonly CombRule[];
  magic?: MagicData;
  settings?: GameSettings;
  saveSettings?: (s: GameSettings) => void;
  globmap?: Uint8Array;
  minimap?: boolean;
  humans?: HumanSprites;
  itemCountOrgn?: number;
  weaponAnims?: readonly string[];
  itemSounds?: readonly string[];
  playVideo?: (name: string, posy: number) => Promise<void>;
  prefetchMapMusic?: (mapName: string, group?: string) => void;
}

export interface IndexedSprite {
  width: number;
  height: number;
  indices: Uint8Array;
  palette?: Uint8Array;
}

export interface HumanSprites {
  body(portrait: number): IndexedSprite | undefined;
  worn(vzhled: number, female: boolean): IndexedSprite | undefined;
  bones?: IndexedSprite | undefined;
}

export interface MagicData {
  spells: SpellDef[];
  code: Uint8Array;
  demons: readonly Character[];
  extract: (name: string) => Uint8Array | undefined;
  extras?: number;
}

export interface BookFiles {
  get(name: string): Promise<Uint8Array | null>;
}

export interface ScriptWorld {
  book?: Book;
  bookPage?: number;
  bookFiles?: BookFiles;
  fileName: string;
  systemTexts: ReadonlyMap<number, string>;
  store: MapStore;
  globals: ScriptGlobals;
  savedEvents?: GlobalEventDef[];
  savedSpells?: SavedSpell[];
  dialogs?: DialogData;
  shops?: Shop[];
  templates?: readonly Character[];
  curGroup?: number;
  story?: string;
  playTime?: number;
  picked?: number[] | null;
}

// The real dungeon screen's chrome (TOPBAR.PCX, SIPKY.PCX) — all optional
// since the view should still render (with plain fallback fills) if an
// asset is missing, same convention as every other screen in this port.
export interface DungeonChromeAssets {
  topbar?: ImageData;
  lodka?: ImageData;
  fx?: ImageData;
  dpad?: ImageData;
  arrowStrips?: Partial<Record<ArrowButton, ImageData>>;
  compass?: ImageData;
  desk?: ImageData;
  okno?: ImageData;
  faces?: ReadonlyMap<number, ImageData>;
  death?: ImageData;
  moneyFont?: BitmapFont;
  nameFont?: BitmapFont;
  // POSTAVY.PCX — reused here purely for its baked-in face crops (see
  // portraits.ts), same as the chargen roster box.
  deskPanel?: ImageData;
  automap?: AutomapChrome;
  battle?: BattleChrome;
  runes?: RuneAssets;
  ramecek?: IndexedImage;
  bold?: BitmapFont;
  wintxtr?: IndexedImage;
  setup?: SetupAssets;
  book?: BookAssets;
  globmap?: GlobMapAssets;
  dialog?: DialogAssets;
  shop?: ShopAssets;
  saveload?: ImageData;
  svitek?: ImageData;
  font6?: BitmapFont;
  litt5?: BitmapFont;
  flute?: FluteAssets;
}

export interface FluteAssets {
  bar: IndexedImage;
  mask: HotspotMask;
  tiny: BitmapFont;
}

export interface GlobMapAssets {
  tiny: BitmapFont;
  picture(name: string): IndexedImage | undefined;
}

export interface BookAssets {
  background: IndexedImage;
  font: BitmapFont;
  picture(name: string): IndexedImage | undefined;
}

const BOOK_TEXTS = 'KNIHA.TXT';
const BARVY_SKUPIN = [rgb555(8, 8, 8) | FONT_TSHADOW, rgb555(31, 28, 0) | FONT_TSHADOW, rgb555(0, 23, 6) | FONT_TSHADOW, rgb555(31, 11, 13) | FONT_TSHADOW, rgb555(22, 16, 31) | FONT_TSHADOW, rgb555(28, 13, 31) | FONT_TSHADOW, rgb555(0, 29, 26) | FONT_TSHADOW];

export interface BattleChrome {
  bar: ImageData;
  mask: HotspotMask;
  bold: BitmapFont;
  litt5: BitmapFont;
  labels: string[];
  press?: ImageData;
  hitBadge?: ImageData;
  blood: ImageData[];
  tiny: BitmapFont;
}

export interface AutomapChrome {
  fonts: AutomapFonts;
  tiny: BitmapFont;
  labels: string[];
  backmap?: BackmapTexture;
  buttonPanel?: ImageData;
  buttonPanelDisabled?: ImageData;
  buttonMask?: HotspotMask;
  litt5?: BitmapFont;
}

interface RuneUi {
  mode: 'runes' | 'power' | 'who';
  caster: number;
  battle: boolean;
  data1: number;
  data2: number;
  powers: number[];
  powersInfo: (string | null)[];
  deathPlay: boolean;
  farPlay: boolean;
  shown: boolean;
  filled: number;
}

export interface DungeonViewHandle {
  // Resolves once KONEC is clicked and the view should be torn down.
  result: Promise<void | 'endgame'>;
  dispose(): void;
  snapshot?(screen: string): Promise<void>;
  tick?(): void;
  poll?(): void;
}

// engine1.h: VIEW_SIZE_X/Y, minus the real top status bar (TOPBAR.PCX, 16px)
// and bottom bar (matches the chargen action panel's own 102px height).
const TOPBAR_HEIGHT = 16;
const BOTTOM_BAR_HEIGHT = 102;
const VIEWPORT = { x: 0, y: TOPBAR_HEIGHT + 1, width: VIEW_WIDTH, height: VIEW_HEIGHT };
const CLK_MAIN_VIEW = clkMainView(H_MS_DEFAULT);
const GAME_CLK_MAP = gameClkMap(H_MS_DEFAULT);
const CLK_SOUBOJE = clkSouboje(H_MS_DEFAULT);
const CLK_PRESUN = clkPresun(H_MS_DEFAULT);
const CLK_RUNES = clkRunes(H_MS_DEFAULT);
const CLK_INV_VIEW = clkInvView(H_MS_DEFAULT);
const CLK_MAP_VIEW = clkMapView(H_MS_DEFAULT);
const CLK_GLOB_MAP = clkGlobMap(H_MS_DEFAULT);
const CLK_TELEPORT_VIEW = clkTeleportView(H_MS_DEFAULT);
const CLK_KNIHA = clkKniha();
const CLK_SETUP = clkSetup(H_MS_DEFAULT);
const CLK_LOAD = clkLoad(H_MS_ZARE, H_MS_DEFAULT);
const CLK_SAVE = clkSave(H_MS_ZARE, H_MS_DEFAULT);
const CLK_LOAD_ERROR = clkLoadError(H_MS_ZARE, H_MS_DEFAULT);
const CLK_END_GAME = clkEndGame(H_MS_DEFAULT);
const MAP_DISABLED = mapDisabled();
const CLK_DIALOG = clkDialog(H_MS_DEFAULT);
const CLK_DLG_WHO = clkDlgWho();
const CLK_SHOP = clkShop(H_MS_DEFAULT);
const TOPBAR_CLK = [
  [337, 0, 357, 14],
  [291, 0, 313, 14],
  [87, 0, 142, 14],
  [30, 0, 85, 14],
  [147, 0, 205, 14],
  [207, 0, 265, 14],
  [267, 0, 289, 15],
] as const;
const ARROWS_CLK = [
  [561, 378, 598, 407],
  [530, 387, 560, 418],
  [529, 419, 555, 453],
  [560, 446, 598, 474],
  [599, 387, 628, 418],
  [605, 420, 632, 454],
  [565, 408, 593, 447],
] as const;
const BOTTOM_BAR = { x: 0, y: 480 - BOTTOM_BAR_HEIGHT, width: 640, height: BOTTOM_BAR_HEIGHT };

// Phase B2: real wall geometry (perspective.ts's calcPoints/wallCellBounds,
// ported from engine1.c's calc_points + create_tables' x_table/z_table)
// replacing the earlier DEPTH_SCALE closed-form approximation. Computed
// once at module load — geometry is a pure constant, no map/state
// dependency, same as floor/ceiling's viewportGeometry (Phase B1). Floor/
// ceiling and walls now derive from the identical source table instead of
// two independently-approximated shapes that merely looked close, so they
// meet at the same pixel by construction.
const viewportGeometry = calcPoints();
const perspectiveScaleX = VIEWPORT.width / VIEW_SIZE_X;
const perspectiveScaleY = VIEWPORT.height / VIEW_SIZE_Y;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// `lateral` is VIEW3D_X's signed cell index (0 = straight ahead), not a
// boundary index. Kept as a Rect-returning function (same shape as the old
// DEPTH_SCALE version) so every existing call site — side-wall trapezoid
// corners, the front-wall rect, the door hit-test rect, the floor/ceiling
// fallback split — carries over unchanged, now backed by real geometry.
function rectAtDepthLateral(depth: number, lateral: number): Rect {
  const bounds = wallCellBounds(viewportGeometry, depth, lateral);
  const x = VIEWPORT.x + bounds.xl * perspectiveScaleX;
  const y = VIEWPORT.y + bounds.yTop * perspectiveScaleY;
  return {
    x,
    y,
    width: (bounds.xr - bounds.xl) * perspectiveScaleX,
    height: (bounds.yBottom - bounds.yTop) * perspectiveScaleY,
  };
}

const bitmapCache = new WeakMap<ImageData, HTMLCanvasElement>();
function toDrawable(image: ImageData): HTMLCanvasElement {
  let canvas = bitmapCache.get(image);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const c = canvas.getContext('2d');
    if (!c) throw new Error('2D canvas context unavailable');
    c.putImageData(image, 0, 0);
    bitmapCache.set(image, canvas);
  }
  return canvas;
}

function rectContains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

// Measured directly off the real TOPBAR.PCX (640x16) by scanning for its
// bevel-highlight seam columns — these are exact, not screenshot estimates.
// The icon cells (fire/book/spell/food) right of OBNOV have no wired
// function yet (no spellbook/rest/inventory system exists), so they're
// intentionally left with no hit rect.
const TOPBAR_BUTTONS = {
  konec: { x: 30, y: 0, width: 56, height: 15 },
  nastaveni: { x: 87, y: 0, width: 56, height: 15 },
  uloz: { x: 147, y: 0, width: 59, height: 15 },
  obnov: { x: 207, y: 0, width: 59, height: 15 },
  sleep: { x: 267, y: 0, width: 23, height: 16 },
  book: { x: 291, y: 0, width: 23, height: 15 },
  map: { x: 337, y: 0, width: 21, height: 15 },
  spell: { x: 315, y: 0, width: 21, height: 15 },
} as const;
const AUTOMAP_PANEL = { x: 520, y: 378 };
const AUTOMAP_DISABLED_ORIGIN = { x: 524, y: 392 };
const AUTOMAP_BUTTON_ROWS = [
  { y: 0, height: 18 },
  { y: 18, height: 20 },
  { y: 37, height: 20 },
  { y: 55, height: 21 },
];
const AUTOMAP_DISABLED_BUTTONS = 7;
const AUTOMAP_BUTTON_ON: FontColors = [0, rgb555(31, 27, 4), rgb555(30, 26, 4), rgb555(29, 25, 4), 0, 0, 0];
const AUTOMAP_BUTTON_OFF: FontColors = [0, rgb555(10, 10, 10), rgb555(10, 10, 10), rgb555(10, 10, 10), 0, 0, 0];
const GOLD_TEXT_X = 540;

const DPAD_SIZE = { width: 142, height: 102 };
const ARROWS_ORIGIN = { x: 498, y: 378 };
const ARROW_STRIP_STEP = 110;
const ARROW_ANIM_PHASES = 6;
const CHROME_TICK_MS = 50;
const COMPASS = { x: 476, y: 0, frameHeight: 16, frames: 40, framesPerTurn: 10 };
const MONEY = { right: 460, bottom: 13, color: rgb555(28, 28, 21) };
export type ArrowButton = 'forward' | 'back' | 'strafeLeft' | 'strafeRight' | 'turnLeft' | 'turnRight';
const ARROW_BUTTONS: readonly [ArrowButton, Rect][] = [
  ['forward', { x: 561, y: 378, width: 38, height: 30 }],
  ['turnLeft', { x: 530, y: 387, width: 31, height: 32 }],
  ['strafeLeft', { x: 529, y: 419, width: 27, height: 35 }],
  ['back', { x: 560, y: 446, width: 39, height: 29 }],
  ['turnRight', { x: 599, y: 387, width: 30, height: 32 }],
  ['strafeRight', { x: 605, y: 420, width: 28, height: 35 }],
];
const RELATIVE_STEP_ARROWS: readonly ArrowButton[] = ['forward', 'strafeRight', 'back', 'strafeLeft'];

// game/clk_map.c's pick_item_ click regions — id0 (left) and id1 (right)
// halves of this rect, together spanning the near-sector floor. Absolute
// screen coordinates, taken directly from the real rect list; this canvas
// is the same 640x480 frame the original rects were authored against. The
// far-sector regions (id2/id3, one step ahead) need a gate (SD_THING_IMPS/
// SD_ITPUSH) this port doesn't model yet — see dungeon.ts's pickUpFloorItem
// header comment — so only this near-sector rect is wired.
const PICK_ITEM_REGION = { x: 0, y: 303, width: 639, height: 73 } as const;
const PICK_ITEM_CLK = [
  [1, 320, 303, 639, 376],
  [0, 0, 303, 320, 376],
  [3, 0, 200, 320, 340],
  [2, 320, 200, 639, 340],
] as const;
const POSSX = [0, 1, 1, 0];
const POSSY = [1, 1, 0, 0];

const PARTY_BOX_GAP = 4;
const PARTY_BOX_HEIGHT = BOTTOM_BAR_HEIGHT;
const PARTY_PORTRAIT_HEIGHT = 86;
const PARTY_NAME_STRIP_GAP = 2;
const PARTY_BAR_WIDTH = 5;
const PARTY_BAR_GAP = 2;
const PARTY_PORTRAIT_WIDTH = 58;
const PARTY_BOX_WIDTH = PARTY_PORTRAIT_WIDTH + (PARTY_BAR_WIDTH + PARTY_BAR_GAP) * 3 + 4;
const PARTY_ROW_X = 24;

// TS counterpart of the first static view shown by builder.c's render_scene
// when entering a map — every surface (front wall, receding side walls,
// floor, ceiling) is drawn with its real decoded texture, matching what
// show_cel/show_cel2/fcdraw actually do (scale a texture into a
// perspective-shaped destination), just using Canvas2D's built-in image
// scaling and clip paths instead of the original's hand-rolled DOS
// scanline/zoom-table blitters. See docs/port-graph.md for the remaining
// gaps — floor/ceiling in particular are a single stretched image using the
// nearest cell's texture, not fcdraw's true per-scanline per-cell mapping.
// Save/load (ULOŽ/OBNOV) is a single implicit localStorage slot holding
// just the current sector/direction — there's no save-slot picker UI, and
// no inventory/combat state exists yet to persist beyond position.
// realgame.c's step_zoom() firing an MA_LOADL/MC_PASSFAIL macro (see
// dungeon.ts's pendingTransition): fetch/parse/texture-load the target map
// (and its own .ENC level texts, see enc-file.ts) and hand it back, or null
// if that failed (e.g. the map file 404s) — the view then just stays put,
// same graceful-degradation convention as every other missing-asset case
// in this port.
export type MapLoader = (mapName: string) => Promise<{ map: DungeonMap; textures: DungeonTextureSet; levelTexts: ReadonlyMap<number, string> } | null>;

export function runDungeonView(
  ctx: CanvasRenderingContext2D,
  initial: DungeonState,
  initialTextures: DungeonTextureSet,
  initialParty: readonly Character[],
  chrome: DungeonChromeAssets = {},
  loadMap: MapLoader = () => Promise.resolve(null),
  initialLevelTexts: ReadonlyMap<number, string> = new Map(),
  inventoryAssets: InventoryAssets = {},
  world: DungeonWorld = {},
): DungeonViewHandle {
  const canvas = ctx.canvas;
  let state = initial;
  let textures = initialTextures;
  let levelTexts = initialLevelTexts;
  let party = initialParty;
  const itCountOrgn = world.itemCountOrgn ?? (world.items ?? []).length;
  let curGroup = world.script?.curGroup ?? 1;
  let arrowAnim: { button: ArrowButton; phase: number } | null = null;
  let compassPhase = compassTarget();
  let statusText = '';
  const settings = world.settings ?? defaultSettings();
  let setup: { win: GuiWindow } | null = null;
  let sleeping: { state: SleepState; text: string; wait: number; broken: boolean; done?: () => void } | null = null;
  let bookOpen = false;
  interface MessageState {
    win: GuiWindow;
    done: (id: number) => void;
    outer: MessageState | null;
  }
  let messageBox: MessageState | null = null;
  const gui = new Gui(ctx);
  let inventoryOpen = false;
  let selected = 0;
  let statsMode = false;
  let oldStatsMode = false;
  let info: InfoBox | null = null;
  // game/inv.c's picked_item — the group currently "on the cursor" after a
  // pick_item_ click, waiting to be dropped back on the floor (clicking the
  // same pile again) or deposited into a party member's backpack (clicking
  // their portrait, see put_item_to_inv/depositItems). Signed values
  // (container contents still negative), same as the floor pile itself —
  // only depositItems' abs() flattens them.
  let heldItem: number[] | null = world.script?.picked ? [...world.script.picked] : null;
  let mobWorld: MobWorld | null = null;
  const sound = world.sounds?.system ?? null;
  const soundMapView: SoundMapView = {
    sectorCount: () => state.map.sectors.length,
    stepNext: (sector, dir) => state.map.sectors[sector]?.stepNext[dir] ?? 0,
    sideFlags: (sector, dir) => state.map.sides[sector * 4 + dir]?.flags ?? 0,
    coord: (sector) => {
      const sec = state.map.sectors[sector];
      return { x: sec?.x ?? 0, y: sec?.y ?? 0, layer: sec?.layer ?? 0 };
    },
  };
  let soundView: { map: DungeonMap | null; sector: number; dir: number } = { map: null, sector: -1, dir: -1 };
  if (sound) {
    sound.map = soundMapView;
    sound.view = () => ({ sector: state.sector, dir: state.direction });
  }

  function recalcVolumes(): void {
    if (!sound) return;
    soundView = { map: state.map, sector: state.sector, dir: state.direction };
    sound.recalcVolumes(state.sector, state.direction);
  }

  function syncSoundView(): void {
    if (soundView.map !== state.map || soundView.sector !== state.sector || soundView.dir !== state.direction) recalcVolumes();
  }

  function muteAllTracks(all = false): void {
    sound?.muteAllTracks(all);
  }

  function playAtChannel(name: string, channel: number): void {
    sound?.playSampleAtChannel(name, channel, 100);
  }

  function playAtSector(name: string, listener: number, source: number): void {
    sound?.playSampleAtSector(name, listener, source, 0, false);
  }

  function soundLeaveMap(): void {
    sound?.killAllSounds();
    sound?.purgePlaylist();
  }

  let soundBeforeSleep: boolean | null = null;
  function soundSleepStart(): void {
    if (!sound) return;
    soundBeforeSleep = sound.enableSound(false);
    sound.muteAllTracks(false);
  }

  function soundSleepEnd(): void {
    if (!sound || soundBeforeSleep === null) return;
    sound.enableSound(soundBeforeSleep);
    soundBeforeSleep = null;
  }

  let fluteBar = false;
  const flute = createFlute();
  let fluteNotePlaying = false;

  function bottDrawFletna(): void {
    fluteBar = true;
    statusText = '';
    bottRune = null;
  }

  function armBottTimer(): void {
    const t = findTimer(timers, TM_BOTT_MESSAGE);
    if (t) t.counter = MSG_DELAY;
    else addToTimer(timers, TM_BOTT_MESSAGE, MSG_DELAY, 1, () => bottTimerDraw());
  }

  function bottTimerDraw(): void {
    statusText = '';
    bottRune = null;
    fluteBar = false;
    draw();
  }

  function setStatus(text: string): void {
    if (!text) {
      statusText = '';
      return;
    }
    statusText = text;
    bottRune = null;
    fluteBar = false;
    armBottTimer();
  }

  function fluteHere(): boolean {
    if (specials.flute < 0) return false;
    return party.some((c) => (c.sektor ?? state.sector) === state.sector && qItemSlot(c, specials.flute + 1) !== null);
  }

  function singSongClk(x: number, y: number, kind: 'press' | 'release' | 'move' | 'other'): boolean {
    const assets = chrome.flute;
    if (!fluteBar || !assets || y < BOTT_Y) return false;
    const xr = Math.trunc(x);
    const yr = Math.trunc(y) - BOTT_Y;
    const id = (xr < assets.mask.width ? (assets.mask.indices[yr * assets.mask.width + xr] ?? 0) : 0) - 1;
    const sectorType = state.map.sectors[state.sector]?.sectorType ?? 0;
    const standard = sectorType >= S_FLT_SMER && sectorType < S_FLT_SMER + 4;
    if (id < 0 || id > 12 || kind === 'release') {
      if (fluteNotePlaying) {
        sound?.stopPlayFlute();
        fluteNotePlaying = false;
        if (standard) {
          if (fletnaCanAddTimer(flute)) addFluteTimer('std');
        } else addFluteTimer('glob');
      }
      return id < 12;
    }
    if (kind !== 'press') return true;
    sound?.startPlayFlute(id);
    fluteNotePlaying = true;
    if (standard) fletnaPridejNotu(flute, id);
    else fletnaGlobAddNote(flute, id);
    deleteFromTimer(timers, TM_FLETNA);
    return true;
  }

  function addFluteTimer(kind: 'std' | 'glob'): void {
    const t = { kind, sector: state.sector, dir: state.direction };
    addToTimer(timers, TM_FLETNA, TM_FLETNA_DELAY, 1, () => fluteTimerTick(t));
  }

  function fluteTimerTick(t: { kind: 'std' | 'glob'; sector: number; dir: number }): void {
    if (t.kind === 'std') {
      const v = checkFletna(flute, t.sector, t.dir, state.map.sectors[t.sector]?.sectorType ?? 0);
      if (v !== null) playAtSector(FLUTE_SOUNDS[v]!, t.sector, t.sector);
      return;
    }
    const events = scriptWorld?.globals.events ?? [];
    const ev = checkGlobalFletna(flute, events, (i) => levelTexts.get(i) ?? '');
    if (ev !== null && script) {
      globEvent(script, ev, t.sector, t.dir);
      afterScriptEvent();
    }
  }

  function itemSoundEvent(item: number, sector: number): void {
    if (!item) return;
    const it = world.items?.[item - 1];
    if (!it?.sound) return;
    const name = world.itemSounds?.[it.sound - 1];
    if (name) playAtSector(name, state.sector, sector);
  }

  function soundEnterMap(): void {
    if (!sound) return;
    if (levelTexts.size > 0) sound.createPlaylist(levelTexts.get(0) ?? null);
    sound.initTracks();
    sound.changeMusic(sound.getNextMusicFromPlaylist());
  }

  const mobSoundTable: string[] = [];
  function createMobWorld(): MobWorld | null {
    if (!world.enemyTemplates || world.encounter) return null;
    const map = state.map;
    const templates = map.mobTemplates ? parseLegacyMobTable(map.mobTemplates) : world.enemyTemplates;
    const placements = map.mobPlacements ? parseMobPlacements(map.mobPlacements) : [];
    const created = loadEnemies(map, placements, templates, { sector: state.sector, direction: state.direction, members: party.length });
    if (world.sounds) {
      const first = map.mobSounds !== undefined && map.mobSoundsFirst === true;
      if (map.mobSounds && first) createSoundTable(mobSoundTable, map.mobSounds);
      if (map.mobPlacements && !first) createSoundTable(mobSoundTable, world.sounds.table);
      created.soundTable = [...mobSoundTable];
      if (map.mobSounds && !first) createSoundTable(mobSoundTable, map.mobSounds);
      created.sound = (name, sector, listener) => playAtSector(name, listener ?? state.sector, sector);
    }
    created.startDialog = (dialog, mob) => startDialog(dialog, mob);
    if (world.magic?.extras !== undefined) created.extras = world.magic.extras;
    attachMobHooks(created);
    return created;
  }

  const reloadState = { counter: 0, last: 0 };
  function reloadMobs(): void {
    if (mobWorld) mobReload(mobWorld, reloadState, ((world.magic?.extras ?? 0) & 2) !== 0);
  }

  function attachMobHooks(mw: MobWorld): void {
    const items = worldItems() as ItemDef[];
    mw.mobEvent = (p, event) => callMobEvent({ world: mw, aTouch: (sector, dir) => script && aTouch(script, sector, dir), flagMap: (sid) => flagMapOf(state.map)[sid] ?? 0 }, event, p);
    mw.drops = {
      money: (z) => createItemMoney(items, z),
      randomScaled: (p) => createRandomScaledItem(items, itCountOrgn, p.vlastnosti, mw.rnd),
      push: (sector, pos, list) => {
        if (script) pushItem(script, sector, pos, list);
        else if (list.length) pushFloorItemGroup(state.map, sector, pos, list);
      },
      pop: (sector, pos) => (script ? popItem(script, sector, pos) : undefined),
      destroyed: () => {
        const list = scriptWorld?.globals.destroyed;
        if (!list?.length) return 0;
        return list.pop() ?? 0;
      },
    };
    mw.pozdrz = () => {
      if (battle) pozdrzAkci(battle);
    };
    if (sound) {
      mw.trackSound = (track, name, sector, loop) => sound.playSampleAtSector(name, state.sector, sector, track, loop);
      mw.stopTrack = (track) => sound.stopTrackFree(track);
    }
    mw.recheckButton = (sector) => {
      if (script) recheckButton(script, sector, true);
    };
    mw.clearZasahy = (i, dostal, delay) => addClearZasahy(i, dostal, delay);
    mw.knockPlayer = (h, dir) => {
      if (!script) return;
      const sect = h.sektor;
      const sid = sect * 4 + dir;
      const nsect = state.map.sectors[sect]?.stepNext[dir] ?? 0;
      if (mw.mobMap[nsect]) return;
      const s = script;
      callMacro(s, sid, MC.EXIT);
      afterVideo(() => {
        if ((state.map.sides[sid]?.flags ?? 0) & SD_PLAY_IMPS) {
          callMacro(s, sid, MC.PASSFAIL);
          buildPlayerMap(s);
          return;
        }
        callMacro(s, sid, MC.PASSSUC);
        afterVideo(() => {
          h.sektor = nsect;
          state = { ...state, sector: nsect };
          checkPostavyTeleport(s);
          buildPlayerMap(s);
          recheckButton(s, nsect, true);
          recheckButton(s, sect, true);
          draw();
          bumpAnimCounter();
          startViewTransition('walk', -1);
        });
      });
    };
    mw.spectxtr = (sector) => addSpecTexture(mw, sector, 14, 1, 0, 'telep');
    mw.killPlayersAt = (sector) => withParty((fighters) => {
      for (const h of fighters) if (h.sektor === sector) playerHit(h, h.lives, battle !== null, worldItems());
    });
    mw.corpseItem = (sector, take) => {
      for (let i = 0; i < party.length; i++) {
        const h = party[i]!;
        if ((h.lives ?? 1) || h.sektor !== sector) continue;
        const r = h.rings.findIndex((x) => x);
        const w = r < 0 ? h.wearing.findIndex((x) => x) : -1;
        let v = -1;
        if (r < 0 && w < 0) for (let k = 0; k < h.invSize; k++) if (h.inv[k]) {
          v = k;
          break;
        }
        const item = r >= 0 ? h.rings[r]! : w >= 0 ? h.wearing[w]! : v >= 0 ? h.inv[v]! : 0;
        if (!item) continue;
        if (take) {
          const c: Character = { ...h, rings: [...h.rings], wearing: [...h.wearing], inv: [...h.inv] };
          if (r >= 0) (c.rings as number[])[r] = 0;
          else if (w >= 0) (c.wearing as number[])[w] = 0;
          else (c.inv as number[])[v] = 0;
          party = party.map((m, k) => (k === i ? c : m));
        }
        return item;
      }
      return 0;
    };
  }

  mobWorld = createMobWorld();
  let cursorX = -1000;
  let cursorY = -1000;
  const encounter = world.encounter;
  let ending: 'victory' | 'defeat' | null = null;
  let endGame: { phase: 'dead' | 'load'; wait: number; hover: number } | null = null;
  let saveLoad: SaveLoadScreen | null = null;
  interface AskSaveState {
    win: GuiWindow | null;
    todel: string | null;
    screen: SaveLoadScreen | null;
    outer: AskSaveState | null;
  }
  let askSave: AskSaveState | null = null;
  let loadGameTime = Math.trunc(performance.now() / 1000);

  let resolveResult!: (value?: 'endgame') => void;
  const result = new Promise<void | 'endgame'>((resolve) => {
    resolveResult = resolve;
  });
  let video: Promise<void> | null = null;

  // Phase B1: real per-cell floor/ceiling geometry (perspective.ts's
  // calcPoints/floorCeilBand, ported from engine1.c's calc_points +
  // create_tables) replacing the single stretched-image approximation.
  // Floor/ceiling textures are pre-baked, screen-sized perspective art
  // (640x199 floor, 640x93-ish ceiling — see perspective.ts's header) drawn
  // at *native scale*, always anchored the same way (floor to the
  // viewport's bottom edge, ceiling to its top) — what differs per visible
  // cell is only the clip trapezoid, exactly mirroring how drawSideWall
  // already clips wall textures. geometry is a pure constant (no map/state
  // dependency), computed once and reused for every draw() call.
  //
  // Known gap: computeVisibleGrid only produces a cell where the traversal
  // reaches it through a *transparent* side (dungeon.ts's isTransparent) —
  // a solid wall simply stops the recursion, so no cell (and thus no
  // floor/ceiling draw) exists beyond it. The real engine's minimap grid
  // has no such gate: it always fills the full lateral extent bounded only
  // by view geometry, using whatever sector occupies each slot, letting a
  // nearer solid wall simply paint over the ceiling/floor behind it later.
  // Rebuilding that (a wall-visibility-independent floor/ceiling traversal)
  // is B2-adjacent scope, not attempted here. Instead this draws the old
  // single-stretched-image approximation as a base layer first (using the
  // nearest center-column cell's own texture, full viewport width — this
  // is exactly what this function did before B1), then layers the new
  // accurate per-cell trapezoids on top wherever a real cell exists — so a
  // room wider than the transparent-reachable grid never regresses to a
  // black gap, it just falls back to the old (still correct-looking,
  // if less precise at sector boundaries) approximation at the fringes.
  function drawFloorCeilBase(nearestCell: ViewCell, centerColumnDepth: number): void {
    const horizon = rectAtDepthLateral(centerColumnDepth, 0);

    const ceilImage = textures.ceil.get(nearestCell.ceilTexture);
    const ceilHeight = horizon.y - VIEWPORT.y;
    if (ceilImage) {
      ctx.drawImage(toDrawable(ceilImage), VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, ceilHeight);
    } else {
      ctx.fillStyle = '#223';
      ctx.fillRect(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, ceilHeight);
    }

    const floorImage = textures.floor.get(nearestCell.floorTexture);
    const floorY = horizon.y + horizon.height;
    const floorHeight = VIEWPORT.y + VIEWPORT.height - floorY;
    if (floorImage) {
      ctx.drawImage(toDrawable(floorImage), VIEWPORT.x, floorY, VIEWPORT.width, floorHeight);
    } else {
      ctx.fillStyle = '#332';
      ctx.fillRect(VIEWPORT.x, floorY, VIEWPORT.width, floorHeight);
    }
  }

  function drawFloorCeilCell(cell: ViewCell, edge: Edge): void {
    // builder.c's draw_floor/draw_ceil macros only call draw_floor_ceil at
    // all `if (s->floor)`/`if (s->ceil)` — texture id 0 means "genuinely no
    // floor/ceiling here" (e.g. an outdoor sector seen through a window),
    // not "texture failed to load", so it must draw nothing at all rather
    // than a fallback fill (a flat-fill here would paint over the whole
    // cell's trapezoid, including wherever a wall/window texture drawn
    // afterward doesn't happen to cover).
    const textureId = edge === 0 ? cell.floorTexture : cell.ceilTexture;
    if (textureId === 0) return;
    const image = (edge === 0 ? textures.floor : textures.ceil).get(textureId);
    const band = floorCeilBand(viewportGeometry, cell.depth, cell.lateral, edge);
    const rowNear = VIEWPORT.y + band.rowNear * perspectiveScaleY;
    const rowFar = VIEWPORT.y + band.rowFar * perspectiveScaleY;
    if (Math.abs(rowNear - rowFar) < 0.5) return;
    const xlNear = VIEWPORT.x + band.xlNear * perspectiveScaleX;
    const xrNear = VIEWPORT.x + band.xrNear * perspectiveScaleX;
    const xlFar = VIEWPORT.x + band.xlFar * perspectiveScaleX;
    const xrFar = VIEWPORT.x + band.xrFar * perspectiveScaleX;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xlNear, rowNear);
    ctx.lineTo(xrNear, rowNear);
    ctx.lineTo(xrFar, rowFar);
    ctx.lineTo(xlFar, rowFar);
    ctx.closePath();
    ctx.clip();

    if (image) {
      const height = image.height * perspectiveScaleY;
      const y = edge === 0 ? VIEWPORT.y + VIEWPORT.height - height : VIEWPORT.y;
      ctx.drawImage(toDrawable(image), VIEWPORT.x, y, VIEWPORT.width, height);
    } else {
      ctx.fillStyle = edge === 0 ? '#332' : '#223';
      ctx.fillRect(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height);
    }
    ctx.restore();
  }

  // Every wall/door/arch texture bank (MAIN_NUM/LEFT_NUM/RIGHT_NUM/OBL_NUM/
  // OBL2_NUM) is loaded via A_FADE_PAL in the real engine (game/skeldal.c's
  // pcx_fade_decomp), which bakes 5 depth-indexed palette variants into
  // every texture at load time — a per-map ambient/fog color the wall
  // fades toward as depth increases (real, per-map-authored art direction,
  // e.g. LESPRED.MAP's pale forest-cyan-green vs. dungeon maps' black —
  // see DungeonMap.fadeColor), or, for MC_SHADING-flagged sectors (a real,
  // per-sector override — up to 29% of sectors in some shipped maps),
  // straight fade-to-black instead. Floor/ceiling are excluded — they use
  // a wholly different, palette-shadow-unrelated mechanism.
  //
  // Ratios below are derived directly from palette_shadow's blend formula
  // (libs/pcx.c) at SHADE_STEPS=5, which is exactly VIEW3D_Z (5 depth
  // levels, one bucket per level, no interpolation): fraction of original
  // color retained at depth d is (14-3d)/14 for the fade-to-map-color half,
  // (5-d)/5 for the fade-to-black half — so alpha (fraction of the *target*
  // color mixed in) is 3d/14 or d/5 respectively.
  function applyDepthShade(cell: ViewCell, x: number, y: number, width: number, height: number): void {
    const shaded = state.map.sectors[cell.sector]?.shaded ?? false;
    const alpha = shaded ? cell.depth / 5 : (3 * cell.depth) / 14;
    if (alpha <= 0) return;
    const { r, g, b } = state.map.fadeColor;
    ctx.fillStyle = shaded ? '#000000' : `rgb(${r}, ${g}, ${b})`;
    ctx.globalAlpha = alpha;
    ctx.fillRect(x, y, width, height);
    ctx.globalAlpha = 1;
  }

  const shadeCache = new WeakMap<ImageData, Map<string, HTMLCanvasElement>>();
  function shadedDrawable(cell: ViewCell, image: ImageData): HTMLCanvasElement {
    const shaded = state.map.sectors[cell.sector]?.shaded ?? false;
    const alpha = shaded ? cell.depth / 5 : (3 * cell.depth) / 14;
    if (alpha <= 0) return toDrawable(image);
    const { r, g, b } = state.map.fadeColor;
    const color = shaded ? '#000000' : `rgb(${r}, ${g}, ${b})`;
    const key = `${color}/${alpha}`;
    let variants = shadeCache.get(image);
    if (!variants) {
      variants = new Map();
      shadeCache.set(image, variants);
    }
    let canvas = variants.get(key);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const c = canvas.getContext('2d');
      if (!c) throw new Error('2D canvas context unavailable');
      c.drawImage(toDrawable(image), 0, 0);
      c.globalCompositeOperation = 'source-atop';
      c.globalAlpha = alpha;
      c.fillStyle = color;
      c.fillRect(0, 0, image.width, image.height);
      variants.set(key, canvas);
    }
    return canvas;
  }

  function drawSideWall(cell: ViewCell, near: Rect, far: Rect, side: 'left' | 'right', image: ImageData | undefined): void {
    ctx.save();
    ctx.beginPath();
    if (side === 'left') {
      ctx.moveTo(near.x, near.y);
      ctx.lineTo(far.x, far.y);
      ctx.lineTo(far.x, far.y + far.height);
      ctx.lineTo(near.x, near.y + near.height);
    } else {
      ctx.moveTo(near.x + near.width, near.y);
      ctx.lineTo(far.x + far.width, far.y);
      ctx.lineTo(far.x + far.width, far.y + far.height);
      ctx.lineTo(near.x + near.width, near.y + near.height);
    }
    ctx.closePath();
    ctx.clip();

    if (image) {
      const boundX = side === 'left' ? near.x : far.x + far.width;
      const boundWidth = side === 'left' ? far.x - near.x : near.x + near.width - (far.x + far.width);
      ctx.drawImage(toDrawable(image), boundX, near.y, boundWidth, near.height);
    } else {
      ctx.fillStyle = '#443';
      ctx.fillRect(near.x, near.y, near.width, near.height);
    }
    applyDepthShade(cell, near.x, near.y, near.width, near.height);
    ctx.restore();
  }

  // draw_basic_sector only draws a cell's LEFT wall `if (celx<=0)` and its
  // RIGHT wall `if (celx>=0)` — a cell strictly right of center never draws
  // the wall facing back toward the center column (and vice versa), since
  // that face isn't meant to be visible from this viewing angle.
  function drawSideWalls(cell: ViewCell): void {
    const near = rectAtDepthLateral(cell.depth, cell.lateral);
    const far = rectAtDepthLateral(cell.depth + 1, cell.lateral);
    if (cell.lateral <= 0 && cell.leftWallTexture !== null) {
      drawSideWall(cell, near, far, 'left', textures.left.get(cell.leftWallTexture));
    }
    if (cell.lateral >= 0 && cell.rightWallTexture !== null) {
      drawSideWall(cell, near, far, 'right', textures.right.get(cell.rightWallTexture));
    }
  }

  // Drawn for every cell that has one, not just the last of a chain — a
  // side can render a wall image while still being SD_TRANSPARENT (e.g.
  // this map's start sector: a decorative bracket sprite that's 61%
  // colorkey-punched), in which case farther geometry was already painted
  // behind it by the time this runs and shows through the gaps.
  function drawFrontWall(cell: ViewCell): void {
    const rect = rectAtDepthLateral(cell.depth + 1, cell.lateral);
    let missing = false;
    const paint = (image: ImageData, r: WallRect): void => {
      ctx.drawImage(shadedDrawable(cell, image), r.x, r.y, r.width, r.height);
    };
    // draw_basic_sector draws the arch overlay(s) *before* the main/sec
    // wall texture — a decorative frame painted behind whatever art
    // (door, window, plain wall) sits in front of it, at the exact same
    // cell rect (xofs=0, yofs=0, no SD_POSITION shift — the C source never
    // applies plac to these two calls).
    if (cell.frontArchLeftTexture !== null) {
      const image = textures.archLeft.get(cell.frontArchLeftTexture);
      if (image) paint(image, primaryWallRect(rect, image.width, image.height, 0));
    }
    if (cell.frontArchRightTexture !== null) {
      const image = textures.archRight.get(cell.frontArchRightTexture);
      if (image) paint(image, primaryWallRect(rect, image.width, image.height, 0, true));
    }
    if (cell.frontWallTexture !== null) {
      const image = textures.main.get(cell.frontWallTexture);
      if (image) {
        paint(image, primaryWallRect(rect, image.width, image.height, cell.frontPlac));
      } else {
        ctx.fillStyle = '#553';
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
        missing = true;
      }
    }
    // Secondary slot (sec/secAnim) is a fully independent texture from prim
    // — verified against this map's sector 14/15 door, which has no prim
    // texture at all (prim=0) and shows entirely through sec.
    if (cell.frontSecTexture !== null) {
      const image = textures.main.get(cell.frontSecTexture);
      if (image) paint(image, secondaryWallRect(rect, image.width, image.height, cell.frontSecOffset.x, cell.frontSecOffset.y));
    }
    if (missing) applyDepthShade(cell, rect.x, rect.y, rect.width, rect.height);
  }

  // engine1.c: `static int items_indextab[][2]={{0,0},{-1,3},{1,7},{-1,7},
  // {1,10},{-1,10},{0,10},{-2,15}};` — a small per-slot pixel jitter so
  // items sharing a floor corner (jitterIndex 0..7, wrapping via `&7`)
  // don't draw exactly on top of each other.
  const ITEMS_INDEX_TAB: readonly (readonly [number, number])[] = [
    [0, 0], [-1, 3], [1, 7], [-1, 7], [1, 10], [-1, 10], [0, 10], [-2, 15],
  ];

  // engine1.c's draw_item(): anchors a floor item's sprite at a sub-cell
  // point (via mapPos) and draws it upward from there, scaled by mapPos's
  // `scale`/320 — the same ratio enemy_draw's xtable/ytable prep uses for
  // both dimensions uniformly (verified in game/engine2.c). Manual clipl/
  // clipr clipping in the source exists only because the DOS blitter had no
  // native clipping — Canvas2D's drawImage already clips off-canvas draws,
  // so it isn't replicated here (same "port the visible result" convention
  // as the rest of this renderer).
  function drawFloorItem(cell: ViewCell, item: FloorItem): void {
    const image = textures.item.get(item.itemNumber);
    if (!image) return;
    const [randx, randy] = ITEMS_INDEX_TAB[7 - (item.jitterIndex & 7)]!;
    const pos = mapPos(viewportGeometry, cell.lateral, cell.depth, 42 * item.posx + 42 + randx, 72 * item.posy + randy, 0);
    const rawWidth = (image.width * pos.scale) / 320;
    const rawHeight = (image.height * pos.scale) / 320;
    const rawX = pos.x - rawWidth / 2;

    const x = VIEWPORT.x + rawX * perspectiveScaleX;
    const yBottom = VIEWPORT.y + pos.y * perspectiveScaleY;
    const width = rawWidth * perspectiveScaleX;
    const height = rawHeight * perspectiveScaleY;

    ctx.drawImage(toDrawable(image), x, yBottom - height, width, height);
    applyDepthShade(cell, x, yBottom - height, width, height);
  }

  function drawFloorItems(cell: ViewCell): void {
    for (const item of cell.floorItems) drawFloorItem(cell, item);
  }

  function drawMob(cell: ViewCell, mob: Mob): void {
    const image = textures.mob?.get(mob.cisloVzoru);
    if (!image) return;
    const pos = mapPos(viewportGeometry, cell.lateral, cell.depth, 64, 40, 0);
    const width = ((image.width * pos.scale) / 320) * perspectiveScaleX;
    const height = ((image.height * pos.scale) / 320) * perspectiveScaleY;
    const x = VIEWPORT.x + pos.x * perspectiveScaleX - width / 2;
    const y = VIEWPORT.y + pos.y * perspectiveScaleY - height;
    ctx.drawImage(toDrawable(image), x, y, width, height);
    applyDepthShade(cell, x, y, width, height);
  }

  function drawMobs(cell: ViewCell): void {
    if (!encounter || cell.depth === 0) return;
    for (const mob of mobsInSector(encounter, cell.sector)) drawMob(cell, mob);
  }

  let fxData: { x: number; y: number; phase: number }[] = [];

  function playFxAt(where: number): void {
    fxData = [{ x: [313, 290, 362, 336, 165][where] ?? 0, y: 1, phase: 0 }, ...fxData];
  }

  function drawFx(): void {
    const c = chrome.fx;
    if (!c) return;
    for (const fx of fxData) ctx.drawImage(imageDataToCanvas(c), 0, fx.phase * 16, c.width, 16, fx.x, fx.y, c.width, 16);
  }

  function stepFx(): boolean {
    if (!fxData.length) return false;
    for (let i = 0; i < fxData.length; i++) {
      if (++fxData[i]!.phase > 14) {
        fxData = fxData.slice(0, i);
        break;
      }
    }
    return true;
  }

  function drawTopBar(): void {
    if (chrome.topbar) ctx.putImageData(chrome.topbar, 0, 0);
    else {
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, canvas.width, TOPBAR_HEIGHT);
    }
    if (chrome.compass) {
      ctx.drawImage(imageDataToCanvas(chrome.compass), 0, compassPhase * COMPASS.frameHeight, chrome.compass.width, COMPASS.frameHeight, COMPASS.x, COMPASS.y, chrome.compass.width, COMPASS.frameHeight);
    }
    const gold = String(world.script ? world.script.globals.money : (encounter?.gold ?? 0));
    if (chrome.moneyFont) {
      drawAlignedText(ctx, chrome.moneyFont, gold, MONEY.right, MONEY.bottom, 2, 2, fontColors(MONEY.color));
    } else {
      ctx.font = '11px monospace';
      ctx.fillStyle = '#d9c88a';
      ctx.textBaseline = 'top';
      ctx.fillText(gold, GOLD_TEXT_X, 2);
    }
  }

  function compassTarget(): number {
    return ((3 - state.direction) * COMPASS.framesPerTurn + COMPASS.frames) % COMPASS.frames;
  }

  function stepCompass(): boolean {
    let delta = compassPhase - compassTarget();
    if (delta < -COMPASS.frames / 2) delta += COMPASS.frames;
    if (delta >= COMPASS.frames / 2) delta -= COMPASS.frames;
    const speed = Math.sign(delta);
    if (speed === 0) return false;
    compassPhase = (compassPhase - speed + COMPASS.frames) % COMPASS.frames;
    return true;
  }

  function stepArrows(): boolean {
    if (!arrowAnim) return false;
    arrowAnim.phase--;
    if (arrowAnim.phase <= 0) arrowAnim = null;
    return true;
  }

  function startArrowAnim(button: ArrowButton): void {
    arrowAnim = { button, phase: ARROW_ANIM_PHASES };
  }

  function drawArrows(): void {
    const strip = arrowAnim ? chrome.arrowStrips?.[arrowAnim.button] : undefined;
    if (arrowAnim && strip) {
      const frame = arrowAnim.phase > 4 ? 8 - arrowAnim.phase : arrowAnim.phase;
      const top = (frame - 2) * ARROW_STRIP_STEP;
      if (top >= 0) {
        ctx.drawImage(imageDataToCanvas(strip), 0, top, DPAD_SIZE.width, DPAD_SIZE.height, ARROWS_ORIGIN.x, ARROWS_ORIGIN.y, DPAD_SIZE.width, DPAD_SIZE.height);
        return;
      }
    }
    if (chrome.dpad && (arrowAnim || !chrome.desk)) ctx.drawImage(toDrawable(chrome.dpad), ARROWS_ORIGIN.x, ARROWS_ORIGIN.y);
    else if (!chrome.desk) {
      ctx.strokeStyle = '#555';
      ctx.strokeRect(ARROWS_ORIGIN.x + 0.5, ARROWS_ORIGIN.y + 0.5, DPAD_SIZE.width, DPAD_SIZE.height);
    }
  }

  function partyBarMembers(): PartyBarMember[] {
    const order = encounter ? party.map((_, i) => i) : groupSort();
    return order.map((i) => {
      const member = party[i]!;
      if (!encounter) {
        const vls = computeVlastnosti(member, world.items ?? [], i);
        const maxHp = vls[4]!;
        const lives = member.lives ?? maxHp;
        const ratio = (value: number, max: number) => (max > 0 ? Math.max(0, value) / max : 0);
        const g = member.groupnum ?? 1;
        const sektor = member.sektor ?? state.sector;
        return {
          name: member.name,
          portraitIndex: member.portraitIndex,
          group: g,
          dead: !lives && !mobWorld?.combat?.fighters[i]?.dying,
          faceFrame: faceFrameForLives(lives, maxHp),
          fill: { lives: ratio(lives, maxHp), stamina: ratio(member.kondice ?? vls[5]!, vls[5]!), mana: ratio(member.mana ?? vls[6]!, vls[6]!) },
          empty: { lives: barEmpty(lives, maxHp), stamina: barEmpty(member.kondice ?? vls[5]!, vls[5]!), mana: barEmpty(member.mana ?? vls[6]!, vls[6]!, true) },
          index: i,
          nameColor: g === curGroup && !battle ? 0x7fff : (BARVY_SKUPIN[g] ?? 0),
          groupLabel: sektor < 0 ? '-' : String(g),
          dim: sektor !== state.sector,
          icons: [member.bonusPoints ? 0 : -1, member.spell ? 1 : -1, member.voda === 0 ? 2 : -1, member.jidlo === 0 ? 3 : -1].filter((n) => n >= 0),
        };
      }
      const maxHp = encounter.maxHp[i] ?? member.stats.maxHp;
      const hp = encounter.hp[i] ?? maxHp;
      return {
        name: member.name,
        portraitIndex: member.portraitIndex,
        group: 1,
        dead: hp <= 0,
        faceFrame: faceFrameForLives(hp, maxHp),
        fill: { lives: maxHp > 0 ? Math.max(0, hp) / maxHp : 0, stamina: 1, mana: member.stats.maxMana > 0 ? 1 : 0 },
      };
    });
  }

  function partySlotAt(x: number, y: number): number | null {
    if (chrome.desk && chrome.okno) {
      const order = encounter ? party.map((_, i) => i) : groupSort();
      for (let i = 0; i < party.length; i++) if (rectContains(partySlotRect(chrome.okno, i), x, y)) return order[i] ?? null;
      return null;
    }
    const positions = partyBoxPositions();
    for (let i = 0; i < party.length; i++) {
      if (rectContains({ x: positions[i]!, y: BOTTOM_BAR.y, width: PARTY_BOX_WIDTH, height: PARTY_BOX_HEIGHT }, x, y)) return i;
    }
    return null;
  }

  function drawPartyBox(member: Character, index: number, x: number): void {
    const y = BOTTOM_BAR.y;
    ctx.strokeStyle = '#555';
    ctx.strokeRect(x + 0.5, y + 0.5, PARTY_PORTRAIT_WIDTH, PARTY_PORTRAIT_HEIGHT);
    const face = faceThumbnail(chrome.deskPanel, member.portraitIndex);
    if (face) ctx.drawImage(face, x, y, PARTY_PORTRAIT_WIDTH, PARTY_PORTRAIT_HEIGHT);
    else {
      ctx.fillStyle = '#000';
      ctx.fillRect(x, y, PARTY_PORTRAIT_WIDTH, PARTY_PORTRAIT_HEIGHT);
    }

    ctx.fillStyle = '#eee';
    ctx.font = '11px monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(String(member.level), x + 3, y + PARTY_PORTRAIT_HEIGHT - 13);

    const hp = encounter?.hp[index];
    const maxHp = encounter?.maxHp[index];
    const hpRatio = hp !== undefined && maxHp ? hp / maxHp : 1;
    if (hpRatio <= 0) {
      ctx.fillStyle = 'rgba(40, 40, 40, 0.75)';
      ctx.fillRect(x, y, PARTY_PORTRAIT_WIDTH, PARTY_PORTRAIT_HEIGHT);
    } else if ((encounter?.memberCooldown[index] ?? 0) > 0) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(x, y, PARTY_PORTRAIT_WIDTH, PARTY_PORTRAIT_HEIGHT);
    }

    let barX = x + PARTY_PORTRAIT_WIDTH + PARTY_BAR_GAP;
    ['#c96a2e', '#5aa552', '#3f7fc9'].forEach((color, bar) => {
      const ratio = bar === 0 ? Math.max(0, hpRatio) : 1;
      const height = PARTY_PORTRAIT_HEIGHT * ratio;
      ctx.fillStyle = '#222';
      ctx.fillRect(barX, y, PARTY_BAR_WIDTH, PARTY_PORTRAIT_HEIGHT);
      ctx.fillStyle = color;
      ctx.fillRect(barX, y + PARTY_PORTRAIT_HEIGHT - height, PARTY_BAR_WIDTH, height);
      barX += PARTY_BAR_WIDTH + PARTY_BAR_GAP;
    });

    const stripY = y + PARTY_PORTRAIT_HEIGHT + PARTY_NAME_STRIP_GAP;
    const stripHeight = PARTY_BOX_HEIGHT - PARTY_PORTRAIT_HEIGHT - PARTY_NAME_STRIP_GAP;
    ctx.fillStyle = '#322d26';
    ctx.fillRect(x, stripY, PARTY_BOX_WIDTH, stripHeight);
    ctx.strokeStyle = '#555';
    ctx.strokeRect(x + 0.5, stripY + 0.5, PARTY_BOX_WIDTH, stripHeight);
    ctx.fillStyle = '#ccc';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(member.name.slice(0, 12), x + PARTY_BOX_WIDTH / 2, stripY + 2);
    ctx.textAlign = 'left';
  }

  // Shared between drawBottomBar and onMouseDown's portrait-deposit hit-test
  // so the clickable rects always match what's actually drawn.
  function partyBoxPositions(): number[] {
    const dpadOrig = ARROWS_ORIGIN;
    // Party boxes shrink to fit if they'd otherwise run into the D-pad —
    // no evidence for how the real game lays out a full 6-member party here,
    // so this is a reasonable fit-to-space choice, not a measured fact.
    const availableWidth = dpadOrig.x - PARTY_ROW_X - 12;
    const naturalWidth = party.length * PARTY_BOX_WIDTH + Math.max(0, party.length - 1) * PARTY_BOX_GAP;
    const shrink = naturalWidth > availableWidth && party.length > 0 ? availableWidth / naturalWidth : 1;
    const positions: number[] = [];
    let x = PARTY_ROW_X;
    for (let i = 0; i < party.length; i++) {
      positions.push(x);
      x += (PARTY_BOX_WIDTH + PARTY_BOX_GAP) * shrink;
    }
    return positions;
  }

  function drawFluteBar(assets: FluteAssets): void {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, BOTT_Y, canvas.width, canvas.height - BOTT_Y);
    putIndexed(ctx, assets.bar, 0, BOTT_Y);
    const colors = fontColors(rgb555(31, 31, 0));
    drawAlignedText(ctx, assets.tiny, texty(174), 103, BOTT_Y + 52, 1, 1, colors);
    for (let i = 0, x = 156; i < 12; i++, x += 22) drawAlignedText(ctx, assets.tiny, texty(180 + i), x, BOTT_Y + 32, 1, 1, colors);
  }

  let bottRune: { rune: number; item: number } | null = null;

  function drawBottRune(r: { rune: number; item: number }): void {
    const background = battle && chrome.battle ? chrome.battle.bar : chrome.desk;
    if (background) ctx.putImageData(background, 0, BOTT_Y);
    if (!chrome.ramecek || !chrome.bold) return;
    createFrame(ctx, chrome.ramecek, 70, BOTT_Y + 20, 400, 50, true);
    const colors = fontColors(BG_BLEND);
    drawBitmapText(ctx, chrome.bold, world.items?.[r.item]?.jmeno ?? '', 120, BOTT_Y + 30, colors);
    const spell = ((Math.trunc(r.rune / 10) * 7 + (r.rune % 10)) * 3);
    const z = magicData?.spells[spell];
    drawBitmapText(ctx, chrome.bold, `${texty(11)} ${z?.um ?? 0}, ${texty(16)} ${z?.mge ?? 0}`, 120, BOTT_Y + 60, colors);
    const bar = chrome.runes?.bars[Math.trunc(r.rune / 10)];
    const rn = bar && chrome.runes ? extractByMask(bar, chrome.runes.mask, (r.rune % 10) + 6) : null;
    if (rn) ctx.drawImage(imageDataToCanvas(rn), 80, BOTT_Y + 35);
  }

  function drawBottomBar(): void {
    if (!statusText && bottRune) {
      drawBottRune(bottRune);
      drawArrows();
      return;
    }
    if (statusText && chrome.ramecek && chrome.bold) {
      const background = battle && chrome.battle ? chrome.battle.bar : chrome.desk;
      drawBottText(ctx, { ...(background ? { background } : {}), ramecek: chrome.ramecek, font: chrome.bold }, statusText);
      drawArrows();
      return;
    }
    if (battle && chrome.battle && chrome.okno) {
      drawBattleBar(battle, chrome.battle, chrome.okno);
      return;
    }
    if (fluteBar && chrome.flute) {
      drawFluteBar(chrome.flute);
      drawArrows();
      return;
    }
    if (chrome.desk && chrome.okno) {
      drawPartyBar(ctx, { desk: chrome.desk, okno: chrome.okno, faces: chrome.faces, nameFont: chrome.nameFont, death: chrome.death, postup: chrome.runes?.postup }, partyBarMembers());
    } else {
      ctx.fillStyle = '#111';
      ctx.fillRect(BOTTOM_BAR.x, BOTTOM_BAR.y, BOTTOM_BAR.width, BOTTOM_BAR.height);
      const positions = partyBoxPositions();
      party.forEach((member, i) => drawPartyBox(member, i, positions[i]!));
    }
    drawArrows();

    if (statusText) {
      ctx.fillStyle = '#ff8080';
      ctx.font = '11px monospace';
      ctx.textBaseline = 'top';
      ctx.fillText(statusText, PARTY_ROW_X, BOTTOM_BAR.y - 14);
    }
  }

  let visibleFlies: Fly[] = [];
  function flyContext(): FlyContext | null {
    if (!mobWorld) return null;
    const mw = mobWorld;
    return { world: mw, items: world.items ?? [], fighters: () => mw.combat?.fighters ?? [], itemSound: itemSoundEvent };
  }

  function tickFlies(): void {
    const ctx = flyContext();
    if (!ctx) return;
    if (!battle) calcFly(ctx);
    visibleFlies = buildFlyMap(ctx);
    calcSpecTextures(ctx.world);
    if (ctx.world.blood && ctx.world.blood.phase <= 7) ctx.world.blood.phase++;
  }

  let battle: Battle | null = null;
  const magicState = createMagicState();
  let magicFighters: Fighter[] = [];
  let activeFighters: Fighter[] | null = null;
  let spellAnim: { player: MgifPlayer; last: boolean; name: string; mirror: boolean; weapon: boolean } | null = null;
  let teleEffect: { sector: number; direction: number; counter: number; started: boolean; moved: boolean; blank: boolean } | null = null;
  let virSpin: { smer: 1 | -1; left: number } | null = null;
  let liana: { picture: ImageData; frame: ImageData; start: number; phase: number; redraw: boolean } | null = null;
  let pendingAnim: string | null = null;
  let magicBusy = false;
  let spellIconPhase = 0;
  let spellIconMask = 0;
  let chveniCount = 0;
  let chveniPos = 0;
  let selZivel = 0;
  let spellCast = false;
  let runeUi: RuneUi | null = null;
  let runeName: string | null = null;
  let runeInfo: string | null = null;
  let teleportPick: { marked: Uint8Array; view: AutomapView; keyExit: boolean; done: (sector: number) => void } | null = null;
  let teleportMapOpen = false;
  let battlePress: { d: number } | null = null;
  const BATTLE_YELLOW = fontColors(rgb555(31, 31, 0));
  const PRG_COLORS = fontColors(rgb555(0, 31, 31));
  const MOVE_COLORS = fontColors(rgb555(31, 31, 16));
  const BATTLE_PANEL = { x: 528, y: 378, width: 103, height: 102 };

  function cislovka(n: number): number {
    if (n === 1) return 0;
    if (n > 1 && n < 5) return 1;
    return 2;
  }

  function drawBattleBar(b: Battle, assets: BattleChrome, okno: ImageData): void {
    const moving = b.phase === 'moving';
    const members = partyBarMembers();
    const shown = moving ? members.map((m) => (m.index === b.movingPlayer ? m : null)) : members;
    const visible = shown.filter((m): m is PartyBarMember => m !== null);
    drawPartyBar(ctx, { desk: assets.bar, okno, faces: chrome.faces, nameFont: chrome.nameFont, death: chrome.death, postup: chrome.runes?.postup }, visible);
    const fighters = mobWorld?.combat?.fighters ?? [];
    let slot = 0;
    shown.forEach((member) => {
      if (!member) return;
      const i = member.index ?? 0;
      const x = 54 + okno.width * slot++;
      const f = fighters[i];
      if (!f) return;
      if (!moving && onMap(f)) {
        drawAlignedText(ctx, assets.bold, (assets.labels[40] || '%d').replace('%d', String(f.actions)), x + 56, BOTTOM_BAR.y + 86, 2, 2, BATTLE_YELLOW);
        const dir = (((state.direction - f.direction) << 24) >> 24);
        let c = 0;
        if (Math.abs(dir) === 2) c = 2;
        else if (dir === -1 || dir === 3) c = 1;
        else if (dir === -3 || dir === 1) c = 3;
        const symbols = chrome.automap?.fonts.symbols;
        if (dir && symbols) drawAlignedText(ctx, symbols, String.fromCharCode(c + 4), x + 10, BOTTOM_BAR.y + 86, 0, 2, fontColors(BARVY_SKUPIN[f.groupnum] ?? 0));
      }
      if (i === b.selectPlayer && !moving) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 3 + 0.5, BOTTOM_BAR.y + 12 + 0.5, 54, 75);
      }
      if (f.dostal) {
        if (assets.hitBadge) ctx.drawImage(imageDataToCanvas(assets.hitBadge), x + 8, BOTTOM_BAR.y + 20);
        drawAlignedText(ctx, assets.bold, String(f.dostal), x + 30, BOTTOM_BAR.y + 38, 1, 1, BATTLE_YELLOW);
      }
    });
    if (moving) {
      const mover = fighters[b.movingPlayer];
      const actions = mover?.actions ?? 0;
      drawBitmapText(ctx, assets.bold, assets.labels[mover && mover.program[mover.cursor]?.action === AC.RUN ? 44 : 42] ?? '', 150, BOTTOM_BAR.y + 20, MOVE_COLORS);
      drawBitmapText(ctx, assets.bold, (assets.labels[60 + cislovka(actions)] ?? '').replace('%d', String(actions)), 150, BOTTOM_BAR.y + 35, MOVE_COLORS);
      drawBitmapText(ctx, assets.bold, assets.labels[63] ?? '', 150, BOTTOM_BAR.y + 50, MOVE_COLORS);
      return;
    }
    drawProgram(b, assets, okno);
    const blood = mobWorld?.blood;
    if (blood && blood.phase <= 7 && b.phase !== 'programming') {
      const image = assets.blood[blood.block - 1];
      if (image) ctx.drawImage(imageDataToCanvas(image), 0, 105 * blood.phase, 120, 102, 520, BOTTOM_BAR.y, 120, 102);
      drawAlignedText(ctx, assets.tiny, String(blood.amount), 580, BOTTOM_BAR.y + 51, 1, 1, fontColors(rgb555(31, 31, 31)));
    }
    if (battlePress && assets.press) {
      ctx.drawImage(imageDataToCanvas(assets.press), 0, (battlePress.d - 1) * 105, 120, 102, 520, BOTTOM_BAR.y, 120, 102);
    }
  }

  function drawProgram(b: Battle, assets: BattleChrome, okno: ImageData): void {
    const fighters = mobWorld?.combat?.fighters ?? [];
    if (b.groupFlee) {
      transBar(ctx, 0, 377 - 15, 640, 15, 0);
      let x = 54 + (74 >> 1);
      for (const f of fighters) {
        if (f.groupnum !== curGroup) continue;
        drawAlignedText(ctx, assets.litt5, assets.labels[AC.RUN + 40] ?? '', x, 386 - 10, 1, 2, PRG_COLORS);
        x += 74;
      }
      drawProgramHelp(b, assets);
      return;
    }
    let maxy = 0;
    for (const f of fighters) maxy = Math.max(maxy, f.programovano * 10);
    if (b.pgmHelp || runeName !== null) maxy = Math.max(maxy, 10 * (runeName !== null && runeInfo ? 2 : 1));
    if (maxy) {
      maxy += 5;
      transBar(ctx, 0, 377 - maxy, 640, maxy, 0);
    }
    let x = 54 + Math.trunc(okno.width / 2);
    for (const i of groupSortOf(b)) {
      const f = fighters[i];
      if (!f) continue;
      let y = 386 - 10 * f.programovano;
      for (let j = 0; j < f.programovano; j++) {
        const action = f.program[f.cursor + j]?.action ?? 0;
        drawAlignedText(ctx, assets.litt5, assets.labels[action + 40] ?? '', x, y, 1, 2, PRG_COLORS);
        y += 10;
      }
      x += okno.width;
    }
    drawProgramHelp(b, assets);
  }

  function drawProgramHelp(b: Battle, assets: BattleChrome): void {
    if (b.pgmHelp || runeName !== null) {
      drawAlignedText(ctx, assets.litt5, runeName ?? assets.labels[40 + b.pgmHelp] ?? '', 580, 376, 1, 2, BATTLE_YELLOW);
      if (runeName !== null && runeInfo) drawAlignedText(ctx, assets.litt5, runeInfo, 580, 362, 1, 2, BATTLE_YELLOW);
    }
  }

  function battleMaskAt(x: number, y: number): number {
    const mask = chrome.battle?.mask;
    if (!mask || !rectContains(BATTLE_PANEL, x, y)) return 0;
    return mask.indices[Math.trunc(y - BATTLE_PANEL.y) * mask.width + Math.trunc(x - BATTLE_PANEL.x)] ?? 0;
  }

  function startBattleNow(): void {
    if (!mobWorld || battle || !chrome.battle) return;
    if (script && !globEvent(script, MAGLOB_BEFOREBATTLE, state.sector, state.direction)) {
      mobWorld.battle = false;
      for (const m of mobWorld.mobs) m.vlajky &= ~MOB_IN_BATTLE;
      return;
    }
    const items = world.items ?? [];
    mobWorld.combat = { fighters: party.map((m, i) => createFighter(m, i, items)), items, selectPlayer: 0, vybranaZbran: -1, log: [] };
    syncParty(mobWorld);
    battle = createBattle(mobWorld);
    battle.lodka = () => script?.lodka ?? false;
    battle.autoattack = settings.autoattack;
    battle.enableSort = settings.enableSort;
    battle.clock = () => performance.now();
    battle.redrawScene = () => {
      battlePress = null;
      bumpAnimCounter();
    };
    battle.viewSwitched = () => holdTimer(timers, TM_SCENE, false);
    battle.battleSpeed = settings.fastBattle ? GAMESPEED_FASTBATTLE : 5;
    battle.weaponAnim = (anim, mirror) => {
      const name = world.weaponAnims?.[anim - 1];
      if (!name || spellAnim) return false;
      startSpellAnim(name, mirror, true);
      if (!spellAnim) return false;
      holdTimer(timers, TM_SCENE, true);
      addToTimer(timers, TM_SCENE2, battleSpeed(), -1, () => hratSoubojProc());
      return true;
    };
    battle.weaponDone = () => {
      deleteFromTimer(timers, TM_SCENE2);
      holdTimer(timers, TM_SCENE, false);
    };
    battle.delayActions = () => {
      if (script?.dActions) doDelayActions(script);
    };
    battle.weaponRunning = () => spellAnim?.weapon === true;
    battle.onRoundEnd = battleRoundEnd;
    battle.buildPlayerMap = () => {
      if (script) buildPlayerMap(script);
    };
    battle.onMagic = () => {
      if (battle) openRunes(battle.selectPlayer, true);
    };
    battle.castSpell = (p, data1, data2) => {
      magicState.teleportTarget = data2;
      withMagic((g) => cast(g, data1, p, p.index, false), p.index);
    };
    battle.thingCast = (spell, p, victim, noanim) => {
      withMagic((g) => magicThingCast(g, spell, p.index, state.sector, victim, noanim));
    };
    startBattle(battle);
    syncKeyboardWiring();
    battleView();
    recalcVolumes();
    heldItem = null;
    statusText = '';
    syncFighters();
  }

  function battleRoundEnd(): void {
    if (!script || !scriptWorld) return;
    const globals = scriptWorld.globals;
    globEvent(script, MAGLOB_ONROUND, state.sector, state.direction);
    addSleepTicks(globals, Math.trunc(MAX_SLEEP / 12));
    tickTack(globals, 1);
    withMagic((g) => kouzlaKola(g));
    reloadMobs();
    timerEvents(script, state.sector, state.direction, globals.gameTime);
  }

  function syncFighters(): void {
    const fighters = mobWorld?.combat?.fighters;
    if (!fighters) return;
    party = fighters.map(fighterToCharacter);
  }

  function pressBattleButton(d: number): void {
    if (!battle) return;
    battlePress = { d };
    addPcAction(battle, d);
    syncKeyboardWiring();
    if (d === AC.START) battlePress = { d };
    battleView();
    syncFighters();
    draw();
  }

  function battleStep(result: StepResult): void {
    syncKeyboardWiring();
    if (!battle || !mobWorld) return;
    battleView();
    syncFighters();
    if (battle.phase === 'armor' && !inventoryOpen) openInventory(battle.movingPlayer);
    if (battle.noArrows >= 0) {
      setStatus((chrome.battle?.labels[72] ?? '%s').replace('%s', party[battle.noArrows]?.name ?? ''));
      battle.noArrows = -1;
    }
    if (result.defeated) {
      if (script) wireEndGame();
      else {
        ending = 'defeat';
        battle = null;
        syncKeyboardWiring();
      }
      return;
    }
    if (result.ended) {
      battle = null;
      syncKeyboardWiring();
      if (mobWorld) delete mobWorld.combat;
      if (script) buildPlayerMap(script);
      recalcVolumes();
      if (script) globEvent(script, MAGLOB_AFTERBATTLE, state.sector, state.direction);
      autosave();
    }
  }

  function presunBlocked(c: number, b: Battle): boolean {
    return [17, 0x48, 31, 0x50, 30, 32, 79, 81, 0x73, 0x74].includes(c >> 8) && !moverCanStep(b);
  }

  function konecPresunu(c: number, b: Battle): boolean {
    if (c >> 8 !== 28 || script?.passZavora) return false;
    endMoving(b);
    syncKeyboardWiring();
    draw();
    return true;
  }

  function programmingKeyboard(c: number, b: Battle): void {
    keyboardQueue.length = 0;
    const scan = c >> 8;
    switch (scan) {
      case 1:
        konec();
        return;
      case 18:
      case 0x4d:
        soubojeTurn(1, getShiftKeyState());
        return;
      case 16:
      case 0x4b:
        soubojeTurn(-1, getShiftKeyState());
        return;
      case 61:
        clkSaveload(0);
        return;
      case 60:
        clkSaveload(1);
        return;
      case 64:
        goBook();
        return;
      case 65:
        pressBattleButton(AC.MAGIC);
        return;
      case 66:
        pressBattleButton(AC.ATTACK);
        return;
      case 67:
        pressBattleButton(AC.MOVE);
        return;
      case 68:
        pressBattleButton(AC.ARMOR);
        return;
      case 133:
        pressBattleButton(AC.RUN);
        return;
      case 134:
        pressBattleButton(AC.STAND);
        return;
      case 14:
        pressBattleButton(AC.CANCEL);
        return;
      case 59:
        gameSetup();
        return;
      case 57:
        nextFighterUser(b);
        battleView();
        draw();
        return;
      case 28:
        pressBattleButton(AC.START);
        return;
      case 15:
      case 50:
        openAutomap();
        return;
      case 0x17:
        openInventory(selected);
        draw();
        return;
      case 82:
        groupAllNow();
        draw();
        return;
    }
    if (scan >= 2 && scan <= 7) {
      const i = groupSort()[scan - 2];
      if (i !== undefined && party[i]) {
        b.selectPlayer = i;
        if (mobWorld?.combat) mobWorld.combat.selectPlayer = i;
        zmenSkupinuMember(i);
        draw();
      }
    }
  }


  let boatSprite = false;
  let seeMonster = false;

  function draw(): void {
    if (liana) {
      ctx.putImageData(liana.frame, VIEWPORT.x, VIEWPORT.y);
      return;
    }
    drawScreen();
    if (boatSprite && script?.lodka && chrome.lodka && !video) ctx.drawImage(imageDataToCanvas(chrome.lodka), 0, VIEWPORT.y + 301);
  }

  function drawScreen(): void {
    if (video) return;
    if (saveLoad && !inventoryOpen && !setup && !bookOpen) {
      drawSaveLoadScreen();
      return;
    }
    if (!inventoryOpen && shopUi) {
      drawShop();
      drawSleep();
      drawBook();
      if (automapView) drawAutomapScreen(automapView);
      paintGui();
      drawHeldItemCursor();
      return;
    }
    if (!inventoryOpen && dialogUi) {
      drawDialog();
      drawSleep();
      paintGui();
      drawHeldItemCursor();
      return;
    }
    if (inventoryOpen) {
      const character = party[selected];
      if (character) {
        const items = world.items ?? [];
        drawInventoryScreen(ctx, { character, vls: computeVlastnosti(character, items, selected), items, statsMode: statsMode || demonOrStoned(character, selected), info }, world.humans ? { ...inventoryAssets, humans: world.humans } : inventoryAssets);
        if (plusPressed && inventoryAssets.sheetFonts) drawPlusPressed(ctx, inventoryAssets.sheetFonts, plusPressed);
      }
      drawTopBar();
      drawFx();
      drawBottomBar();
      ctx.fillStyle = '#000';
      ctx.fillRect(0, TOPBAR_HEIGHT, canvas.width, 1);
      ctx.fillRect(0, BOTTOM_BAR.y - 1, canvas.width, 1);
      paintGui();
      drawHeldItemCursor();
      return;
    }
    const grid = computeVisibleGrid(state.map, state.sector, state.direction);
    if (textures.raster) drawRasterView(textures.raster, grid);
    else drawCanvasView(grid);

    if (battle || world.minimap || (world.magic?.extras ?? 0) & EX_ALWAYS_MINIMAP) drawMediumMapOverlay();
    drawTopBar();
    drawFx();
    drawBottomBar();
    drawMagicOverlay();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, TOPBAR_HEIGHT, canvas.width, 1);
    ctx.fillRect(0, BOTTOM_BAR.y - 1, canvas.width, 1);
    drawHeldItemCursor();
    drawEnding();
    drawEndGame();
    if (automapView) drawAutomapScreen(automapView);
    drawGlobalMap();
    if (teleportPick) drawAutomapScreen(teleportPick.view, teleportPick.marked);
    drawSleep();
    drawBook();
    paintGui();
  }

  function guiTag(): string {
    return [saveLoad ? 'S' : '', inventoryOpen ? 'I' : '', bookOpen ? 'B' : '', automapView ? 'A' : '', globalMap ? 'G' : '', shopUi ? 'H' : '', dialogUi ? 'D' : '', endGame ? 'E' : '', teleportPick ? 'T' : '', sleeping ? 'Z' : ''].join('') || 'M';
  }

  function paintGui(): void {
    gui.paint(guiTag());
  }

  function message(texts: readonly string[], keys: string, def: number, canc: number, done: (id: number) => void): void {
    if (!chrome.bold) {
      done(def);
      return;
    }
    muteAllTracks();
    let m: MessageState | null = null;
    const win = runMessage(gui, chrome.bold, chrome.wintxtr, texts, keys, def, canc, (id) => {
      if (m) closeMessage(m, id);
    });
    m = { win, done, outer: messageBox };
    messageBox = m;
    syncKeyboardWiring();
  }

  function closeMessage(m: MessageState, id: number): void {
    messageBox = m.outer;
    syncKeyboardWiring();
    recalcVolumes();
    draw();
    m.done(id);
  }

  function messageClickMap(win: GuiWindow): readonly ClkEntry<'empty_clk'>[] {
    return messageWin(win.x, win.y, win.xs, win.ys, H_MS_DEFAULT);
  }

  function onMessageMouseDown(e: MouseEvent, x: number, y: number): void {
    if (!messageBox) return;
    dispatchClick(e, x, y, messageClickMap(messageBox.win), { empty_clk: () => true });
  }

  function fluteMouseActive(): boolean {
    return fluteBar && !battle && !inventoryOpen && !automapView && !globalMap && !bookOpen && !setup && !dialogUi && !shopUi && !runeUi && !saveLoad && !messageBox && !endGame;
  }

  function onMouseUp(e: MouseEvent): void {
    if (video) return;
    const type = e.button === 0 ? GUI_LRELEASE : e.button === 2 ? GUI_RRELEASE : GUI_MRELEASE;
    queueMouse(e, type);
  }

  let msPending: GameMsg | null = null;
  let msLastEvent: MouseEvent | null = null;
  const keyboardQueue: number[] = [];

  function queueMouse(e: MouseEvent, type: number): void {
    const ms = msEventOf(e, type);
    const p = msPending;
    if (!p?.ms || !p.doms) {
      msPending = { msg: GUI_E_MOUSE, ms, dom: e, doms: [e] };
      return;
    }
    p.ms = mergeMsEvent(p.ms, ms);
    p.dom = e;
    const last = p.doms[p.doms.length - 1];
    if (type === GUI_MOVE && last?.type === 'mousemove') p.doms[p.doms.length - 1] = e;
    else p.doms.push(e);
  }

  function msIdleEvent(m: GuiMsg): void {
    if (m.msg !== GUI_E_WATCH) return;
    gui.tree.zavora()();
    const ev = msPending;
    msPending = null;
    if (!ev) return;
    if (ev.dom instanceof MouseEvent) msLastEvent = ev.dom;
    guiSend(ev);
  }

  function userTimerProc(m: GuiMsg): void {
    if (m.msg !== GUI_E_WATCH) return;
    gui.tree.zavora()();
    const elapsedTicks = userTimer(timers, currentTimerValue(performance.now()), TIMERSPEED);
    if (elapsedTicks) eTimer(elapsedTicks);
  }

  function keyboardDeviceProc(m: GuiMsg): void {
    if (m.msg !== GUI_E_WATCH) return;
    gui.tree.zavora()();
    if (!keyboardQueue.length) return;
    const key = keyboardDevice(keyboardState, keyboardQueue.shift()!, getCapslockState());
    if (key !== null) sendKey(key);
  }

  function gameIdleProc(m: GuiMsg): void {
    if (m.msg !== GUI_E_IDLE) return;
    const timerValue = currentTimerValue(performance.now());
    dialogAnimResume(timerValue);
    jadroIdle();
    dialogAnimResume(timerValue);
    dialogDarkCheck(timerValue);
  }

  type GameMsg = GuiMsg & { dom?: MouseEvent | KeyboardEvent; doms?: MouseEvent[] };
  let guiDepth = 0;
  const keyboardState = createKeyboardDevice();

  function guiSend(m: GameMsg): void {
    syncMouseWiring();
    guiDepth++;
    gui.tree.send(m);
    guiDepth--;
    if (!guiDepth) gui.poll();
  }

  function msEventOf(e: MouseEvent, eventType: number): MsEvent {
    const p = canvasPoint(e);
    return { eventType, x: Math.floor(p.x), y: Math.floor(p.y), tl1: (e.buttons & 1) !== 0, tl2: (e.buttons & 2) !== 0, tl3: (e.buttons & 4) !== 0 };
  }

  function msClickerProc(m: GuiMsg): void {
    const doms = (m as GameMsg).doms;
    if (!doms || !m.ms) return;
    for (const e of doms) {
      const behindSave = askSave !== null && askSaveBehind(askSave) && !messageBox;
      if (e.type === 'mousedown') {
        if (behindSave) {
          const pt = canvasPoint(e);
          dispatchClick(e, pt.x, pt.y, [] as readonly ClkEntry<GameProc>[], {});
        } else routeMouseDown(e);
      } else if (e.type === 'mouseup') {
        if (!behindSave) routeMouseUp(e);
      } else routeMouseMove(e);
    }
  }

  function updownScrollHoldProc(m: GuiMsg): void {
    if (m.ms && m.ms.eventType & (GUI_LRELEASE | GUI_RRELEASE | GUI_MRELEASE)) onSaveLoadMouseUp();
  }


  function moveEventPoint(m: GuiMsg): { x: number; y: number } | null {
    const e = (m as GameMsg).dom;
    if (!(e instanceof MouseEvent) || !m.ms || !(m.ms.eventType & GUI_MOVE)) return null;
    return canvasPoint(e);
  }

  function mouseEventPoint(m: GuiMsg): { x: number; y: number } | null {
    const e = (m as GameMsg).dom;
    if (!(e instanceof MouseEvent) || !m.ms) return null;
    return canvasPoint(e);
  }

  function globalMapPointWired(): boolean {
    return globalMap !== null && !saveLoad && !endGame && !setup && !messageBox;
  }

  function invItemInfoBoxWired(): boolean {
    return inventoryOpen && !saveLoad && !endGame && !setup && !globalMap && !messageBox;
  }

  function shopMouseEventWired(): boolean {
    return shopUi !== null && !shopUi.haggle && !inventoryOpen && !automapView && !saveLoad && !endGame && !setup && !globalMap && !messageBox;
  }

  function globalMapPointProc(m: GuiMsg): void {
    const p = moveEventPoint(m);
    if (p && globalMapPointWired()) onGlobalMapMouseMove(p.x, p.y);
  }

  function invItemInfoBoxProc(m: GuiMsg): void {
    const p = mouseEventPoint(m);
    if (!p || !invItemInfoBoxWired()) return;
    const before = info;
    updateInventoryInfo(p.x, p.y);
    cursorX = p.x;
    cursorY = p.y;
    if (heldItem || before !== info) draw();
  }

  function shopMouseEventProc(m: GuiMsg): void {
    const p = mouseEventPoint(m);
    if (!p || !shopMouseEventWired()) return;
    const before = info;
    cursorX = p.x;
    cursorY = p.y;
    shopHover(p.x, p.y);
    if (heldItem || before !== info) draw();
  }

  function syncMouseProc(wired: boolean, proc: EvProc<GuiMsg>): void {
    if (wired) gui.tree.add(GUI_E_MOUSE, proc);
    else gui.tree.remove(GUI_E_MOUSE, proc);
  }

  function syncMouseWiring(): void {
    syncMouseProc(globalMapPointWired(), globalMapPointProc);
    syncMouseProc(invItemInfoBoxWired(), invItemInfoBoxProc);
    syncMouseProc(shopMouseEventWired(), shopMouseEventProc);
  }

  gui.tree.add(GUI_E_IDLE, gameIdleProc);
  gui.tree.add(GUI_E_WATCH, keyboardDeviceProc);
  gui.tree.add(GUI_E_WATCH, userTimerProc);
  gui.tree.add(GUI_E_WATCH, msIdleEvent);
  gui.tree.add(GUI_E_MOUSE, msClickerProc);
  gui.tree.add(GUI_E_MOUSE, updownScrollHoldProc);

  function routeMouseUp(e: MouseEvent): void {
    if (video) return;
    if (e.button === 0 && fluteMouseActive()) {
      const p = canvasPoint(e);
      if (!ARROW_BUTTONS.some(([, area]) => rectContains(area, p.x, p.y)) && singSongClk(p.x, p.y, 'release')) {
        draw();
        return;
      }
    }
    if (saveLoad && !messageBox) {
      onSaveLoadMouseUp();
      return;
    }
  }

  function canvasPoint(e: MouseEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);
    const offX = rect.left + (rect.width - canvas.width * scale) / 2;
    const offY = rect.top + (rect.height - canvas.height * scale) / 2;
    return { x: (e.clientX - offX) / scale, y: (e.clientY - offY) / scale };
  }

  function applySettings(): void {
    if (sound) applySoundSettings(sound.device, settings);
    world.saveSettings?.(settings);
  }

  function gameSetup(): void {
    if (!chrome.setup || !scriptWorld) return;
    unwireOverlay();
    runeUi = null;
    spellCast = false;
    muteAllTracks();
    const win = newSetupWindow(gui, settings, scriptWorld.systemTexts, chrome.setup, {
      doSetupChange: () => {
        doSetupChange(gui, settings);
        applySettings();
      },
      changeZoom: () => {
        changeZoomGui(gui, settings);
        applySettings();
      },
      changeTurn: () => {
        changeTurnGui(gui, settings);
        applySettings();
      },
      exitSetupAction: () => exitSetup(),
    });
    setup = { win };
    syncKeyboardWiring();
    draw();
    addToTimer(timers, TM_CHECKBOX, 4, -1, () => {
      if (setup) animateCheckbox(gui, 10, 130, 10);
    });
  }

  function exitSetup(): void {
    if (!setup) return;
    unwireSetupGui(gui, settings);
    deleteFromTimer(timers, TM_CHECKBOX);
    gui.closeCurrent();
    setup = null;
    syncKeyboardWiring();
    recalcVolumes();
    if (battle) battle.autoattack = settings.autoattack;
    applySettings();
    if (battle || shopUi || dialogUi) draw();
  }

  const setupProcs: Partial<Record<SetupProc, ClkProc>> = {
    exit_setup: () => {
      exitSetup();
      return false;
    },
  };

  function onSetupMouseDown(e: MouseEvent, x: number, y: number): void {
    if (!setup) return;
    dispatchClick(e, x, y, CLK_SETUP, setupProcs);
  }

  function setupKeyboard(c: number): void {
    switch (c >> 8) {
      case 1:
      case 59:
        exitSetup();
        return;
      case 60:
        clkSaveload(1);
        return;
      case 61:
        clkSaveload(0);
        return;
      case 64:
        goBook();
        return;
    }
  }


  function sleepHost(globals: ScriptGlobals): SleepHost {
    return {
      ...regenHost(globals),
      startSleep: () => (script ? globEvent(script, MAGLOB_STARTSLEEP, state.sector, state.direction) : true),
      endSleep: () => {
        if (script) globEvent(script, MAGLOB_ENDSLEEP, state.sector, state.direction);
      },
      sleepEnemy: (regen) => {
        if (mobWorld) sleepEnemy(mobWorld, regen);
      },
      checkPlayersPlace: () => {
        if (script) checkPlayersPlace(script, 0);
      },
      battle: () => battle !== null || (mobWorld?.battle ?? false),
    };
  }

  function clkSleep(): void {
    if (!scriptWorld || !script || sleeping) return;
    if (automapCtx?.another) closeAutomap();
    if ((state.map.mapEffector ?? 0) === ME_MESTO) {
      setStatus(scriptWorld.systemTexts.get(120) ?? '');
      draw();
      return;
    }
    if (battle) return;
    const st = startSleep(sleepHost(scriptWorld.globals));
    if (!st) return;
    unwireOverlay();
    soundSleepStart();
    autosave();
    sleeping = { state: st, text: '', wait: 0, broken: false };
    syncKeyboardWiring();
    sleepRun();
  }

  function sleepTick(ticks: number): void {
    if (!sleeping || !scriptWorld) return;
    if (sleeping.wait > 0) {
      sleeping.wait -= ticks;
      if (sleeping.wait > 0) return;
    }
    sleepRun();
  }

  function sleepRun(): void {
    if (!sleeping || !scriptWorld) return;
    const host = sleepHost(scriptWorld.globals);
    while (!sleeping.state.stopped) {
      if (sleeping.broken && !sleeping.state.resume) sleeping.state.stopped = true;
      else {
        const hour = sleepStep(host, sleeping.state);
        afterScriptEvent();
        if (hour !== null) {
          sleeping.text = (scriptWorld.systemTexts.get(71) ?? '%d').replace('%d', String(hour));
          sleeping.wait = 4;
          draw();
          return;
        }
      }
    }
    const done = sleeping.done;
    sleeping = null;
    syncKeyboardWiring();
    soundSleepEnd();
    endSleep(host);
    afterScriptEvent();
    draw();
    done?.();
  }

  function drawSleep(): void {
    if (!sleeping) return;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 17, 640, 360);
    if (sleeping.text && chrome.bold) drawAlignedText(ctx, chrome.bold, sleeping.text, 320, 130, 1, 1, fontColors(rgb555(31, 31, 0)));
  }

  function addTextToBook(name: string, odst: number): Promise<void> {
    const sw = scriptWorld;
    const assets = chrome.book;
    if (!sw?.book || !sw.bookFiles || !assets) return Promise.resolve();
    const book = sw.book;
    return sw.bookFiles.get(name).then((data) => {
      if (!data) return;
      book.addText({ font: assets.font, pictureSize: (n) => assets.picture(n) ?? null }, data, odst);
      if (bookOpen) draw();
    });
  }

  function bookPageCount(): number {
    const xa = scriptWorld?.book?.countPages() ?? 0;
    return ((xa - 1) & ~1) + 1;
  }

  function goBook(): void {
    if (!scriptWorld?.book || !chrome.book) return;
    if (script && !globEvent(script, MAGLOB_BEFOREBOOK, state.sector, state.direction)) return;
    unwireOverlay();
    spellCast = false;
    const xa = bookPageCount();
    let page = scriptWorld.bookPage ?? 1;
    if (page < 1) page = 1;
    if (page > xa) page = xa;
    scriptWorld.bookPage = page;
    muteAllTracks();
    bookOpen = true;
    syncKeyboardWiring();
    draw();
  }

  function exitBook(): void {
    if (!bookOpen) return;
    bookOpen = false;
    syncKeyboardWiring();
    recalcVolumes();
    if (script) globEvent(script, MAGLOB_AFTERBOOK, state.sector, state.direction);
    afterScriptEvent();
    draw();
  }

  function pageChange(id: number): void {
    if (!scriptWorld) return;
    const oldp = scriptWorld.bookPage ?? 1;
    const xa = bookPageCount();
    let page = oldp + id;
    if (page < 1) page = 1;
    if (page > xa) page = xa;
    scriptWorld.bookPage = page;
    if (page !== oldp) playAtChannel('KNIHA.WAV', 1);
    if (script) {
      if (!globEvent(script, MAGLOB_BEFOREBOOK, state.sector, state.direction)) return;
      globEvent(script, MAGLOB_AFTERBOOK, state.sector, state.direction);
      afterScriptEvent();
    }
    gui.coverAll();
    draw();
  }

  function drawBook(): void {
    const assets = chrome.book;
    if (!bookOpen || !assets || !scriptWorld?.book) return;
    putIndexed(ctx, assets.background, 0, 0);
    const t = (i: number) => scriptWorld.systemTexts.get(i) ?? '%d';
    const page = layoutBook(scriptWorld.book.allText, scriptWorld.bookPage ?? 1, assets.font, (n) => assets.picture(n)?.height ?? 0, [t(135), t(136)]);
    if (page) drawBookPage(ctx, page, assets.font, fontColors(BG_BLEND), (n) => assets.picture(n));
  }

  const knihaProcs: Partial<Record<KnihaProc, ClkProc>> = {
    page_change: (id) => {
      pageChange(id);
      return true;
    },
    exit_kniha: () => {
      exitBook();
      return true;
    },
  };

  function onBookMouseDown(e: MouseEvent, x: number, y: number): void {
    dispatchClick(e, x, y, CLK_KNIHA, knihaProcs);
  }

  function knihaKeyboardProc(c: number): void {
    switch (c >> 8) {
      case 1:
        exitBook();
        break;
      case 0x4d:
        pageChange(2);
        break;
      case 0x4b:
        pageChange(-2);
        break;
    }
  }


  function konec(): void {
    const t = (i: number) => scriptWorld?.systemTexts.get(i) ?? '';
    const screen = ctx.getImageData(0, 0, canvas.width, canvas.height);
    unwireOverlay();
    ctx.putImageData(screen, 0, 0);
    message([t(76), t(77), t(78)], t(118), 0, 1, (id) => {
      if (id) return;
      dispose();
      resolveResult();
    });
  }

  let automapView: AutomapView | null = null;
  let automapCtx: { map: DungeonMap; sector: number; direction: number; another: boolean; notes: MapNote[]; disables: number } | null = null;
  let mapNotes: MapNote[] = [];
  let noteEdit: { x: number; y: number; text: string; save: string } | null = null;
  let globalMap: { result: GlobMapResult; selectMode: boolean; hover: { x: number; y: number; text: string } | null } | null = null;

  function enableGlmap(): boolean {
    return scriptWorld?.globals.enableGlmap ?? false;
  }

  function openAutomap(): void {
    if (!chrome.automap) return;
    if (script && !globEvent(script, MAGLOB_BEFOREMAPOPEN, state.sector, state.direction)) return;
    showAutomap();
  }

  function showAutomap(): void {
    muteAllTracks();
    automapView = initialAutomapView(state.map, state.sector);
    syncKeyboardWiring();
    automapCtx = { map: state.map, sector: state.sector, direction: state.direction, another: false, notes: mapNotes, disables: !battle && enableGlmap() ? 6 : 7 };
    globalMap = null;
    statusText = '';
    draw();
  }

  function closeAutomap(): void {
    const another = automapCtx?.another ?? false;
    automapView = null;
    automapCtx = null;
    noteEdit = null;
    globalMap = null;
    syncKeyboardWiring();
    recalcVolumes();
    if (!another && script) {
      globEvent(script, MAGLOB_AFTERMAPOPEN, state.sector, state.direction);
      afterScriptEvent();
    }
    draw();
  }

  function drawAutomapScreen(view: AutomapView, marked?: Uint8Array): void {
    const assets = chrome.automap;
    if (!assets) return;
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const clock = scriptWorld ? automapClock(scriptWorld.globals.gameTime, scriptWorld.systemTexts) : undefined;
    const ac = !marked && automapCtx ? automapCtx : { map: state.map, sector: state.sector, direction: state.direction, another: false, notes: mapNotes, disables: 7 };
    drawAutomap(image, {
      map: ac.map,
      sector: ac.sector,
      direction: ac.direction,
      view,
      fonts: assets.fonts,
      trueSeeing: magicState.trueSeeing,
      playerMarker: !ac.another,
      playerAt: automapPlayerAt,
      notes: ac.notes,
      ...(assets.litt5 ? { noteFont: assets.litt5 } : {}),
      ...(noteEdit && !marked ? { editing: noteEdit } : {}),
      ...(assets.backmap ? { backmap: assets.backmap } : {}),
      ...(clock !== undefined ? { clock } : {}),
      ...(marked ? { marked } : {}),
    });
    ctx.putImageData(image, 0, 0);
    drawAutomapButtons(assets, marked ? AUTOMAP_DISABLED_BUTTONS : ac.disables);
  }

  function automapPlayerAt(sector: number): { direction: number; color: number } | null {
    const ms = groupMembers();
    if (!ms.some((h) => h.lives && onMap(h) && h.sektor === sector)) return null;
    let l = -1;
    let j = 0;
    for (; j < ms.length; j++) {
      const h = ms[j]!;
      if (Math.abs(h.sektor) === sector && onMap(h)) {
        if (h.groupnum === curGroup) break;
        l = j;
      }
    }
    if (j === ms.length) j = l;
    const h = ms[j];
    if (!h) return null;
    return { direction: h.direction, color: h.groupnum === curGroup ? 0x7fff : (BARVY_SKUPIN[h.groupnum] ?? 0) };
  }

  function drawAutomapButtons(assets: AutomapChrome, disabled: number): void {
    if (assets.buttonPanel) ctx.drawImage(imageDataToCanvas(assets.buttonPanel), AUTOMAP_PANEL.x, AUTOMAP_PANEL.y);
    AUTOMAP_BUTTON_ROWS.forEach((row, i) => {
      const off = (disabled >> i) & 1;
      if (off && assets.buttonPanelDisabled) {
        ctx.drawImage(imageDataToCanvas(assets.buttonPanelDisabled), 0, row.y, 96, row.height, AUTOMAP_DISABLED_ORIGIN.x, AUTOMAP_DISABLED_ORIGIN.y + row.y, 96, row.height);
      }
      drawAlignedText(ctx, assets.tiny, assets.labels[i] ?? '', AUTOMAP_PANEL.x + 50, AUTOMAP_PANEL.y + 27 + i * 19, 1, 2, off ? AUTOMAP_BUTTON_OFF : AUTOMAP_BUTTON_ON);
    });
  }

  function automapButtonAt(x: number, y: number): number | null {
    const mask = chrome.automap?.buttonMask;
    if (!mask || x < AUTOMAP_PANEL.x || y < AUTOMAP_PANEL.y) return null;
    const id = mask.indices[(y - AUTOMAP_PANEL.y | 0) * mask.width + (x - AUTOMAP_PANEL.x | 0)] ?? 0;
    return id >= 1 && id <= 4 ? id - 1 : null;
  }

  function mapMenu(id: number): void {
    const disables = globalMap ? (globalMap.selectMode ? 5 : 1) : (automapCtx?.disables ?? 7);
    if (globalMap) globalMap.selectMode = false;
    if (disables & (1 << id)) return;
    if (automapCtx?.another) {
      automapView = null;
      automapCtx = null;
      syncKeyboardWiring();
    }
    switch (id) {
      case 0:
        wireGlobMapControl();
        break;
      case 1:
        if (automapView) closeAutomap();
        globalMap = null;
        showAutomap();
        break;
      case 2:
        if (globalMap) globalMap.selectMode = true;
        else if (automapCtx) automapCtx.disables = 5;
        draw();
        break;
      case 3:
        backToGame();
        break;
    }
  }

  function backToGame(): void {
    if (automapView) closeAutomap();
    globalMap = null;
    syncKeyboardWiring();
    draw();
  }

  function psaniPoznamek(xa: number, ya: number): void {
    const ac = automapCtx;
    const font = chrome.automap?.litt5;
    if (!ac || ac.another || !automapView || !font) return;
    const origin = automapOrigin(ac.map, ac.sector, automapView);
    const id = hledejPoznamku(ac.notes, font, xa, ya, automapView.depth, origin);
    if (id === -1) {
      noteEdit = { x: (xa & ~7) + 2, y: (ya & ~7) - 4, text: '', save: '' };
      syncKeyboardWiring();
    } else if (id !== -2) {
      const n = ac.notes[id]!;
      noteEdit = { x: n.x + 320 - origin.mapXr, y: n.y + 197 - origin.mapYr, text: n.text, save: n.text };
      syncKeyboardWiring();
      ac.notes.splice(id, 1);
    }
    draw();
  }

  function finishNote(restore: boolean): void {
    const edit = noteEdit;
    const ac = automapCtx;
    noteEdit = null;
    syncKeyboardWiring();
    if (edit && ac && automapView) saveTextToMap(ac.notes, edit.x, edit.y, automapView.depth, restore ? edit.save : edit.text, automapOrigin(ac.map, ac.sector, automapView));
    draw();
  }

  function psaniPoznamekEvent(code: number): void {
    const edit = noteEdit;
    const font = chrome.automap?.litt5;
    const c = code & 0xff;
    if (!edit || !font || !c) return;
    switch (c) {
      case 8:
        edit.text = [...edit.text].slice(0, -1).join('');
        break;
      case 27:
        finishNote(true);
        return;
      case 13:
        finishNote(false);
        return;
      default:
        if (c >= 32 && edit.text.length < 254) {
          const next = edit.text + kamenickyToUnicode(new Uint8Array([c]));
          if (textWidth(font, next) <= 640 - edit.x) edit.text = next;
        }
    }
    draw();
  }


  function onAutomapMouseDown(e: MouseEvent, x: number, y: number): void {
    if (noteEdit) {
      if (e.button === 2) finishNote(true);
      return;
    }
    dispatchClick(e, x, y, CLK_MAP_VIEW, mapViewProcs);
  }

  function mapMenuProc(xa: number, ya: number): boolean {
    const button = automapButtonAt(xa, ya);
    if (button === null) {
      if (globalMap?.selectMode) {
        globalMap.selectMode = false;
        draw();
      }
      return true;
    }
    mapMenu(button);
    return true;
  }

  const mapViewProcs: Partial<Record<MapViewProc, ClkProc>> = {
    psani_poznamek: (_id, xa, ya) => {
      if (automapCtx?.another) return false;
      psaniPoznamek(xa, ya);
      return false;
    },
    start_invetory: (_id, xa, ya) => startInvetory(xa, ya),
    go_map: (id, xa, ya, xr, yr) => gameClkProcs.go_map!(id, xa, ya, xr, yr),
    map_menu: (_id, xa, ya) => mapMenuProc(xa, ya),
    return_game: () => {
      closeAutomap();
      return false;
    },
  };

  const globMapProcs: Partial<Record<GlobMapProc, ClkProc>> = {
    start_invetory: (_id, xa, ya) => startInvetory(xa, ya),
    go_map: (id, xa, ya, xr, yr) => gameClkProcs.go_map!(id, xa, ya, xr, yr),
    map_menu: (_id, xa, ya) => mapMenuProc(xa, ya),
    map_menu_glob_map: () => {
      if (!globalMap?.selectMode) return false;
      globalMap.selectMode = false;
      draw();
      return true;
    },
  };

  function dispatchClick<P extends string>(e: MouseEvent, x: number, y: number, map: readonly ClkEntry<P>[], procs: Partial<Record<P, ClkProc>>): void {
    const mask = e.button === 0 ? MS_EVENT_MOUSE_LPRESS : e.button === 2 ? MS_EVENT_MOUSE_RPRESS : 0;
    clickEvent = e;
    msClicker(Math.floor(x), Math.floor(y), mask, map, GAME_CLK_MAP, H_MS_DEFAULT, procs, gameClkProcs);
    clickEvent = null;
  }

  function mapKeyboard(c: number, view: AutomapView, exit: () => void): void {
    if (noteEdit) {
      psaniPoznamekEvent(c);
      return;
    }
    const map = automapCtx?.map ?? state.map;
    switch (c >> 8) {
      case 17:
      case 0x48:
        view.yr--;
        break;
      case 31:
      case 0x50:
        view.yr++;
        break;
      case 32:
      case 0x4d:
        view.xr++;
        break;
      case 30:
      case 0x4b:
        view.xr--;
        break;
      case 16:
      case 0x51:
      case 0x73:
        if (automapLayerExists(map, view.depth - 1)) view.depth--;
        break;
      case 18:
      case 0x49:
      case 0x4f:
      case 0x74:
        if (automapLayerExists(map, view.depth + 1)) view.depth++;
        break;
      case 15:
      case 50:
      case 1:
        exit();
        return;
    }
    gui.coverAll();
    draw();
  }


  function drawMediumMapOverlay(): void {
    const fonts = chrome.automap?.fonts;
    if (!fonts) return;
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const mw = mobWorld;
    drawMediumMap(image, {
      map: state.map,
      sector: state.sector,
      direction: state.direction,
      fonts,
      battle: battle !== null,
      trueSeeing: magicState.trueSeeing,
      mobVisible: (sector) => {
        if (!mw) return false;
        let m = mw.mobMap[sector] ?? 0;
        if (!m) return false;
        while (m) {
          const mob = mw.mobs[m - MOB_START];
          if (!mob) break;
          if ((mob.vlastnosti[23] ?? 0) & SPL_INVIS) return false;
          m = mob.next;
        }
        return true;
      },
      partyColor: (sector) => {
        const ms = groupMembers();
        if (!ms.some((h) => h.lives && onMap(h) && h.sektor === sector)) return null;
        let u = -1;
        let z = -1;
        ms.forEach((h, k) => {
          if (h.sektor !== sector) return;
          if (h.groupnum === curGroup) z = k;
          else u = k;
        });
        if (z !== -1) u = z;
        const h = ms[u];
        if (!h) return null;
        return h.groupnum === curGroup && !battle ? 0x7fff : (BARVY_SKUPIN[h.groupnum] ?? 0);
      },
    });
    ctx.putImageData(image, 0, 0);
  }

  function wireGlobMapControl(): void {
    const sw = scriptWorld;
    const data = world.globmap;
    if (!sw || !data) return;
    if (automapView) closeAutomap();
    let result: GlobMapResult;
    try {
      result = runGlobMap(data, {
        levelFname: sw.fileName.toUpperCase(),
        enterSector: 0,
        testFlag: (flag) => testFlag(sw.globals.flags, flag),
        mapVisited: (name) => sw.store.maps.has(name.toUpperCase()),
      });
    } catch {
      return;
    }
    globalMap = { result, selectMode: false, hover: null };
    syncKeyboardWiring();
    draw();
  }

  function drawGlobalMap(): void {
    const gm = globalMap;
    const assets = chrome.globmap;
    if (!gm || !assets) return;
    for (const d of gm.result.draws) {
      const pic = assets.picture(d.file);
      if (pic) putIndexed(ctx, pic, d.x, d.y + 17);
    }
    if (chrome.automap) drawAutomapButtons(chrome.automap, gm.selectMode ? 5 : 1);
    if (gm.hover) {
      const { x, y, text } = gm.hover;
      const xs = textWidth(assets.tiny, text) + 4;
      const ys = textHeight(assets.tiny, text) + 4;
      transBar(ctx, x, y, xs, ys, 0);
      drawBitmapText(ctx, assets.tiny, text, x + 2, y + 2, fontColors(rgb555(31, 31, 0)));
    }
  }

  function globIndexAt(x: number, y: number): number {
    const gm = globalMap;
    const usemap = gm?.result.usemap ? chrome.globmap?.picture(gm.result.usemap) : undefined;
    const ry = (y | 0) - 17;
    if (!usemap || ry < 0 || ry > 359) return -1;
    return usemap.pixels[ry * usemap.width + (x | 0)] ?? 0;
  }

  function onGlobalMapMouseMove(x: number, y: number): void {
    const gm = globalMap;
    const assets = chrome.globmap;
    if (!gm || !assets) return;
    const i = globIndexAt(x, y);
    if (i < 0) return;
    const entry = gm.result.index[i];
    const text = entry?.defined ? entry.text : null;
    if (entry?.defined && i > 0) world.prefetchMapMusic?.(entry.mapname);
    if (text) {
      const xs = textWidth(assets.tiny, text) + 4;
      gm.hover = { x: (x | 0) + xs > 639 ? 639 - xs : x | 0, y: (y | 0) - 17 + 60, text };
    } else gm.hover = null;
    draw();
  }

  function onGlobalMapMouseDown(e: MouseEvent, x: number, y: number): void {
    const gm = globalMap;
    if (!gm) return;
    if (e.button === 0 && y > 17 && y < 378) {
      const i = globIndexAt(x, y);
      if (i > 0 && gm.result.index[i]?.defined) {
        if (loadIndexMap(i)) return;
        backToGame();
        return;
      }
    }
    if (e.button === 2) {
      backToGame();
      return;
    }
    dispatchClick(e, x, y, CLK_GLOB_MAP, globMapProcs);
  }

  function loadIndexMap(index: number): boolean {
    const gm = globalMap;
    const sw = scriptWorld;
    if (!gm || !sw || !script) return false;
    const mapname = gm.result.index[index]!.mapname;
    if (gm.selectMode) {
      void wireAutomapFile(mapname);
      return true;
    }
    if (mapname === sw.fileName.toUpperCase()) return false;
    groupAllNow();
    const blocked = (sector: number): boolean => {
      const mw = mobWorld;
      if (!mw) return false;
      const first = mw.mobMap[sector] ?? 0;
      if (!first) return false;
      const m = mw.mobs[first - MOB_START];
      if (!m) return false;
      if (m.vlajky & ~MOB_PASSABLE) return true;
      return m.next ? (mw.mobs[m.next - MOB_START]?.vlajky ?? 0) & ~MOB_PASSABLE ? true : false : false;
    };
    const lv = findLeavePlace(state.map, state.sector, automappedOf(state.map), blocked);
    if (lv < 1) {
      setStatus(sw.systemTexts.get(121) ?? '');
      return false;
    }
    if (!globEvent(script, MAGLOB_LEAVEMAP, state.sector, state.direction)) return false;
    state = { ...state, sector: lv };
    levelLoading = true;
    void enterLevel({ name: mapname, startPos: 0, dir: 0 }).finally(() => {
      levelLoading = false;
      draw();
    });
    return false;
  }

  async function wireAutomapFile(mapfile: string): Promise<void> {
    const sw = scriptWorld;
    if (!sw) return;
    const c = sw.store.leaving.get(mapfile.toUpperCase()) ?? 0;
    if (c === 0) return;
    const loaded = await loadMap(mapfile.toUpperCase());
    if (!loaded) return;
    const saved = loadMapState(sw.store, mapfile.toUpperCase(), loaded.map);
    globalMap = null;
    automapView = initialAutomapView(loaded.map, c);
    syncKeyboardWiring();
    automapCtx = { map: loaded.map, sector: c, direction: 0, another: true, notes: (saved?.notes ?? []).map((n) => ({ ...n })), disables: 4 };
    draw();
  }

  const frame = new Frame();
  const frameImage = new ImageData(VIEW_WIDTH, VIEW_HEIGHT);
  function viewCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = VIEW_WIDTH;
    c.height = VIEW_HEIGHT;
    return c;
  }
  let currentView = viewCanvas();
  let previousView = viewCanvas();
  let viewTransition: { kind: TransitionKind; sign: 1 | -1; start: number; maxTicks: number } | null = null;

  function startViewTransition(kind: TransitionKind, sign: 1 | -1): void {
    if (!textures.raster) return;
    [previousView, currentView] = [currentView, previousView];
    const speed = kind === 'walk' ? settings.zoomSpeed : settings.turnSpeed;
    if (!speed) return;
    viewTransition = { kind, sign, start: performance.now(), maxTicks: 5 * speed };
  }

  function drawRasterView(raster: View3dTextures, grid: readonly ViewCell[]): void {
    const mobs = mobWorld ? { mobs: mobWorld.mobs, mobMap: mobWorld.mobMap, sprites: (m: Mob) => raster.mobs?.get(m.mobsName) } : undefined;
    const flySprite = (fly: Fly, smr: number) => {
      const itemNumber = fly.items[0] ?? 0;
      const picnum = world.items?.[itemNumber - 1]?.vLetu[(smr << 2) + fly.animPos] ?? 0;
      return picnum ? raster.fly?.get(picnum) : raster.item.get(itemNumber);
    };
    const shown = teleEffect && !teleEffect.moved ? teleEffect : teleEffect?.blank ? { sector: 0, direction: state.direction } : state;
    const viewSector = magicState.halucination ? magicState.halSector : shown.sector;
    const viewDirection = magicState.halucination ? magicState.halDir : shown.direction;
    const mw = mobWorld;
    const players = scenePlayers(shown.sector);
    seeMonster = false;
    if (setBlind() && !endGame) frame.fill(0);
    else
      renderScene(frame, {
        map: state.map,
        textures: raster,
        sector: viewSector,
        direction: viewDirection,
        animCounter: globalAnimCounter,
        ...(mobs ? { mobs } : {}),
        flies: visibleFlies,
        flySprite,
        spectxtrs: mobWorld?.spectxtrs ?? [],
        ...(players ? { players } : {}),
        trueSeeing: magicState.trueSeeing,
        showLives: magicState.showLives,
        label: drawSceneLabel,
        ...(mw
          ? {
              onMob: (i: number) => {
                checkMobStoned(mw, i);
                if (~(mw.mobs[i]?.vlajky ?? MOB_PASSABLE) & MOB_PASSABLE) seeMonster = true;
              },
            }
          : {}),
      });
    if (spellAnim) klicovaniAnm(frame.pixels, VIEW_WIDTH, spellAnim.player.buffer, spellAnim.mirror);
    frameImage.data.set(frame.toRgba(VIEW_HEIGHT));
    currentView.getContext('2d')?.putImageData(frameImage, 0, 0);
    ctx.putImageData(frameImage, VIEWPORT.x, VIEWPORT.y);
    boatSprite = false;
    if (script?.lodka && !setBlind()) {
      if (!battle && !spellAnim) boatSprite = true;
      else if (chrome.lodka) ctx.drawImage(imageDataToCanvas(chrome.lodka), 0, VIEWPORT.y + 301);
    }
    if (viewTransition) drawViewTransition(viewTransition);
    for (const cell of grid) drawMobs(cell);
  }

  const humanCache = new Map<string, ShadedTexture | undefined>();
  let bonesTexture: { fade: string; texture: ShadedTexture } | null = null;

  function humanTexture(m: Character, i: number): ShadedTexture | undefined {
    const humans = world.humans;
    if (!humans) return undefined;
    const spells = computeVlastnosti(m, worldItems(), i)[VLS.KOUZLA] ?? 0;
    const fade = state.map.fadeColor;
    const key = `${m.portraitIndex}|${m.female}|${m.wearing.join(',')}|${spells & 0x2001}|${fade.r},${fade.g},${fade.b}`;
    if (!humanCache.has(key)) {
      const pic = buildItemsWearing(m, spells, worldItems(), humans);
      let tex = pic ? shadedTexture(pic.width, pic.height, pic.indices, pic.palette, fade) : undefined;
      if (tex && pic?.stoned) tex = { ...tex, palettes: stonedPalette(tex.palettes) };
      humanCache.set(key, tex);
    }
    return humanCache.get(key);
  }

  function scenePlayers(viewSector: number): ScenePlayers | undefined {
    if (encounter || !world.humans) return undefined;
    const fade = state.map.fadeColor;
    const fadeKey = `${fade.r},${fade.g},${fade.b}`;
    const bones = world.humans.bones;
    if (bones?.palette && bonesTexture?.fade !== fadeKey) bonesTexture = { fade: fadeKey, texture: shadedTexture(bones.width, bones.height, bones.indices, bones.palette, fade) };
    const list = party.map((m, i) => {
      const sektor = m.sektor ?? state.sector;
      const lives = m.lives ?? 1;
      return { sektor, direction: m.direction ?? state.direction, lives, groupnum: m.groupnum ?? 1, name: m.name, texture: lives && sektor !== viewSector ? humanTexture(m, i) : undefined };
    });
    return { list, viewSector, bones: bonesTexture?.texture, showNames: settings.showNames, nameColor: (g) => BARVY_SKUPIN[g] ?? 0 };
  }

  function drawSceneLabel(l: SceneLabel): void {
    const font = chrome.automap?.litt5;
    if (!font) return;
    const sd = Math.trunc(textWidth(font, l.text) / 2);
    if (!(l.x - sd > 0 && l.x + sd < 639)) return;
    const pixels = frame.pixels;
    for (let y = Math.max(0, l.y - 10); y < Math.min(FRAME_ROWS, l.y); y++) {
      for (let x = Math.max(0, l.x - sd - 5); x < Math.min(VIEW_WIDTH, l.x + sd + 5); x++) pixels[y * VIEW_WIDTH + x] = (pixels[y * VIEW_WIDTH + x]! & 0x7bde) >> 1;
    }
    drawGlyphs16(pixels, VIEW_WIDTH, font, unicodeToKamenicky(l.text), l.x - (textWidth(font, l.text) >> 1), l.y - textHeight(font, l.text), fontColors(l.color));
  }

  function setBlind(): boolean {
    const items = worldItems();
    if (battle && (party[battle.selectPlayer]?.sektor ?? state.sector) === state.sector) return ((computeVlastnosti(party[battle.selectPlayer]!, items, battle.selectPlayer)[VLS.KOUZLA] ?? 0) & SPL_BLIND) !== 0;
    return !party.some((m, i) => (m.sektor ?? state.sector) === state.sector && !((computeVlastnosti(m, items, i)[VLS.KOUZLA] ?? 0) & SPL_BLIND));
  }

  function drawViewTransition(transition: { kind: TransitionKind; sign: 1 | -1; start: number; maxTicks: number }): void {
    const phase = transitionPhase(((performance.now() - transition.start) * TIMERSPEED) / settings.timerspeed, transition.maxTicks);
    if (phase >= 1) {
      viewTransition = null;
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height);
    ctx.clip();
    for (const blit of transitionBlits(transition.kind, transition.sign * phase)) {
      if (blit.from.w <= 0 || blit.from.h <= 0 || blit.to.w <= 0 || blit.to.h <= 0) continue;
      ctx.globalAlpha = blit.alpha;
      ctx.drawImage(blit.source === 'old' ? previousView : currentView, blit.from.x, blit.from.y, blit.from.w, blit.from.h, VIEWPORT.x + blit.to.x, VIEWPORT.y + blit.to.y, blit.to.w, blit.to.h);
    }
    ctx.restore();
  }

  function drawCanvasView(grid: readonly ViewCell[]): void {
    // Sky-colored, not black: drawFloorCeilBase's single fallback split (see
    // its own comment) is derived from the *nearest* center-column cell, so
    // a farther no-ceiling cell newly exposed through an opened passage
    // (e.g. looking through the open forest door into the ceiling-less
    // sector beyond) isn't covered by it and falls through to this base
    // fill — matches the same '#223' used for an ordinary missing-ceiling
    // fallback instead of reading as a stark rendering hole.
    ctx.fillStyle = '#223';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const centerColumn = grid.filter((cell) => cell.lateral === 0).sort((a, b) => a.depth - b.depth);
    const nearestCell = centerColumn[0];
    if (nearestCell) drawFloorCeilBase(nearestCell, centerColumn.length);

    // Farthest first, so a nearer transparent wall's colorkey-punched gaps
    // reveal whatever farther geometry was already painted behind it.
    const byDepthDescending = [...grid].sort((a, b) => b.depth - a.depth || Math.abs(b.lateral) - Math.abs(a.lateral));
    for (const cell of byDepthDescending) {
      drawFloorCeilCell(cell, 0);
      drawFloorCeilCell(cell, 1);
      drawSideWalls(cell);
      drawFrontWall(cell);
    }
    for (const cell of byDepthDescending) {
      drawFloorItems(cell);
      drawMobs(cell);
    }
  }

  function wireEndGame(): void {
    if (endGame) return;
    if (battle) konecKola(battle);
    else konecKolaOutside();
    battle = null;
    syncKeyboardWiring();
    if (mobWorld) {
      for (const m of mobWorld.mobs) if (m.vlajky & MOB_LIVE_FLAG) m.vlajky &= ~MOB_IN_BATTLE;
      mobWorld.battle = false;
      delete mobWorld.combat;
    }
    const away = party.find((m) => (m.lives ?? 1) && (m.sektor ?? 0) < 0 && m.inmap);
    if (away && script) {
      curGroup = away.groupnum ?? 1;
      groupAllNow();
      if (!globEvent(script, MAGLOB_LEAVEMAP, state.sector, state.direction)) return;
      script.pendingLevel = { name: away.inmap!, startPos: -(away.sektor ?? 0), dir: away.direction ?? 0 };
      return;
    }
    endGame = { phase: 'dead', wait: 0, hover: -1 };
    syncKeyboardWiring();
    if (script) {
      buildPlayerMap(script);
      globEvent(script, MAGLOB_ONDEADALL, state.sector, state.direction);
      const ev = scriptWorld?.globals.events[MAGLOB_ONDEADALL];
      if (ev) {
        ev.sector = 0;
        ev.side = 0;
      }
    }
  }

  function konecKolaOutside(): void {
    const items = worldItems();
    withParty((fighters) => {
      for (const h of fighters) {
        h.program = [];
        h.programovano = 0;
        if (h.vlastnosti[VLS.KOUZLA]! & 0x100 && h.lives) h.lives += 3;
        playerCheckDeath(h, false, true, items);
        if (h.lives > h.vlastnosti[VLS.MAXHIT]!) h.lives = h.vlastnosti[VLS.MAXHIT]!;
      }
    });
    for (const m of mobWorld?.mobs ?? []) {
      if (m.vlajky & MOB_LIVE_FLAG && m.vlastnosti[VLS.KOUZLA]! & 0x100) m.lives = Math.min(m.vlastnosti[VLS.MAXHIT]!, m.lives + 3);
    }
    autoGroupNow();
    battleRoundEnd();
  }

  function drawEndGame(): void {
    if (!endGame) return;
    if (endGame.phase === 'dead') {
      transBar(ctx, 0, 0, 640, 480, 0);
      const font = chrome.bold;
      if (!font) return;
      let y = 160;
      for (const line of zalamovani(font, texty(65), 440).lines) {
        drawAlignedText(ctx, font, line, 320, y, 1, 1, fontColors(rgb555(31, 31, 31) | BG_BLEND));
        y += 2 * textHeight(font, line);
      }
    }
  }

  const endGameProcs: Partial<Record<EndGameProc, ClkProc>> = {
    clk_goon: () => {
      sendKey(13);
      return true;
    },
    empty_clk: () => true,
  };

  function onEndGameMouseDown(e: MouseEvent, x: number, y: number): void {
    const eg = endGame;
    if (!eg) return;
    if (eg.phase === 'dead') {
      dispatchClick(e, x, y, eg.wait >= 3 ? CLK_END_GAME : MAP_DISABLED, endGameProcs);
      return;
    }
    onSaveLoadMouseDown(e, x, y);
  }

  function drawEnding(): void {
    if (!ending) return;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height);
    ctx.fillStyle = ending === 'victory' ? '#e8d48a' : '#e06060';
    ctx.font = '20px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = ending === 'victory' ? (world.endings?.victory ?? 'Konec hry.') : (world.endings?.defeat ?? 'Družina padla.');
    ctx.fillText(text, VIEWPORT.x + VIEWPORT.width / 2, VIEWPORT.y + VIEWPORT.height / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  function holdsItem(item: number): boolean {
    if (heldItem?.some((held) => Math.abs(held) === item)) return true;
    return party.some((member) => member.inv.includes(item) || member.wearing.includes(item));
  }

  let lockCancelled = false;

  const macroHost: MacroHost = {
    sideFlags: (side) => state.map.sides[side]?.flags ?? 0,
    monsterInGame: () => (encounter ? aliveMobs(encounter).length > 0 : false),
    monsterInRoom: (sector) => (encounter ? mobsInSector(encounter, sector).length > 0 : false),
    haveItem: holdsItem,
    testFlag: () => false,
    random100: () => Math.floor(Math.random() * 100),
    lastSendAction: 0,
    exec: (action: MacroAction, side: number) => execMacro(action, side),
  };

  function execMacro(action: MacroAction, side: number): boolean | void {
    if (action.action === MA.TEXTL) {
      setStatus(levelTexts.get(textIndex(action)) ?? '');
      return;
    }
    if (action.action === MA.SENDA) {
      const view = new DataView(action.data.buffer, action.data.byteOffset, action.data.byteLength);
      runConfiguredAction(state.map, view.getUint16(4, true), view.getUint16(6, true), view.getUint16(8, true));
      return;
    }
    if (action.action === MA.LOCK) {
      const { parm1 } = twoParms(action);
      if (holdsItem(parm1)) return false;
      lockCancelled = true;
      if (world.macros) runMacros(world.macros.table, world.macros.states, side, MC.LOCKINFO, macroHost);
      return true;
    }
    if (action.action === MA.ENDGM) {
      ending = 'victory';
      return true;
    }
  }

  function runSideMacros(side: number, flags: number): void {
    if (world.macros) runMacros(world.macros.table, world.macros.states, side, flags, macroHost);
  }

  function describe(event: EncounterEvent): string {
    const name = (member: number) => party[member]?.name ?? '';
    switch (event.kind) {
      case 'mobHit':
        return `${event.mob.name} zraní: ${name(event.member)} -${event.damage}`;
      case 'mobMiss':
        return `${event.mob.name} minul: ${name(event.member)}`;
      case 'memberHit':
        return event.killed ? `${name(event.member)} skolil: ${event.mob.name}` : `${name(event.member)} zasáhl: ${event.mob.name} -${event.damage}`;
      case 'memberMiss':
        return `${name(event.member)} minul: ${event.mob.name}`;
      case 'noTarget':
        return `${name(event.member)}: není na koho útočit.`;
      case 'mobMoved':
        return '';
    }
  }

  function attackWith(member: number): void {
    if (!encounter || ending) return;
    const event = partyAttack(encounter, state.map, state.sector, state.direction, member);
    if (!event) return;
    setStatus(describe(event));
    draw();
  }

  function consumeHeld(member: number): boolean {
    const item = heldItem?.length === 1 ? heldItem[0] : undefined;
    const consumable = item !== undefined ? world.consumables?.get(item) : undefined;
    if (!consumable || !encounter) return false;
    if (consumable.gold) {
      encounter.gold += consumable.gold;
      setStatus(`Zlato +${consumable.gold}`);
    }
    if (consumable.heal) {
      const healed = healMember(encounter, member, consumable.heal);
      if (healed <= 0) return false;
      setStatus(`${party[member]?.name ?? ''} +${healed} životů`);
    }
    heldItem = null;
    draw();
    return true;
  }

  // engine1.c's own picked_item cursor draw: the held group's real (first,
  // always-positive) item follows the mouse until it's dropped back on the
  // floor or deposited into a party member.
  function drawHeldItemCursor(): void {
    const region = cursorRegion(cursorX, cursorY);
    mouseSetCursor(region ?? defaultMsCursor());
  }

  const itemCursors = new Map<ImageData, CursorImage>();
  let zareCursor: CursorImage | null = null;

  function defaultMsCursor(): number | CursorImage {
    if (battle?.phase === 'running') return H_MS_SOUBOJ;
    if (runeUi?.mode === 'who' || dialogUi?.mode === 'who' || spellCast || globalMap?.selectMode) return H_MS_WHO;
    if (globalMap?.hover) return (zareCursor ??= fingerCursor(H_MS_ZARE, 5, 5)) ?? H_MS_DEFAULT;
    const itemNumber = heldItem?.[0];
    if (itemNumber === undefined) return H_MS_DEFAULT;
    const ikona = world.items?.[Math.abs(itemNumber) - 1]?.ikona;
    const image = (ikona !== undefined ? inventoryAssets.icon?.(ikona) : undefined) ?? textures.item.get(itemNumber);
    if (!image) return H_MS_DEFAULT;
    let c = itemCursors.get(image);
    if (!c) itemCursors.set(image, (c = itemCursor(toDrawable(image))));
    return c;
  }

  const gameClkProcs: Partial<Record<GameProc, ClkProc>> = {
    clk_group_all: () => {
      unwireOverlay();
      groupAllNow();
      draw();
      return true;
    },
    go_map: () => {
      spellCast = false;
      if (automapCtx?.another) {
        closeAutomap();
        return true;
      }
      sendKey(15 << 8);
      return true;
    },
    go_book: () => {
      goBook();
      return true;
    },
    game_setup: () => {
      gameSetup();
      return true;
    },
    konec: () => {
      konec();
      return true;
    },
    clk_saveload: (id) => {
      clkSaveload(id);
      return true;
    },
    clk_sleep: () => {
      clkSleep();
      return true;
    },
  };

  let clickEvent: MouseEvent | null = null;
  const STEP_BUTTONS: Record<number, ArrowButton> = { [H_SIPKY_S]: 'forward', [H_SIPKY_SZ]: 'turnLeft', [H_SIPKY_Z]: 'strafeLeft', [H_SIPKY_J]: 'back', [H_SIPKY_SV]: 'turnRight', [H_SIPKY_V]: 'strafeRight' };

  function clkStep(id: number): boolean {
    spellCast = false;
    const button = STEP_BUTTONS[id];
    if (!button) return false;
    applyArrow(button);
    return true;
  }

  function clkEnter(): boolean {
    sendKey(28 << 8);
    return false;
  }

  const mainViewProcs: Partial<Record<MainViewProc, ClkProc>> = {
    clk_step: (id) => clkStep(id),
    clk_enter: () => clkEnter(),
    clk_fly_cursor: (_id, _xa, _ya, xr, yr) => {
      clkFlyCursor(xr, yr);
      return true;
    },
    pick_item_: (id, xa, ya) => {
      if (!pickItem(id, xa, ya, clickEvent?.ctrlKey ?? false)) return false;
      afterScriptEvent();
      draw();
      return true;
    },
    clk_touch: (_id, _xa, _ya, xr, yr) => {
      spellCast = false;
      const side = state.map.sides[state.sector * 4 + state.direction];
      if ((side?.oblouk ?? 0) & 0x10 && clkTouchVyk(xr, yr)) {
        draw();
        return true;
      }
      const area = clkTouchArea();
      if (!area || !(area.x1 <= xr && xr <= area.x2 && area.y1 <= yr && yr <= area.y2)) return false;
      scriptTouch();
      draw();
      return touchExt();
    },
    clk_throw: (_id, _xa, _ya, xr, yr) => {
      const ctx = flyContext();
      if (!heldItem || !ctx) return false;
      throwFly(ctx, heldItem, xr, yr, false, selected + 1);
      heldItem = null;
      draw();
      return true;
    },
    clk_mob_alter: () => clkMobAlter(),
    sing_song_clk: (_id, xa, ya) => {
      if (!singSongClk(xa, ya, clickEvent?.button === 0 ? 'press' : 'other')) return false;
      draw();
      return true;
    },
    start_invetory: (_id, xa, ya) => startInvetory(xa, ya),
    spell_casting: () => {
      if (!heldItem) spellCast = true;
      return true;
    },
  };

  function startInvetory(xa: number, ya: number): boolean {
    if (automapCtx?.another) closeAutomap();
    if (fluteBar || statusText || bottRune) {
      clearBott();
      return true;
    }
    const slot = partySlotAt(xa, ya);
    if (slot === null || !party[slot]) return false;
    const off = (party[slot].sektor ?? state.sector) !== state.sector;
    if (clickEvent?.button === 0) {
      if (clickEvent.ctrlKey) {
        if (!off) {
          addToGroupMember(slot);
          zmenSkupinuMember(slot);
        }
        draw();
        return true;
      }
      if (battle && battle.selectPlayer !== slot && battle.selectPlayer !== -1 && !heldItem && !(inventoryOpen && battle.phase === 'armor')) {
        battle.selectPlayer = slot;
        if (mobWorld?.combat) mobWorld.combat.selectPlayer = slot;
        zmenSkupinuMember(slot);
        draw();
        if (!inventoryOpen) return true;
      }
      if ((party[slot].groupnum ?? 1) !== curGroup || spellCast) {
        if (heldItem && off) return false;
        if (spellCast && !off) {
          spellCast = false;
          wireFlyCasting(slot);
          draw();
          return true;
        }
        zmenSkupinuMember(slot);
        if (!battle && !inventoryOpen && !automapView && !globalMap && !saveLoad && (party[slot].groupnum ?? 1)) {
          draw();
          return true;
        }
      }
      if (!(party[slot].groupnum ?? 1) && off) return true;
      if (!inventoryOpen) unwireOverlay();
      openInventory(slot);
      draw();
      return false;
    }
    if (!heldItem) return false;
    const member = party[slot];
    if (!off && !characterIsDemon(member)) {
      const { character, leftover } = depositItems(member, heldItem, world.items ?? [], neprezbrojit());
      party = party.map((m, idx) => (idx === slot ? character : m));
      heldItem = leftover.length > 0 ? [...leftover] : null;
    }
    if (inventoryOpen) openInventory(selected);
    draw();
    return true;
  }

  function clearBott(): void {
    fluteBar = false;
    statusText = '';
    bottRune = null;
    deleteFromTimer(timers, TM_BOTT_MESSAGE);
    draw();
  }

  const soubojeProcs: Partial<Record<SoubojeProc, ClkProc>> = {
    go_map: () => gameClkProcs.go_map!(-1, 0, 0, 0, 0),
    game_setup: () => gameClkProcs.game_setup!(-1, 0, 0, 0, 0),
    konec: () => gameClkProcs.konec!(-1, 0, 0, 0, 0),
    clk_saveload: (id) => gameClkProcs.clk_saveload!(id, 0, 0, 0, 0),
    go_book: () => gameClkProcs.go_book!(-1, 0, 0, 0, 0),
    mask_click: (_id, xa, ya) => {
      const d = battleMaskAt(xa, ya);
      if (d) pressBattleButton(d);
      else clearBott();
      return true;
    },
    pick_item_: (id, xa, ya, xr, yr) => mainViewProcs.pick_item_!(id, xa, ya, xr, yr),
    souboje_clk_throw: (_id, xa, ya) => {
      if (!battle || heldItem?.length !== 1 || !addThrow(battle, heldItem[0]!, xa, ya)) return false;
      heldItem = null;
      syncFighters();
      draw();
      return true;
    },
    clk_fly_cursor: (_id, _xa, _ya, xr) => {
      if (spellCast) {
        spellCast = false;
        draw();
        return true;
      }
      if (xr < 160) soubojeTurn(-1, clickEvent?.shiftKey ?? false);
      else if (xr > 480) soubojeTurn(1, clickEvent?.shiftKey ?? false);
      else return false;
      return true;
    },
    start_invetory: (_id, xa, ya) => startInvetory(xa, ya),
  };

  const presunProcs: Partial<Record<PresunProc, ClkProc>> = {
    clk_step: (id) => clkStep(id),
    clk_battle_touch: (id, xa, ya, xr, yr) => {
      if (script) script.sideTouched = false;
      const r = mainViewProcs.clk_touch!(id, xa, ya, xr, yr);
      if (script?.sideTouched) clkEnter();
      return r;
    },
    clk_saveload: (id) => gameClkProcs.clk_saveload!(id, 0, 0, 0, 0),
    konec: () => gameClkProcs.konec!(-1, 0, 0, 0, 0),
    clk_enter: () => clkEnter(),
    empty_clk: () => true,
  };

  function cursorRegion(x: number, y: number): number | null {
    const inside = (r: readonly number[]) => x >= r[0]! && x <= r[2]! && y >= r[1]! && y <= r[3]!;
    const region = <P extends string>(map: readonly ClkEntry<P>[]): number | null => {
      const r = msClicker(Math.floor(x), Math.floor(y), MS_EVENT_MOUSE_MOVE, map, GAME_CLK_MAP, -1);
      return r.cursor === -1 ? null : r.cursor;
    };
    if (messageBox) return region(messageClickMap(messageBox.win));
    if (endGame?.phase === 'dead') return region(endGame.wait >= 3 ? CLK_END_GAME : MAP_DISABLED);
    if (saveLoad) return region(saveLoadClickMap(saveLoad));
    if (bookOpen) return region(CLK_KNIHA);
    if (setup) return region(CLK_SETUP);
    if (inventoryOpen) return region(CLK_INV_VIEW);
    if (teleportPick) return region(CLK_TELEPORT_VIEW);
    if (automapView) return region(CLK_MAP_VIEW);
    if (globalMap) return region(CLK_GLOB_MAP);
    if (shopUi) return region(CLK_SHOP);
    if (dialogUi) return region(dialogUi.mode === 'who' ? CLK_DLG_WHO : CLK_DIALOG);
    if (battle?.phase === 'moving') return ARROWS_CLK.some(inside) || TOPBAR_CLK.slice(3, 6).some(inside) ? H_MS_DEFAULT : null;
    if (battle) return TOPBAR_CLK.slice(0, 6).some(inside) ? H_MS_DEFAULT : null;
    return region(CLK_MAIN_VIEW);
  }

  function playTimeNow(): number {
    return (scriptWorld?.playTime ?? 0) + Math.trunc(performance.now() / 1000) - loadGameTime;
  }

  function buildSave(): DungeonSave {
    const base = { mapName: state.map.mapName, sector: state.sector, direction: state.direction, party, settings: saveSettingsOf(settings) };
    if (!scriptWorld) return base;
    return {
      ...base,
      fileName: scriptWorld.fileName,
      curGroup,
      script: {
        flags: [...scriptWorld.globals.flags],
        store: serializeStore(scriptWorld.store),
        gameTime: scriptWorld.globals.gameTime,
        sleepTicks: scriptWorld.globals.sleepTicks,
        money: scriptWorld.globals.money,
        runes: [...scriptWorld.globals.runes],
        events: scriptWorld.globals.events.map((e) => ({ ...e })),
        spells: saveSpells(magicState),
        showLives: magicState.showLives,
        book: scriptWorld.book?.save() ?? null,
        enableGlmap: scriptWorld.globals.enableGlmap ?? false,
        ...(scriptWorld.dialogs ? { dialog: saveDialogInfo(scriptWorld.dialogs) } : {}),
        ...(scriptWorld.shops ? { shops: saveShops(scriptWorld.shops) } : {}),
        items: (world.items ?? []).slice(itCountOrgn).map((it) => structuredClone(it)),
        destroyed: [...(scriptWorld.globals.destroyed ?? [])],
        picked: heldItem ? [...heldItem] : null,
        story: scriptWorld.story ?? '',
        playTime: playTimeNow(),
      },
    };
  }

  function saveGameNow(slotId: number, name: string, isAutosave: boolean): void {
    snapshotMap();
    const { ok } = saveGameFile(slotId, name, isAutosave, buildSave());
    if (!ok && !isAutosave) message(['Failed to create savegame', texty(80)], '', 0, 0, () => playFxAt(FX_SAVE));
    else playFxAt(FX_SAVE);
  }

  function doAutosave(): void {
    if (!scriptWorld) return;
    const name = defaultGameName(state.map.mapName, playTimeNow());
    const fileName = scriptWorld.fileName;
    doAutosaveCleanup(party.some((p) => p.lives === 0 && (p.inmap ?? fileName) === fileName));
    saveGameNow(getSaveGameSlotId(), name, true);
  }

  function autosave(): void {
    if (settings.autosave) doAutosave();
  }

  function loadSave(save: DungeonSave): boolean {
    if (!scriptWorld || !save.fileName || levelLoading) return false;
    if (battle) konecKola(battle);
    battle = null;
    syncKeyboardWiring();
    const restored = deserializeStore(save.script?.store);
    scriptWorld.store.maps = restored.maps;
    scriptWorld.store.leaving = restored.leaving;
    scriptWorld.globals.flags.fill(0);
    scriptWorld.globals.flags.set((save.script?.flags ?? []).slice(0, scriptWorld.globals.flags.length));
    restoreGlobals(scriptWorld, save.script);
    scriptWorld.book?.load(save.script?.book);
    if (scriptWorld.dialogs) loadDialogInfo(scriptWorld.dialogs, save.script?.dialog);
    if (scriptWorld.shops) loadSavedShops(scriptWorld.shops, save.script?.shops);
    scriptWorld.story = save.script?.story ?? '';
    scriptWorld.playTime = save.script?.playTime ?? 0;
    loadGameTime = Math.trunc(performance.now() / 1000);
    loadSettingsInto(settings, save.settings);
    applySettings();
    party = save.party;
    curGroup = save.curGroup ?? 1;
    const items = (world.items ?? []) as ItemDef[];
    items.length = itCountOrgn;
    items.push(...(save.script?.items ?? []));
    heldItem = save.script?.picked ? [...save.script.picked] : null;
    applySavedSpells(save.script?.showLives);
    saveLoad = null;
    endGame = null;
    dialogUi = null;
    dialogVm = null;
    if (shopUi) statsMode = oldStatsMode;
    shopUi = null;
    inventoryOpen = false;
    automapView = null;
    globalMap = null;
    syncKeyboardWiring();
    levelLoading = true;
    void enterLevel({ name: save.fileName, startPos: save.sector, dir: save.direction }, false).finally(() => {
      levelLoading = false;
      draw();
    });
    return true;
  }

  function readStoryFor(file: string | null): string | null {
    if (file === null) return scriptWorld?.story || null;
    const save = readSaveFile(file)?.save;
    if (save?.fileName && saveLoad && !saveLoad.force) world.prefetchMapMusic?.(save.fileName, 'load');
    return save?.script?.story || null;
  }

  function wireSaveLoad(mode: number): void {
    const list = getAllSavegames(getCurrentCampaign(), (mode & 1) === 1).map((e) => ({ file: e.file, name: getSavegameName(e.file, texty(75)), autosave: e.autosave }));
    muteAllTracks();
    saveLoad = openSaveLoad(mode, list, texty(75));
    syncKeyboardWiring();
    draw();
  }

  function clkSaveload(id: number): void {
    if (id && battle) {
      setStatus(texty(81));
      draw();
      return;
    }
    if (id && script && !globEvent(script, MAGLOB_CLICKSAVE, state.sector, state.direction)) return;
    unwireOverlay();
    wireSaveLoad(id ? SAVELOAD_SAVE : SAVELOAD_LOAD);
  }

  function closeSaveLoad(): void {
    saveLoad = null;
    syncKeyboardWiring();
    recalcVolumes();
    draw();
  }

  function saveAsDialog(pos: number): void {
    if (!saveLoad) return;
    const slot = saveLoad.slots[pos];
    const todel = slot?.file ?? null;
    const name = todel && slot ? slot.name : defaultGameName(state.map.mapName, playTimeNow());
    askSaveDialog(name, todel);
  }

  function askSaveDialog(name: string, todel: string | null): void {
    if (!chrome.bold) return;
    const a: AskSaveState = { win: null, todel, screen: saveLoad, outer: askSave };
    const saveDialogKeyboards = (m: GuiMsg): void => {
      if (m.msg === GUI_E_KEYBOARD) {
        const c = (m.key ?? 0) & 0xff;
        if (c === 13) {
          gui.gotoControl(30);
          gui.terminateGui();
        } else if (c === 27) {
          gui.gotoControl(20);
          gui.terminateGui();
        }
      }
      if (m.msg === GUI_E_MOUSE && m.ms && m.ms.eventType & GUI_RRELEASE) {
        gui.gotoControl(20);
        gui.terminateGui();
      }
    };
    askSave = a;
    syncKeyboardWiring();
    a.win = askSaveWindow(gui, chrome.bold, chrome.wintxtr, texty, name, 100, todel !== null);
    gui.gotoControl(10);
    gui.tree.add(GUI_E_KEYBOARD, saveDialogKeyboards);
    gui.tree.add(GUI_E_MOUSE, saveDialogKeyboards);
    gui.escape(() => {
      gui.tree.remove(GUI_E_KEYBOARD, saveDialogKeyboards);
      gui.tree.remove(GUI_E_MOUSE, saveDialogKeyboards);
      const v = gui.getValue(0, 10);
      const out = v ? applyBytes(name, v) : name;
      const id = gui.oAktual?.id;
      const r = id === 40 ? 2 : id === 30 ? 1 : 0;
      gui.closeCurrent();
      finishAskSave(a, r, out);
    });
    draw();
  }

  function finishAskSave(a: AskSaveState, r: number, name: string): void {
    askSave = a.outer;
    syncKeyboardWiring();
    if (r === 1) {
      saveGameNow(getSaveGameSlotId(), name, false);
      if (a.todel) removeSaveFile(a.todel);
      closeSaveLoad();
      return;
    }
    if (r === 2 && a.todel) removeSaveFile(a.todel);
    wireSaveLoad(SAVELOAD_SAVE);
  }

  function loadSavePosIngame(pos: number): void {
    const file = saveLoad?.slots[pos]?.file;
    const save = file ? loadGameFile(file) : null;
    if (save && loadSave(save)) return;
    message([texty(79), texty(80)], '', 0, 0, () => {
      if (saveLoad) saveLoad.clickMode = SAVELOAD_ERROR;
      draw();
    });
  }

  function onSaveLoadAction(a: SaveLoadAction): void {
    switch (a.kind) {
      case 'none':
        return;
      case 'redraw':
        draw();
        return;
      case 'save':
        saveAsDialog(a.pos);
        return;
      case 'load':
        loadSavePosIngame(a.pos);
        return;
      case 'close':
        closeSaveLoad();
        return;
      case 'switch':
        clkSaveload(a.save ? 1 : 0);
        return;
      case 'back':
        dispose();
        resolveResult();
        return;
      case 'konec':
        konec();
        return;
      case 'setup':
        closeSaveLoad();
        gameSetup();
        return;
      case 'book':
        closeSaveLoad();
        goBook();
        return;
      case 'map':
        closeSaveLoad();
        openAutomap();
        return;
      case 'sleep':
        closeSaveLoad();
        clkSleep();
        return;
      case 'inventory': {
        closeSaveLoad();
        const slot = partySlotAt(a.x, a.y);
        if (slot !== null) openInventory(slot);
        draw();
        return;
      }
    }
  }

  function onSaveLoadMouseDown(e: MouseEvent, x: number, y: number): void {
    const sl = saveLoad;
    if (!sl) return;
    dispatchClick(e, x, y, saveLoadClickMap(sl), saveLoadProcs);
  }

  function saveLoadClickMap(sl: SaveLoadScreen): readonly ClkEntry<SaveLoadProc>[] {
    if (sl.clickMode === SAVELOAD_ERROR) return CLK_LOAD_ERROR;
    return sl.force ? CLK_SAVE : CLK_LOAD;
  }

  function saveLoadSlotProc(yr: number, act: (id: number, sl: SaveLoadScreen) => boolean): boolean {
    const sl = saveLoad;
    if (!sl) return true;
    const id = brightSlot(sl, yr - 18, chrome.font6, readStoryFor);
    if (clickEvent?.button !== 0 || !act(id, sl)) draw();
    return true;
  }

  const saveLoadProcs: Partial<Record<SaveLoadProc, ClkProc>> = {
    clk_load_proc: (_id, _xa, _ya, _xr, yr) =>
      saveLoadSlotProc(yr, (id, sl) => {
        if (id < 0 || id >= sl.slots.length) return false;
        loadSavePosIngame(id);
        return true;
      }),
    clk_save_proc: (_id, _xa, _ya, _xr, yr) =>
      saveLoadSlotProc(yr, (id) => {
        if (id < 0) return false;
        saveAsDialog(id);
        return true;
      }),
    updown_scroll: (id, xa, ya) => {
      const sl = saveLoad;
      if (!sl || !updownScroll(sl, id)) return false;
      sl.hold = { id, x: xa, y: ya };
      draw();
      return true;
    },
    start_invetory: (_id, xa, ya) => startInvetory(xa, ya),
    go_map: (id, xa, ya, xr, yr) => gameClkProcs.go_map!(id, xa, ya, xr, yr),
    go_book: (id, xa, ya, xr, yr) => gameClkProcs.go_book!(id, xa, ya, xr, yr),
    game_setup: (id, xa, ya, xr, yr) => gameClkProcs.game_setup!(id, xa, ya, xr, yr),
    konec: (id, xa, ya, xr, yr) => gameClkProcs.konec!(id, xa, ya, xr, yr),
    clk_saveload: (id, xa, ya, xr, yr) => gameClkProcs.clk_saveload!(id, xa, ya, xr, yr),
    clk_sleep: (id, xa, ya, xr, yr) => gameClkProcs.clk_sleep!(id, xa, ya, xr, yr),
    close_saveload: () => {
      if (clickEvent?.button === 2) closeSaveLoad();
      return true;
    },
    clk_load_konec: () => {
      dispose();
      resolveResult();
      return true;
    },
    empty_clk: () => true,
  };

  function onSaveLoadMouseUp(): void {
    const sl = saveLoad;
    if (!sl) return;
    saveLoadMouseUp(sl);
  }

  function askSaveBehind(a: AskSaveState): boolean {
    return saveLoad === a.screen && !inventoryOpen && !setup && !bookOpen;
  }

  function saveloadKeyboard(c: number): void {
    const sl = saveLoad;
    if (!sl) return;
    onSaveLoadAction(saveLoadKey(sl, c, chrome.font6, readStoryFor));
  }


  function drawSaveLoadScreen(): void {
    if (!saveLoad) return;
    drawTopBar();
    if (endGame) transBar(ctx, 0, 0, 640, TOPBAR_HEIGHT, 0);
    drawSaveLoad(ctx, saveLoad, { ...(chrome.saveload ? { saveload: chrome.saveload } : {}), ...(chrome.svitek ? { svitek: chrome.svitek } : {}), ...(chrome.bold ? { bold: chrome.bold } : {}), ...(chrome.litt5 ? { litt5: chrome.litt5 } : {}), ...(chrome.font6 ? { font6: chrome.font6 } : {}) });
    drawBottomBar();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, TOPBAR_HEIGHT, canvas.width, 1);
    paintGui();
    drawHeldItemCursor();
  }

  function itemInfo(id: number): InfoBox | null {
    const items = world.items;
    const it = items?.[Math.abs(id) - 1];
    const character = party[selected];
    if (!items || !it || !character) return null;
    const price = shopPriceSuffix(curShop, Math.abs(id));
    return {
      title: price !== null ? `${it.jmeno} (${price})` : it.jmeno,
      description: it.popis,
      requirements: itemRequirements(items, Math.abs(id), texty),
      warn: !canWear(computeVlastnosti(character, items, selected), items, Math.abs(id)),
    };
  }

  function updateInventoryInfo(x: number, y: number): void {
    const character = party[selected];
    if (heldItem) {
      info = y <= BOTTOM_BAR.y ? itemInfo(heldItem[0]!) : null;
      return;
    }
    if (statsMode || !character || !rectContains(BAG_RECT, x, y)) {
      info = null;
      return;
    }
    const pos = bagSlotAt(x - INV_X, y - INV_Y);
    const id = pos < character.invSize ? (character.inv[pos] ?? 0) : 0;
    info = id ? itemInfo(id) : null;
  }

  function applyInventory(result: InventoryResult | null, sound?: string): void {
    if (!result) return;
    party = party.map((m, i) => (i === selected ? result.character : m));
    heldItem = result.held ? [...result.held] : null;
    for (const group of result.dropped) {
      if (script) pushItem(script, state.sector, state.direction, group);
      else putBackFloorItem(state.map, state.sector, state.direction, 0, group);
    }
    if (result.used) useItem(result.used);
    else if (sound) playAtChannel(sound, sound === 'PUT_INV.WAV' ? 0 : 1);
  }

  function characterIsDemon(c: Character): boolean {
    return ((c.stareVls?.[VLS.KOUZLA] ?? 0) & SPL_DEMON) !== 0;
  }

  function demonOrStoned(c: Character, i: number): boolean {
    return characterIsDemon(c) || ((computeVlastnosti(c, world.items ?? [], i)[VLS.KOUZLA] ?? 0) & SPL_STONED) !== 0;
  }

  function neprezbrojit(): boolean {
    return battle !== null && (battle.phase !== 'armor' || battle.movingPlayer !== selected);
  }

  function thingCast(spell: number, member: number): void {
    const fighters = mobWorld?.combat?.fighters;
    if (fighters) {
      fighters.forEach((f, i) => {
        const m = party[i];
        if (m) {
          f.character = m;
          f.jidlo = m.jidlo ?? f.jidlo;
          f.voda = m.voda ?? f.voda;
        }
        recalcFighter(f, world.items ?? []);
      });
    }
    withMagic((g) => magicThingCast(g, spell, member, state.sector, null, true));
  }

  function useItem(used: ItemUse): void {
    const items = (script?.items ?? world.items ?? []) as ItemDef[];
    const it = items[used.item - 1];
    if (!it) return;
    switch (used.kind) {
      case 'quaff':
        thingCast(it.spell, selected);
        playAtChannel('LEKTVAR.WAV', 1);
        destroyItems(items, [used.item]);
        break;
      case 'eat':
        playAtChannel('JIDLO.WAV', 1);
        if (it.magie > 0) thingCast(it.spell, selected);
        destroyItems(items, [used.item]);
        break;
      case 'drink':
        playAtChannel('LEKTVAR.WAV', 1);
        if (it.magie > 0) thingCast(it.spell, selected);
        destroyItems(items, [used.item]);
        break;
      case 'flute': {
        bottDrawFletna();
        const member = party[selected];
        if (!member || !heldItem || characterIsDemon(member)) break;
        const { character, leftover } = depositItems(member, heldItem, items, neprezbrojit());
        party = party.map((m, i) => (i === selected ? character : m));
        heldItem = leftover.length > 0 ? [...leftover] : null;
        scriptHost.placePicked();
        break;
      }
    }
  }

  let plusPressed: { x: number; y: number } | null = null;

  function vlsClick(x: number, y: number): void {
    const character = party[selected];
    const fonts = inventoryAssets.sheetFonts;
    if (!character || !fonts || !character.bonusPoints) return;
    const rects = plusButtonRects(fonts, character);
    for (const [stat, rect] of Object.entries(rects) as [keyof typeof rects, { x: number; y: number; width: number; height: number }][]) {
      if (x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height) {
        const spent = spendBonusPoint(character, stat, world.items ?? [], selected);
        if (spent.bonusPoints < character.bonusPoints) plusPressed = { x: rect.x, y: rect.y };
        party = party.map((m, i) => (i === selected ? spent : m));
        addToTimer(timers, -1, 6, 1, () => {
          plusPressed = null;
          draw();
        });
      }
    }
  }

  function ulozSip(fastKey: boolean): void {
    const character = party[selected];
    if (!character || characterIsDemon(character)) return;
    applyInventory(ulozSipAction(character, heldItem, world.items ?? [], fastKey, { neprezbrojit: neprezbrojit() }));
  }

  function openInventory(index: number): void {
    const member = party[index];
    if (!member) return;
    muteAllTracks();
    selected = index;
    inventoryOpen = true;
    syncKeyboardWiring();
    if (member.bonusPoints !== 0 && !heldItem) statsMode = true;
    info = null;
  }

  function unwireOverlay(): void {
    if (setup) exitSetup();
    if (inventoryOpen) closeInventory();
    if (automapView && automapCtx) closeAutomap();
    if (globalMap) globalMap = null;
    syncKeyboardWiring();
    if (saveLoad && !endGame) closeSaveLoad();
  }

  function closeInventory(): void {
    inventoryOpen = false;
    syncKeyboardWiring();
    if (shopUi) wireShopStatsMode();
    recalcVolumes();
    info = null;
    const fighters = mobWorld?.combat?.fighters;
    if (fighters) {
      fighters.forEach((f, i) => {
        const member = party[i];
        if (member) {
          f.character = member;
          f.jidlo = member.jidlo ?? f.jidlo;
          f.voda = member.voda ?? f.voda;
        }
        recalcFighter(f, world.items ?? []);
      });
      if (battle) endMoving(battle);
      syncKeyboardWiring();
    }
  }

  const invProcs: Partial<Record<InvViewProc, ClkProc>> = {
    bag_click: (_id, xa, ya, xr, yr) => {
      const character = party[selected];
      if (!character) return false;
      if (statsMode || demonOrStoned(character, selected)) {
        if (!character.bonusPoints) return false;
        vlsClick(xa, ya);
        return true;
      }
      const result = bagClick(character, heldItem, bagSlotAt(xr, yr), world.items ?? [], selected, world.combinations ? { combinations: world.combinations } : {});
      applyInventory(result, 'PUT_INV.WAV');
      return result !== null;
    },
    ring_place: (id) => {
      const character = party[selected];
      if (!character || neprezbrojit() || demonOrStoned(character, selected)) return false;
      const result = ringClick(character, heldItem, id, world.items ?? [], selected);
      applyInventory(result);
      return result !== null;
    },
    uloz_sip: () => {
      ulozSip(clickEvent?.ctrlKey ?? false);
      return true;
    },
    human_click: (_id, xa, ya, xr) => {
      const character = party[selected];
      if (!character || neprezbrojit() || demonOrStoned(character, selected)) return false;
      const items = world.items ?? [];
      const pointed = heldItem ? null : wornSlotAt(character, items, inventoryAssets, xa, ya);
      const result = humanClick(character, heldItem, xr, pointed, items, selected, { flute: specials.flute });
      applyInventory(result, 'OBLECI.WAV');
      return result !== null;
    },
    inv_swap_desk: () => {
      statsMode = !statsMode;
      return true;
    },
    start_invetory: (_id, xa, ya) => startInvetory(xa, ya),
    go_map: (id, xa, ya, xr, yr) => gameClkProcs.go_map!(id, xa, ya, xr, yr),
    game_setup: (id, xa, ya, xr, yr) => gameClkProcs.game_setup!(id, xa, ya, xr, yr),
    konec: (id, xa, ya, xr, yr) => gameClkProcs.konec!(id, xa, ya, xr, yr),
    exit_inv: () => {
      statsMode = false;
      if (!battle || battle.phase !== 'armor' || !heldItem) closeInventory();
      return true;
    },
  };

  function onInventoryMouseDown(e: MouseEvent, x: number, y: number): void {
    const mask = e.button === 0 ? MS_EVENT_MOUSE_LPRESS : e.button === 2 ? MS_EVENT_MOUSE_RPRESS : 0;
    clickEvent = e;
    msClicker(Math.floor(x), Math.floor(y), mask, CLK_INV_VIEW, GAME_CLK_MAP, H_MS_DEFAULT, invProcs, gameClkProcs);
    clickEvent = null;
    if (inventoryOpen) updateInventoryInfo(x, y);
    cursorX = x;
    cursorY = y;
    draw();
  }

  function onMouseDown(e: MouseEvent): void {
    if (video || teleEffect || virSpin || liana) return;
    const type = e.button === 0 ? GUI_LPRESS : e.button === 2 ? GUI_RPRESS : GUI_MPRESS;
    queueMouse(e, type);
  }

  function routeMouseDown(e: MouseEvent): void {
    if (video || teleEffect || virSpin || liana) return;
    if (messageBox && (endGame || saveLoad)) {
      const pt = canvasPoint(e);
      onMessageMouseDown(e, pt.x, pt.y);
      return;
    }
    if (endGame) {
      const pt = canvasPoint(e);
      onEndGameMouseDown(e, pt.x, pt.y);
      return;
    }
    if (saveLoad) {
      const pt = canvasPoint(e);
      onSaveLoadMouseDown(e, pt.x, pt.y);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);
    const offX = rect.left + (rect.width - canvas.width * scale) / 2;
    const offY = rect.top + (rect.height - canvas.height * scale) / 2;
    const x = (e.clientX - offX) / scale;
    const y = (e.clientY - offY) / scale;
    if (sleeping) return;
    if (messageBox) {
      onMessageMouseDown(e, x, y);
      return;
    }
    if (bookOpen) {
      onBookMouseDown(e, x, y);
      return;
    }
    if (setup) {
      onSetupMouseDown(e, x, y);
      return;
    }
    if (inventoryOpen) {
      onInventoryMouseDown(e, x, y);
      return;
    }
    if (teleportPick) {
      onTeleportPickMouseDown(e, x, y);
      return;
    }
    if (automapView) {
      onAutomapMouseDown(e, x, y);
      return;
    }
    if (globalMap) {
      onGlobalMapMouseDown(e, x, y);
      return;
    }
    if (shopUi) {
      if (!shopUi.haggle) shopUi.bubble = null;
      onShopMouseDown(e, x, y);
      return;
    }
    if (dialogUi) {
      onDialogMouseDown(e, x, y);
      return;
    }
    if (runeUi) {
      onRuneMouseDown(e, x, y);
      return;
    }
    if (script) {
      if (ending) return;
      clickEvent = e;
      const mask = e.button === 0 ? MS_EVENT_MOUSE_LPRESS : e.button === 2 ? MS_EVENT_MOUSE_RPRESS : 0;
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      if (!battle) msClicker(xi, yi, mask, CLK_MAIN_VIEW, GAME_CLK_MAP, H_MS_DEFAULT, mainViewProcs, gameClkProcs);
      else if (battle.phase === 'programming') msClicker(xi, yi, mask, CLK_SOUBOJE, GAME_CLK_MAP, H_MS_DEFAULT, soubojeProcs, gameClkProcs);
      else if (battle.phase === 'moving') msClicker(xi, yi, mask, CLK_PRESUN, GAME_CLK_MAP, H_MS_DEFAULT, presunProcs, gameClkProcs);
      clickEvent = null;
      return;
    }
    if (e.button === 2 && rectContains(VIEWPORT, x, y) && battle?.phase !== 'moving') {
      clkFlyCursor(x, y - VIEWPORT.y);
      return;
    }
    if (battle && battle.phase !== 'moving') {
      if (battle.phase === 'programming' && e.button === 0) {
        const d = battleMaskAt(x, y);
        if (d) {
          pressBattleButton(d);
          return;
        }
        if (heldItem?.length === 1 && rectContains(VIEWPORT, x, y) && !rectContains(PICK_ITEM_REGION, x, y)) {
          if (addThrow(battle, heldItem[0]!, x - VIEWPORT.x, y - VIEWPORT.y)) heldItem = null;
          syncFighters();
          draw();
          return;
        }
      }
      if (e.button === 0) {
        if (rectContains(TOPBAR_BUTTONS.map, x, y)) {
          openAutomap();
          return;
        }
        if (rectContains(TOPBAR_BUTTONS.nastaveni, x, y)) {
          gameSetup();
          return;
        }
        if (rectContains(TOPBAR_BUTTONS.konec, x, y)) {
          konec();
          return;
        }
        if (rectContains(TOPBAR_BUTTONS.book, x, y)) {
          goBook();
          return;
        }
        if (rectContains(TOPBAR_BUTTONS.uloz, x, y)) {
          setStatus(scriptWorld?.systemTexts.get(81) ?? '');
          draw();
          return;
        }
        if (rectContains(TOPBAR_BUTTONS.obnov, x, y)) {
          clkSaveload(0);
          return;
        }
      }
      const slot = partySlotAt(x, y);
      if (slot !== null && e.button === 0) {
        const p = party[slot]!;
        const off = (p.sektor ?? state.sector) !== state.sector;
        if (e.ctrlKey) {
          if (!off) {
            addToGroupMember(slot);
            zmenSkupinuMember(slot);
          }
          draw();
          return;
        }
        if (battle.phase === 'programming' && battle.selectPlayer !== slot && battle.selectPlayer !== -1 && !heldItem) {
          battle.selectPlayer = slot;
          if (mobWorld?.combat) mobWorld.combat.selectPlayer = slot;
          zmenSkupinuMember(slot);
          draw();
          return;
        }
        if ((party[slot]!.groupnum ?? 1) !== curGroup) {
          if (heldItem && off) return;
          zmenSkupinuMember(slot);
        }
        if (!(party[slot]!.groupnum ?? 1) && off) return;
        openInventory(slot);
        draw();
        return;
      }
      if (!(battle.phase === 'programming' && PICK_ITEM_CLK.some(([, x1, y1, x2, y2]) => x >= x1 && x <= x2 && y >= y1 && y <= y2))) return;
    }
    if (!script && rectContains(TOPBAR_BUTTONS.map, x, y)) {
      openAutomap();
      return;
    }
    if (rectContains(TOPBAR_BUTTONS.spell, x, y) && !battle) {
      if (!heldItem) spellCast = true;
      return;
    }
    if (!script) {
      if (rectContains(TOPBAR_BUTTONS.konec, x, y)) {
        konec();
        return;
      }
      if (rectContains(TOPBAR_BUTTONS.nastaveni, x, y)) {
        gameSetup();
        return;
      }
      if (rectContains(TOPBAR_BUTTONS.sleep, x, y)) {
        clkSleep();
        return;
      }
      if (rectContains(TOPBAR_BUTTONS.book, x, y)) {
        goBook();
        return;
      }
      if (rectContains(TOPBAR_BUTTONS.uloz, x, y)) {
        clkSaveload(1);
        return;
      }
      if (rectContains(TOPBAR_BUTTONS.obnov, x, y)) {
        clkSaveload(0);
        return;
      }
    }
    // Nastavení and the icon cells have no system to open yet.
    if (ending) return;

    // game/clk_map.c: pick_item_'s rects are registered BEFORE the catch-all
    // clk_touch rect, so they get dispatch priority — checked here ahead of
    // the front-wall touch handling below. A first click with an empty
    // cursor pops the pile (see dungeon.ts's pickUpFloorItem); a second
    // click with something already held puts it back on the same pile,
    // matching pick_item_'s own branching.
    if (script && e.button === 0) {
      for (const [id, x1, y1, x2, y2] of PICK_ITEM_CLK) {
        if (x >= x1 && x <= x2 && y >= y1 && y <= y2 && pickItem(id, x, y, e.ctrlKey)) {
          afterScriptEvent();
          draw();
          return;
        }
      }
    }
    if (!script && rectContains(PICK_ITEM_REGION, x, y)) {
      const corner: 0 | 1 = x < PICK_ITEM_REGION.x + PICK_ITEM_REGION.width / 2 ? 0 : 1;
      if (heldItem) {
        if (script) pushItem(script, state.sector, (corner + state.direction) & 3, heldItem);
        else putBackFloorItem(state.map, state.sector, state.direction, corner, heldItem);
        heldItem = null;
        draw();
      } else {
        const popped = script ? popItem(script, state.sector, (corner + state.direction) & 3) : pickUpFloorItem(state.map, state.sector, state.direction, corner);
        if (popped) {
          heldItem = popped;
          if (script) doItemsSpecs(script);
          afterScriptEvent();
          draw();
        }
      }
      return;
    }

    // Depositing a held item into a party member's backpack by clicking
    // their portrait box — real inv.c's start_invetory else-branch (the
    // if-branch, switching the open inventory screen to the clicked member,
    // isn't wired).
    if (!ARROW_BUTTONS.some(([, area]) => rectContains(area, x, y))) {
      if (singSongClk(x, y, e.button === 0 ? 'press' : 'other')) {
        draw();
        return;
      }
      if (fluteBar && (e.button === 0 || e.button === 2) && rectContains({ x: 54, y: BOTT_Y, width: 444, height: 102 }, x, y)) {
        fluteBar = false;
        draw();
        return;
      }
    }
    const slot = partySlotAt(x, y);
    if (slot !== null && !encounter && e.button === 0) {
      const p = party[slot]!;
      const off = (p.sektor ?? state.sector) !== state.sector;
      if (e.ctrlKey) {
        if (!off) {
          addToGroupMember(slot);
          zmenSkupinuMember(slot);
        }
        draw();
        return;
      }
      if ((p.groupnum ?? 1) !== curGroup || spellCast) {
        if (heldItem && off) return;
        if (spellCast && !off) {
          spellCast = false;
          wireFlyCasting(slot);
          draw();
          return;
        }
        zmenSkupinuMember(slot);
        if (party[slot]!.groupnum ?? 1) {
          draw();
          return;
        }
      }
      if (!(party[slot]!.groupnum ?? 1) && off) return;
      openInventory(slot);
      draw();
      return;
    }
    if (slot !== null) {
      if (e.button === 0) {
        if (encounter && !heldItem) attackWith(slot);
        else {
          openInventory(slot);
          draw();
        }
        return;
      }
      if (!heldItem) return;
      if (!encounter && (party[slot]!.sektor ?? state.sector) !== state.sector) return;
      if (consumeHeld(slot)) return;
      const member = party[slot]!;
      if (characterIsDemon(member)) return;
      const { character, leftover } = depositItems(member, heldItem, world.items ?? [], neprezbrojit());
      party = party.map((m, idx) => (idx === slot ? character : m));
      heldItem = leftover.length > 0 ? [...leftover] : null;
      draw();
      return;
    }

    // realgame.c's clk_touch: no matter *where* within its resolved rect
    // you click, it always resolves to the current front wall
    // (`id=viewsector*4+viewdir` overwrites whatever the click math
    // produced) — there's no fine per-pixel targeting of a specific door/
    // cell in the real game (see dungeon.ts's touchFrontWall). But
    // clk_touch does still reject a click outside that rect entirely
    // (floor/ceiling/receding-corridor pixels): a smaller sprite bbox when
    // the side has a visible door/decoration (`sec!=0 && SD_SEC_VIS`), else
    // a `viewport_geometry`-derived front-wall box — never the whole
    // viewport. Approximated here with the same front-wall rect drawFrontWall
    // itself draws into (depth 0, lateral 0) — an over-approximation for the
    // sprite-bbox case (a door's own art is usually smaller than the full
    // wall), but far closer than accepting anywhere in the viewport.
    if (script && e.button === 0 && rectContains(VIEWPORT, x, y) && (state.map.sides[state.sector * 4 + state.direction]?.oblouk ?? 0) & 0x10 && clkTouchVyk(x, y - VIEWPORT.y)) {
      draw();
      return;
    }
    let touched = false;
    const area = script ? clkTouchArea() : null;
    if (script ? area !== null && area.x1 <= x && x <= area.x2 && area.y1 <= y - VIEWPORT.y && y - VIEWPORT.y <= area.y2 : rectContains(rectAtDepthLateral(1, 0), x, y)) {
      if (script) {
        scriptTouch();
        if (touchExt()) return;
        touched = true;
      } else {
      lockCancelled = false;
      runSideMacros(state.sector * 4 + state.direction, MC.TOUCHSUC);
      if (lockCancelled) {
        draw();
        return;
      }
      const touch = touchFrontWall(state.map, state.sector, state.direction);
      if (touch.changed || touch.textIndex !== undefined || world.macros) {
        if (touch.textIndex !== undefined) setStatus(levelTexts.get(touch.textIndex) ?? '');
        draw();
      }
      return;
      }
    }

    if (script) {
      const mask = e.button === 0 ? MS_EVENT_MOUSE_LPRESS : e.button === 2 ? MS_EVENT_MOUSE_RPRESS : 0;
      if (findInClickMap(Math.floor(x), Math.floor(y), GAME_CLK_MAP, mask, gameClkProcs).evtype !== mask) return;
    } else if (!encounter && e.button === 0 && rectContains({ x: 499, y: 379, width: 20, height: 12 }, x, y)) {
      groupAllNow();
      draw();
      return;
    }
    const [ex1, ey1, ex2, ey2] = ARROWS_CLK[6];
    if (e.button === 0 && x >= ex1 && x <= ex2 && y >= ey1 && y <= ey2) {
      sendKey(28 << 8);
      return;
    }
    for (const [button, area] of ARROW_BUTTONS) {
      if (e.button === 0 && rectContains(area, x, y)) {
        applyArrow(button);
        return;
      }
    }
    const ctx = flyContext();
    if (heldItem && ctx && rectContains(VIEWPORT, x, y)) {
      throwFly(ctx, heldItem, x - VIEWPORT.x, y - VIEWPORT.y, false, selected + 1);
      heldItem = null;
      draw();
      return;
    }
    if (!heldItem && e.button === 0 && y >= 17 && y <= 250 && clkMobAlter()) return;
    if (touched) draw();
  }

  function clkTouchVyk(xr: number, yr: number): boolean {
    if (heldItem && heldItem.length > 1) return false;
    const v = state.map.niches?.find((n) => n.sector === state.sector && n.dir === state.direction);
    if (!v || !script) return false;
    const off = nicheTouchOffset();
    const x1 = v.xpos - Math.trunc(v.xs / 2) + off.x;
    const x2 = v.xpos + Math.trunc(v.xs / 2) + off.x;
    const y1 = 320 - (v.ypos + v.ys) + off.y;
    const y2 = 320 - v.ypos + off.y;
    if (!(x1 <= xr && xr <= x2 && y1 <= yr && yr <= y2)) return false;
    if (!heldItem) {
      if (!v.items.length) return false;
      heldItem = [v.items.pop()!];
      doItemsSpecs(script);
      callMacro(script, state.sector * 4 + state.direction, MC.VYKEVENT);
      afterScriptEvent();
      return true;
    }
    if (v.items.length === 8) {
      setStatus(texty(36));
      return true;
    }
    const w = textures.raster?.item.get(heldItem[0]!)?.width ?? 0;
    if (v.xs < w || v.ys < w) {
      setStatus(texty(35));
      return true;
    }
    v.items.push(heldItem[0]!);
    callMacro(script, state.sector * 4 + state.direction, MC.VYKEVENT);
    heldItem = null;
    afterScriptEvent();
    return true;
  }

  function getItemTop(cely: number, posx: number, posy: number, height: number | null, index: number): number {
    const [rx, ry] = ITEMS_INDEX_TAB[7 - (index & 7)]!;
    const p = view3dMapPos(0, cely, 42 * posx + 42 + rx, 72 * posy + ry, 0);
    return height !== null ? p.y - Math.trunc((height * p.scale) / 320) + VIEWPORT.y : p.y + VIEWPORT.y;
  }

  function visibleItems(place: readonly number[]): number {
    return place.filter((c) => c > 0).length;
  }

  function checkPick(sect: number, id: number, idd: number, y: number): boolean {
    const place = state.map.placedItems.get(sect * 4 + idd);
    if (!place) return false;
    let min = 480;
    place.forEach((c, i) => {
      if (c <= 0) return;
      const tex = world.items?.[c - 1]?.vzhled ? textures.raster?.item.get(c) : undefined;
      const rest = visibleItems(place.slice(i));
      const d = tex ? getItemTop(id > 1 ? 1 : 0, POSSX[id]!, POSSY[id]!, tex.height, rest - 1) : getItemTop(id > 1 ? 1 : 0, POSSX[id]!, POSSY[id]!, null, rest) - 32;
      if (d < min) min = d;
    });
    return y > min;
  }

  function getTopOfNext(sect: number, id: number): number {
    const next = state.map.sectors[sect]?.stepNext[state.direction] ?? 0;
    if (!next) return 0;
    const id2 = 3 - id;
    const idd = (id2 + state.direction) & 3;
    const cnt = Math.max(0, visibleItems(state.map.placedItems.get(next * 4 + idd) ?? []) - 1);
    return getItemTop(1, POSSX[id2]!, POSSY[id2]!, null, cnt);
  }

  function pickItem(id: number, xa: number, ya: number, ctrl = false): boolean {
    if (!script) return false;
    let sect = state.sector;
    if (id > 1) {
      sect = state.map.sectors[state.sector]?.stepNext[state.direction] ?? 0;
      const side = state.map.sides[state.sector * 4 + state.direction];
      if (side && side.flags & SD_THING_IMPS && !(side.oblouk & SD_ITPUSH)) return false;
    }
    const idd = (id + state.direction) & 3;
    if (heldItem) {
      if (state.map.sectors[sect]?.sectorType === S_DIRA) {
        const ctx = flyContext();
        if (ctx) {
          const fly = throwFly(ctx, heldItem, xa, ya, false, selected + 1);
          fly.speed = 0;
          fly.sector = sect;
          fly.xpos = -32;
          fly.velocity = 0;
          fly.flags &= ~FLY_NEHMOTNA;
          heldItem = null;
        }
        return false;
      }
      if (id > 1 || ya >= getTopOfNext(sect, id)) {
        if ((world.magic?.extras ?? 0) & EX_BAG_EXTENDED && ctrl && (worldItems()[(heldItem[0] ?? 0) - 1]?.nosnost ?? 0) > 0) {
          heldItem = bagScoop(script, sect, idd, heldItem);
          return true;
        }
        pushItem(script, sect, idd, heldItem);
        heldItem = null;
        return true;
      }
      return false;
    }
    if (id > 1 || checkPick(sect, id, idd, ya)) {
      const popped = popItem(script, sect, idd);
      if (popped) {
        heldItem = popped;
        doItemsSpecs(script);
      }
    }
    return heldItem !== null;
  }

  function clkTouchArea(): { x1: number; y1: number; x2: number; y2: number } | null {
    const side = state.map.sides[state.sector * 4 + state.direction];
    if (!side) return null;
    const g0 = viewportGeometry[0]![0]![1]!;
    const g1 = viewportGeometry[0]![1]![1]!;
    if (side.flags & SD_SEC_VIS && side.sec !== 0) {
      const tex = textures.raster?.main.get(side.sec);
      if (!tex) return null;
      const xa = ((side.xsec ?? 0) & 0xff) << 1;
      const ya = 320 - (((side.ysec ?? 0) & 0xff) << 1);
      const x2 = xa + Math.trunc(tex.width / 2);
      const y2 = ya + Math.trunc(tex.height / 2);
      const dx = VIEW3D_MIDDLE_X - g1.x;
      const dy = VIEW3D_MIDDLE_Y + g1.y;
      return { x1: x2 - tex.width + dx, y1: y2 - tex.height + dy, x2: x2 + dx, y2: y2 + dy };
    }
    if (side.sec !== 0) return null;
    const x1 = VIEW3D_MIDDLE_X - g0.x;
    return { x1, y1: VIEW3D_MIDDLE_Y + g1.y, x2: 640 - x1, y2: VIEW3D_MIDDLE_Y + g0.y };
  }

  function touchExt(): boolean {
    const side = state.map.sides[state.sector * 4 + state.direction];
    if (!side) return true;
    if (side.flags & SD_SEC_VIS && side.sec !== 0) return true;
    if (side.sec === 0) return (side.flags & SD_THING_IMPS) !== 0 && !(side.oblouk & SD_ITPUSH);
    return false;
  }

  function clkMobAlter(): boolean {
    const mw = mobWorld;
    if (!mw) return false;
    let xa = state.sector;
    let id = mw.mobMap[xa] ?? 0;
    while (id === 0 || mw.mobs[id - 1]!.dialog === -1) {
      if (id) id = mw.mobs[id - 1]!.next;
      if (id === 0 && xa === state.sector) {
        if (~(state.map.sides[(xa << 2) + state.direction]?.flags ?? 0) & SD_PLAY_IMPS) {
          xa = state.map.sectors[xa]?.stepNext[state.direction] ?? 0;
          id = mw.mobMap[xa] ?? 0;
        } else return false;
      } else return false;
    }
    id--;
    startDialog(mw.mobs[id]!.dialog, id);
    return true;
  }

  function clkFlyCursor(xr: number, yr: number): void {
    if (spellCast) {
      spellCast = false;
      draw();
      return;
    }
    if (yr > 180) applyArrow(xr > 480 ? 'strafeRight' : xr < 160 ? 'strafeLeft' : 'back');
    else applyArrow(xr > 480 ? 'turnRight' : xr < 160 ? 'turnLeft' : 'forward');
  }

  function applyArrow(button: ArrowButton): void {
    if (button === 'turnLeft' || button === 'turnRight') {
      turn(button);
      return;
    }
    const relative = RELATIVE_STEP_ARROWS.indexOf(button);
    const dir = ((state.direction + relative) % 4) as DungeonState['direction'];
    attemptStep(dir, (s) => stepToward(s, dir));
  }

  function soubojeTurn(smer: 1 | -1, shift: boolean): void {
    const fighters = mobWorld?.combat?.fighters;
    if (!battle || !fighters || script?.passZavora) return;
    setViewPos(state.sector, state.direction + smer);
    const sel = fighters[battle.selectPlayer];
    if (shift && sel) {
      for (const f of fighters) if (f.groupnum === sel.groupnum && !f.programovano) f.direction = state.direction;
    } else if (sel) sel.direction = state.direction;
    startViewTransition('turn', smer);
    startArrowAnim(smer === 1 ? 'turnRight' : 'turnLeft');
    syncFighters();
    draw();
  }

  function turn(button: 'turnLeft' | 'turnRight'): void {
    if (script) {
      if (script.passZavora || levelLoading) return;
      if (!globEvent(script, MAGLOB_ONTURN, state.sector, state.direction)) {
        afterScriptEvent();
        draw();
        return;
      }
    }
    if (magicState.halucination) doHalucinace();
    setViewPos(state.sector, button === 'turnLeft' ? turnLeft(state.direction) : turnRight(state.direction));
    startViewTransition('turn', button === 'turnRight' ? 1 : -1);
    startArrowAnim(button);
    if (script) chodSPostavama(script);
    if (script) {
      if (!battle) {
        stepAllAnimations(state.map, animationMacros());
        if (mobWorld && !world.mobControl?.frozen) {
          syncParty(mobWorld);
          calcMobs(mobWorld);
        }
        scriptCalcGame();
        if (mobWorld?.battle) startBattleNow();
      }
      afterScriptEvent();
    } else statusText = '';
    draw();
  }

  function onMouseMove(e: MouseEvent): void {
    queueMouse(e, GUI_MOVE);
  }

  function routeMouseMove(e: MouseEvent): void {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);
    const offX = rect.left + (rect.width - canvas.width * scale) / 2;
    const offY = rect.top + (rect.height - canvas.height * scale) / 2;
    const x = (e.clientX - offX) / scale;
    const y = (e.clientY - offY) / scale;
    cursorX = x;
    cursorY = y;
    drawHeldItemCursor();

    if (fluteNotePlaying && fluteMouseActive() && !ARROW_BUTTONS.some(([, area]) => rectContains(area, x, y))) singSongClk(x, y, 'move');
    if (saveLoad) {
      if (!askSave && !messageBox && saveLoadMouseMove(saveLoad, x, y, chrome.font6, readStoryFor)) draw();
      return;
    }
    if (endGame) return;
    if (setup) return;
    if (globalMap) return;
    if (!inventoryOpen && !automapView && shopUi) return;
    if (!inventoryOpen && dialogUi) {
      onDialogMouseMove(x, y);
      return;
    }
    if (runeUi && !teleportPick) {
      onRuneMouseMove(x, y);
      return;
    }
    if (battle?.phase === 'programming') {
      const help = battleMaskAt(x, y);
      if (help !== battle.pgmHelp && (help || !rectContains(BATTLE_PANEL, x, y))) {
        battle.pgmHelp = help;
        draw();
      }
    }
    if (inventoryOpen) return;
    if (heldItem) {
      cursorX = x;
      cursorY = y;
      draw();
    }
  }

  // realgame.c's game_big_circle(): once a map transition macro fires, the
  // whole map/textures are swapped for the target one, entering at its own
  // start sector/direction — this port's equivalent of load_map() being
  // called again from the outer game loop. Async because it's a real
  // fetch+parse+texture-decode, unlike ordinary in-map movement.
  async function performTransition(transition: { mapName: string; startSector: number; startDirection: number }): Promise<void> {
    const loaded = await loadMap(transition.mapName);
    if (!loaded) return;
    soundLeaveMap();
    state = { map: loaded.map, sector: transition.startSector, direction: transition.startDirection as DungeonState['direction'] };
    mobWorld = createMobWorld();
    if (mobWorld) attachMagicHooks(mobWorld);
    textures = loaded.textures;
    levelTexts = loaded.levelTexts;
    soundEnterMap();
    recalcVolumes();
    statusText = '';
    draw();
  }

  // realgame.c's step_zoom(): an MA_TEXTL/MC_PASSSUC macro fires on this
  // exact side/direction right after a successful step through it (see
  // dungeon.ts's passageTextTrigger) — shown via the same bottom-bar
  // statusText every other in-view message already uses.
  function strafe(smer: number): void {
    const dir = ((state.direction + smer) & 3) as DungeonState['direction'];
    attemptStep(dir, (s) => stepToward(s, dir));
  }

  function enforceStartBattle(): void {
    if (!mobWorld || battle || !seeMonster) return;
    for (const m of mobWorld.mobs) if (m.vlajky & MOB_LIVE_FLAG) stopMob(mobWorld, m);
    mobWorld.battle = true;
    const h = party.find((p) => p.lives !== 0 && (p.groupnum ?? 1) === curGroup) ?? party[0];
    mobWorld.attSector = h?.sektor ?? state.sector;
  }

  function attemptStep(dir: DungeonState['direction'], step: (s: DungeonState) => DungeonState): void {
    if (script) {
      scriptStep((dir - state.direction + 4) % 4);
      return;
    }
    const transition = pendingTransition(state.map, state.sector, dir);
    if (transition) {
      void performTransition(transition);
      return;
    }
    if (ending) return;
    const side = state.sector * 4 + dir;
    const passable = canStep(state.map, state.sector, dir);
    const blockedByMob = passable && encounter !== undefined && mobsInSector(encounter, state.map.sectors[state.sector]?.stepNext[dir] ?? 0).length > 0;
    if (blockedByMob) return;
    const nsect = state.map.sectors[state.sector]?.stepNext[dir] ?? 0;
    if (mobWorld && passable && mobWorld.mobMap[nsect]) {
      if (mobWorld.battle || !mobAlter(mobWorld, nsect)) return;
    }
    const passText = passageTextTrigger(state.map, state.sector, dir);
    const relative = (dir - state.direction + 4) % 4;
    startArrowAnim(RELATIVE_STEP_ARROWS[relative]!);
    const before = state.sector;
    state = step(state);
    if (state.sector !== before) startViewTransition(relative % 2 === 0 ? 'walk' : 'turn', relative === 0 || relative === 1 ? 1 : -1);
    setStatus(passText !== undefined ? (levelTexts.get(passText) ?? '') : '');
    runSideMacros(side, passable ? MC.PASSSUC : MC.PASSFAIL);
    if (battle && state.sector !== before) moverStepped(battle);
    if (mobWorld && state.sector !== before && !battle) {
      syncParty(mobWorld);
      checkAllMobs(mobWorld);
      calcMobs(mobWorld);
    }
    draw();
  }

  function syncParty(world: MobWorld): void {
    world.party.sector = state.sector;
    world.party.direction = state.direction;
    world.party.members = party.length;
    world.party.curGroup = curGroup;
    if (!world.combat) {
      world.party.fighters = party.map((m, i) => createFighter(m, i, worldItems()));
    }
  }

  function worldItems(): readonly ItemDef[] {
    return world.items ?? [];
  }

  function setViewPos(sector: number, dir: number): void {
    state = { ...state, sector, direction: (dir & 3) as DungeonState['direction'] };
    if (mobWorld) {
      mobWorld.party.sector = state.sector;
      mobWorld.party.direction = state.direction;
    }
  }

  function battleView(): void {
    if (!mobWorld) return;
    const p = mobWorld.party;
    if (p.sector !== state.sector || p.direction !== state.direction) state = { ...state, sector: p.sector, direction: (p.direction & 3) as DungeonState['direction'] };
    curGroup = p.curGroup ?? curGroup;
  }

  function groupMembers(): GroupMember[] {
    const fighters = mobWorld?.combat?.fighters;
    if (fighters) return fighters;
    return party.map((m) => ({ groupnum: m.groupnum ?? 1, sektor: m.sektor ?? state.sector, direction: m.direction ?? state.direction, lives: m.lives ?? 1 }));
  }

  function groupSort(): number[] {
    if (battle) return groupSortOf(battle);
    return sortGroups(groupMembers(), settings.enableSort);
  }

  function weightOf(fighters: readonly Fighter[]): (i: number) => number {
    return (i) => weightDefect(fighters[i]!, worldItems());
  }

  function zmenSkupinuMember(i: number): void {
    if (battle && mobWorld?.combat) {
      zmenSkupinuBattle(battle, i);
      battleView();
      return;
    }
    withParty((fighters) => {
      const p = fighters[i];
      if (!p) return;
      const r = zmenSkupinu(fighters, p);
      if (!r) return;
      curGroup = r.curGroup;
      setViewPos(r.view.sector, r.view.dir);
    });
  }

  function addToGroupMember(i: number): void {
    withParty((fighters) => addToGroup(fighters, i, curGroup, script?.lodka ?? false));
  }

  function groupAllNow(): void {
    withParty((fighters) => {
      curGroup = groupAll(fighters, curGroup, { sector: state.sector, dir: state.direction }, weightOf(fighters));
    });
    if (script) buildPlayerMap(script);
  }

  function autoGroupNow(): void {
    withParty((fighters) => {
      curGroup = groupsAutoGroup(fighters, { sector: state.sector, dir: state.direction }, curGroup);
    });
  }

  function chodGroup(): void {
    withParty((fighters) => groupsChod(fighters, curGroup, { sector: state.sector, dir: state.direction }, weightOf(fighters), battle && battle.phase === 'moving' ? battle.movingPlayer : null));
  }

  function enterMapGroups(fileName: string): void {
    withParty((fighters) => enterMap(fighters, curGroup, fileName));
  }

  function onContextMenu(e: MouseEvent): void {
    e.preventDefault();
  }

  function onKeydown(e: KeyboardEvent): void {
    if (e.isTrusted) updateKeyState(e);
    if (video || teleEffect || virSpin || liana || e.metaKey) return;
    const raw = keyboardCode(e);
    if (!raw) return;
    e.preventDefault();
    keyboardQueue.push(raw);
  }

  function onKeyup(e: KeyboardEvent): void {
    if (e.isTrusted) updateKeyState(e);
  }

  function onWheel(e: WheelEvent): void {
    e.preventDefault();
    if (video || teleEffect || virSpin || liana) return;
    if (e.deltaY < 0) keyboardQueue.push(getBiosCode(SDL_SCANCODE_UP, false, false));
    else if (e.deltaY > 0) keyboardQueue.push(getBiosCode(SDL_SCANCODE_DOWN, false, false));
  }

  function sendKey(key: number): void {
    const text = keyText(key);
    guiSend({ msg: GUI_E_KEYBOARD, key, ...(text !== undefined ? { text } : {}) });
  }

  function keysBlocked(): boolean {
    return Boolean(video || teleEffect || virSpin || liana);
  }

  function keyProc(fn: (c: number, m: GuiMsg) => void): EvProc<GuiMsg> {
    return (m) => {
      if (m.msg === GUI_E_KEYBOARD && !keysBlocked()) fn(m.key ?? 0, m);
    };
  }

  const gameKeyboardP = keyProc((c) => gameKeyboard(c));
  const konecPresunuP = keyProc((c, m) => {
    if (battle?.phase === 'moving' && konecPresunu(c, battle)) m.msg = -1;
  });
  const programmingKeyboardP = keyProc((c) => {
    if (battle?.phase === 'programming') programmingKeyboard(c, battle);
  });
  const invKeyboardP = keyProc((c) => invKeyboard(c));
  const saveloadKeyboardP = keyProc((c) => saveloadKeyboard(c));
  const knihaKeyboardP = keyProc((c) => knihaKeyboardProc(c));
  const setupKeyboardP = keyProc((c) => setupKeyboard(c));
  const keyBreakSleepP = keyProc(() => {
    if (sleeping) sleeping.broken = true;
  });
  const mapKeyboardP = keyProc((c) => {
    if (teleportPick) {
      const pick = teleportPick;
      const view = pick.view;
      const before = automapView;
      automapView = view;
      mapKeyboard(c, view, () => teleportMapKeyExit(pick));
      automapView = before;
    } else if (automapView) mapKeyboard(c, automapView, () => closeAutomap());
  });
  const mapTeleportKeyboardP = keyProc((c, m) => {
    if (mapTeleportKeyboard(c)) m.msg = -1;
  });
  const psaniPoznamekP = keyProc((c, m) => {
    psaniPoznamekEvent(c);
    m.msg = -1;
  });
  const shopKeyboardP = keyProc((c) => {
    if (shopUi && !shopUi.haggle) shopUi.bubble = null;
    shopKeyboardProc(c);
  });
  const keyCheckP = keyProc((c) => keyCheck(c));
  const selectRuneKbdP = keyProc((c) => selectRuneKbd(c));
  const kbdEndGameP = keyProc(() => {
    if (endGame && endGame.phase === 'dead' && endGame.wait >= 3) {
      endGame.phase = 'load';
      wireSaveLoad(SAVELOAD_ERROR);
    }
  });
  const KEYBOARD_PROCS = [gameKeyboardP, konecPresunuP, programmingKeyboardP, invKeyboardP, saveloadKeyboardP, knihaKeyboardP, setupKeyboardP, keyBreakSleepP, mapTeleportKeyboardP, mapKeyboardP, psaniPoznamekP, shopKeyboardP, keyCheckP, selectRuneKbdP, kbdEndGameP];

  function screenKeyboardProcs(): EvProc<GuiMsg>[] {
    if (endGame && !saveLoad) return endGame.phase === 'dead' && endGame.wait >= 3 ? [kbdEndGameP] : [];
    if (saveLoad && !setup && !bookOpen) return saveLoad.mode === SAVELOAD_ERROR ? [] : [saveloadKeyboardP];
    if (bookOpen) return [knihaKeyboardP];
    if (setup) return [setupKeyboardP];
    if (sleeping) return [keyBreakSleepP];
    if (inventoryOpen) return [invKeyboardP];
    if (teleportPick) return [mapTeleportKeyboardP, mapKeyboardP];
    if (automapView) return noteEdit ? [mapKeyboardP, psaniPoznamekP] : [mapKeyboardP];
    if (globalMap) return [];
    if (shopUi) return shopUi.haggle ? [] : [shopKeyboardP];
    if (dialogUi) return [keyCheckP];
    if (runeUi) return runeUi.mode === 'runes' ? [selectRuneKbdP] : [];
    if (battle) {
      if (battle.phase === 'moving') return [gameKeyboardP, konecPresunuP];
      return battle.phase === 'programming' ? [programmingKeyboardP] : [];
    }
    return [gameKeyboardP];
  }

  function syncKeyboardWiring(): void {
    const wired = messageBox || (askSave && askSaveBehind(askSave)) ? [] : screenKeyboardProcs();
    for (const proc of KEYBOARD_PROCS) if (!wired.includes(proc)) gui.tree.remove(GUI_E_KEYBOARD, proc);
    for (const proc of wired) gui.tree.add(GUI_E_KEYBOARD, proc);
  }

  function globalKbdProc(m: GuiMsg): void {
    if (m.msg === GUI_E_KEYBOARD) globalKbd(m.key ?? 0, canvas);
  }

  function invKeyboard(c: number): void {
    switch (c >> 8) {
      case 0x17:
      case 1:
        closeInventory();
        statsMode = false;
        draw();
        break;
      case 57:
        if (rectContains(QUIVER_RECT, cursorX, cursorY)) {
          ulozSip(true);
          draw();
        }
        break;
    }
  }

  function gameKeyboard(c: number): void {
    if (script?.passZavora) return;
    keyboardQueue.length = 0;
    if (battle?.phase === 'moving' && presunBlocked(c, battle)) return;
    const scan = c >> 8;
    switch (scan) {
      case 17:
      case 0x48:
        attemptStep(state.direction, stepForward);
        return;
      case 31:
      case 0x50:
        attemptStep(behind(state.direction), stepBackward);
        return;
      case 30:
        strafe(3);
        return;
      case 32:
        strafe(1);
        return;
      case 16:
        turn('turnLeft');
        return;
      case 18:
        turn('turnRight');
        return;
      case 0x4d:
        turn('turnRight');
        return;
      case 0x4b:
        turn('turnLeft');
        return;
      case 79:
      case 0x73:
        strafe(3);
        return;
      case 81:
      case 0x74:
        strafe(1);
        return;
      case 0x21:
        if (fluteHere()) {
          bottDrawFletna();
          draw();
        }
        return;
      case 57:
        scriptTouch();
        if (battle?.phase === 'moving') sendKey(28 << 8);
        return;
      case 15:
      case 50:
        openAutomap();
        return;
      case 0x17:
        openInventory(selected);
        draw();
        return;
      case 1:
        konec();
        return;
      case 28:
        enforceStartBattle();
        return;
      case 60:
        clkSaveload(1);
        return;
      case 61:
        clkSaveload(0);
        return;
      case 59:
        gameSetup();
        return;
      case 63:
        if (!battle) doAutosave();
        return;
      case 62:
        clkSleep();
        return;
      case 64:
        goBook();
        return;
      case 65:
        if (!heldItem) spellCast = true;
        return;
      case 45:
      case 82:
        if (!encounter) {
          groupAllNow();
          draw();
        }
        return;
    }
    if (scan >= 2 && scan <= 7) {
      const n = scan - 2;
      if (encounter) {
        attackWith(n);
        return;
      }
      const ch = groupSort()[n];
      if (ch === undefined) return;
      const p = party[ch]!;
      if ((p.sektor ?? state.sector) === state.sector && onMap({ sektor: p.sektor ?? 0 })) addToGroupMember(ch);
      zmenSkupinuMember(ch);
      draw();
    }
  }

  // realgame.c's calc_animations() runs once per game tick, driven by the
  // real DOS timer interrupt; this port doesn't have that exact frequency
  // on hand, so TICK_MS is an approximation picked for a natural-looking
  // door swing (7 frames over ~0.7s), not a measured constant. Drives the
  // event kernel's own per-tick broadcast (platform/events.ts's pumpTick,
  // Phase A1) alongside the animation step, per EXECUTION-PLAN.md's A3.
  const TICK_MS = 125;
  const GAMESPEED = TICK_MS / 25;
  let globalAnimCounter = 0;
  const timers = createTimerTree();
  type SceneProc = 'main' | 'rune' | 'power' | 'programming' | 'core' | 'presun' | 'roundEnd';
  let mainWired: SceneProc | null = null;
  let regenWired = false;

  function bumpAnimCounter(): void {
    if (!world.mobControl?.frozen) globalAnimCounter = (globalAnimCounter + 1) & 0xff;
  }

  function chromeTick(): void {
    if (inventoryOpen) return;
    const compassMoved = stepCompass();
    const arrowsMoved = stepArrows();
    const shaken = stepChveni();
    if (compassMoved || arrowsMoved || shaken) draw();
  }

  function enterGame(): void {
    for (const id of [TM_FAST_TIMER, TM_BOTT_MESSAGE, TM_FLY, TM_SCENE, TM_REGEN]) deleteFromTimer(timers, id);
    mainWired = null;
    regenWired = false;
    bumpAnimCounter();
    syncMainWiring();
    addToTimer(timers, TM_FAST_TIMER, CHROME_TICK_MS / 25, -1, () => chromeTick());
  }

  function rewireMain(): void {
    deleteFromTimer(timers, TM_FLY);
    deleteFromTimer(timers, TM_SCENE);
    deleteFromTimer(timers, TM_REGEN);
    mainWired = null;
    regenWired = false;
    syncMainWiring();
  }

  function battleSpeed(): number {
    return Math.max(1, settings.fastBattle ? GAMESPEED_FASTBATTLE : GAMESPEED);
  }

  function battleScene(b: Battle): SceneProc | null {
    if (b.phase === 'programming') return 'programming';
    if (b.phase === 'running') return b.roundEnd ? 'roundEnd' : 'core';
    if (b.phase === 'moving') return 'presun';
    if (b.phase === 'over') return 'main';
    return null;
  }

  function syncMainWiring(): void {
    const open = !world.mobControl?.paused && !liana && !inventoryOpen && !automapView && !globalMap && !bookOpen && !setup && !saveLoad && !dialogUi && !shopUi && !sleeping && !messageBox;
    const wired = open ? (runeUi ? (runeUi.mode === 'runes' ? 'rune' : 'power') : battle ? battleScene(battle) : 'main') : null;
    if (wired !== mainWired) {
      mainWired = wired;
      deleteFromTimer(timers, TM_FLY);
      deleteFromTimer(timers, TM_SCENE);
      deleteFromTimer(timers, TM_SCENE2);
      if (wired === 'main') {
        addToTimer(timers, TM_SCENE, GAMESPEED, -1, () => refreshScene());
        addToTimer(timers, TM_FLY, GAMESPEED, -1, () => tickFlies());
      } else if (wired === 'rune' || wired === 'power') addToTimer(timers, TM_SCENE, GAMESPEED, -1, () => runeBarRedrawing());
      else if (wired === 'programming') addToTimer(timers, TM_SCENE, GAMESPEED, -1, () => soubojeRedrawing());
      else if (wired === 'core') addToTimer(timers, TM_SCENE, battleSpeed(), -1, () => hratSoubojProc());
      else if (wired === 'presun') addToTimer(timers, TM_SCENE, GAMESPEED, -1, () => hratSoubojProc());
      else if (wired === 'roundEnd') addToTimer(timers, TM_SCENE, GAMESPEED, -1, () => refreshScene());
    }
    const regen = wired === 'main' && Boolean(scriptWorld && script) && !battle && !levelLoading && !ending && !endGame && !world.mobControl?.frozen;
    if (regen !== regenWired) {
      regenWired = regen;
      if (regen) addToTimer(timers, TM_REGEN, REGEN_TIMER, -1, () => regenTimer());
      else deleteFromTimer(timers, TM_REGEN);
    }
  }
  let animationFrameId = 0;
  let pollTimerId = 0;
  const POLL_MS = 10;
  const GAMESPEED_FASTBATTLE = 2;
  function tickLoop(now: number): void {
    animationFrameId = requestAnimationFrame(tickLoop);
    if (video) return;
    if (liana && otaceniObrazu(liana, now)) return;
    if (battle?.fear) {
      fearTick(battle);
      battleView();
      syncFighters();
      draw();
      return;
    }
    if (viewTransition) {
      syncSoundView();
      draw();
      return;
    }
  }

  function pollEvents(): void {
    if (video || battle?.fear || viewTransition || (liana && liana.phase >= 1)) return;
    if (!saveLoad) syncSoundView();
    syncMainWiring();
    guiDepth++;
    gui.tree.send({ msg: GUI_E_WATCH });
    gui.poll();
    guiDepth--;
  }

  function currentTimerValue(now: number): number {
    return Math.floor(now / ((25 * settings.timerspeed) / TIMERSPEED));
  }

  function eTimer(ticks: number): void {
    if (saveLoad) {
      if (saveLoad.hold && saveLoadHoldTick(saveLoad)) draw();
    }
    timming(timers, ticks);
    gui.tree.send({ msg: GUI_E_TIMER });
    if (sleeping) sleepTick(1);
  }

  function sceneTick(): void {
    if (runeUi) {
      runeBarRedrawing();
      return;
    }
    tickFlies();
    refreshScene();
  }

  function runeBarRedrawing(): void {
    if (runeUi) runeUi.shown = true;
    if (powerHighlight !== null) {
      powerHighlight = null;
      draw();
    }
    if (stepFx()) draw();
    bumpAnimCounter();
    draw();
    magicFrame();
  }

  function otaceniObrazu(l: NonNullable<typeof liana>, now: number): boolean {
    const curtime = now - l.start;
    if (l.phase < 1) {
      l.phase = lianaPhase(curtime);
      otocObrazPodleMatice(l.picture.data, l.frame.data, l.phase);
      draw();
      return false;
    }
    if (curtime < LIANA_ROTATE_MS + LIANA_HOLD_MS) return true;
    liana = null;
    if (l.redraw) redrawScene();
    rewireMain();
    return false;
  }

  function redrawScene(): void {
    battlePress = null;
    gui.coverAll();
    draw();
    bumpAnimCounter();
    magicFrame();
  }

  function battleRedraw(): void {
    const ctx = flyContext();
    if (ctx) visibleFlies = buildFlyMap(ctx);
    redrawScene();
    if (ctx) calcSpecTextures(ctx.world);
  }

  function soubojeRedrawing(): void {
    if (!battle) return;
    battleTick(battle);
    if (!world.mobControl?.frozen) stepAllAnimations(state.map, animationMacros());
    battleRedraw();
    battleStep({});
  }

  function hratSoubojProc(): void {
    const b = battle;
    if (!b || !mobWorld) return;
    battleRedraw();
    if (b.phase !== 'moving') {
      if (mobWorld.blood && mobWorld.blood.phase <= 7) mobWorld.blood.phase++;
      if (script) {
        checkPlayersPlace(script, 0);
        afterScriptEvent();
      }
    }
    hratSouboj(b);
    if (!world.mobControl?.frozen) stepAllAnimations(state.map, animationMacros());
    battleStep({});
  }

  function jadroIdle(): void {
    for (let guard = 0; guard < 256 && battle && (mainWired === 'core' || mainWired === 'roundEnd') && jadroReady(battle); guard++) {
      battleStep(jadroSouboje(battle));
      syncMainWiring();
    }
  }

  function refreshScene(): void {
    if (powerHighlight !== null) {
      powerHighlight = null;
      draw();
    }
    if (stepFx()) draw();
    if (virSpin) {
      bumpAnimCounter();
      while (virSpin && !viewTransition) virTurn();
      return;
    }
    if (endGame?.phase === 'load') {
      bumpAnimCounter();
      return;
    }
    if (endGame) endGame.wait += TICK_MS / 25;
    syncKeyboardWiring();
    if (teleEffect) {
      if (!spellAnim) return;
      redrawScene();
      stepAllAnimations(state.map, animationMacros());
      return;
    }
    redrawScene();
    pumpTick();
    if (!world.mobControl?.frozen) stepAllAnimations(state.map, animationMacros());
    const calcScript = script && !battle && !world.mobControl?.frozen && !levelLoading ? script : null;
    if (!battle) {
      if (calcScript?.dActions) doDelayActions(calcScript);
      if (mobWorld && !world.mobControl?.frozen) {
        syncParty(mobWorld);
        calcMobs(mobWorld);
      }
    }
    runForcedDialog();
    if (calcScript) {
      checkPlayersPlace(calcScript, 0);
      afterScriptEvent();
    }
    if (!battle && mobWorld?.battle && !world.mobControl?.frozen) startBattleNow();
    if (encounter && !ending) {
      const events = tickEncounter(encounter, state.map, state.sector);
      const message = events.map(describe).filter(Boolean).pop();
      if (message) setStatus(message);
      if (!partyAlive(encounter)) ending = 'defeat';
      if (events.length > 0 || encounter.memberCooldown.some((c) => c > 0)) draw();
    }
  }


  const scriptWorld = world.script;
  const specials = specialItems(world.items ?? []);
  let script: MapScript | null = null;

  function survivalContext(): SurvivalContext {
    return { effector: state.map.mapEffector ?? 0, battle: battle !== null, items: world.items ?? [] };
  }

  function regenHost(globals: ScriptGlobals): RegenHost {
    return {
      globals,
      withParty,
      context: survivalContext,
      spellRound: () => {
        withMagic((g) => kouzlaKola(g));
        if (!sleeping) reloadMobs();
      },
      timerEvents: () => (script ? timerEvents(script, state.sector, state.direction, globals.gameTime) : true),
      onRound: () => {
        if (script) globEvent(script, MAGLOB_ONROUND, state.sector, state.direction);
      },
    };
  }

  function regenTimer(): void {
    if (!scriptWorld) return;
    realRegeneration(regenHost(scriptWorld.globals));
    afterScriptEvent();
  }
  let pristine: Pristine | null = null;

  function withParty<T>(fn: (fighters: Fighter[]) => T): T {
    const items = world.items ?? [];
    const combat = mobWorld?.combat?.fighters;
    if (combat) {
      const r = fn(combat);
      syncFighters();
      return r;
    }
    if (activeFighters) return fn(activeFighters);
    const fighters = party.map((m, i) => createFighter(m, i, items));
    activeFighters = fighters;
    try {
      return fn(fighters);
    } finally {
      activeFighters = null;
      party = fighters.map(fighterToCharacter);
    }
  }

  function scriptFireball(p: MacroFireball, sector: number, dir: number): void {
    if (!mobWorld) return;
    const it = world.items?.[p.item - 1];
    const destroy = ((it?.flags ?? 0) & 0x1) !== 0;
    const fly: Fly = {
      sector,
      smer: (dir + 2) & 3,
      xpos: p.xpos,
      ypos: Math.trunc((p.ypos * 128) / 500) - 64,
      zpos: Math.trunc((p.zpos * 128) / 320),
      items: [p.item],
      counter: 0,
      animPos: 0,
      flags: FLY_IN_FLY | (!it?.hmotnost ? FLY_NEHMOTNA : 0) | (destroy ? FLY_DESTROY : 0) | FLY_NEDULEZITA,
      owner: 0,
      speed: p.speed,
      velocity: 0,
      hitBonus: 0,
      damage: 0,
      lives: destroy ? (it?.userValue ?? 0) : 0,
      noDrop: true,
    };
    mobWorld.flies ??= [];
    mobWorld.flies.unshift(fly);
  }

  const scriptHost: MapScriptHost = {
    view: () => ({ sector: state.sector, dir: state.direction }),
    setView: (sector, dir) => setViewPos(sector, dir),
    curGroup: () => curGroup,
    autoGroup: () => autoGroupNow(),
    groupAll: () => groupAllNow(),
    battle: () => battle !== null,
    selectPlayer: () => (battle ? battle.selectPlayer : -1),
    withParty,
    text: (message) => {
      setStatus(message);
    },
    sound: (p: MacroSound, sector, side) => {
      if (!sound) return;
      if (sector === null) sound.playEffekt(0, 0, 0, 0, -1, -1, p);
      else {
        const at = soundMapView.coord(sector);
        const here = soundMapView.coord(state.sector);
        sound.playEffekt(here.x, here.y, at.x, at.y, sector, side, p);
      }
    },
    sample: (name, sector) => playAtSector(name, state.sector, sector),
    music: (trackdef) => {
      if (!sound) return;
      sound.createPlaylist(trackdef);
      sound.changeMusic(sound.getNextMusicFromPlaylist());
    },
    picked: () => heldItem,
    setPicked: (items) => {
      heldItem = items;
    },
    placePicked: () => {
      if (!heldItem) return;
      for (let i = 0; i < party.length && heldItem; i++) {
        if (party[i]!.sektor !== state.sector || characterIsDemon(party[i]!)) continue;
        const { character, leftover } = depositItems(party[i]!, heldItem);
        if (leftover.length === 0) {
          party = party.map((m, idx) => (idx === i ? character : m));
          heldItem = null;
        }
      }
      if (heldItem && script) pushItem(script, state.sector, state.direction, heldItem);
      heldItem = null;
    },
    loadLevel: () => {
      autosaveOnEnter = true;
    },
    story: (text) => {
      if (scriptWorld) scriptWorld.story = (scriptWorld.story ?? '') + text + '\n';
    },
    endGame: () => {
      const finish = (): void => {
        dispose();
        resolveResult('endgame');
      };
      if (video) void video.then(finish);
      else finish();
    },
    playAnim: (name, cls) => {
      if (!world.playVideo) return;
      if (cls) bar32(ctx, 0, 0, 639, 479, 0);
      sound?.muteAllTracks(true);
      const done = world.playVideo(name, cls ? 60 : VIEWPORT.y).then(() => {
        if (video === done) video = null;
        draw();
      });
      video = done;
      return done;
    },
    fireball: scriptFireball,
    redraw: () => {
      if (liana) {
        liana.redraw = true;
        return;
      }
      redrawScene();
      rewireMain();
    },
    liana: () => {
      draw();
      liana = { picture: ctx.getImageData(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height), frame: ctx.getImageData(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height), start: performance.now(), phase: 0, redraw: false };
      syncMainWiring();
    },
    identify: (lines) => {
      rewireMain();
      if (!chrome.ramecek || !chrome.bold) return;
      const ys = lines.length * 10 + 10;
      const x = 320 - 200;
      const y = 240 - Math.trunc(ys / 2);
      createFrame(ctx, chrome.ramecek, x, y, 400, ys, true);
      lines.forEach((line, i) => drawBitmapText(ctx, chrome.bold!, line, x + 5, y + 5 + i * 10, fontColors(0)));
    },
    dialog: (dialog, mob) => startDialog(dialog, mob),
    shop: (shopId) => enterShop(shopId),
    spin: () => {
      if (virSpin) return;
      const rnd = mobWorld ? mobWorld.rnd : (n: number) => Math.floor(Math.random() * n);
      virSpin = { smer: rnd(100) < 50 ? -1 : 1, left: 8 };
      do virTurn();
      while (virSpin && !viewTransition);
    },
    teleportEffect: (effect) => teleportEffectStart(effect, false),
    teleportMob: (mob) => withMagic((g) => spellTeleport(g, -(mob + 1), -1, -1)),
    boat: () => undefined,
    book: (name, pos) => {
      void addTextToBook(name, pos);
    },
    bookScroll: (name, pos) => {
      const book = scriptWorld?.book;
      if (!book || !scriptWorld) return;
      scriptWorld.bookPage = (book.countPages() & ~1) + 1;
      void addTextToBook(name || BOOK_TEXTS, pos);
    },
    fx: playFxAt,
    rune: (rune, item) => {
      bottRune = { rune, item };
      statusText = '';
      fluteBar = false;
      armBottTimer();
    },
  };

  function setupScript(): void {
    if (!scriptWorld) return;
    const map = state.map;
    pristine = capturePristine(map);
    const saved = loadMapState(scriptWorld.store, scriptWorld.fileName, map);
    sanitizeMap(map);
    mapNotes = (saved?.notes ?? []).map((n) => ({ ...n }));
    const table = map.macroBlock ? loadMacros(map.macroBlock) : { records: new Map(), count: 0 };
    script = createMapScript(map, table, scriptHost, {
      levelTexts,
      systemTexts: scriptWorld.systemTexts,
      items: (world.items ?? []) as ItemDef[],
      globals: scriptWorld.globals,
      waterBreath: specials.waterBreath,
    });
    if (saved) {
      applyScriptState(saved, script);
      if (mobWorld) applyMobState(saved, mobWorld);
    }
    script.mobs = mobWorld;
    scriptWorld.globals.events = scriptWorld.savedEvents ?? emptyGlobalEvents();
    delete scriptWorld.savedEvents;
    buildPlayerMap(script);
    startLevel(script);
    if (scriptWorld.shops) rerollAllShops(scriptWorld.shops, dialogRnd);
  }

  function leaveMap(): void {
    withMagic((g) => removeAllMobSpells(g));
    if (mobWorld) regenAllMobs(mobWorld);
    if (!scriptWorld || !script || !pristine) return;
    scriptWorld.store.leaving.set(scriptWorld.fileName, state.sector);
    saveMapState(scriptWorld.store, scriptWorld.fileName, script, pristine, mobWorld);
  }

  function snapshotMap(): void {
    if (!scriptWorld || !script || !pristine) return;
    saveMapState(scriptWorld.store, scriptWorld.fileName, script, pristine, mobWorld);
    const saved = scriptWorld.store.maps.get(scriptWorld.fileName);
    if (saved) saved.notes = mapNotes.map((n) => ({ ...n }));
  }

  async function enterLevel(level: MacroLoadLevel, keepCurrent = true): Promise<void> {
    if (!scriptWorld) return;
    const fileName = level.name.toUpperCase();
    const loaded = await loadMap(fileName);
    if (!loaded) return;
    if (keepCurrent) leaveMap();
    soundLeaveMap();
    scriptWorld.fileName = fileName;
    let sector = level.startPos;
    let direction = level.dir & 3;
    if (sector === 0) {
      sector = scriptWorld.store.leaving.get(fileName) ?? 0;
      if (sector === 0) {
        sector = loaded.map.startSector;
        direction = loaded.map.startDirection & 3;
      } else {
        direction = 0;
        for (let i = 0; i < 4; i++) {
          if (~(loaded.map.sides[sector * 4 + i]?.flags ?? 0) & (SD_PLAY_IMPS | SD_PRIM_VIS)) {
            direction = i;
            break;
          }
        }
      }
    }
    state = { map: loaded.map, sector, direction: direction as DungeonState['direction'] };
    textures = loaded.textures;
    levelTexts = loaded.levelTexts;
    battle = null;
    syncKeyboardWiring();
    enterMapGroups(fileName);
    mobWorld = createMobWorld();
    if (mobWorld) attachMagicHooks(mobWorld);
    statusText = '';
    soundEnterMap();
    setupScript();
    if (script) chodSPostavama(script);
    if (mobWorld) syncParty(mobWorld);
    recalcVolumes();
    draw();
    enterGame();
    if (autosaveOnEnter) {
      autosave();
      autosaveOnEnter = false;
    }
  }

  let autosaveOnEnter = false;
  let levelLoading = false;
  function afterScriptEvent(): void {
    if (script?.pendingLevel && !levelLoading && !teleEffect) {
      const level = script.pendingLevel;
      script.pendingLevel = null;
      levelLoading = true;
      void enterLevel(level).finally(() => {
        levelLoading = false;
      });
    }
    if (!ending && party.length > 0 && !battle) {
      const d = checkEndGame(groupMembers(), curGroup);
      if (d === 1) wireEndGame();
      else if (d === 2) {
        const i = mrtvaSkupina(groupMembers());
        if (i >= 0) zmenSkupinuMember(i);
      }
    }
  }

  function scriptCalcGame(): void {
    if (!script) return;
    if (script.dActions) doDelayActions(script);
    checkPlayersPlace(script, 0);
  }

  function animationMacros(): ((side: number, flags: number, soundFlags: number) => void) | undefined {
    const s = script;
    if (!s) return undefined;
    return (side, flags, soundFlags) => {
      s.soundSideFlags = soundFlags;
      callMacro(s, side, flags);
      s.soundSideFlags = 0;
    };
  }

  function testCanWalk(): boolean {
    return withParty((fighters) => !fighters.some((h) => h.groupnum === curGroup && h.lives && (h.vlastnosti[VLS.POHYB] === 0 || h.kondice === 0)));
  }

  function scriptStep(smer: number): void {
    const s = script;
    if (!s || ending || levelLoading) return;
    if (s.passZavora) return;
    if (s.lodka && (smer === 1 || smer === 3)) return;
    s.cancelPass = false;
    const drs = (state.direction + smer) & 3;
    const sid = state.sector * 4 + drs;
    const sect = state.sector;
    callMacro(s, sid, MC.EXIT);
    afterVideo(() => {
      const nopass = !canStepSide(s, sid);
      callMacro(s, sid, nopass ? MC.PASSFAIL : MC.PASSSUC);
      afterVideo(() => scriptStepWalk(s, smer, drs, sect, nopass));
    });
  }

  function afterVideo(cont: () => void): void {
    afterPending(() => video, cont);
  }

  function scriptStepWalk(s: MapScript, smer: number, drs: number, sect: number, nopassIn: boolean): void {
    let nopass = nopassIn;
    let canGo = true;
    if (battle && battle.phase === 'moving') {
      if (!moverCanStep(battle)) nopass = true;
    } else canGo = testCanWalk();
    if (!canGo) {
      setStatus(scriptWorld?.systemTexts.get(220) ?? '');
      afterScriptEvent();
      draw();
      return;
    }
    if (forceStartDialog) s.cancelPass = true;
    if (s.cancelPass) {
      afterScriptEvent();
      draw();
      return;
    }
    globEvent(s, MAGLOB_ONSTEP, state.sector, state.direction);
    afterVideo(() => {
      if (s.globals.events[MAGLOB_ONSTEP]?.cancel) {
        afterScriptEvent();
        draw();
        return;
      }
      scriptStepMove(s, smer, drs, sect, nopass);
    });
  }

  function scriptStepMove(s: MapScript, smer: number, drs: number, sect: number, nopassIn: boolean): void {
    let nopass = nopassIn;
    if (magicState.halucination) doHalucinace();
    let nsect: number;
    if (state.sector !== sect) {
      nsect = state.sector;
      setViewPos(sect, state.direction);
    } else nsect = state.map.sectors[state.sector]?.stepNext[drs] ?? 0;
    const target = state.map.sectors[nsect];
    if (target?.sectorType === S_SCHODY) {
      setViewPos(state.sector, state.direction + (target.sideTag ?? 0));
      nsect = target.sectorTag ?? 0;
      if (mobWorld) {
        let i = mobWorld.mobMap[nsect] ?? 0;
        while (i !== 0) {
          i--;
          const m = mobWorld.mobs[i]!;
          m.sector = m.homePos;
          i = m.next;
        }
        mobWorld.mobMap[nsect] = 0;
      }
    } else if (mobWorld?.mobMap[nsect] && !nopass) {
      if (battle || !mobAlter(mobWorld, nsect)) {
        draw();
        return;
      }
    }
    s.passZavora = true;
    startArrowAnim(RELATIVE_STEP_ARROWS[smer]!);
    if (s.pendingLevel) {
      if (!battle) {
        s.passZavora = false;
        afterScriptEvent();
        draw();
        return;
      }
      nopass = true;
      s.pendingLevel = null;
    }
    const before = state.sector;
    if (!nopass) {
      aPass(s, state.sector, drs, mobWorld ? (sector) => spreadNoise(mobWorld!, sector) : undefined);
      setViewPos(nsect, state.direction);
      moveLodka(s, sect, nsect);
      chodSPostavama(s);
      if (mobWorld && !battle) {
        syncParty(mobWorld);
        checkAllMobs(mobWorld);
      }
      stepAllAnimations(state.map, animationMacros());
      if (mobWorld && !battle) calcMobs(mobWorld);
      scriptCalcGame();
    }
    afterVideo(() => scriptStepEnd(s, smer, sect, nopass, before));
  }

  function scriptStepEnd(s: MapScript, smer: number, sect: number, nopass: boolean, before: number): void {
    if (!s.cancelPass && !nopass) startViewTransition(smer % 2 === 0 ? 'walk' : 'turn', smer === 0 || smer === 1 ? 1 : -1);
    const z = postavyPropadnout(s, state.sector);
    if (z !== state.sector) setViewPos(z, state.direction);
    checkPostavyTeleport(s);
    recheckButton(s, sect, true);
    recheckButton(s, state.sector, true);
    checkPlayersPlace(s, 1);
    s.cancelPass = false;
    s.passZavora = false;
    runForcedDialog();
    if (battle && state.sector !== before) moverStepped(battle);
    if (mobWorld) syncParty(mobWorld);
    if (mobWorld?.battle && !battle) startBattleNow();
    afterScriptEvent();
    draw();
  }

  function chodSPostavama(s: MapScript): void {
    chodGroup();
    buildPlayerMap(s);
  }

  function scriptTouch(): void {
    if (!script) return;
    aTouch(script, state.sector, state.direction);
    afterScriptEvent();
    draw();
  }

  const magicData = world.magic;
  const magicHost: MagicHost | null = magicData
    ? {
        spells: magicData.spells,
        code: magicData.code,
        items: () => world.items ?? [],
        map: () => state.map,
        levelFname: () => scriptWorld?.fileName ?? '',
        rnd: (n) => (mobWorld ? mobWorld.rnd(n) : n > 0 ? Math.floor(Math.random() * n) : 0),
        party: () => magicFighters,
        viewSector: () => state.sector,
        viewDir: () => state.direction,
        battle: () => battle !== null,
        setBattle: () => {
          if (mobWorld) mobWorld.battle = true;
        },
        mobs: () => mobWorld?.mobs ?? [],
        mobMap: () => mobWorld?.mobMap ?? new Uint8Array(state.map.sectors.length),
        automapped: () => automappedOf(state.map),
        texty: (n) => scriptWorld?.systemTexts.get(n) ?? chrome.battle?.labels[n] ?? '',
        text: (message) => {
          setStatus(message);
        },
        globEvent: (ev, sector, dir) => (script ? globEvent(script, ev, sector, dir) : true),
        globEvents: (first, last, sector, dir, param) => (script ? globEvents(script, first, last, sector, dir, param) : true),
        playerHit: (f, dmg, manashield) => {
          const dead = playerHit(f, dmg, battle !== null, world.items ?? [], manashield);
          if (dmg > 0 && playerEvents.audible) playAtSector(`JAUU${(mobWorld?.rnd(2) ?? 0) + 1}${f.character.female ? 'F' : 'M'}.WAV`, f.sektor, state.sector);
          return dead;
        },
        playerCheckDeath: (f, afterRound) => {
          playerCheckDeath(f, battle !== null, afterRound, world.items ?? []);
        },
        mobHit: (m, dmg, sel) => {
          if (!mobWorld) return;
          if (mobWorld.combat) {
            if (sel !== undefined) mobWorld.combat.selectPlayer = sel;
            mobWorld.combat.vybranaZbran = -1;
          }
          mobHit(mobWorld, m, dmg);
        },
        checkNewLevel: (f) => checkNewLevel(f, world.items ?? [], mobWorld?.rnd ?? ((n) => Math.floor(Math.random() * n))),
        anim: (name) => startSpellAnim(name),
        sound: (name) => playAtChannel(name, 0),
        spectxtr: (sector, kind, count) => {
          if (mobWorld) addSpecTexture(mobWorld, sector, count, 1, 0, kind);
        },
        sampleAt: (name, sector) => playAtSector(name, state.sector, sector),
        pushItem: (sector, dir, items) => {
          if (script) pushItem(script, sector, dir, items);
          else pushFloorItemGroup(state.map, sector, dir, items);
        },
        throwFly: (spec: FlySpec) => {
          if (!mobWorld) return;
          mobWorld.flies ??= [];
          mobWorld.flies.unshift({ sector: spec.sector, smer: spec.smer, xpos: spec.xpos, ypos: spec.ypos, zpos: spec.zpos, items: [spec.item], counter: 0, animPos: 0, flags: spec.flags, owner: spec.owner, speed: spec.speed, velocity: 0, hitBonus: 0, damage: 0, lives: spec.lives });
        },
        teleportParty: (sector, dir, mask, effect) => {
          if (!mask) {
            teleportEffectStart(true, true);
            return;
          }
          if (effect && !script) startSpellAnim('TELEPORT.MGF');
          if (script) postavyTeleportEffect(script, sector, dir, mask, effect);
          else state = { ...state, sector, direction: (dir & 3) as DungeonState['direction'] };
        },
        loadLevel: (name, sector, dir) => {
          if (script) script.pendingLevel = { name, startPos: sector, dir };
          battle = null;
          syncKeyboardWiring();
          if (mobWorld) delete mobWorld.combat;
        },
        chveni: (n) => {
          chveniCount = n;
        },
        spellIcon: (mask) => {
          spellIconPhase = 0;
          spellIconMask |= mask;
        },
        refreshMobMap: () => {
          if (mobWorld) refreshMobMap(mobWorld);
        },
        mobCheckNextSector: (sector, dir, alone, passable) => (mobWorld ? checkNext(mobWorld, sector, dir, alone, passable) : 1),
        tracePath: (sector, dir) => (mobWorld ? tracePath(mobWorld, sector, dir) : -255),
        lastReachable: (sector) => {
          let last = sector;
          if (mobWorld)
            labyrinthFindPath(mobWorld, sector, 65535, SD_PLAY_IMPS, (s) => {
              last = s;
              return true;
            });
          return last;
        },
        demon: (index) => magicData.demons[index],
        curGroup: () => curGroup,
        setCurGroup: (group) => {
          curGroup = group;
          if (mobWorld) mobWorld.party.curGroup = group;
        },
        autoGroup: () => {
          curGroup = groupsAutoGroup(magicFighters, { sector: state.sector, dir: state.direction }, curGroup);
          if (mobWorld) mobWorld.party.curGroup = curGroup;
        },
        addToGroup: (member) => addToGroup(magicFighters, member, curGroup, script?.lodka ?? false),
        zmenSkupinu: (member) => {
          const p = magicFighters[member];
          const r = p ? zmenSkupinu(magicFighters, p) : null;
          if (!r) return;
          curGroup = r.curGroup;
          if (mobWorld) mobWorld.party.curGroup = curGroup;
          setViewPos(r.view.sector, r.view.dir);
        },
        addTimer: (delay, maxcall, proc) => {
          addToTimer(timers, TM_VZPLANUTI, delay, maxcall, () => {
            withMagic(() => proc());
            afterScriptEvent();
          });
        },
        ...(magicData.extras !== undefined ? { extras: magicData.extras } : {}),
      }
    : null;
  const magic: Magic | null = magicHost ? { state: magicState, host: magicHost } : null;

  function withMagic(fn: (g: Magic) => void, selectPlayer = -1): void {
    const g = magic;
    if (!g) return;
    withParty((fighters) => {
      const prev = magicFighters;
      magicFighters = fighters;
      let temp = false;
      if (mobWorld && !mobWorld.combat) {
        mobWorld.combat = { fighters, items: world.items ?? [], selectPlayer, vybranaZbran: -1, log: [] };
        temp = true;
      } else if (mobWorld?.combat && selectPlayer >= 0) mobWorld.combat.selectPlayer = selectPlayer;
      try {
        fn(g);
      } finally {
        if (temp && mobWorld) delete mobWorld.combat;
        magicFighters = prev;
        if (mobWorld) mobWorld.hlubinaLevel = magicState.hlubinaLevel;
      }
    });
  }

  function attachMagicHooks(mw: MobWorld): void {
    if (!magicData) return;
    mw.spellTrack = (spell) => getSpellTrack(magicData.spells, spell);
    mw.mobCast = (m) => withMagic((g) => mobCast(g, m.casting, m, mw.mobs.indexOf(m)));
    mw.areaCast = (spell, sector, owner) => withMagic((g) => areaCast(g, spell, sector, owner, true));
    mw.busy = () => magicBusy;
    mw.hlubinaLevel = magicState.hlubinaLevel;
  }

  function teleportEffectStart(effect: boolean, blank: boolean): boolean {
    if (teleEffect) return false;
    if (!effect) return true;
    if (mobWorld) addSpecTexture(mobWorld, state.sector, 14, 1, 0, 'telep');
    playAtChannel('TELEPIN.WAV', 2);
    teleEffect = { sector: state.sector, direction: state.direction, counter: 0, started: false, moved: false, blank };
    if (script?.passZavora) script.cancelPass = true;
    startSpellAnim('TELEPORT.MGF');
    return true;
  }

  function virTurn(): void {
    const spin = virSpin;
    if (!spin) return;
    if (script) script.passZavora = false;
    turn(spin.smer === 1 ? 'turnRight' : 'turnLeft');
    if (--spin.left <= 0) {
      virSpin = null;
      if (script) script.cancelPass = true;
    }
  }

  function startSpellAnim(name: string, mirror = false, weapon = false): void {
    if (spellAnim) {
      if (name.toUpperCase() === 'TELEPORT.MGF') pendingAnim = name;
      return;
    }
    const raw = magicData?.extract(name.toUpperCase());
    const player = raw ? openMgif(raw) : null;
    if (player) spellAnim = { player, last: false, name: name.toUpperCase(), mirror, weapon };
    else if (teleEffect && name.toUpperCase() === 'TELEPORT.MGF') teleEffect = null;
  }

  function magicFrame(): void {
    let busy = false;
    if (spellAnim) {
      busy = true;
      advanceSpellAnim();
    }
    if (spellIconMask && ++spellIconPhase >= 10) {
      spellIconMask = 0;
      spellIconPhase = 0;
    }
    if (magic && (magicState.timers.length || magicState.table.some((t) => t?.wait))) {
      withMagic((g) => {
        if (kouzlaAnm(g)) busy = true;
        magicTimers(g, TICK_MS / 25);
      });
      afterScriptEvent();
    }
    magicBusy = busy || spellAnim !== null;
  }

  function advanceSpellAnim(): void {
    if (spellAnim) {
      if (spellAnim.last) {
        const wasTeleport = spellAnim.name === 'TELEPORT.MGF';
        spellAnim = null;
        if (pendingAnim) {
          const next = pendingAnim;
          pendingAnim = null;
          startSpellAnim(next);
        }
        if (wasTeleport && teleEffect?.started) {
          teleEffect = null;
          afterScriptEvent();
        }
      } else {
        if (!mgifPlay(spellAnim.player)) spellAnim.last = true;
        if (spellAnim.weapon && battle) battle.animFrames++;
        if (teleEffect && spellAnim.name === 'TELEPORT.MGF') {
          teleEffect.started = true;
          if (++teleEffect.counter === 6) teleEffect.moved = true;
        }
      }
    }
  }

  function doHalucinace(): void {
    const rnd = magicHost?.rnd ?? ((n: number) => Math.floor(Math.random() * n));
    magicState.halSector = rnd(state.map.sectors.length - 1) + 1;
    magicState.halDir = rnd(4);
  }

  function stepChveni(): boolean {
    if (!chveniCount) return false;
    chveniCount--;
    if (!chveniCount) chveniPos = 0;
    const rect = canvas.getBoundingClientRect();
    canvas.style.transform = chveniPos ? `translateX(${8 * Math.min(rect.width / canvas.width, rect.height / canvas.height)}px)` : '';
    chveniPos = chveniPos ? 0 : 1;
    return true;
  }

  function onPlayerDied(f: Fighter): void {
    const mp = state.map.sectors[f.sektor]?.sectorType;
    if (mp === S_VODA || mp === S_LAVA || mp === S_VIR) f.sektor = 0;
    if (script) globEvent(script, MAGLOB_ONDEADMAN + (f.character.female ? 1 : 0), state.sector, state.direction);
  }

  function onPlayerHit(f: Fighter): boolean {
    const audible = script ? globEvent(script, MAGLOB_ONHITMAN + (f.character.female ? 1 : 0), f.sektor, f.direction) : true;
    addClearZasahy(f.index, f.dostal, 100 + (mobWorld ? mobWorld.rnd(100) : Math.floor(Math.random() * 100)));
    return audible;
  }

  function addClearZasahy(index: number, dostal: number, delay: number): void {
    addToTimer(timers, TM_CLEAR_ZASAHY, delay, 1, () => vymazZasahy(index, dostal));
  }

  function vymazZasahy(index: number, dostal: number): void {
    const f = mobWorld?.combat?.fighters[index] ?? activeFighters?.[index];
    if (f) {
      if (f.dostal !== dostal) return;
      f.dostal = 0;
      if (mobWorld?.combat) syncFighters();
    } else {
      const c = party[index];
      if (!c || (c.dostal ?? 0) !== dostal) return;
      party = party.map((m, i) => (i === index ? { ...m, dostal: 0 } : m));
    }
    draw();
  }

  function onDemonDeath(f: Fighter): void {
    if (!magic) return;
    const prev = magicFighters;
    magicFighters = mobWorld?.combat?.fighters ?? activeFighters ?? prev;
    unaffectDemon(magic, f.index);
    magicFighters = prev;
  }

  function applySavedSpells(showLives: boolean | undefined): void {
    const saved = scriptWorld?.savedSpells;
    if (!saved) return;
    delete scriptWorld.savedSpells;
    loadSpells(magicState, saved);
    if (showLives !== undefined) magicState.showLives = showLives;
    if (mobWorld) mobWorld.hlubinaLevel = magicState.hlubinaLevel;
  }

  function casterStats(i: number): Fighter | null {
    const combat = mobWorld?.combat?.fighters[i];
    if (combat) return combat;
    const member = party[i];
    return member ? createFighter(member, i, world.items ?? []) : null;
  }

  function openRunes(caster: number, battleMode: boolean): void {
    if (!magicData || !chrome.runes) return;
    muteAllTracks();
    const ui: RuneUi = { mode: 'runes', caster, battle: battleMode, data1: 0, data2: 0, powers: [0, 1, 2], powersInfo: [null, null, null], deathPlay: false, farPlay: false, shown: false, filled: 0 };
    runeUi = ui;
    syncKeyboardWiring();
    runeName = null;
    runeInfo = null;
    addDelaier(ui);
    draw();
  }

  function addDelaier(ui: RuneUi): void {
    deleteFromTimer(timers, TM_DELAIER);
    addToTimer(timers, TM_DELAIER, 12, 1, () => {
      if (runeUi !== ui) return;
      ui.shown = true;
      draw();
    });
  }

  function wireFlyCasting(i: number): void {
    const member = party[i];
    if (!member || !(member.lives ?? 1)) return;
    openRunes(i, false);
  }

  function closeRunes(): void {
    runeUi = null;
    syncKeyboardWiring();
    deleteFromTimer(timers, TM_DELAIER);
    recalcVolumes();
    runeName = null;
    runeInfo = null;
  }

  function finishRune(ui: RuneUi): void {
    closeRunes();
    if (ui.battle) {
      if (battle) addMagicAction(battle, ui.data1, ui.data2);
      unwireTeleportMap();
      syncFighters();
    } else {
      unwireTeleportMap();
      magicState.teleportTarget = ui.data2;
      withMagic((g) => {
        const p = g.host.party()[ui.caster];
        if (p) cast(g, ui.data1, p, ui.caster, false);
      }, ui.caster);
      afterScriptEvent();
    }
    draw();
  }

  function runeEnabled(caster: number, strnum: number): boolean {
    const p = casterStats(caster);
    return Boolean(magicData && p && getRuneEnable(magicData.spells, p, strnum));
  }

  function onRuneMouseMove(x: number, y: number): void {
    const ui = runeUi;
    const assets = chrome.runes;
    if (!ui || !assets || !magicData) return;
    if (ui.mode === 'runes') {
      if (x < RUNE_PANEL.x || y < RUNE_PANEL.y) return;
      const c = runeMaskAt(assets.mask, x - RUNE_PANEL.x, y - RUNE_PANEL.y);
      const cc = c - 6;
      const runes = scriptWorld?.globals.runes[selZivel] ?? 0;
      if (c && cc >= 0 && runes & (1 << cc)) runeName = getRuneName(magicData.spells, (selZivel * 7 + cc) * 3);
      if (cc < 0) runeName = null;
      runeInfo = null;
      ui.shown = true;
      draw();
      return;
    }
    if (x < 500 || x > 637 || y < 376) return;
    const row = powerRowAt(x, y);
    runeInfo = row !== null ? ui.powersInfo[row] ?? null : null;
    draw();
  }

  function onRuneMouseDown(e: MouseEvent, x: number, y: number): void {
    const ui = runeUi;
    if (!ui || !chrome.runes || !magicData) return;
    const mask = e.button === 0 ? MS_EVENT_MOUSE_LPRESS : e.button === 2 ? MS_EVENT_MOUSE_RPRESS : 0;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    if (ui.mode === 'runes') msClicker(xi, yi, mask, CLK_RUNES, GAME_CLK_MAP, H_MS_DEFAULT, runesProcs(ui), gameClkProcs);
    else msClicker(xi, yi, mask, clkPower(ui.mode === 'who'), GAME_CLK_MAP, H_MS_DEFAULT, powerProcs(ui), gameClkProcs);
  }

  function runesProcs(ui: RuneUi): Partial<Record<RunesProc, ClkProc>> {
    return {
      runes_mask: (_id, _xa, _ya, xr, yr) => {
        const assets = chrome.runes;
        if (!assets || !magicData) return true;
        const c = runeMaskAt(assets.mask, xr, yr);
        const cc = c - 6;
        if (c) {
          const runes = scriptWorld?.globals.runes[selZivel] ?? 0;
          if (c < 6) selZivel = c - 1;
          else if (runes & (1 << cc)) {
            ui.data1 = (selZivel * 7 + cc) * 3;
            ui.mode = 'power';
            syncKeyboardWiring();
            ui.shown = false;
            ui.filled = c;
            addDelaier(ui);
            const p = casterStats(ui.caster);
            for (let i = 0; i < 3; i++) {
              ui.powers[i] = p ? getSpellColor(magicData.spells, p, ui.data1 + i) : 1;
              ui.powersInfo[i] = getSpellInfo(magicData.spells, ui.data1 + i, magicHost!.texty);
            }
            draw();
            return true;
          }
        }
        if (cc < 0) runeName = null;
        runeInfo = null;
        ui.shown = true;
        draw();
        return true;
      },
      cancel_runes: () => {
        closeRunes();
        draw();
        return true;
      },
      empty_clk: () => true,
    };
  }

  function powerProcs(ui: RuneUi): Partial<Record<PowerProc, ClkProc>> {
    return {
      power: (id) => {
        selectPower(ui, id);
        return true;
      },
      cancel_power: () => {
        closeRunes();
        draw();
        return true;
      },
      ask_who_proc: (_id, _xa, _ya, xr) => {
        if (!chrome.okno) return false;
        const i = Math.trunc(xr / chrome.okno.width);
        const slot = i < party.length ? groupSort()[i] : undefined;
        const m = slot !== undefined ? party[slot] : undefined;
        if (slot === undefined || !m || !canSelectPlayer(m, ui.deathPlay, ui.farPlay)) return false;
        chooseWho(ui, slot);
        return true;
      },
      empty_clk: () => true,
    };
  }

  let powerHighlight: number | null = null;

  function selectPower(ui: RuneUi, id: number): void {
    if (!magicData || ui.powers[id] === 1) return;
    ui.shown = true;
    powerHighlight = id;
    ui.data1 -= ui.data1 % 3;
    ui.data1 += id;
    const who = askWho(magicData.spells, ui.data1);
    if (who > 1) {
      ui.deathPlay = who === 3;
      ui.farPlay = who === 4;
      ui.mode = 'who';
      draw();
      return;
    }
    withTeleportTarget(ui, true, () => {
      if (who === 1) ui.data1 += (ui.caster + 1) << 9;
      finishRune(ui);
    });
  }

  function isPlayerNear(sector: number, p: Character): boolean {
    const mm = mobWorld?.mobMap;
    if (mm?.[sector]) return false;
    if (sector === p.sektor) return true;
    for (let i = 0; i < 4; i++) {
      const sn = state.map.sectors[sector]?.stepNext[i] ?? 0;
      if (mm?.[sn]) continue;
      if (sn === p.sektor && !((state.map.sides[sector * 4 + i]?.flags ?? 0) & SD_PLAY_IMPS)) return true;
    }
    return false;
  }

  function canSelectPlayer(m: Character, deathPlay: boolean, farPlay = false): boolean {
    const lives = m.lives ?? 1;
    const sektor = m.sektor ?? state.sector;
    if (deathPlay) return lives === 0 && (sektor === 0 || sektor === state.sector);
    const side = state.sector * 4 + state.direction;
    return !(lives === 0 && (m.kondice ?? 1) === 0) && (farPlay || sektor === state.sector || (!((state.map.sides[side]?.flags ?? 0) & SD_PLAY_IMPS) && isPlayerNear(state.map.sectors[state.sector]?.stepNext[state.direction] ?? 0, m)));
  }

  function chooseWho(ui: RuneUi, i: number): void {
    const m = party[i];
    if (!m || !canSelectPlayer(m, ui.deathPlay, ui.farPlay)) return;
    withTeleportTarget(ui, false, () => {
      ui.data1 += (i + 1) << 9;
      finishRune(ui);
    });
  }

  function withTeleportTarget(ui: RuneUi, armed: boolean, next: () => void): void {
    if (!magicData || !getSpellTeleport(magicData.spells, ui.data1 & 511) || !chrome.automap) {
      next();
      return;
    }
    const marked = new Uint8Array(state.map.sectors.length);
    const queue = [state.sector];
    marked[state.sector] = 1;
    for (let cur = 0; cur < queue.length; cur++) {
      const ss = queue[cur]!;
      for (let k = 0; k < 4; k++) {
        if ((state.map.sides[ss * 4 + k]?.flags ?? 0) & SD_PLAY_IMPS) continue;
        const d = state.map.sectors[ss]?.stepNext[k] ?? 0;
        if (marked[d]) continue;
        marked[d] = 1;
        queue.push(d);
      }
    }
    marked[0] = 0;
    teleportMapOpen = true;
    const pick: NonNullable<typeof teleportPick> = {
      marked,
      view: initialAutomapView(state.map, state.sector),
      keyExit: false,
      done: (sector) => {
        teleportPick = null;
        syncKeyboardWiring();
        if (!sector) {
          unwireTeleportMap();
          closeRunes();
          if (pick.keyExit && armed && !ui.battle) {
            ui.data2 = 0;
            finishRune(ui);
          }
          draw();
          return;
        }
        ui.data2 = sector;
        next();
      },
    };
    teleportPick = pick;
    syncKeyboardWiring();
    draw();
  }

  function unwireTeleportMap(): void {
    if (!teleportMapOpen) return;
    teleportMapOpen = false;
    if (script) {
      globEvent(script, MAGLOB_AFTERMAPOPEN, state.sector, state.direction);
      afterScriptEvent();
    }
  }

  function teleportMapKeyExit(pick: NonNullable<typeof teleportPick>): void {
    pick.keyExit = true;
    unwireTeleportMap();
    const ui = runeUi;
    if (!ui) return;
    muteAllTracks();
    ui.mode = 'runes';
    ui.shown = false;
    addDelaier(ui);
    syncKeyboardWiring();
  }

  function onTeleportPickMouseDown(e: MouseEvent, x: number, y: number): void {
    dispatchClick(e, x, y, CLK_TELEPORT_VIEW, teleportProcs);
  }

  const teleportProcs: Partial<Record<TeleportViewProc, ClkProc>> = {
    map_target_select: (_id, xa, ya) => mapTargetSelect(xa, ya),
    map_target_cancel: () => {
      teleportPick?.done(0);
      return true;
    },
    empty_clk: () => true,
  };

  function mapTargetSelect(x: number, y: number): boolean {
    const pick = teleportPick;
    if (!pick) return false;
    const here = state.map.sectors[state.sector];
    const xp = (here?.x ?? 0) * 8;
    const yp = (here?.y ?? 0) * 8;
    const disclosed = 0x40;
    for (let id = 1; id < state.map.sectors.length; id++) {
      const sec = state.map.sectors[id]!;
      if (!(automappedOf(state.map)[id] || (sec.mapFlags ?? 0) & disclosed) || !pick.marked[id] || (sec.layer ?? 0) !== pick.view.depth) continue;
      const x1 = (sec.x ?? 0) * 8 + pick.view.xr * 8 - xp + 320;
      const y1 = (sec.y ?? 0) * 8 + pick.view.yr * 8 - yp + 197;
      if (x >= x1 && x <= x1 + 8 && y >= y1 && y <= y1 + 8) {
        pick.done(id);
        return true;
      }
    }
    return false;
  }

  function mapTeleportKeyboard(c: number): boolean {
    switch (c >> 8) {
      case 1:
      case 15:
      case 50:
        teleportPick?.done(0);
        return true;
    }
    return false;
  }


  function selectRuneKbd(c: number): void {
    if (!runeUi || runeUi.mode !== 'runes') return;
    switch (c >> 8) {
      case 1:
        closeRunes();
        break;
      case 32:
      case 0x4d:
        selZivel = (selZivel + 1) % 5;
        break;
      case 30:
      case 0x4b:
        selZivel = (selZivel + 4) % 5;
        break;
      default:
        return;
    }
    if (runeUi) runeUi.shown = true;
    draw();
  }


  function drawMagicOverlay(): void {
    const assets = chrome.runes;
    if (!assets) return;
    const okno = chrome.okno;
    if (okno) {
      const moving = battle?.phase === 'moving';
      let slot = 0;
      party.forEach((_, i) => {
        if (moving && battle && i !== battle.movingPlayer) return;
        const x = 54 + okno.width * slot++;
        if (spellIconMask & (1 << i) && assets.spellDef) drawSpellDef(ctx, assets.spellDef, x, spellIconPhase);
      });
    }
    const ui = runeUi;
    if (!ui) return;
    if (!battle && runeName !== null && chrome.battle) {
      const maxy = 10 * (runeInfo ? 2 : 1) + 5;
      transBar(ctx, 0, 377 - maxy, 640, maxy, 0);
      drawAlignedText(ctx, chrome.battle.litt5, runeName, 580, 376, 1, 2, BATTLE_YELLOW);
      if (runeInfo) drawAlignedText(ctx, chrome.battle.litt5, runeInfo, 580, 362, 1, 2, BATTLE_YELLOW);
    }
    if (ui.mode === 'runes') {
      if (ui.shown) drawRuneBar(ctx, assets, selZivel, scriptWorld?.globals.runes[selZivel] ?? 0, (strnum) => runeEnabled(ui.caster, strnum));
    } else if (ui.shown) drawPowerBar(ctx, assets, ui.powers, powerHighlight);
    else {
      drawRuneBar(ctx, assets, selZivel, scriptWorld?.globals.runes[selZivel] ?? 0, (strnum) => runeEnabled(ui.caster, strnum));
      fillRune(ctx, assets.mask, ui.filled);
    }
  }

  let dialogVm: Dialog | null = null;
  let dialogUi: {
    mode: 'text' | 'who' | 'dark' | 'wait';
    p1: number;
    until: number;
    gtime: number;
    backPic: ImageData | null;
    anim: { player: MgifPlayer; speed: number; rep: number; cntr: number; spdc: number; tm: number; frame: ImageData; data: Uint8Array } | null;
  } | null = null;
  let forceStartDialog: { dialog: number; mob: number } | null = null;
  let shopUi: {
    shop: Shop;
    topItem: number;
    map: number[];
    pos: number[];
    curOwner: number;
    sector: number;
    bubble: string | null;
    haggle: { win: GuiWindow; args: { cena: number; puvod: number; pocet: number; posledni: number; money: number; mode: number }; done: (r: HaggleResult) => void } | null;
  } | null = null;
  let curShop: Shop | null = null;

  function dialogRnd(n: number): number {
    return mobWorld ? mobWorld.rnd(n) : n > 0 ? Math.floor(Math.random() * n) : 0;
  }

  function texty(n: number): string {
    return scriptWorld?.systemTexts.get(n) ?? '';
  }

  function qItemSlot(c: Character, itnum: number): { list: 'inv' | 'wearing'; index: number } | null {
    for (let j = 0; j < c.invSize; j++) if (c.inv[j] === itnum) return { list: 'inv', index: j };
    for (let j = 0; j < c.wearing.length; j++) if (c.wearing[j] === itnum) return { list: 'wearing', index: j };
    for (let j = 0; j < c.rings.length; j++) if (c.rings[j] === itnum) return { list: 'wearing', index: j };
    return null;
  }

  function qItem(itnum: number): { member: number; list: 'inv' | 'wearing'; index: number } | null {
    itnum++;
    for (let i = 0; i < party.length; i++) {
      const slot = qItemSlot(party[i]!, itnum);
      if (slot) return { member: i, ...slot };
    }
    return null;
  }

  function unaffectDemons(): void {
    const g = magic;
    if (!g) return;
    withParty((fighters) => {
      fighters.forEach((f, i) => {
        if (isDemon(f)) unaffectDemon(g, i);
      });
    });
  }

  const dialogHost: DialogHost = {
    wrap: (text, width) => (chrome.bold ? zalamovani(chrome.bold, text, width).lines : [text]),
    texty,
    levelText: (n) => levelTexts.get(n) ?? '',
    rnd: dialogRnd,
    withParty: (fn) => withParty((fighters) => fn(fighters)),
    recalc: (f) => recalcFighter(f as Fighter, world.items ?? []),
    maxHlad: (f) => maxHlad(f.vlastnosti),
    maxZizen: (f) => maxZizen(f.vlastnosti),
    weaponSkill: (level) => WEAPON_SKILL[level] ?? 0,
    money: () => scriptWorld?.globals.money ?? 0,
    setMoney: (value) => {
      if (scriptWorld) scriptWorld.globals.money = value;
    },
    runes: scriptWorld?.globals.runes ?? new Uint8Array(5),
    hasItem: (item) => qItem(item) !== null,
    createItem: (item) => {
      scriptHost.placePicked();
      heldItem = [item + 1];
    },
    destroyItem: (item) => {
      const q = qItem(item);
      if (!q) return;
      party = party.map((m, i) => {
        if (i !== q.member) return m;
        const list = [...m[q.list]];
        list[q.index] = 0;
        return { ...m, [q.list]: list };
      });
    },
    addToBook: (odst) => {
      const book = scriptWorld?.book;
      if (!book || !scriptWorld) return;
      scriptWorld.bookPage = (book.countPages() & ~1) + 1;
      void addTextToBook(BOOK_TEXTS, odst);
      playFxAt(FX_BOOK);
    },
    startBattle: () => {
      const m = dialogVm && dialogVm.mob !== -1 ? mobWorld?.mobs[dialogVm.mob] : undefined;
      if (m) m.vlajky |= MOB_IN_BATTLE;
      if (mobWorld) mobWorld.battle = true;
    },
    delayAction: (sector, dir) => {
      if (script) delayAction(script, 0, sector, dir, 0, 0, 0);
    },
    teleportGroup: (sector, dir) => {
      withParty((fighters) => {
        for (const h of fighters) {
          if (h.groupnum !== curGroup) continue;
          if (script) {
            recheckButton(script, h.sektor, true);
            recheckButton(script, sector, true);
          }
          h.sektor = sector;
          h.direction = dir;
        }
      });
      setViewPos(sector, dir);
      if (script) buildPlayerMap(script);
    },
    picture: () => undefined,
    runAnim: (name, speed, rep) => {
      if (!dialogUi) return;
      dialogUi.anim = null;
      const data = magicData?.extract(name.toUpperCase());
      const player = data ? openMgif(data) : null;
      if (player && data) dialogUi.anim = { player, speed, rep, cntr: rep, spdc: 0, tm: 0, frame: new ImageData(ANIM_WIDTH, ANIM_HEIGHT), data };
    },
    story: (text) => scriptHost.story?.(text),
    join: (index) => {
      const template = scriptWorld?.templates?.[index];
      if (!template || party.length >= MAX_PARTY_SIZE) return true;
      party = [...party, { ...template, sektor: state.sector, direction: state.direction, groupnum: curGroup, inmap: scriptWorld?.fileName ?? '' }];
      return false;
    },
    drop: (index) => {
      if (index < 0 || index >= MAX_PARTY_SIZE) return true;
      if (index < party.length) {
        party = party.filter((_, i) => i !== index);
        if (selected >= party.length) selected = Math.max(0, party.length - 1);
      }
      return false;
    },
    isall: () => !groupMembers().some((h) => h.sektor !== state.sector && h.lives && onMap(h)),
    setEnableGlmap: (value) => {
      if (scriptWorld) scriptWorld.globals.enableGlmap = value !== 0;
    },
    viewSector: () => state.sector,
    castSpell: (spell, cil) => withMagic((g) => addSpell(g, spell, cil, cil, true)),
    spellSound: (name) => playAtChannel(name, 0),
    error: (text) => console.warn(text),
  };

  function startDialog(dialog: number, mob: number): void {
    if (battle) callDialogNow(dialog, mob);
    else forceStartDialog = { dialog, mob };
  }

  function runForcedDialog(): void {
    if (!forceStartDialog || dialogUi || shopUi) return;
    const f = forceStartDialog;
    forceStartDialog = null;
    callDialogNow(f.dialog, f.mob);
  }

  function dialogMobFlags(mob: number): Mob | undefined {
    return mob > -1 ? mobWorld?.mobs[mob] : undefined;
  }

  function dialogStep(fn: () => DialogStop): void {
    let stop: DialogStop;
    try {
      stop = fn();
    } catch (err) {
      console.error(err);
      stop = { kind: 'exit' };
    }
    handleDialogStop(stop);
  }

  function callDialogNow(entr: number, mob: number): void {
    if (!scriptWorld?.dialogs || !chrome.dialog || !chrome.bold) return;
    dialogVm ??= createDialog(scriptWorld.dialogs, scriptWorld.globals.flags);
    const vm = dialogVm;
    const backPic = createBackPic(ctx.getImageData(0, 0, canvas.width, canvas.height));
    unaffectDemons();
    muteAllTracks();
    scriptHost.placePicked();
    dialogUi = { mode: 'text', p1: 0, until: 0, gtime: 0, backPic, anim: null };
    syncKeyboardWiring();
    dialogStep(() => callDialog(vm, dialogHost, entr, mob, dialogMobFlags(mob)));
  }

  function handleDialogStop(stop: DialogStop): void {
    const ui = dialogUi;
    if (!ui || !dialogVm) return;
    switch (stop.kind) {
      case 'select':
        ui.mode = 'text';
        break;
      case 'askWho':
        ui.mode = 'who';
        ui.p1 = stop.p1;
        break;
      case 'dark':
        ui.mode = 'dark';
        ui.until = currentTimerValue(performance.now()) + stop.time * 50;
        ui.gtime = stop.gtime;
        break;
      case 'sleep': {
        ui.mode = 'wait';
        const globals = scriptWorld?.globals;
        const st = globals ? (((globals.sleepTicks = stop.hours * HODINA), startSleep(sleepHost(globals)))) : null;
        if (!st) {
          dialogStep(() => doDialog(dialogVm!, dialogHost));
          return;
        }
        soundSleepStart();
        sleeping = { state: st, text: '', wait: 0, broken: false, done: () => dialogStep(() => doDialog(dialogVm!, dialogHost)) };
        syncKeyboardWiring();
        sleepRun();
        break;
      }
      case 'exit':
        closeDialog();
        return;
    }
    draw();
  }

  function closeDialog(): void {
    const vm = dialogVm;
    if (!vm) return;
    const shopId = exitDialog(vm, dialogMobFlags(vm.mob));
    dialogUi = null;
    syncKeyboardWiring();
    recalcVolumes();
    if (shopId !== -1 && !battle) enterShop(shopId);
    draw();
  }

  function dialogAnimResume(timerValue: number): void {
    const ui = dialogUi;
    if (!ui || !dialogVm || !ui.anim) return;
    const a = ui.anim;
    if (!a.spdc) {
      if (!mgifPlay(a.player)) {
        a.rep--;
        if (!a.cntr && a.rep) a.player = openMgif(a.data) ?? a.player;
        else ui.anim = null;
      }
      for (let i = 0; i < ANIM_WIDTH * ANIM_HEIGHT; i++) {
        const c = a.player.buffer[i]! & 0x7fff;
        a.frame.data[i * 4] = (((c >> 10) & 31) << 3) | ((c >> 12) & 7);
        a.frame.data[i * 4 + 1] = (((c >> 5) & 31) << 3) | ((c >> 7) & 7);
        a.frame.data[i * 4 + 2] = ((c & 31) << 3) | ((c >> 2) & 7);
        a.frame.data[i * 4 + 3] = 255;
      }
      a.spdc = a.speed;
      draw();
    }
    if (a.tm !== timerValue) {
      a.spdc--;
      a.tm = timerValue;
    }
  }

  function dialogDarkCheck(timerValue: number): void {
    const ui = dialogUi;
    if (!ui || !dialogVm) return;
    if (ui.mode === 'dark' && timerValue >= ui.until) {
      const gtime = ui.gtime;
      if (scriptWorld) scriptWorld.globals.gameTime += darkScreenTime(gtime);
      withParty((fighters) => darkScreenRegen(fighters, gtime));
      ui.mode = 'text';
      dialogStep(() => doDialog(dialogVm!, dialogHost));
    }
  }

  function dialogContinue(): void {
    if (!dialogVm) return;
    dialogStep(() => dialogCont(dialogVm!, dialogHost));
  }

  function canSelectDialogPlayer(m: Character): boolean {
    return canSelectPlayer(m, dialogVm?.deadPlayers ?? false, false);
  }

  function onDialogMouseDown(e: MouseEvent, x: number, y: number): void {
    const ui = dialogUi;
    const vm = dialogVm;
    if (!ui || !vm) return;
    if (ui.mode === 'who') {
      dispatchClick(e, x, y, CLK_DLG_WHO, {
        ask_who_proc: (id, xa, ya) => {
          if (id === 2) {
            dialogStep(() => resumeAskWho(vm, dialogHost, ui.p1, -1));
            return true;
          }
          const slot = partySlotAt(xa, ya);
          if (slot !== null && canSelectDialogPlayer(party[slot]!)) {
            ui.mode = 'text';
            dialogStep(() => resumeAskWho(vm, dialogHost, ui.p1, slot));
          }
          return true;
        },
        empty_clk: () => true,
      } satisfies Partial<Record<DlgWhoProc, ClkProc>>);
      return;
    }
    if (ui.mode !== 'text') return;
    dispatchClick(e, x, y, CLK_DIALOG, {
      case_click: (_id, _xa, _ya, _xr, yr) => {
        const r = caseClick(vm, yr, clickEvent?.button === 0);
        if (r === 'cont') dialogContinue();
        else if (r === 'redraw') draw();
        return r !== null || clickEvent?.button === 0;
      },
      konec: (id, xa, ya, xr, yr) => gameClkProcs.konec!(id, xa, ya, xr, yr),
      game_setup: (id, xa, ya, xr, yr) => gameClkProcs.game_setup!(id, xa, ya, xr, yr),
      clk_saveload: (id, xa, ya, xr, yr) => gameClkProcs.clk_saveload!(id, xa, ya, xr, yr),
      empty_clk: () => true,
    } satisfies Partial<Record<DialogProc, ClkProc>>);
  }

  function onDialogMouseMove(x: number, y: number): void {
    const vm = dialogVm;
    if (!vm || dialogUi?.mode !== 'text') return;
    const yr = dialogTextAt(x, y);
    if (yr !== null && caseClick(vm, yr, false) === 'redraw') draw();
  }

  function keyCheck(c: number): void {
    const ui = dialogUi;
    const vm = dialogVm;
    if (!ui || !vm || ui.mode !== 'text') return;
    switch (c >> 8) {
      case 1:
        konec();
        return;
      case 17:
      case 0x48:
        dialogKey(vm, 'up');
        draw();
        return;
      case 31:
      case 0x50:
        dialogKey(vm, 'down');
        draw();
        return;
      case 28:
      case 57:
        dialogContinue();
        return;
      case 61:
        clkSaveload(0);
        return;
      case 59:
        gameSetup();
        return;
    }
  }


  function drawDialog(): void {
    const vm = dialogVm;
    const ui = dialogUi;
    if (!vm || !ui || !chrome.dialog || !chrome.bold) return;
    drawDialogScreen(ctx, vm, chrome.dialog, chrome.bold, ui.backPic, () => {
      drawTopBar();
      drawFx();
      drawBottomBar();
    }, ui.anim?.frame ?? null);
    if (ui.mode === 'dark') bar32(ctx, 0, 17, 639, 377, 0);
  }

  function rebuildKeepers(): void {
    const su = shopUi;
    if (!su) return;
    const r = rebuildKeepersItems(su.shop, su.topItem);
    su.topItem = r.topItem;
    su.map = r.map;
    su.pos = r.pos;
  }

  function wireShopStatsMode(): void {
    oldStatsMode = statsMode;
    statsMode = false;
  }

  function enterShop(shopid: number): void {
    unaffectDemons();
    if (party.length === 0) return;
    if (battle) return;
    const shop = scriptWorld?.shops?.find((s) => s.shopId === shopid);
    if (!shop || !chrome.shop) return;
    muteAllTracks();
    selected = 0;
    statsMode = false;
    curShop = shop;
    shopUi = { shop, topItem: 0, map: [], pos: [], curOwner: heldItem ? 1 : 0, sector: state.sector, bubble: null, haggle: null };
    syncKeyboardWiring();
    rebuildKeepers();
    wireShopStatsMode();
    if (script) script.cancelPass = true;
    info = null;
    draw();
  }

  function exitShop(): void {
    const su = shopUi;
    if (!su) return;
    if (su.curOwner === -1) heldItem = null;
    shopUi = null;
    syncKeyboardWiring();
    statsMode = oldStatsMode;
    recalcVolumes();
    info = null;
    draw();
  }

  function playObchod(): void {
    playAtChannel('OBCHOD.WAV', 1);
  }

  function putToSelected(member: number): boolean {
    const m = party[member];
    if (!m || !heldItem || characterIsDemon(m)) return false;
    const { character, leftover } = depositItems(m, heldItem, world.items ?? [], neprezbrojit());
    party = party.map((p, i) => (i === member ? character : p));
    heldItem = leftover.length > 0 ? [...leftover] : null;
    return leftover.length === 0;
  }

  function smlouvatDlg(cena: number, puvod: number, pocet: number, posledni: number, mode: number, done: (r: HaggleResult) => void): void {
    const su = shopUi;
    if (!su || !chrome.bold) return;
    const smlouvatEnter: GuiEventProc = (m) => {
      if (m.msg !== GUI_E_KEYBOARD) return;
      const c = (m.key ?? 0) & 0xff;
      if (c === 13) {
        gui.gotoControl(30);
        gui.terminateGui();
      } else if (c === 27) {
        gui.gotoControl(20);
        gui.terminateGui();
      }
    };
    const keyProc = (m: GuiMsg): void => smlouvatEnter(m, gui.oEnd);
    info = null;
    const win = smlouvatWindow(gui, chrome.bold, chrome.wintxtr, texty, cena, smlouvatEnter, isJoystickUsed());
    const hg = { win, args: { cena, puvod, pocet, posledni, money: scriptWorld?.globals.money ?? 0, mode }, done };
    su.haggle = hg;
    syncKeyboardWiring();
    gui.gotoControl(10);
    gui.tree.add(GUI_E_KEYBOARD, keyProc);
    gui.escape(() => {
      gui.tree.remove(GUI_E_KEYBOARD, keyProc);
      let input: string | null = null;
      if (gui.oAktual?.id !== 20) {
        const v = gui.getValue(0, 10);
        input = v ? applyBytes(String(cena), v) : String(cena);
      }
      const r = haggleResult(input, hg.args, texty, dialogRnd);
      if (r.noMoney) message([texty(104), texty(78)], texty(100), 0, 0, () => finishHaggle(su, hg, r));
      else finishHaggle(su, hg, r);
    });
    draw();
  }

  function finishHaggle(su: NonNullable<typeof shopUi>, hg: NonNullable<NonNullable<typeof shopUi>['haggle']>, r: HaggleResult): void {
    gui.closeCurrent();
    if (su.haggle === hg) su.haggle = null;
    syncKeyboardWiring();
    draw();
    hg.done(r);
  }

  function applyHaggle(r: HaggleResult, pp: number): number {
    const su = shopUi!;
    const st = su.shop.state[pp]!;
    if (r.canceled) return -1;
    if (r.message) {
      su.bubble = r.message;
      st.previousPrice = r.hprice & 0xffff;
      return -1;
    }
    return r.hprice;
  }

  function shopKeeperAction(xa: number, ya: number, fast: boolean): boolean {
    const su = shopUi;
    if (!su) return false;
    const globals = scriptWorld?.globals;
    if (heldItem === null) {
      const i = keeperSlotAt(xa, ya);
      if (i === null) return false;
      const j = su.map[i] ?? 0;
      if (!j) return false;
      heldItem = [j];
      su.map[i] = 0;
      su.curOwner = -1;
      if (fast && globals && getSellPrice(su.shop, heldItem[0]!) <= globals.money) {
        playObchod();
        globals.money -= getSellPrice(su.shop, heldItem[0]!);
        sellItem(su.shop, heldItem[0]!);
        if (putToSelected(selected)) heldItem = null;
        rebuildKeepers();
        su.curOwner = heldItem !== null ? 1 : 0;
        redrawShop();
      }
      draw();
      return true;
    } else if (su.curOwner === -1) {
      heldItem = null;
      rebuildKeepers();
      su.curOwner = 0;
      draw();
      return true;
    }
    const items = world.items ?? [];
    if (heldItem.length > 1) {
      message([texty(100), texty(80)], '', 0, 0, () => redrawShop());
      return true;
    }
    const z = heldItem[0]!;
    let price = makeOffer(su.shop, z);
    if (!price) {
      message([texty(103).replace('%s', items[z - 1]?.jmeno ?? ''), texty(80)], '', 0, 0, () => redrawShop());
      return true;
    }
    const pp = productIndex(su.shop, z);
    const finish = (finalPrice: number) => {
      if (finalPrice >= 0 && shopUi && globals) {
        shopUi.shop.state[pp]!.previousPrice = 0;
        playObchod();
        buyItem(shopUi.shop, z);
        heldItem = null;
        globals.money += finalPrice;
        rebuildKeepers();
      }
      redrawShop();
    };
    message([texty(102).replace('%d', String(price)), texty(77), texty(230), texty(78)], texty(118), 0, 2, (p) => {
      if (p === 2) price = -1;
      if (p === 1) {
        const prod = su.shop.list[pp]!;
        const st = su.shop.state[pp]!;
        smlouvatDlg(price, prod.cena, st.count, st.previousPrice, 0, (r) => finish(applyHaggle(r, pp)));
        return;
      }
      finish(price);
    });
    return true;
  }

  function shopBagAction(xr: number, yr: number, fast: boolean): boolean {
    const su = shopUi;
    const character = party[selected];
    if (!su || !character) return false;
    const items = world.items ?? [];
    const globals = scriptWorld?.globals;
    if (su.curOwner > -1) {
      const pos = bagSlotAt(xr, yr);
      if (pos >= character.invSize) return false;
      applyInventory(bagClick(character, heldItem, pos, items, selected, world.combinations ? { combinations: world.combinations } : {}));
      su.curOwner = heldItem !== null ? 1 : 0;
      if (heldItem && heldItem.length === 1 && fast && globals) {
        const z = heldItem[0]!;
        const price = makeOffer(su.shop, z);
        if (price) {
          playObchod();
          buyItem(su.shop, z);
          heldItem = null;
          globals.money += price;
          rebuildKeepers();
          redrawShop();
        }
      }
      draw();
      return true;
    }
    if (!heldItem || !globals) return false;
    const z = heldItem[0]!;
    let price = getSellPrice(su.shop, z);
    const pp = productIndex(su.shop, z);
    if (pp < 0) return false;
    if (!price) return false;
    const finish = (finalPrice: number) => {
      if (finalPrice >= 0 && shopUi) {
        playObchod();
        globals.money -= finalPrice;
        sellItem(shopUi.shop, z);
        rebuildKeepers();
        const ch = party[selected];
        if (ch) applyInventory(bagClick(ch, heldItem, bagSlotAt(xr, yr), items, selected, world.combinations ? { combinations: world.combinations } : {}));
        shopUi.curOwner = heldItem !== null ? 1 : 0;
      } else shopKeeperAction(0, 0, false);
      redrawShop();
    };
    const choose = (p: number) => {
      if (p === 1) {
        const prod = su.shop.list[pp]!;
        const st = su.shop.state[pp]!;
        smlouvatDlg(price, prod.cena, st.count, st.previousPrice, 1, (r) => finish(applyHaggle(r, pp)));
        return;
      }
      if (p === 2) price = -1;
      finish(price);
    };
    if (price > globals.money) message([texty(104), texty(230), texty(78)], '', 0, 1, (p) => choose(p + 1));
    else message([texty(101).replace('%d', String(price)), texty(77), texty(230), texty(78)], texty(118), 0, 2, choose);
    return true;
  }

  function shopBlockClick(id: number): void {
    const su = shopUi;
    if (!su) return;
    su.topItem = id === 1 ? blockBack(su.shop, su.topItem) : blockNext(su.shop, su.topItem);
    rebuildKeepers();
    draw();
  }

  function shopChangePlayer(slot: number, button: number): void {
    const su = shopUi;
    const p = party[slot];
    if (!su || !p) return;
    if (button === 0) {
      const j = selected;
      selected = slot;
      if (slot === j && su.curOwner > -1) {
        statsMode = oldStatsMode;
        openInventory(slot);
        draw();
      } else draw();
    } else if (heldItem && su.curOwner > -1) {
      if (putToSelected(slot)) heldItem = null;
      draw();
    } else if (!heldItem) exitShop();
  }

  function redrawShop(): void {
    info = null;
    const e = msLastEvent;
    if (e) {
      const move = new MouseEvent('mousemove', { clientX: e.clientX, clientY: e.clientY, buttons: e.buttons, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey });
      guiSend({ msg: GUI_E_MOUSE, ms: msEventOf(move, GUI_MOVE), dom: move, doms: [move] });
    }
    draw();
  }

  function shopHover(x: number, y: number): void {
    const su = shopUi;
    if (!su) return;
    const i = heldItem ? null : keeperHoverAt(x, y);
    if (i !== null && i < SHOP_SLOTS && su.map[i]) {
      const j = su.map[i] - 1;
      const it = world.items?.[j];
      const character = party[selected];
      if (it && character) {
        const items = world.items ?? [];
        info = {
          title: `${it.jmeno} (${keeperPrice(su.shop, su.pos[i]!)})`,
          description: it.popis,
          requirements: itemRequirements(items, j + 1, texty),
          warn: !canWear(computeVlastnosti(character, items, selected), items, j + 1),
        };
      }
      return;
    }
    updateInventoryInfo(x, y);
  }

  function onShopMouseDown(e: MouseEvent, x: number, y: number): void {
    const su = shopUi;
    if (!su) return;
    if (su.haggle) return;
    dispatchClick(e, x, y, CLK_SHOP, shopProcs);
  }

  const shopProcs: Partial<Record<ShopProc, ClkProc>> = {
    shop_change_player: (_id, xa, ya) => {
      const slot = partySlotAt(xa, ya);
      const p = slot !== null ? party[slot] : undefined;
      if (slot !== null && p && (p.sektor ?? state.sector) === state.sector) shopChangePlayer(slot, clickEvent?.button ?? 0);
      return true;
    },
    shop_bag_click: (_id, _xa, _ya, xr, yr) => shopBagAction(xr, yr, clickEvent?.ctrlKey ?? false),
    shop_block_click: (id) => {
      shopBlockClick(id);
      return true;
    },
    shop_keeper_click: (_id, xa, ya) => shopKeeperAction(xa, ya, clickEvent?.ctrlKey ?? false),
    go_map: (id, xa, ya, xr, yr) => gameClkProcs.go_map!(id, xa, ya, xr, yr),
    game_setup: (id, xa, ya, xr, yr) => gameClkProcs.game_setup!(id, xa, ya, xr, yr),
    konec: (id, xa, ya, xr, yr) => gameClkProcs.konec!(id, xa, ya, xr, yr),
    _exit_shop: () => {
      exitShop();
      return true;
    },
  };

  function shopKeyboardProc(c: number): void {
    const su = shopUi;
    if (!su) return;
    if (su.haggle) return;
    switch (c >> 8) {
      case 1:
        exitShop();
        return;
      case 57: {
        if (rectContains(BAG_RECT, cursorX, cursorY)) shopBagAction(cursorX - INV_X, cursorY - INV_Y, true);
        else if (rectContains(SHOP_KEEPER_RECT, cursorX, cursorY) || rectContains(SHOP_KEEPER_LEFT, cursorX, cursorY)) shopKeeperAction(cursorX, cursorY, true);
        return;
      }
      case 32:
      case 0x4d:
        shopBlockClick(2);
        return;
      case 30:
      case 0x4b:
        shopBlockClick(1);
        return;
    }
  }


  function drawShop(): void {
    const su = shopUi;
    const assets = chrome.shop;
    const character = party[selected];
    if (!su || !assets || !chrome.bold) return;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const items = world.items ?? [];
    if (character) drawBag(ctx, { character, vls: computeVlastnosti(character, items, selected), items, statsMode: false, info: null }, inventoryAssets);
    displayKeepersItems(ctx, su.shop, su.map, items, assets.panel, chrome.bold, (n) => inventoryAssets.icon?.(n));
    drawTopBar();
    drawFx();
    drawBottomBar();
    if (!statusText && chrome.okno && party[selected]) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.strokeRect(54 + chrome.okno.width * selected + 3 + 0.5, BOTTOM_BAR.y + 12 + 0.5, 54, 75);
    }
    const pic = assets.picture(su.shop.picture);
    if (pic) ctx.putImageData(pic, SHOP_PICTURE_X, SHOP_PICTURE_Y);
    if (info) drawInfoBox(ctx, info, inventoryAssets);
    if (su.bubble && pic && chrome.automap?.tiny) showBuble(ctx, chrome.automap.tiny, SHOP_PICTURE_X, SHOP_PICTURE_Y + pic.height, pic.width, su.bubble);
  }

  function dispose(): void {
    if (demonDeath.handler === onDemonDeath) delete demonDeath.handler;
    if (playerEvents.died === onPlayerDied) delete playerEvents.died;
    if (playerEvents.hit === onPlayerHit) delete playerEvents.hit;
    canvas.style.transform = '';
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('keydown', onKeydown);
    window.removeEventListener('keyup', onKeyup);
    canvas.removeEventListener('wheel', onWheel);
    cancelAnimationFrame(animationFrameId);
    window.clearInterval(pollTimerId);
  }

  demonDeath.handler = onDemonDeath;
  playerEvents.died = onPlayerDied;
  playerEvents.hit = onPlayerHit;
  if (mobWorld) attachMagicHooks(mobWorld);
  applySavedSpells(undefined);
  applySettings();
  if (scriptWorld) enterMapGroups(scriptWorld.fileName);
  soundEnterMap();
  setupScript();
  if (script) chodSPostavama(script);
  if (mobWorld) syncParty(mobWorld);
  recalcVolumes();
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeydown);
  window.addEventListener('keyup', onKeyup);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  gui.tree.add(GUI_E_KEYBOARD, globalKbdProc);
  syncKeyboardWiring();
  draw();
  enterGame();
  animationFrameId = requestAnimationFrame(tickLoop);
  pollTimerId = window.setInterval(pollEvents, POLL_MS);

  async function snapshot(screen: string): Promise<void> {
    const t = (i: number) => scriptWorld?.systemTexts.get(i) ?? '';
    switch (screen) {
      case 'text':
        setStatus(t(120));
        break;
      case 'longtext':
        setStatus(t(134));
        break;
      case 'quit':
        konec();
        break;
      case 'book':
      case 'book2': {
        for (const n of screen === 'book' ? [3] : [3, 4, 5]) await addTextToBook(BOOK_TEXTS, n);
        if (scriptWorld) scriptWorld.bookPage = screen === 'book' ? 1 : 3;
        goBook();
        break;
      }
      case 'notes':
        showAutomap();
        if (automapCtx && automapView) {
          const origin = automapOrigin(automapCtx.map, automapCtx.sector, automapView);
          saveTextToMap(automapCtx.notes, 360, 213, automapView.depth, 'Poznamka u dveri', origin);
          saveTextToMap(automapCtx.notes, 100, 300, automapView.depth, 'Druha', origin);
        }
        break;
      case 'globbtn':
      case 'globmap':
        if (scriptWorld) scriptWorld.globals.enableGlmap = true;
        showAutomap();
        if (screen === 'globmap') mapMenu(0);
        break;
      case 'minimap':
        world.minimap = true;
        break;
      case 'flute':
        bottDrawFletna();
        break;
      case 'sleep':
        clkSleep();
        sleepTick(0);
        break;
      case 'dialog':
        callDialogNow(512, -1);
        break;
      case 'shop':
        enterShop(6);
        break;
      case 'split': {
        const ss = state.map.sectors[state.sector]?.stepNext[state.direction] ?? 0;
        withParty((fighters) => fighters.forEach((h, i) => {
          if (i < 1) return;
          h.groupnum = 2;
          h.sektor = ss;
          h.direction = (state.direction + 2) & 3;
        }));
        if (script) buildPlayerMap(script);
        break;
      }
      case 'dead':
        withParty((fighters) => {
          for (const h of fighters) h.lives = 0;
        });
        afterScriptEvent();
        break;
      case 'truesee':
        magicState.trueSeeing = true;
        break;
      case 'blind':
        withParty((fighters) => {
          for (const h of fighters) h.stareVls[VLS.KOUZLA] = (h.stareVls[VLS.KOUZLA] ?? 0) | SPL_BLIND;
        });
        break;
      case 'inv':
      case 'invstoned':
      case 'invinvis':
        if (screen !== 'inv') withParty((fighters) => {
          const h = fighters[0];
          if (h) h.stareVls[VLS.KOUZLA] = (h.stareVls[VLS.KOUZLA] ?? 0) | (screen === 'invstoned' ? 0x2000 : 0x1);
        });
        openInventory(0);
        break;
      case 'stoned':
        for (const m of mobWorld?.mobs ?? []) if (m.vlajky & 0x80) m.vlastnosti[VLS.KOUZLA] = (m.vlastnosti[VLS.KOUZLA] ?? 0) | 0x2000;
        magicState.showLives = true;
        break;
      case 'setup':
        gameSetup();
        if (setup) for (let i = 0; i < 7; i++) animateCheckbox(gui, 10, 130, 10);
        break;
      case 'haggle':
        enterShop(6);
        smlouvatDlg(100, 120, 1, 0, 1, () => undefined);
        break;
      case 'asksave':
      case 'asksavec':
        scriptHost.story?.('Druhy zapis: druzina si odpocinula u ohne a vydala se dal po stezce k jeskyni.');
        clkSaveload(1);
        askSaveDialog('Ulozena hra', null);
        if (screen === 'asksavec') for (let i = 0; i < 8; i++) gui.tree.send({ msg: GUI_E_TIMER });
        break;
      case 'save':
      case 'load':
        scriptHost.story?.('Druhy zapis: druzina si odpocinula u ohne a vydala se dal po stezce k jeskyni.');
        if (screen === 'load') {
          saveGameNow(100, 'Prvni pozice', false);
          saveGameNow(200, 'M'.repeat(31), false);
          doAutosave();
        }
        clkSaveload(screen === 'save' ? 1 : 0);
        if (saveLoad) onSaveLoadAction(saveLoadKey(saveLoad, 0x5000, chrome.font6, readStoryFor));
        break;
    }
    draw();
  }

  if (import.meta.env.DEV) {
    Object.assign(window, {
      skeldalDebug: {
        dialog: callDialogNow,
        shop: enterShop,
        enterLevel: (name: string, startPos: number, dir: number) => enterLevel({ name, startPos, dir }),
        callMacro: (side: number, flags: number) => script && callMacro(script, side, flags),
        script: () => script,
        mobs: () => mobWorld,
        world: () => scriptWorld,
        party: () => party,
        state: () => state,
        battle: () => battle,
        draw,
      },
    });
  }

  return { result, dispose, snapshot, tick: sceneTick, poll: pollEvents };
}
