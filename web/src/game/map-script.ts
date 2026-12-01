import { flagMapOf, popFloorItemGroup, pushFloorItemGroup, SD_APPLY_2ND, SD_AUTOANIM, SD_PASS_ACTION, SD_PLAY_IMPS, SD_PRIM_ANIM, SD_PRIM_FORV, SD_PRIM_VIS, SD_SEC_FORV, SD_SEC_VIS, actnFlags, type DungeonMap, type MapSector, type MapSide } from '../formats/map-file';
import { applyAction } from './actions';
import { vypocetZasahu } from './combat';
import { changeFlag, testFlag } from './dialogs';
import { checkNewLevel, playerHit, type Fighter } from './fighters';
import { VLS } from './inventory';
import { HUMAN_PLACES, HUMAN_RINGS, type Character } from './party';
import { parseItem, ItemType, type ItemDef } from './items';
import {
  cancelActionParams,
  codelockParams,
  decodeLock,
  dropItemParam,
  fireballParams,
  globalEventParams,
  loadLevelParams,
  lockParams,
  MA,
  MC,
  runMacros,
  sendActionParams,
  soundParams,
  swapParams,
  textIndex,
  twoParms,
  uniqueItemBytes,
  woundParams,
  type MacroAction,
  type MacroFireball,
  type MacroHost,
  type MacroLoadLevel,
  type MacroSound,
  type MacroTable,
  type MacroWound,
} from './macros';
import { MOB_START } from './mobs';

const VLS_MGSIL_H = 20;
const VLS_MGZIVEL = 21;
import { onMap } from './groups';
import { addSpecTexture, labyrinthFindPath, MOB_LIVE, MOB_MOBILE, MOB_WALK, type MobWorld, type Rnd } from './mob-world';

export const A_OPEN_CLOSE = 3;
export const A_DISPLAY_TEXT = 13;
export const A_CODELOCK_LOG = 14;
export const A_OPEN_TELEPORT = 15;
export const A_CLOSE_TELEPORT = 16;
export const A_CODELOCK_LOG2 = 17;
export const A_CODELOCK_LOG3 = 18;

export const S_NORMAL = 1;
export const S_SCHODY = 2;
export const S_LODKA = 3;
export const FX_MAGIC = 0;
export const FX_BOOK = 1;
export const FX_MONEY = 2;
export const FX_MAP = 3;
export const FX_SAVE = 4;
export const S_LAVA = 4;
export const S_VODA = 9;
export const S_DIRA = 11;
export const S_TELEPORT = 12;
export const S_TLAC_OFF = 13;
export const S_TLAC_ON = 14;
const H_TELEP_CNT = 14;
export const S_VIR = 20;
export const S_SSMRT = 21;
export const S_ACID = 22;
export const S_USERTELEPORT = 50;
export const S_USERTELEPORT_END = 58;

export const SD_MONST_IMPS = 0x4;
export const SD_ALARM = 0x20;
export const SD_COPY_ACTION = 0x100000;
export const SD_SEND_ACTION = 0x200000;
export const SD_SECRET = 0x20000000;

export const SPL_LEVITATION = 0x4000;
export const ME_PVODA = 3;
export const ME_MESTO = 4;
export const TSP_WATER_BREATH = 1;
export const TSP_FLUTE = 2;
export const ITF_DUPLIC = 0x8000;
export const ITF_FREE = 0x4000;

export const MAGLOB_LEAVEMAP = 0;
export const MAGLOB_STARTSLEEP = 1;
export const MAGLOB_ENDSLEEP = 2;
export const MAGLOB_CLICKSAVE = 3;
export const MAGLOB_BEFOREMAPOPEN = 7;
export const MAGLOB_AFTERMAPOPEN = 8;
export const MAGLOB_BEFOREBOOK = 11;
export const MAGLOB_AFTERBOOK = 12;
export const MAGLOB_ONROUND = 13;
export const MAGLOB_ONPICKITEM = 20;
export const MAGLOB_ONSTEP = 21;
export const MAGLOB_ONTURN = 22;
export const MAGLOB_ALARM = 23;
export const MAGLOB_ONTIMER1 = 38;
export const MAGLOB_ONTIMER4 = 41;
export const MAGLOB_NEXTID = 50;

const TRIG_GROUP = 1;
const TRIG_SECTOR = 2;
const POCET_POSTAV = 6;
const FLRPLS = [1, 2, 2, 4, 4, 8, 2, 2] as const;

export function isTeleport(type: number): boolean {
  return type === S_TELEPORT || (type >= S_USERTELEPORT && type <= S_USERTELEPORT_END);
}

export interface DelayedAction {
  action: number;
  sector: number;
  side: number;
  flags: number;
  nocopy: number;
  delay: number;
  next: DelayedAction | null;
}

export interface GlobalEventDef {
  sector: number;
  side: number;
  cancel: number;
  param: number;
}

export interface ScriptGlobals {
  flags: Uint8Array;
  codelocks: Uint8Array;
  events: GlobalEventDef[];
  gameTime: number;
  sleepTicks: number;
  money: number;
  runes: Uint8Array;
  enableGlmap?: boolean;
  destroyed?: number[];
}

export const MAX_SLEEP = 4320;

export function createScriptGlobals(): ScriptGlobals {
  return { flags: new Uint8Array(32), codelocks: new Uint8Array(16 * 8), events: emptyGlobalEvents(), gameTime: 0, sleepTicks: MAX_SLEEP, money: 0, runes: new Uint8Array(5) };
}

export function emptyGlobalEvents(): GlobalEventDef[] {
  return Array.from({ length: MAGLOB_NEXTID }, () => ({ sector: 0, side: 0, cancel: 0, param: 0 }));
}

export interface MapScriptHost {
  view(): { sector: number; dir: number };
  setView(sector: number, dir: number): void;
  battle(): boolean;
  selectPlayer(): number;
  withParty<T>(fn: (fighters: Fighter[]) => T): T;
  text(message: string): void;
  sound(p: MacroSound, sector: number | null, side: number): void;
  sample(name: string, sector: number): void;
  picked(): number[] | null;
  setPicked(items: number[] | null): void;
  placePicked(): void;
  loadLevel(level: MacroLoadLevel): void;
  endGame(): void;
  fireball(p: MacroFireball, sector: number, dir: number): void;
  spin(): void;
  boat(on: boolean): void;
  dialog?(dialog: number, mob: number): void;
  shop?(shop: number): void;
  story?(text: string): void;
  book?(name: string, pos: number): void;
  bookScroll?(name: string, pos: number): void;
  fx?(where: number): void;
  rune?(rune: number, item: number): void;
  playAnim?(name: string, cls: number): Promise<void> | void;
  music?(trackdef: string): void;
  identify?(lines: string[]): void;
  redraw?(): void;
  liana?(): void;
  teleportMob?(mob: number): void;
  teleportEffect?(effect: boolean): boolean;
  curGroup?(): number;
  autoGroup?(): void;
  groupAll?(): void;
}

export interface MapScript {
  map: DungeonMap;
  macros: MacroTable;
  states: Uint8Array;
  levelTexts: ReadonlyMap<number, string>;
  systemTexts: ReadonlyMap<number, string>;
  items: ItemDef[];
  mobs: MobWorld | null;
  globals: ScriptGlobals;
  dActions: DelayedAction | null;
  lastSendAction: number;
  soundSideFlags: number;
  trigGroup: number;
  cancelPass: boolean;
  passZavora: boolean;
  lodka: boolean;
  sideTouched: boolean;
  pendingLevel: MacroLoadLevel | null;
  ended: boolean;
  safePlace: boolean;
  safeSectors: Set<number>;
  waterBreath: number;
  rnd: Rnd;
  host: MapScriptHost;
}

export function createMapScript(
  map: DungeonMap,
  macros: MacroTable,
  host: MapScriptHost,
  options: { levelTexts?: ReadonlyMap<number, string>; systemTexts?: ReadonlyMap<number, string>; items?: ItemDef[]; globals?: ScriptGlobals; rnd?: Rnd; states?: Uint8Array; waterBreath?: number } = {},
): MapScript {
  return {
    map,
    macros,
    states: options.states ?? new Uint8Array(macros.count),
    levelTexts: options.levelTexts ?? new Map(),
    systemTexts: options.systemTexts ?? new Map(),
    items: options.items ?? [],
    mobs: null,
    globals: options.globals ?? createScriptGlobals(),
    dActions: null,
    lastSendAction: 0,
    soundSideFlags: 0,
    trigGroup: 0,
    cancelPass: false,
    passZavora: false,
    lodka: false,
    sideTouched: false,
    pendingLevel: null,
    ended: false,
    safePlace: false,
    safeSectors: new Set(),
    waterBreath: options.waterBreath ?? -1,
    rnd: options.rnd ?? ((n) => (n > 0 ? Math.floor(Math.random() * n) : 0)),
    host,
  };
}

function mapsize(s: MapScript): number {
  return s.map.sectors.length;
}

function sectorOf(s: MapScript, sector: number): MapSector | undefined {
  return s.map.sectors[sector];
}

function sideOf(s: MapScript, sid: number): MapSide | undefined {
  return s.map.sides[sid];
}

function partyOn(s: MapScript, sector: number): boolean {
  return s.host.withParty((f) => f.some((h) => onMap(h) && h.sektor === sector));
}

function curGroup(s: MapScript): number {
  return s.host.curGroup?.() ?? 1;
}

function systemText(s: MapScript, index: number): string {
  return s.systemTexts.get(index) ?? '';
}

function format(template: string, name: string): string {
  return template.replace('%s', name);
}

export function getPlayerTriggered(s: MapScript, p: number): boolean {
  return (s.trigGroup & (1 << p)) !== 0;
}

function buildTrigGroup(s: MapScript, mode: number, side: number): void {
  s.trigGroup = 0;
  s.host.withParty((fighters) => {
    if (mode === TRIG_GROUP) {
      const sel = s.host.selectPlayer();
      if (s.host.battle() && sel >= 0) s.trigGroup |= 1 << sel;
      else fighters.forEach((f, i) => {
        if (f.groupnum === curGroup(s)) s.trigGroup |= 1 << i;
      });
    } else if (mode === TRIG_SECTOR) {
      fighters.forEach((f, i) => {
        if (f.sektor === side >> 2 && onMap(f)) s.trigGroup |= 1 << i;
      });
    }
  });
}

export function callMacro(s: MapScript, side: number, flags: number): void {
  callMacroEx(s, side, flags, side);
}

export function callMacroEx(s: MapScript, side: number, flags: number, runAt: number): void {
  if (side >= mapsize(s) * 4) return;
  if (runAt >= mapsize(s) * 4) return;
  if (!s.macros.records.get(runAt)) return;
  const saved = s.trigGroup;
  if (flags & (MC.PASSSUC | MC.PASSFAIL | MC.EXIT)) buildTrigGroup(s, TRIG_GROUP, 0);
  else buildTrigGroup(s, TRIG_SECTOR, side);
  const trig = s.trigGroup;
  runMacros(s.macros, s.states, side, flags, { ...macroHost(s, flags), resume: (run) => {
    const before = s.trigGroup;
    s.trigGroup = trig;
    run();
    s.trigGroup = before;
  } }, runAt);
  s.trigGroup = saved;
}

function macroHost(s: MapScript, flags: number): MacroHost {
  return {
    sideFlags: (side) => sideOf(s, side)?.flags ?? 0,
    monsterInGame: () => monsterInGame(s),
    monsterInRoom: (sector) => monsterInRoom(s, sector),
    haveItem: (item) => haveItem(s, item),
    testFlag: (flag) => testFlag(s.globals.flags, flag),
    random100: () => s.rnd(100),
    lastSendAction: s.lastSendAction,
    pickedItem: () => s.host.picked()?.[0] ?? null,
    exec: (action, side) => execMacro(s, action, side, flags),
  };
}

function monsterInGame(s: MapScript): boolean {
  return (s.mobs?.mobs ?? []).some((m) => m.vlajky & MOB_LIVE && ~m.vlajky & MOB_MOBILE);
}

function isMonster(s: MapScript, sector: number): boolean {
  const mw = s.mobs;
  if (!mw) return false;
  const m1 = (mw.mobMap[sector] ?? 0) - MOB_START;
  if (m1 < 0) return false;
  const a = mw.mobs[m1]!;
  const m2 = a.next - MOB_START;
  return (~a.vlajky & MOB_MOBILE) !== 0 && (m2 < 0 || (~mw.mobs[m2]!.vlajky & MOB_MOBILE) !== 0);
}

function monsterInRoom(s: MapScript, sector: number): boolean {
  if (isMonster(s, sector)) return true;
  const mw = s.mobs;
  if (!mw) return false;
  let found = false;
  labyrinthFindPath(mw, sector, 65535, SD_MONST_IMPS, (sec) => {
    if (found) return false;
    if (isMonster(s, sec)) found = true;
    return !found;
  });
  return found;
}

function haveItem(s: MapScript, item: number): boolean {
  return s.host.withParty((fighters) => {
    for (let ip = 0; ip < fighters.length; ip++) {
      if (!getPlayerTriggered(s, ip)) continue;
      const c = fighters[ip]!.character;
      if (c.inv.slice(0, c.invSize).includes(item) || c.wearing.includes(item) || c.rings.includes(item)) return true;
    }
    return false;
  });
}

function execMacro(s: MapScript, z: MacroAction, side: number, flags: number): boolean | void | { wait: Promise<void> } {
  const sector = side >> 2;
  const dir = side & 3;
  switch (z.action) {
    case MA.SOUND:
      macroSound(s, soundParams(z), sector, dir);
      return;
    case MA.TEXTG:
      s.host.text(systemText(s, textIndex(z)));
      return;
    case MA.TEXTL:
      s.host.text(s.levelTexts.get(textIndex(z)) ?? '');
      return;
    case MA.SENDA: {
      const p = sendActionParams(z);
      delayAction(s, p.action, p.sector, p.side, p.changeBits << 24, 0, p.delay);
      return;
    }
    case MA.FIREB:
      s.host.fireball(fireballParams(z), sector, dir);
      return;
    case MA.DESTI: {
      const picked = s.host.picked();
      if (picked) {
        destroyItems(s.items, picked);
        s.host.setPicked(null);
      }
      return;
    }
    case MA.LOADL:
      macroLoadAnotherMap(s, loadLevelParams(z));
      return;
    case MA.DROPI:
      macroDropItem(s, sector, dir, dropItemParam(z));
      return;
    case MA.CREAT:
      macroCreateItem(s, dropItemParam(z));
      return;
    case MA.DIALG:
      startDialog(s, textIndex(z), -1);
      return;
    case MA.SSHOP:
      s.host.shop?.(textIndex(z));
      return;
    case MA.CLOCK: {
      const p = codelockParams(z);
      return decodeLock(s.globals.codelocks.subarray(p.codenum * 8, p.codenum * 8 + 8), p.znak, p.string);
    }
    case MA.CACTN: {
      const p = cancelActionParams(z);
      cancelAction(s, p.sector, p.dir);
      return;
    }
    case MA.LOCK: {
      const p = lockParams(z);
      return ifLock(s, side, p.keyId, p.thiefLevel);
    }
    case MA.SWAPS: {
      const p = swapParams(z);
      swapSectors(s, p.sector1, p.sector2);
      return;
    }
    case MA.WOUND:
      hitPlayer(s, woundParams(z), sector);
      return;
    case MA.STORY:
      s.host.story?.(s.levelTexts.get(textIndex(z)) ?? '');
      return;
    case MA.SNDEX:
      sendExperience(s, twoParms(z).parm1);
      return;
    case MA.CALLS: {
      const { parm1, parm2 } = twoParms(z);
      if (callMapEvent(s, parm1, sector, parm2)) callMacro(s, side, MC.SPEC_SUCC);
      return;
    }
    case MA.MOVEG: {
      const { parm1, parm2 } = twoParms(z);
      moveGroup(s, parm1, parm2 & 3, (parm2 >> 7) & 0xff);
      return;
    }
    case MA.PLAYA: {
      const p = loadLevelParams(z);
      s.cancelPass = false;
      const wait = s.host.playAnim?.(p.name, p.dir);
      return wait ? { wait } : undefined;
    }
    case MA.CHFLG: {
      const { parm1, parm2 } = twoParms(z);
      const mode = parm2 & 0xff;
      changeFlag(s.globals.flags, parm1, mode === 0 ? 0 : mode === 1 ? 1 : 2);
      return;
    }
    case MA.CUNIQ:
      macroDropItem(s, sector, dir, createUniqueItem(s.items, parseItem(uniqueItemBytes(z))) - 1);
      return;
    case MA.MONEY: {
      const { parm1, parm2 } = twoParms(z);
      let x = s.rnd(parm2 - parm1 + 1) + parm1;
      x = createItemMoney(s.items, x) - 1;
      if (x) macroDropItem(s, sector, dir, x);
      return;
    }
    case MA.GUNIQ:
      macroCreateItem(s, createUniqueItem(s.items, parseItem(uniqueItemBytes(z))) - 1);
      return;
    case MA.WBOOK: {
      const p = loadLevelParams(z);
      s.host.book?.(p.name, p.startPos);
      s.host.fx?.(FX_BOOK);
      return;
    }
    case MA.ENDGM:
      s.ended = true;
      s.host.endGame();
      return;
    case MA.GOMOB: {
      const { parm1, parm2 } = twoParms(z);
      controlMob(s, parm1, parm2);
      return;
    }
    case MA.SHRMA: {
      const { parm1, parm2 } = twoParms(z);
      callMacroEx(s, side, flags, parm1 * 4 + parm2);
      return;
    }
    case MA.MUSIC:
      s.host.music?.(s.levelTexts.get(textIndex(z)) ?? '');
      return;
    case MA.GLOBE:
      registerGlobalEvent(s, z);
      return;
    default:
      return;
  }
}

function macroSound(s: MapScript, p: MacroSound, psect: number, pdir: number): void {
  const up = s.soundSideFlags & SD_PRIM_FORV ? 2 : 4;
  if (~p.bit16 & up) s.host.sound(p, psect ? psect : null, psect ? pdir : -1);
}

function macroLoadAnotherMap(s: MapScript, level: MacroLoadLevel): void {
  if (s.host.battle()) return;
  s.host.groupAll?.();
  const view = s.host.view();
  if (!globEvent(s, MAGLOB_LEAVEMAP, view.sector, view.dir)) return;
  s.pendingLevel = level;
  s.host.loadLevel(level);
}

export function macroDropItem(s: MapScript, sector: number, smer: number, item: number): void {
  pushItem(s, sector, (smer + s.rnd(2)) & 3, [item + 1]);
}

function macroCreateItem(s: MapScript, item: number): void {
  if (s.host.picked() !== null) s.host.placePicked();
  s.host.setPicked([item + 1]);
}

function startDialog(s: MapScript, dialog: number, mob: number): void {
  s.host.dialog?.(dialog, mob);
}

export function cancelAction(s: MapScript, sector: number, dir: number): void {
  let p: DelayedAction | null = null;
  let d = s.dActions;
  while (d) {
    if (d.sector === sector && d.side === dir) {
      if (!p) s.dActions = d.next;
      else p.next = d.next;
      return;
    }
    p = d;
    d = d.next;
  }
}

export function ifLock(s: MapScript, side: number, keyId: number, level: number): boolean {
  const picked = s.host.picked();
  if (!picked) {
    callMacro(s, side, MC.LOCKINFO);
    return true;
  }
  const c = s.items[(picked[0] ?? 0) - 1]?.keynum ?? 0;
  if (c === -1 && level !== -1) {
    return s.host.withParty((fighters) => {
      let j = 0;
      let min = -1;
      fighters.forEach((h, i) => {
        if (h.groupnum === curGroup(s) && h.vlastnosti[VLS.OBRAT]! > min) {
          min = h.vlastnosti[VLS.OBRAT]!;
          j = i;
        }
      });
      const h = fighters[j];
      if (!h) return true;
      const female = h.character.female ? 1 : 0;
      let lvl = level;
      if (lvl === 0) lvl = 100;
      if (lvl >= min && s.rnd(100) <= lvl - min) {
        s.host.text(format(systemText(s, 158 + female), h.character.name));
        destroyItems(s.items, picked);
        s.host.setPicked(null);
        return true;
      }
      const thlev = s.rnd(min);
      if (thlev > lvl) {
        s.host.text(format(systemText(s, 154 + female), h.character.name));
        return false;
      }
      s.host.text(format(systemText(s, 156 + female), h.character.name));
      return true;
    });
  }
  if (c !== keyId || !c) {
    callMacro(s, side, MC.TOUCHFAIL);
    return true;
  }
  return false;
}

function exchange<T extends object>(a: T, b: T): void {
  const tmp = { ...a };
  for (const key of Object.keys(a)) if (!(key in b)) delete (a as Record<string, unknown>)[key];
  for (const key of Object.keys(b)) if (!(key in tmp)) delete (b as Record<string, unknown>)[key];
  Object.assign(a, b);
  Object.assign(b, tmp);
}

export function swapSectors(s: MapScript, sector1: number, sector2: number): void {
  const ss1 = sectorOf(s, sector1);
  const ss2 = sectorOf(s, sector2);
  if (!ss1 || !ss2) return;
  const st1 = ss2.sectorType;
  const st2 = ss1.sectorType;
  for (let c = 0; c < 4; c++) {
    const a = sideOf(s, sector1 * 4 + c);
    const b = sideOf(s, sector2 * 4 + c);
    if (a && b) exchange(a, b);
  }
  exchange(ss1, ss2);
  if (st1 === S_DIRA || st1 === S_VODA) propadnout(s, sector1);
  if (st2 === S_DIRA || st2 === S_VODA) propadnout(s, sector2);
  recheckButton(s, sector1, false);
  recheckButton(s, sector2, false);
}

export function propadnout(s: MapScript, sector: number): void {
  for (let c = 0; c < 4; c++) {
    let items = popItem(s, sector, c);
    while (items) {
      const before = s.map.placedItems.get(sector * 4 + c)?.length ?? 0;
      pushItem(s, sector, c, items);
      if ((s.map.placedItems.get(sector * 4 + c)?.length ?? 0) > before) break;
      items = popItem(s, sector, c);
    }
  }
  const mw = s.mobs;
  if (mw && mw.mobMap[sector]) {
    const m1 = mw.mobMap[sector] - MOB_START;
    const m2 = mw.mobs[m1]!.next - MOB_START;
    mw.mobMap[sector] = 0;
    if (sectorOf(s, sector)?.sectorType === S_DIRA) {
      mw.mobs[m1]!.sector = sectorOf(s, sector)?.sectorTag ?? 0;
      if (m2 >= 0) mw.mobs[m2]!.sector = mw.mobs[m1]!.sector;
    }
    mw.mobMap[mw.mobs[m1]!.sector] = m1 + MOB_START;
  }
  postavyPropadnout(s, sector);
}

function hit1Player(s: MapScript, h: Fighter, w: MacroWound, chaos: number): void {
  const mode = w.pflags >> 1;
  const zivel = mode - 2;
  let dostal: number;
  if (mode === 0) dostal = w.minor + s.rnd(w.major - w.minor + 1);
  else {
    const vls = new Array<number>(24).fill(0);
    if (mode === 1) {
      vls[VLS.UTOK_L] = w.minor;
      vls[VLS.UTOK_H] = w.major;
    } else {
      vls[VLS.MGSIL_L] = w.minor;
      vls[VLS.MGSIL_L + 1] = w.major;
      vls[VLS.MGSIL_L + 2] = zivel;
    }
    dostal = vypocetZasahu(vls, h.vlastnosti, chaos, 0, 0, false, s.rnd);
  }
  playerHit(h, dostal, s.host.battle(), s.items);
}

export function hitPlayer(s: MapScript, w: MacroWound, sector: number): void {
  s.host.withParty((fighters) => {
    let pocet = 0;
    for (let i = 0; i < POCET_POSTAV; i++) if (getPlayerTriggered(s, i)) pocet++;
    if (!pocet) return;
    if (~w.pflags & 1) {
      let r = s.rnd(pocet) + 1;
      let i = 0;
      for (; i < POCET_POSTAV && r > 0; i++) if (getPlayerTriggered(s, i)) r--;
      i--;
      const h = fighters[i];
      if (h) hit1Player(s, h, w, pocet);
    } else {
      for (const h of fighters) if (h.sektor === sector) hit1Player(s, h, w, pocet);
    }
  });
}

export function sendExperience(s: MapScript, what: number): void {
  s.host.withParty((fighters) => {
    let maxl = 0;
    for (const h of fighters) if (maxl < h.level) maxl = h.level;
    if (!maxl) return;
    for (const h of fighters) {
      h.exp += Math.trunc((what * h.level) / maxl);
      checkNewLevel(h, s.items, s.rnd);
    }
  });
}

export function moveGroup(s: MapScript, where: number, turn: number, effect: number): void {
  if (!s.trigGroup) return;
  if (!effect) {
    s.host.withParty((fighters) => fighters.forEach((h, i) => {
      if (getPlayerTriggered(s, i)) {
        h.sektor = where;
        h.direction = turn;
      }
    }));
    s.host.setView(where, turn);
    return;
  }
  let kdo = 0;
  let sctr = 0;
  s.host.withParty((fighters) => fighters.forEach((h, i) => {
    if (getPlayerTriggered(s, i)) {
      kdo |= 1 << i;
      sctr = h.sektor;
    }
  }));
  postavyTeleportEffect(s, where, turn, kdo, s.host.view().sector === sctr);
}

export function postavyTeleportGroup(s: MapScript, sector: number, dir: number, postava: number, efMode: boolean): void {
  const mw = s.mobs;
  if (mw) {
    let i = mw.mobMap[sector] ?? 0;
    if (i) {
      const m = mw.mobs[--i]!;
      m.vlajky &= ~MOB_LIVE;
      if ((i = m.next) !== 0) mw.mobs[--i]!.vlajky &= ~MOB_LIVE;
      mw.mobMap[sector] = 0;
    }
  }
  let ef = efMode;
  s.host.withParty((fighters) => fighters.forEach((f, i) => {
    if (!(postava & (1 << i))) return;
    if (ef) {
      if (mw) addSpecTexture(mw, f.sektor, H_TELEP_CNT, 1, 0, 'telep');
      s.host.sample('TELEPOUT.WAV', s.host.view().sector);
    }
    f.sektor = sector;
    f.direction = dir;
    if (!sector) playerHit(f, f.lives, s.host.battle(), s.items);
    if (ef) {
      if (mw) addSpecTexture(mw, sector, H_TELEP_CNT, 1, 0, 'telep');
      s.host.sample('TELEPOUT.WAV', sector);
    }
    ef = false;
  }));
  buildPlayerMap(s);
}

export function doItemsSpecs(s: MapScript): void {
  const view = s.host.view();
  globEvent(s, MAGLOB_ONPICKITEM, view.sector, view.dir);
  const picked = s.host.picked();
  if (!picked) return;
  const p = s.items[(picked[0] ?? 0) - 1];
  if (!p) return;
  let destroy = false;
  switch (p.druh) {
    case ItemType.RUNA: {
      const xa = Math.trunc(p.userValue / 10);
      s.globals.runes[xa] = (s.globals.runes[xa] ?? 0) | (1 << (p.userValue % 10));
      destroy = true;
      s.host.fx?.(FX_MAGIC);
      s.host.rune?.(p.userValue, (picked[0] ?? 0) - 1);
      break;
    }
    case ItemType.PENIZE:
      s.globals.money += p.cena;
      destroy = true;
      s.host.fx?.(FX_MONEY);
      break;
    case ItemType.PRACH:
      destroy = true;
      s.host.text(systemText(s, 134));
      break;
    case ItemType.SVITXT:
      destroy = true;
      s.host.bookScroll?.(p.popis, p.userValue);
      s.host.fx?.(FX_BOOK);
      break;
  }
  if (destroy) {
    destroyItems(s.items, picked);
    s.host.setPicked(null);
  }
}

export function specialItems(items: readonly ItemDef[]): { waterBreath: number; flute: number } {
  let waterBreath = -1;
  let flute = -1;
  items.forEach((t, i) => {
    if (t.druh !== ItemType.SPECIALNI) return;
    if (t.userValue === TSP_WATER_BREATH) waterBreath = i;
    else if (t.userValue === TSP_FLUTE) flute = i;
  });
  return { waterBreath, flute };
}

export function qItemOne(c: Character, itnum: number): boolean {
  for (let j = 0; j < c.invSize; j++) if ((c.inv[j] ?? 0) === itnum) return true;
  for (let j = 0; j < HUMAN_PLACES; j++) if ((c.wearing[j] ?? 0) === itnum) return true;
  for (let j = 0; j < HUMAN_RINGS; j++) if ((c.rings[j] ?? 0) === itnum) return true;
  return false;
}

export function buildPlayerMap(s: MapScript): void {
  s.safePlace = false;
  s.safeSectors.clear();
  if (s.map.mapEffector !== ME_PVODA) return;
  s.host.withParty((fighters) => {
    for (const f of fighters) if (onMap(f) && qItemOne(f.character, s.waterBreath + 1)) s.safeSectors.add(Math.abs(f.sektor));
  });
  s.safePlace = s.safeSectors.has(s.host.view().sector);
}

export function postavyTeleportEffect(s: MapScript, sector: number, dir: number, postava: number, effect: boolean): void {
  if (s.host.teleportEffect && !s.host.teleportEffect(effect)) return;
  if (effect) {
    if (!s.host.teleportEffect) s.host.sample('TELEPIN.WAV', s.host.view().sector);
    postavyTeleportGroup(s, sector, dir, postava, false);
  } else postavyTeleportGroup(s, sector, dir, postava, true);
  s.host.setView(sector, dir & 3);
}

function bitsOn(s: MapScript, sector: number): number {
  return s.host.withParty((fighters) => fighters.reduce((bits, f, i) => (f.sektor === sector && onMap(f) ? bits | (1 << i) : bits), 0));
}

export function checkPostavyTeleport(s: MapScript): void {
  const view = s.host.view();
  const sec = sectorOf(s, view.sector);
  if (!sec || !isTeleport(sec.sectorType)) return;
  const ss = bitsOn(s, view.sector);
  const target = sec.sectorTag ?? 0;
  const dir = sec.sideTag ?? 0;
  if ((sideOf(s, view.sector * 4 + view.dir)?.flags ?? 0) & SD_SEC_VIS) postavyTeleportEffect(s, target, dir, ss, true);
  else {
    postavyTeleportGroup(s, target, dir, ss, false);
    s.host.setView(target, dir);
  }
}

export function postavyPropadnout(s: MapScript, sector: number): number {
  let z = sector;
  if (!partyOn(s, sector) || sectorOf(s, sector)?.sectorType !== S_DIRA) return z;
  const target = sectorOf(s, sector)?.sectorTag ?? 0;
  s.host.withParty((fighters) => {
    for (const f of fighters) {
      if (f.sektor !== sector || !onMap(f) || f.vlastnosti[VLS.KOUZLA]! & SPL_LEVITATION) continue;
      const l = f.vlastnosti[VLS.MAXHIT]!;
      z = f.sektor = target;
      if (f.groupnum === curGroup(s)) s.host.setView(z, s.host.view().dir);
      if (z) playerHit(f, s.rnd(Math.trunc(l / 2)) + Math.trunc(l / 3), s.host.battle(), s.items);
      else playerHit(f, f.lives, s.host.battle(), s.items);
    }
  });
  return z;
}

function callMapEvent(s: MapScript, eventNumber: number, sector: number, value: number): boolean {
  switch (eventNumber) {
    case 1:
      return true;
    case 2:
      return mapTeleport(s, sector, value);
    case 3:
      return mapLiana(s);
    case 4:
      return mapIdentify(s);
    default:
      return false;
  }
}

function cSprintf(fmt: string, args: readonly (number | string)[]): string {
  let k = 0;
  return fmt.replace(/%([-+ 0#]*\d*)([dis%])/g, (_m, _f: string, conv: string) => (conv === '%' ? '%' : String(args[k++] ?? (conv === 's' ? '' : 0))));
}

export function mapIdentifyLines(it: ItemDef, texty: (index: number) => string | undefined): string[] {
  const ls: string[] = [];
  const t = (i: number) => texty(i) ?? '';
  ls.push(cSprintf(t(210), [it.jmeno]));
  ls.push(cSprintf(t(211), [it.hmotnost * 2, it.hmotnost > 0 && it.hmotnost < 3 ? t(236) : t(237)]));
  if (it.nosnost) ls.push(cSprintf(t(212), [it.nosnost]));
  for (let i = 0; i < 21; i++) {
    const fmt = texty(213 + i);
    if (!it.zmeny[i] || fmt === undefined) continue;
    if (i === VLS.HPREG || i === VLS.MPREG || i === VLS.VPREG) ls.push(cSprintf(fmt, [it.zmeny[i]! > 0 ? t(234) : t(235)]));
    else ls.push(cSprintf(fmt, [it.zmeny[i]!, it.zmeny[i + 1] ?? 0]));
  }
  if (it.zmeny[VLS_MGSIL_H]) ls.push(cSprintf(t(233), [t(22 + (it.zmeny[VLS_MGZIVEL] ?? 0))]));
  for (let i = 0; i < 16; i++) {
    const line = texty(i + 240);
    if ((it.zmeny[VLS.KOUZLA] ?? 0) & (1 << i) && line !== undefined) ls.push(line);
  }
  return ls;
}

function mapIdentify(s: MapScript): boolean {
  const picked = s.host.picked();
  if (!picked) return false;
  const it = s.items[picked[0]! - 1];
  if (!it) return false;
  s.host.identify?.(mapIdentifyLines(it, (i) => s.systemTexts.get(i)));
  return true;
}

function mapTeleport(s: MapScript, sector: number, target: number): boolean {
  let result = false;
  const mw = s.mobs;
  if (mw && mw.mobMap[sector]) {
    s.host.teleportMob?.(mw.mobMap[sector] - MOB_START);
    const next = mw.mobs[mw.mobMap[sector] - MOB_START]?.next ?? 0;
    if (next) s.host.teleportMob?.(next - MOB_START);
    result = true;
  }
  if (partyOn(s, sector)) {
    const view = s.host.view();
    postavyTeleportEffect(s, target, view.dir, bitsOn(s, sector), view.sector === sector);
    s.host.autoGroup?.();
    result = true;
  }
  return result;
}

function mapLiana(s: MapScript): boolean {
  s.host.liana?.();
  s.host.withParty((fighters) => fighters.forEach((h, i) => {
    if (getPlayerTriggered(s, i)) {
      playerHit(h, h.lives, s.host.battle(), s.items);
      h.sektor = 0;
    }
  }));
  s.host.redraw?.();
  s.cancelPass = true;
  return true;
}

function controlMob(s: MapScript, from: number, to: number): void {
  const mw = s.mobs;
  if (!mw || !mw.mobMap[from]) return;
  const path = labyrinthFindPath(mw, from, to, SD_MONST_IMPS, () => true);
  if (!path) return;
  const m = mw.mobMap[from] - MOB_START;
  mw.paths[m] = path;
  mw.pathPtr[m] = 0;
  mw.mobs[m]!.stayStrategy |= MOB_WALK;
}

export function registerGlobalEvent(s: MapScript, z: MacroAction): void {
  const p = globalEventParams(z);
  const ev = s.globals.events[p.event];
  if (!ev) return;
  ev.cancel = p.cancel;
  ev.sector = p.sector;
  ev.side = p.side;
  ev.param = p.param;
  if (p.event >= MAGLOB_ONTIMER1 && p.event <= MAGLOB_ONTIMER4) {
    if (ev.param > 0) ev.param += s.globals.gameTime;
    else {
      const den = 24 * 60 * 6;
      let cas = (Math.trunc(-ev.param / 100) * 60 + (-ev.param % 100)) * 6;
      const curtm = s.globals.gameTime % den;
      if (cas <= curtm) cas += den;
      ev.param = s.globals.gameTime - curtm + cas;
    }
  }
}

export function globEvent(s: MapScript, event: number, sector: number, side: number): boolean {
  const ev = s.globals.events[event];
  if (!ev) return true;
  if (ev.sector || ev.side) callMacroEx(s, sector * 4 + side, MC.INCOMING, ev.sector * 4 + ev.side);
  return !ev.cancel;
}

export function globEvents(s: MapScript, first: number, last: number, sector: number, side: number, param: number): boolean {
  for (let i = first; i <= last; i++) if (s.globals.events[i]?.param === param) return globEvent(s, i, sector, side);
  return true;
}

export function timerEvents(s: MapScript, sector: number, side: number, time: number): boolean {
  for (let i = MAGLOB_ONTIMER1; i <= MAGLOB_ONTIMER4; i++) {
    const ev = s.globals.events[i]!;
    if (ev.param && ev.param <= time) {
      ev.param = 0;
      return globEvent(s, i, sector, side);
    }
  }
  return true;
}

export function delayAction(s: MapScript, action: number, sector: number, direct: number, flags: number, nosend: number, delay: number): void {
  if (!sector && !direct) return;
  if (!delay) doAction(s, action, sector, direct, flags, nosend);
  else s.dActions = { action, sector, side: direct, flags: (flags >>> 16) & 0xffff, nocopy: nosend, delay, next: s.dActions };
}

export function doDelayActions(s: MapScript): void {
  let d = s.dActions;
  while (d) {
    d.delay = (d.delay - 1) & 0xffff;
    if (!d.delay) {
      const q = d;
      if (q === s.dActions) {
        s.dActions = d.next;
        d = s.dActions;
      } else {
        let p = s.dActions;
        while (p && p.next !== d) p = p.next;
        if (p) p.next = d.next;
        d = p ? p.next : null;
      }
      doAction(s, q.action, q.sector, q.side, (q.flags << 16) | 0, q.nocopy);
    } else d = d.next;
  }
}

export function checkCodelockLog(s: MapScript, sector: number, flags: number): void {
  let i = 0;
  for (; i < 4; i++) if (!((sideOf(s, sector * 4 + i)?.flags ?? 0) & SD_PRIM_VIS)) break;
  const sec = sectorOf(s, sector);
  if (i === 4 && sec) doAction(s, sec.action ?? 0, sec.sectorTag ?? 0, sec.sideTag ?? 0, flags, 0);
}

export function doAction(s: MapScript, action: number, sector: number, direct: number, flags: number, nosend: number): void {
  const sid = sector * 4 + direct;
  const sec = sectorOf(s, sector);
  const q = sideOf(s, sid);
  if (!sec || !q) return;
  let ok = false;
  switch (action) {
    case A_OPEN_CLOSE:
      if (!(q.flags & SD_PRIM_ANIM)) q.flags ^= SD_PRIM_FORV | SD_SEC_FORV;
      else q.flags ^= SD_SEC_FORV;
      flagMapOf(s.map)[sid] = actnFlags(q, flags) & 0xff;
      ok = true;
      s.soundSideFlags = q.flags;
      break;
    case A_DISPLAY_TEXT:
      s.host.text(s.levelTexts.get(sector) ?? '');
      return;
    case A_CODELOCK_LOG3:
      q.flags |= SD_PRIM_VIS;
      checkCodelockLog(s, sector, flags);
      ok = true;
      break;
    case A_CODELOCK_LOG2:
      checkCodelockLog(s, sector, flags);
      q.flags ^= SD_PRIM_VIS;
      checkCodelockLog(s, sector, flags);
      ok = true;
      break;
    case A_CODELOCK_LOG:
      checkCodelockLog(s, sector, 0x1f000000);
      q.flags ^= SD_PRIM_VIS;
      checkCodelockLog(s, sector, 0x1f000000);
      ok = true;
      break;
    case A_OPEN_TELEPORT:
      ok = sec.sectorType !== S_TELEPORT;
      sec.sectorType = S_TELEPORT;
      for (let i = 0; i < 4; i++) {
        const side = sideOf(s, sector * 4 + i);
        if (side) side.flags |= SD_SEC_VIS;
      }
      nosend = 1;
      break;
    case A_CLOSE_TELEPORT:
      ok = sec.sectorType === S_TELEPORT;
      sec.sectorType = S_NORMAL;
      for (let i = 0; i < 4; i++) {
        const side = sideOf(s, sector * 4 + i);
        if (side) side.flags &= ~SD_SEC_VIS;
      }
      nosend = 1;
      break;
    default:
      if (action <= 12) {
        ok = applyAction(s.map, sector, direct, action, flags);
        if (action === 1 || action === 2) s.soundSideFlags = q.flags;
      }
      break;
  }
  if (nosend) return;
  s.lastSendAction = action;
  callMacro(s, sid, MC.INCOMING);
  if (ok) callMacro(s, sid, MC.SUCC_DONE);
  if (q.flags & SD_COPY_ACTION) {
    q.flags &= ~SD_COPY_ACTION;
    delayAction(s, action, q.sectorTag, q.sideTag, flags, 0, 0);
    q.flags |= SD_COPY_ACTION;
  }
  if (q.flags & SD_SEND_ACTION) {
    q.flags &= ~SD_SEND_ACTION;
    delayAction(s, q.action, q.sectorTag, q.sideTag, q.flags, 0, 0);
    q.flags |= SD_SEND_ACTION;
  }
  if (q.flags & SD_APPLY_2ND && sec.stepNext[direct]) doAction(s, action, sec.stepNext[direct], (direct + 2) & 3, flags, 1);
}

export function recheckButton(s: MapScript, sector: number, autoAction: boolean): void {
  const ts = sectorOf(s, sector);
  if (!ts || (ts.sectorType !== S_TLAC_OFF && ts.sectorType !== S_TLAC_ON)) return;
  let swch = partyOn(s, sector) || (s.mobs?.mobMap[sector] ?? 0) !== 0;
  for (let i = 0; i < 4 && !swch; i++) if (s.map.placedItems.has(sector * 4 + i)) swch = true;
  const step = FLRPLS[(ts.flags ?? 0) & 7]!;
  if (ts.sectorType === S_TLAC_OFF && swch) {
    ts.floor = (ts.floor + step) & 0xff;
    ts.sectorType = S_TLAC_ON;
    if (autoAction) doAction(s, ts.action ?? 0, ts.sectorTag ?? 0, ts.sideTag ?? 0, 0, 0);
  } else if (ts.sectorType === S_TLAC_ON && !swch) {
    ts.floor = (ts.floor - step) & 0xff;
    ts.sectorType = S_TLAC_OFF;
    if (autoAction) doAction(s, ts.action ?? 0, ts.sectorTag ?? 0, ts.sideTag ?? 0, 0, 0);
  }
}

export function popItem(s: MapScript, sect: number, pos: number): number[] | undefined {
  const items = popFloorItemGroup(s.map, sect, pos);
  if (items) recheckButton(s, sect, true);
  return items;
}

export function bagScoop(s: MapScript, sect: number, idd: number, bag: readonly number[]): number[] {
  let curinside = 1;
  while ((bag[curinside] ?? 0) < 0) curinside++;
  let nosnost = s.items[(bag[0] ?? 0) - 1]?.nosnost ?? 0;
  const batoh = bag.slice(0, curinside);
  s.host.setPicked(null);
  nosnost -= curinside - 1;
  for (;;) {
    const popped = popItem(s, sect, idd);
    if (!popped) break;
    s.host.setPicked(popped);
    doItemsSpecs(s);
    const picked = s.host.picked();
    if (picked) {
      if (picked.length > nosnost) {
        pushItem(s, sect, idd, picked);
        s.host.setPicked(null);
        break;
      }
      for (const v of picked) {
        batoh.push(-Math.abs(v));
        nosnost--;
      }
      s.host.setPicked(null);
    }
  }
  return batoh;
}

export function pushItem(s: MapScript, sect: number, pos: number, items: readonly number[]): void {
  const st = sectorOf(s, sect)?.sectorType ?? 0;
  if (st === S_DIRA || isTeleport(st) || st === S_SCHODY) sect = sectorOf(s, sect)?.sectorTag ?? 0;
  if (sect === 0 || st === S_VODA || st === S_LAVA || st === S_SSMRT || st === S_LODKA) {
    if (items.length) s.globals.destroyed = [...items.map((i) => Math.abs(i)), ...(s.globals.destroyed ?? [])];
    return;
  }
  if (items.length === 0) return;
  pushFloorItemGroup(s.map, sect, pos, items);
  recheckButton(s, sect, true);
}

export function aTouch(s: MapScript, sector: number, dir: number): void {
  const sid = sector * 4 + dir;
  const q = sideOf(s, sid);
  if (!q) return;
  if (q.flags & SD_PASS_ACTION) return;
  if (q.sec && ~q.flags & SD_SEC_VIS) return;
  s.sideTouched = true;
  if (!q.sec) delayAction(s, q.action, q.sectorTag, q.sideTag, q.flags, 0, 0);
  else if (q.flags & SD_SEC_VIS) {
    if (q.flags & SD_AUTOANIM) doAction(s, A_OPEN_CLOSE, sector, dir, 0, 1);
    delayAction(s, q.action, q.sectorTag, q.sideTag, q.flags, 0, 0);
  }
  callMacro(s, sid, MC.TOUCHSUC);
}

export function aPass(s: MapScript, sector: number, dir: number, noise?: (sector: number) => void): void {
  const q = sideOf(s, sector * 4 + dir);
  if (!q) return;
  q.flags &= ~SD_SECRET;
  if (q.flags & SD_ALARM) {
    const view = s.host.view();
    if (globEvent(s, MAGLOB_ALARM, view.sector, view.dir)) noise?.(sectorOf(s, sector)?.stepNext[dir] ?? 0);
  }
  if (!(q.flags & SD_PASS_ACTION)) return;
  delayAction(s, q.action, q.sectorTag, q.sideTag, q.flags, 0, 0);
}

function akceVoda(h: Fighter, mode: number, battle: boolean, items: readonly ItemDef[]): void {
  const ziv = mode ? 10 : 1;
  if (h.kondice) h.kondice -= ziv * 2;
  else playerHit(h, h.lives, battle, items);
  if (h.kondice < 0) h.kondice = 0;
}

export function checkPlayersPlace(s: MapScript, mode: number): void {
  const battle = s.host.battle();
  let spin = false;
  s.host.withParty((fighters) => {
    for (const h of fighters) {
      if (!h.lives || !onMap(h)) continue;
      const sect = h.sektor;
      if (sect >= mapsize(s)) continue;
      const type = sectorOf(s, sect)?.sectorType ?? 0;
      const levitat = (h.vlastnosti[VLS.KOUZLA]! & SPL_LEVITATION) !== 0;
      switch (type) {
        case S_ACID:
          if (!levitat) {
            if (h.lives > 3) h.lives -= 3;
            else playerHit(h, 3 + 7 * mode, battle, s.items);
          }
          break;
        case S_VIR:
          if (!levitat && mode === 0) spin = true;
          break;
        case S_LAVA:
          if (!levitat) playerHit(h, h.lives, battle, s.items);
          else if (h.lives > 3) h.lives -= 3;
          else playerHit(h, 3 + 7 * mode, battle, s.items);
          break;
        case S_SSMRT:
          playerHit(h, h.lives, battle, s.items);
          break;
        case S_VODA:
          if (!levitat) akceVoda(h, mode, battle, s.items);
          break;
        case S_DIRA:
          if (!s.passZavora) postavyPropadnout(s, sect);
          break;
        case S_LODKA:
          if (!s.lodka && mode) {
            s.host.boat(true);
            s.lodka = true;
          }
          break;
        default:
          break;
      }
      if (s.map.mapEffector === ME_PVODA && !s.safeSectors.has(h.sektor)) akceVoda(h, mode, battle, s.items);
      if (sectorOf(s, sect)?.sectorType !== S_LODKA && s.lodka) {
        s.host.boat(false);
        s.lodka = false;
      }
    }
  });
  if (spin) {
    s.passZavora = false;
    s.host.spin();
    s.cancelPass = true;
  }
}

export function moveLodka(s: MapScript, oldsect: number, newsect: number): void {
  const a = sectorOf(s, oldsect);
  const b = sectorOf(s, newsect);
  if (a?.sectorType === S_LODKA && b?.sectorType === S_VODA) {
    a.sectorType = S_VODA;
    b.sectorType = S_LODKA;
  }
}

export function startLevel(s: MapScript): void {
  for (let r = 0; r < mapsize(s) * 4; r++) callMacro(s, r, MC.STARTLEV);
}

export function createUniqueItem(items: ItemDef[], def: ItemDef): number {
  let i = items.findIndex((it) => it.flags & ITF_FREE);
  if (i < 0) i = items.length;
  items[i] = { ...def, flags: (def.flags | ITF_DUPLIC) & ~ITF_FREE };
  return i + 1;
}

export function duplicItem(items: ItemDef[], item: number): number {
  if (!item) return item;
  const src = items[item - 1]!;
  return createUniqueItem(items, src);
}

export function destroyItems(items: ItemDef[], list: readonly number[]): void {
  for (const id of list) {
    const it = items[Math.abs(id) - 1];
    if (it && it.flags & ITF_DUPLIC) it.flags |= ITF_FREE;
  }
}

function itemTemplateEligible(it: ItemDef): boolean {
  if (it.flags & 0x2) return false;
  if (it.druh === ItemType.PENIZE || it.druh === ItemType.SPECIALNI) return false;
  if (it.druh === ItemType.SVITEK || it.druh === ItemType.SVITXT) return false;
  if (it.druh === ItemType.RUNA || it.druh === ItemType.PRACH) return false;
  if (it.druh === ItemType.JIDLO || it.druh === ItemType.VODA || it.druh === ItemType.LEKTVAR) return false;
  if (it.umisteni === 0) return false;
  return true;
}

export function mobItemScalePct(vlastnosti: readonly number[]): number {
  const sum = (vlastnosti[VLS.SILA] ?? 0) + (vlastnosti[VLS.OBRAT] ?? 0) + (vlastnosti[VLS.MAXHIT] ?? 0) + (vlastnosti[VLS.SMAGIE] ?? 0);
  const avg = Math.trunc(sum / 4);
  let scale = Math.trunc((avg * 100) / 50);
  if (scale < 50) scale = 50;
  if (scale > 150) scale = 150;
  return scale;
}

export function createRandomScaledItem(items: ItemDef[], itCountOrgn: number, vlastnosti: readonly number[], rnd: Rnd): number {
  let count = 0;
  for (let i = 0; i < itCountOrgn; i++) if (items[i] && itemTemplateEligible(items[i]!)) count++;
  if (count === 0) return 0;
  let pick = rnd(count);
  let idx = -1;
  for (let i = 0; i < itCountOrgn; i++) {
    if (!items[i] || !itemTemplateEligible(items[i]!)) continue;
    if (pick-- === 0) {
      idx = i;
      break;
    }
  }
  if (idx < 0) return 0;
  const src = items[idx]!;
  const scale = mobItemScalePct(vlastnosti);
  const zmeny = src.zmeny.map((z) => {
    if (z === 0) return z;
    let v = Math.trunc((z * scale) / 100);
    if (v === 0) v = z > 0 ? 1 : -1;
    return Math.max(-32768, Math.min(32767, v));
  });
  let cena = src.cena;
  if (cena) cena = Math.trunc(((cena * scale) % 0x100000000) / 100) >>> 0;
  return createUniqueItem(items, { ...src, zmeny, cena, flags: src.flags & ~(ITF_DUPLIC | ITF_FREE) });
}

export function createItemMoney(items: ItemDef[], obnos: number): number {
  let ls = -1;
  let max = 99999;
  items.forEach((it, i) => {
    const z = Math.abs(it.cena - obnos);
    if (it.druh === ItemType.PENIZE && z < max) {
      ls = i;
      max = z;
    }
  });
  if (ls === -1) return 0;
  const i = duplicItem(items, ls + 1) - 1;
  items[i]!.cena = obnos;
  return i + 1;
}

export function canStepSide(s: MapScript, sid: number): boolean {
  return !((sideOf(s, sid)?.flags ?? SD_PLAY_IMPS) & SD_PLAY_IMPS);
}
