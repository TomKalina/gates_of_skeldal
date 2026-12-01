import type { DungeonMap } from '../formats/map-file';
import { createFighter, recalcFighter, SPL_INVIS, type Fighter } from './fighters';
import { maxHlad, maxZizen, PO, VLS } from './inventory';
import { ItemPlace, type ItemDef } from './items';
import type { Mob } from './mobs';
import type { Character } from './party';
import { mgochrana, type SpellDef } from './spells';

export const MAX_SPELLS = 500;
const VLS_MAX = 24;

export const S = {
  zivel: 131,
  hpnormMin: 135,
  hpnormMax: 136,
  hpzivlMin: 137,
  hpzivlMax: 138,
  vlastnost: 139,
  vlsKolik: 140,
  trvani: 141,
  throwItem: 142,
  createItem: 143,
  special: 146,
  pvls: 147,
  animace: 148,
  zvuk: 149,
  wait: 150,
  set: 151,
  reset: 152,
  drainMin: 153,
  drainMax: 154,
  kondice: 156,
  mana: 157,
  createWeapon: 158,
  manaClip: 159,
  manaSteal: 160,
  randMin: 161,
  randMax: 162,
  locationSector: 163,
  locationMap: 164,
  locationDir: 165,
  locationX: 166,
  locationY: 167,
} as const;

export const C = {
  kouzelnik: 0,
  postava: 1,
  policko: 2,
  polickoPred: 3,
  mrtvaPostava: 4,
  postavaJinde: 5,
  nahodnaPostava: 6,
  jinyCil: 7,
} as const;

export const SP = {
  AUTOMAP4: 1,
  AUTOMAP8: 2,
  AUTOMAP15: 3,
  PRIPOJENI1: 4,
  PRIPOJENI3: 5,
  PRIPOJENIA: 6,
  CHVENI: 7,
  DEFAULT_EFFEKT: 8,
  TRUE_SEEING: 9,
  SCORE: 10,
  HALUCINACE: 11,
  TELEPORT: 12,
  SUMMON: 13,
  HLUBINA1: 14,
  HLUBINA2: 15,
  MANABAT: 16,
  VAHY: 17,
  RYCHLOST: 18,
  VIR: 19,
  DEMON1: 20,
  DEMON2: 21,
  DEMON3: 22,
  VZPLANUTI1: 23,
  VZPLANUTI2: 24,
  VZPLANUTI3: 25,
  PHASEDOOR: 26,
  TELEPORT_SECT: 27,
  OPEN_TELEPORT: 28,
} as const;

export const FLG_TRUESEEING = 0x10000;
export const FLG_HLUBINA1 = 0x20000;
export const FLG_HLUBINA2 = 0x40000;
export const FLG_SCORE = 0x80000;
export const FLG_HALUCINACE = 0x100000;
export const SPL_DEMON = 0x8000;
export const EX_RANDOM_BACKFIRES = 1;
export const MAGLOB_BEFOREMAGIC = 5;
export const MAGLOB_AFTERMAGIC = 6;
export const MAGLOB_ONFIREMAGIC = 24;
export const MAGLOB_ONSPELLID1 = 29;
export const MAGLOB_ONSPELLID9 = 37;
export const RAND_MAX = 0x7fff;

const SD_PLAY_IMPS = 0x2;
const SD_THING_IMPS = 0x8;
const SD_SEC_ANIM = 0x1000;
const SD_SEC_VIS = 0x2000;
const MC_DISCLOSED = 0x40;
const MC_NOAUTOMAP = 0x800;
const MC_NOSUMMON = 0x1000;
const S_NORMAL = 1;
const S_SMER = 5;
const S_VODA = 9;
const S_TELEPORT = 12;
const S_USERTELEPORT = 50;
const S_USERTELEPORT_END = 58;
const MOB_WALK = 0x1;
const MOB_WATCH = 0x2;
const MOB_BIG = 0x8;
const MOB_PASSABLE = 0x2;
const MOB_MOBILE = 0x8;
const MOB_RELOAD = 0x10;
const MOB_LIVE = 0x80;
const MOB_IN_BATTLE = 0x1;
const MAX_MOBS = 255;
const POCET_POSTAV = 6;
const H_ARMA_CNT = 13;
const H_TELEP_CNT = 14;
const TM_VZPLANUTI_DELAY = 25;
const FLY_NEHMOTNA = 1;
const FLY_DESTROY = 2;

export interface TelepLocation {
  locX: number;
  locY: number;
  map: string | null;
  sector: number;
  dir: number;
}

export interface MagicTimer {
  delay: number;
  counter: number;
  count: number;
  userdata: number[];
}

export interface MagicState {
  table: (SpellDef | null)[];
  vls: (number[] | null)[];
  flagMap: Int32Array;
  trueSeeing: boolean;
  hlubinaLevel: number;
  showLives: boolean;
  halucination: boolean;
  halSector: number;
  halDir: number;
  deadFood: boolean;
  teleportTarget: number;
  telep: TelepLocation;
  randValue: number;
  parm1: number;
  parm2: number;
  twins: number;
  timers: MagicTimer[];
}

export interface FlySpec {
  item: number;
  sector: number;
  smer: number;
  owner: number;
  lives: number;
  flags: number;
  xpos: number;
  ypos: number;
  zpos: number;
  speed: number;
}

export interface MagicHost {
  spells: readonly SpellDef[];
  code: Uint8Array;
  items: () => readonly ItemDef[];
  map: () => DungeonMap;
  levelFname?: () => string;
  rnd: (max: number) => number;
  party: () => Fighter[];
  viewSector: () => number;
  viewDir: () => number;
  battle: () => boolean;
  setBattle: () => void;
  mobs: () => Mob[];
  mobMap: () => Uint8Array;
  automapped: () => Uint8Array;
  texty: (n: number) => string;
  text: (s: string) => void;
  globEvent: (ev: number, sector: number, dir: number) => boolean;
  globEvents: (first: number, last: number, sector: number, dir: number, param: number) => boolean;
  playerHit: (f: Fighter, dmg: number, flag: boolean) => boolean;
  playerCheckDeath: (f: Fighter, afterRound: boolean) => void;
  mobHit: (m: Mob, dmg: number, selectPlayer?: number) => void;
  checkNewLevel: (f: Fighter) => void;
  anim: (name: string) => void;
  sound: (name: string) => void;
  spectxtr: (sector: number, kind: 'telep' | 'arma', count: number) => void;
  sampleAt: (name: string, sector: number) => void;
  pushItem: (sector: number, dir: number, items: number[]) => void;
  throwFly: (fly: FlySpec) => void;
  teleportParty: (sector: number, dir: number, mask: number, effect: boolean) => void;
  loadLevel: (name: string, sector: number, dir: number) => void;
  chveni: (n: number) => void;
  spellIcon: (mask: number) => void;
  refreshMobMap: () => void;
  mobCheckNextSector: (sector: number, dir: number, alone: number, passable: number) => number;
  tracePath: (sector: number, dir: number) => number;
  lastReachable: (sector: number) => number;
  demon: (index: number) => Character | undefined;
  extras?: number;
  changed?: () => void;
  curGroup?: () => number;
  setCurGroup?: (group: number) => void;
  autoGroup?: () => void;
  addToGroup?: (member: number) => void;
  zmenSkupinu?: (member: number) => void;
  addTimer?: (delay: number, maxcall: number, proc: () => void) => void;
}

export function createMagicState(): MagicState {
  return {
    table: new Array<SpellDef | null>(MAX_SPELLS).fill(null),
    vls: new Array<number[] | null>(MAX_SPELLS).fill(null),
    flagMap: new Int32Array(MAX_SPELLS),
    trueSeeing: false,
    hlubinaLevel: 0,
    showLives: false,
    halucination: false,
    halSector: 0,
    halDir: 0,
    deadFood: false,
    teleportTarget: 0,
    telep: { locX: 0, locY: 0, map: null, sector: 0, dir: 0 },
    randValue: 0,
    parm1: 0,
    parm2: 0,
    twins: 0,
    timers: [],
  };
}

export interface Magic {
  state: MagicState;
  host: MagicHost;
}

const s16 = (v: number): number => (v << 16) >> 16;
const u16 = (v: number): number => v & 0xffff;

function crnd(h: MagicHost, max: number): number {
  const m = max >>> 0;
  if (m === 0) return 0;
  if (m > 0x7fffffff) return h.rnd(0x80000000);
  return h.rnd(m);
}

function crand(h: MagicHost): number {
  return h.rnd(RAND_MAX + 1);
}

function spellDef(g: Magic, num: number): SpellDef | undefined {
  return g.host.spells[num];
}

function member(g: Magic, cil: number): Fighter | undefined {
  return g.host.party()[cil];
}

function memberSector(_g: Magic, f: Fighter | undefined): number {
  return f ? f.sektor : 0;
}

function memberDir(_g: Magic, f: Fighter | undefined): number {
  return f ? f.direction : 0;
}

function mob(g: Magic, idx: number): Mob | undefined {
  return g.host.mobs()[idx];
}

function mapFlags(g: Magic, sector: number): number {
  return g.host.map().sectors[sector]?.mapFlags ?? 0;
}

function sideFlags(g: Magic, sector: number, dir: number): number {
  return g.host.map().sides[sector * 4 + dir]?.flags ?? 0;
}

function stepNext(g: Magic, sector: number, dir: number): number {
  return g.host.map().sectors[sector]?.stepNext[dir & 3] ?? 0;
}

function mapsize(g: Magic): number {
  return g.host.map().sectors.length;
}

function mcPlayer(g: Magic, sector: number): boolean {
  return g.host.party().some((f) => f.lives > 0 && f.sektor >= 0 && f.sektor === sector);
}

function afterMemberTeleport(g: Magic, cil: number, owner: number): void {
  const f = member(g, cil);
  if (f) g.host.setCurGroup?.(f.groupnum);
  g.host.addToGroup?.(cil);
  if (owner >= 0) g.host.zmenSkupinu?.(owner);
}

function recalc(g: Magic, f: Fighter): void {
  recalcFighter(f, g.host.items());
}

function format(template: string, ...args: (string | number)[]): string {
  let k = 0;
  return template.replace(/%[sd]/g, () => String(args[k++] ?? ''));
}

export function getSpellColor(spells: readonly SpellDef[], p: Pick<Fighter, 'mana' | 'vlastnosti'>, num: number): number {
  const z = spells[num];
  if (!z || !z.start) return 1;
  if (z.mge > p.mana) return 1;
  if (z.um <= p.vlastnosti[VLS.SMAGIE]!) return 0;
  if (z.um <= p.vlastnosti[VLS.SMAGIE]! * 2) return 2;
  return 1;
}

export function getSpellInfo(spells: readonly SpellDef[], num: number, texty: (n: number) => string): string | null {
  const z = spells[num];
  if (!z || !z.start) return null;
  return `${texty(47)} ${z.um}, ${texty(16)} ${z.mge}`;
}

export function getRuneEnable(spells: readonly SpellDef[], p: Pick<Fighter, 'mana' | 'vlastnosti'>, strnum: number): boolean {
  for (let i = 0; i < 3; i++) if (getSpellColor(spells, p, strnum + i) !== 1) return true;
  return false;
}

export function getRuneName(spells: readonly SpellDef[], strnum: number): string {
  return spells[strnum]?.spellname ?? '';
}

export function askWho(spells: readonly SpellDef[], num: number): number {
  const k = spells[num];
  if (!k) return 0;
  if (k.cil === C.kouzelnik) return 1;
  if (k.cil === C.postava) return 2;
  if (k.cil === C.mrtvaPostava) return 3;
  if (k.cil === C.postavaJinde) return 4;
  return 0;
}

function getSectorDir(g: Magic, cil: number): { sector: number; dir: number } {
  if (cil > 0) {
    const f = member(g, cil - 1);
    if (f) return { sector: memberSector(g, f), dir: memberDir(g, f) };
  } else if (cil < 0) {
    const m = mob(g, -cil - 1);
    return { sector: m?.sector ?? 0, dir: m?.dir ?? 0 };
  }
  return { sector: 0, dir: 0 };
}

function spellVzplanuti3(g: Magic, ss: number, hit: number, zivel: number): void {
  if (mcPlayer(g, ss)) {
    for (const h of g.host.party()) {
      if (!h.lives || memberSector(g, h) !== ss) continue;
      const ochrana = mgochrana(h.vlastnosti[VLS.OHEN + zivel]!);
      g.host.playerHit(h, Math.trunc((hit * ochrana) / 100), true);
    }
  }
  let i = g.host.mobMap()[ss] ?? 0;
  while (i) {
    const m = mob(g, i - 1)!;
    const ochrana = mgochrana(m.vlastnosti[VLS.OHEN + zivel]!);
    g.host.mobHit(m, Math.trunc((hit * ochrana) / 100));
    i = m.next;
  }
}

function spellVzplanuti2(g: Magic, tt: MagicTimer): void {
  let i = tt.userdata[2]!;
  if (i < 1) i++;
  const du = tt.userdata[1]! & 0xff;
  let ss = tt.userdata[0]!;
  const zivel = tt.userdata[1]! >> 8;
  if (sideFlags(g, ss, du) & SD_PLAY_IMPS) return;
  ss = stepNext(g, ss, du);
  let ss1 = ss;
  let ss2 = ss;
  if (ss === 0) return;
  const dp = (du + 1) & 3;
  const dl = (du + 3) & 3;
  do {
    if (ss1 !== 0) {
      g.host.spectxtr(ss1, 'arma', H_ARMA_CNT);
      spellVzplanuti3(g, ss1, tt.userdata[3]!, zivel);
    }
    if (ss2 !== ss1 && ss2 !== 0) {
      g.host.spectxtr(ss2, 'arma', H_ARMA_CNT);
      spellVzplanuti3(g, ss2, tt.userdata[3]!, zivel);
    }
    if (~sideFlags(g, ss1, dp) & SD_PLAY_IMPS) ss1 = stepNext(g, ss1, dp);
    if (~sideFlags(g, ss2, dl) & SD_PLAY_IMPS) ss2 = stepNext(g, ss2, dl);
  } while (--i);
  if (tt.userdata[2]) tt.userdata[2]++;
  tt.userdata[0] = ss;
}

function spellVzplanuti(g: Magic, cil: number, count: number, hit: number, mode: boolean, zivel: number): void {
  let sector = 0;
  let smer = 0;
  if (cil < 0) {
    const m = mob(g, -cil - 1);
    sector = m?.sector ?? 0;
    smer = m?.dir ?? 0;
  } else if (cil > 0) {
    const h = member(g, cil - 1);
    sector = memberSector(g, h);
    smer = memberDir(g, h);
  }
  const o = mode ? smer : 0;
  const d = mode ? smer + 1 : 4;
  for (let i = o; i < d; i++) {
    const tt: MagicTimer = { delay: TM_VZPLANUTI_DELAY, counter: TM_VZPLANUTI_DELAY, count: count - 1, userdata: [sector, i + (zivel << 8), mode ? 0 : 1, hit] };
    if (count > 1) {
      if (g.host.addTimer) g.host.addTimer(TM_VZPLANUTI_DELAY, count - 1, () => spellVzplanuti2(g, tt));
      else g.state.timers.push(tt);
    }
    spellVzplanuti2(g, tt);
  }
}

export function magicTimers(g: Magic, elapsed: number): void {
  for (const tt of [...g.state.timers]) {
    tt.counter -= elapsed;
    if (tt.counter > 0) continue;
    tt.counter = tt.delay;
    spellVzplanuti2(g, tt);
    if (--tt.count <= 0) g.state.timers.splice(g.state.timers.indexOf(tt), 1);
  }
}

function spellCreate(g: Magic, cil: number, what: number): void {
  if (g.state.deadFood) {
    for (const m of g.host.mobs()) {
      if ((m.vlajky & (MOB_IN_BATTLE | MOB_LIVE)) === (MOB_IN_BATTLE | MOB_LIVE)) g.host.mobHit(m, m.lives);
    }
    return;
  }
  const { sector, dir } = getSectorDir(g, cil);
  g.host.pushItem(sector, dir, [what + 1]);
}

function spellCreateWeapon(g: Magic, cil: number, what: number): void {
  const h = member(g, cil - 1);
  if (!h) return;
  const items = g.host.items();
  let lr = h.character.wearing[PO.RUKA_L] ?? 0;
  let pr = h.character.wearing[PO.RUKA_R] ?? 0;
  if (lr && items[lr - 1]?.umisteni === ItemPlace.OBOUR) pr = lr;
  else if (pr && items[pr - 1]?.umisteni === ItemPlace.OBOUR) lr = pr;
  if (lr && pr) {
    g.host.text(format(g.host.texty(86), h.character.name));
    return;
  }
  const wearing = [...h.character.wearing];
  if (!pr) wearing[PO.RUKA_R] = what + 1;
  else if (!lr) wearing[PO.RUKA_L] = what + 1;
  h.character = { ...h.character, wearing };
  recalc(g, h);
}

function spellThrow(g: Magic, cil: number, what: number): void {
  const { sector, dir } = getSectorDir(g, cil);
  g.host.throwFly({
    item: what + 1,
    sector,
    smer: dir,
    owner: cil,
    lives: g.host.items()[what]?.userValue ?? 0,
    flags: FLY_NEHMOTNA | FLY_DESTROY,
    xpos: -63,
    ypos: 0,
    zpos: 80,
    speed: 32,
  });
}

export function zmenVlastnost(g: Magic, num: number, cil: number, what: number, how: number): void {
  if (!how) return;
  const vls = g.state.vls[num];
  if (cil < 0) {
    const m = mob(g, -cil - 1);
    if (!m) return;
    if (m.vlastnosti[what]! + how < 0) how = -m.vlastnosti[what]!;
    if (vls) vls[what] = s16(vls[what]! - how);
    m.vlastnosti[what] = s16(m.vlastnosti[what]! + how);
  } else if (cil > 0) {
    if (vls) vls[what] = s16(vls[what]! - how);
    const p = member(g, cil - 1);
    if (!p) return;
    p.stareVls[what] = s16(p.stareVls[what]! + how);
    recalc(g, p);
    if (p.lives > p.vlastnosti[VLS.MAXHIT]!) p.lives = p.vlastnosti[VLS.MAXHIT]!;
    if (p.kondice > p.vlastnosti[VLS.KONDIC]!) p.lives = p.vlastnosti[VLS.KONDIC]!;
  }
}

export function zmenVlastnostPercent(g: Magic, num: number, cil: number, what: number, how: number): void {
  let x: number;
  if (cil < 0) x = mob(g, -cil - 1)?.vlastnosti[what] ?? 0;
  else x = member(g, cil - 1)?.vlastnosti[what] ?? 0;
  x = Math.trunc((x * Math.abs(how)) / 100);
  if (how < 0) x = -x;
  zmenVlastnost(g, num, cil, what, x);
}

export function hodNaUspechSpell(g: Magic, cil: number, k: SpellDef): boolean {
  if (!k.povaha) return true;
  if (cil) {
    const p = cil < 0 ? mob(g, -cil - 1)?.vlastnosti : member(g, cil - 1)?.vlastnosti;
    const zv = mgochrana(p?.[VLS.OHEN + k.pc] ?? 0);
    const z = g.host.rnd(100);
    return z <= zv;
  }
  return false;
}

export function spellEndGlobal(st: MagicState): void {
  let l = 0;
  for (let i = 0; i < MAX_SPELLS; i++) l |= st.flagMap[i]!;
  if (!(l & FLG_TRUESEEING)) st.trueSeeing = false;
  if (!(l & FLG_SCORE)) st.showLives = false;
  if (!(l & FLG_HALUCINACE)) st.halucination = false;
  if (l & (FLG_HLUBINA1 | FLG_HLUBINA2)) {
    st.hlubinaLevel = 1;
    if (l & FLG_HLUBINA2) st.hlubinaLevel <<= 1;
  } else st.hlubinaLevel = 0;
}

function loadFighter(f: Fighter, c: Character, items: readonly ItemDef[]): void {
  const fresh = createFighter(c, f.index, items);
  f.character = fresh.character;
  f.stareVls = fresh.stareVls;
  f.vlastnosti = fresh.vlastnosti;
  f.lives = fresh.lives;
  f.mana = fresh.mana;
  f.kondice = fresh.kondice;
  f.jidlo = fresh.jidlo;
  f.voda = fresh.voda;
  f.exp = fresh.exp;
  f.level = fresh.level;
  f.bonus = fresh.bonus;
  f.dostal = fresh.dostal;
  f.bonusZbrani = fresh.bonusZbrani;
  f.weaponExpy = fresh.weaponExpy;
  f.spell = fresh.spell;
  f.manaBattery = fresh.manaBattery;
}

function zmenaNaDemona(g: Magic, hrac: number, demon: number): void {
  const p = member(g, hrac);
  const template = g.host.demon(demon + 3);
  if (!p || !template) return;
  const q = toCharacter(p);
  const groupnum = p.groupnum;
  loadFighter(p, { ...template, groupnum, demonSave: q }, g.host.items());
  p.groupnum = groupnum;
  p.actions = 0;
  p.programovano = 0;
}

function zmenaZDemona(g: Magic, hrac: number): void {
  const q = member(g, hrac);
  const saved = q?.character.demonSave;
  if (!q || !saved) return;
  const groupnum = q.groupnum;
  loadFighter(q, { ...saved, groupnum }, g.host.items());
  q.groupnum = groupnum;
  q.program = [];
  q.cursor = 0;
  q.programovano = 0;
}

function toCharacter(f: Fighter): Character {
  return {
    ...f.character,
    stareVls: [...f.stareVls],
    lives: f.lives,
    mana: f.mana,
    kondice: f.kondice,
    jidlo: f.jidlo,
    voda: f.voda,
    exp: f.exp,
    level: f.level,
    bonusPoints: f.bonus,
    groupnum: f.groupnum,
    dostal: f.dostal,
    bonusZbrani: [...f.bonusZbrani],
    weaponExpy: [...f.weaponExpy],
    spell: f.spell,
    manaBattery: f.manaBattery,
  };
}

function zmenaDemona(g: Magic, hrac: number, demon: number, smer: boolean): void {
  const p = member(g, hrac);
  if (!p) return;
  if (p.stareVls[VLS.KOUZLA]! & SPL_DEMON && smer) return;
  if (~p.stareVls[VLS.KOUZLA]! & SPL_DEMON && !smer) return;
  if (smer) zmenaNaDemona(g, hrac, demon);
  else zmenaZDemona(g, hrac);
  if (smer) {
    p.lives = p.vlastnosti[VLS.MAXHIT]!;
    p.kondice = p.vlastnosti[VLS.KONDIC]!;
    p.mana = p.vlastnosti[VLS.MAXMANA]!;
    p.jidlo = maxHlad(p.vlastnosti);
    p.voda = maxZizen(p.vlastnosti);
  }
  g.host.changed?.();
}

function unaffectAfterDemon(g: Magic, cil: number): void {
  let a: boolean;
  do {
    a = false;
    for (let i = 0; i < MAX_SPELLS; i++) {
      const spl = g.state.table[i];
      if (spl && spl.cil === cil && spl.bkdm === 1) {
        if (spl.wait) {
          spl.wait = 0;
          callSpell(g, i);
          a = true;
        }
        if (spl.cil > 0) {
          spl.delay = 0;
          callSpell(g, i);
          a = true;
        }
      }
    }
  } while (a);
}

export function spellEnd(g: Magic, num: number, ccil: number, owner: number): void {
  const st = g.state;
  let cil = ccil;
  for (let i = 0; i < VLS_MAX; i++) zmenVlastnost(g, num, cil, i, st.vls[num]?.[i] ?? 0);
  st.table[num] = null;
  st.vls[num] = null;
  st.flagMap[num] = st.flagMap[num]! & ~SPL_INVIS;
  if (cil > 0) {
    cil--;
    if (st.flagMap[num] & SPL_DEMON) {
      unaffectAfterDemon(g, ccil);
      zmenaDemona(g, cil, owner, false);
      st.flagMap[num] = st.flagMap[num] & ~SPL_DEMON;
    }
    const p = member(g, cil);
    if (p) {
      p.stareVls[VLS.KOUZLA] = s16(p.stareVls[VLS.KOUZLA]! & ~st.flagMap[num]);
      recalc(g, p);
      p.spell = false;
    }
  } else if (cil < 0) {
    const m = mob(g, -cil - 1);
    if (m) m.vlastnosti[VLS.KOUZLA] = m.vlastnosti[VLS.KOUZLA]! & ~st.flagMap[num];
  }
  for (let i = 0; i < MAX_SPELLS; i++) {
    const t = st.table[i];
    if (t && t.cil === ccil && ccil > 0 && t.owner >= 0) {
      const p = member(g, ccil - 1);
      if (p) p.spell = true;
      break;
    }
  }
  const l = st.flagMap[num];
  st.flagMap[num] = 0;
  if (l > 0xffff) spellEndGlobal(st);
  g.host.changed?.();
}

function spellDemon(g: Magic, num: number, spl: SpellDef, cil: number, demon: number): void {
  cil--;
  const p = member(g, cil);
  if (!p) return;
  if (p.stareVls[VLS.KOUZLA]! & SPL_DEMON) return;
  spl.owner = demon;
  spl.bkdm = 1;
  zmenaDemona(g, cil, demon, true);
  p.stareVls[VLS.KOUZLA] = s16(p.stareVls[VLS.KOUZLA]! | SPL_DEMON);
  g.state.flagMap[num] = g.state.flagMap[num]! | SPL_DEMON;
}

export function spellHit(g: Magic, cil: number, min: number, max: number, owner: number): void {
  if (!cil) return;
  if (cil < 0) {
    const m = mob(g, -cil - 1);
    if (m) g.host.mobHit(m, (min + crnd(g.host, max - min)) | 0, owner);
    return;
  }
  const h = member(g, cil - 1);
  if (!h) return;
  const vysl = (min + crnd(g.host, max - min + 1)) | 0;
  if (vysl < 0) {
    if (h.lives === 0 && h.sektor === 0) {
      h.sektor = g.host.viewSector();
      h.inmap = g.host.party().find((f) => f.sektor >= 0 && f.inmap)?.inmap ?? h.inmap;
    }
    h.lives -= vysl;
    if (h.lives < 0) h.lives = 0;
    if (h.lives > h.vlastnosti[VLS.MAXHIT]!) h.lives = h.vlastnosti[VLS.MAXHIT]!;
    if (h.groupnum === 0) h.groupnum = g.host.curGroup?.() ?? 1;
  } else g.host.playerHit(h, vysl, true);
}

function unsignedScaled(base: number, ochrana: number): number {
  const u = base >>> 0;
  return Math.trunc(((u * ochrana) % 0x100000000) / 100) | 0;
}

export function spellHitZivel(g: Magic, cil: number, min: number, max: number, owner: number, zivel: number): void {
  if (!cil) return;
  if (cil < 0) {
    const m = mob(g, -cil - 1);
    if (!m) return;
    const ochrana = mgochrana(m.vlastnosti[VLS.OHEN + zivel]!);
    g.host.mobHit(m, unsignedScaled(min + crnd(g.host, max - min), ochrana), owner);
    return;
  }
  const h = member(g, cil - 1);
  if (!h) return;
  const ochrana = mgochrana(h.vlastnosti[VLS.OHEN + zivel]!);
  g.host.playerHit(h, unsignedScaled(min + crnd(g.host, max - min), ochrana), false);
}

export function setFlag(g: Magic, num: number, cil: number, flag: number, what: boolean): void {
  const st = g.state;
  if (cil > 0) {
    const p = member(g, cil - 1);
    if (what) st.flagMap[num] = st.flagMap[num]! | flag;
    else st.flagMap[num] = st.flagMap[num]! & ~flag;
    if (p) {
      p.stareVls[VLS.KOUZLA] = s16(what ? p.stareVls[VLS.KOUZLA]! | flag : p.stareVls[VLS.KOUZLA]! & ~flag);
      recalc(g, p);
    }
  }
  if (cil < 0) {
    const m = mob(g, -cil - 1);
    if (m) m.vlastnosti[VLS.KOUZLA] = s16(what ? m.vlastnosti[VLS.KOUZLA]! | flag : m.vlastnosti[VLS.KOUZLA]! & ~flag);
    if (what) st.flagMap[num] = st.flagMap[num]! | flag;
    else st.flagMap[num] = st.flagMap[num]! & ~flag;
  }
}

export function spellAutomap(g: Magic, kolik: number, cil: number): void {
  if (cil <= 0) return;
  const p = member(g, cil - 1);
  const map = g.host.map();
  const here = map.sectors[memberSector(g, p)];
  const x1 = here?.x ?? 0;
  const y1 = here?.y ?? 0;
  const layer = here?.layer ?? 0;
  for (let i = 1; i < map.sectors.length; i++) {
    const sec = map.sectors[i]!;
    if (sec.sectorType === 0) continue;
    const xx = x1 - (sec.x ?? 0);
    const yy = y1 - (sec.y ?? 0);
    if (Math.abs(xx) <= kolik && Math.abs(yy) <= kolik && Math.sqrt(xx * xx + yy * yy) <= kolik && layer === (sec.layer ?? 0) && ~(sec.mapFlags ?? 0) & MC_NOAUTOMAP) {
      sec.mapFlags = (sec.mapFlags ?? 0) | MC_DISCLOSED;
    }
  }
}

function spellPripojeni(g: Magic, kolik: number, cil: number, owner: number): void {
  if (cil <= 0) return;
  const party = g.host.party();
  const p = member(g, cil - 1);
  const o = member(g, owner);
  if (!p) return;
  const fromSect = memberSector(g, p);
  if (mapFlags(g, fromSect) & MC_NOSUMMON) {
    g.host.text(format(g.host.texty(87), p.character.name));
    return;
  }
  const view = g.host.viewSector();
  if (o) {
    p.sektor = o.sektor;
    p.inmap = o.inmap;
  }
  kolik--;
  for (let i = 0; i < party.length && kolik; i++) {
    if (party[i]!.groupnum === p.groupnum && party[i]!.sektor === fromSect) {
      party[i]!.sektor = view;
      kolik--;
    }
  }
  for (let i = 0; i < party.length && kolik; i++) {
    if (party[i]!.sektor === fromSect) {
      p.sektor = view;
      kolik--;
    }
  }
  g.host.spectxtr(view, 'telep', H_TELEP_CNT);
  g.host.autoGroup?.();
  for (const f of party) if (f.sektor === view) g.host.setCurGroup?.(f.groupnum);
  g.host.changed?.();
}

function spellPripojenia(g: Magic, owner: number): void {
  let h: Fighter | null = null;
  let more = false;
  const o = member(g, owner);
  for (const f of g.host.party()) {
    const sect = memberSector(g, f);
    if (sect > 0 && sect < mapsize(g) && mapFlags(g, sect) & MC_NOSUMMON) {
      if (h === null) h = f;
      else more = true;
    } else if (o) {
      f.sektor = o.sektor;
      f.direction = o.direction;
      f.inmap = o.inmap;
    }
  }
  g.host.autoGroup?.();
  if (more) g.host.text(g.host.texty(89));
  else if (h !== null) g.host.text(format(g.host.texty(87), h.character.name));
  g.host.changed?.();
}

export function calculatePhaseDoor(g: Magic, sector: number, dir: number, um: number): number {
  const map = g.host.map();
  let x = map.sectors[sector]?.x ?? 0;
  let y = map.sectors[sector]?.y ?? 0;
  let stpx = 0;
  let stpy = 0;
  let diffx = 0;
  let diffy = 0;
  switch (dir) {
    case 0:
      stpy = -1;
      diffx = 1;
      break;
    case 1:
      stpx = 1;
      diffy = 1;
      break;
    case 2:
      stpy = 1;
      diffx = 1;
      break;
    case 3:
      stpx = -1;
      diffy = 1;
      break;
  }
  let dist = 1 + Math.trunc((crand(g.host) * Math.trunc(um / 4)) / RAND_MAX);
  const difs = Math.trunc((crand(g.host) * 2 * dist) / RAND_MAX) - dist;
  const newx = x + dist * stpx + difs * diffx;
  const newy = y + dist * stpy + difs * diffy;
  let nearest = 0;
  let nearestdst = 0x7fffffff;
  const automapped = g.host.automapped();
  for (let i = 1; i < map.sectors.length; i++) {
    if (!automapped[i]) continue;
    x = (map.sectors[i]!.x ?? 0) - newx;
    y = (map.sectors[i]!.y ?? 0) - newy;
    dist = x * x + y * y;
    if (dist < nearestdst) {
      nearestdst = dist;
      nearest = i;
    }
  }
  return nearest;
}

export function spellTeleport(g: Magic, cil: number, owner: number, teleportTarget: number): void {
  if (teleportTarget === -1) {
    let sektor: number;
    let dir: number;
    let um = 255;
    if (cil > 0) {
      const f = member(g, cil - 1);
      sektor = memberSector(g, f);
      dir = memberDir(g, f);
    } else if (cil < 0) {
      const m = mob(g, -cil - 1);
      sektor = m?.sector ?? 0;
      dir = m?.dir ?? 0;
    } else return;
    if (owner >= 0) um = member(g, owner)?.vlastnosti[VLS.SMAGIE] ?? um;
    teleportTarget = calculatePhaseDoor(g, sektor, dir, um);
  }
  if (mapFlags(g, teleportTarget) & MC_NOSUMMON) {
    if (owner >= 0) g.host.text(g.host.texty(88));
    return;
  }
  if (cil > 0) {
    if (g.host.mobMap()[teleportTarget]) {
      if (owner >= 0) g.host.text(g.host.texty(85));
      return;
    }
    cil--;
    const f = member(g, cil);
    g.host.teleportParty(teleportTarget, memberDir(g, f), 1 << cil, owner === cil);
    afterMemberTeleport(g, cil, owner);
  } else if (cil < 0) {
    if (mcPlayer(g, teleportTarget)) {
      if (owner >= 0) g.host.text(g.host.texty(85));
      return;
    }
    const m = mob(g, -cil - 1);
    if (!m) return;
    g.host.sampleAt('TELEPOUT.WAV', m.sector);
    g.host.spectxtr(m.sector, 'telep', H_TELEP_CNT);
    m.sector = teleportTarget;
    g.host.sampleAt('TELEPOUT.WAV', teleportTarget);
    g.host.spectxtr(teleportTarget, 'telep', H_TELEP_CNT);
    m.next = 0;
    g.host.refreshMobMap();
  }
}

function spellTeleportSector(g: Magic, cil: number, owner: number): void {
  const tl = g.state.telep;
  if (cil < 0) {
    if (owner >= 0) g.host.text(g.host.texty(85));
    return;
  }
  if (cil <= 0) return;
  cil--;
  const f = member(g, cil);
  if (tl.map) {
    if (tl.map.toUpperCase() !== (g.host.levelFname?.() ?? '').toUpperCase()) {
      if (cil !== owner) return;
      g.host.teleportParty(0, 0, 0, true);
      g.host.loadLevel(tl.map.slice(0, 12), tl.sector, tl.dir);
    } else {
      g.host.teleportParty(tl.sector, tl.dir, 1 << cil, owner === cil);
      afterMemberTeleport(g, cil, owner);
    }
    return;
  }
  const map = g.host.map();
  let sector = memberSector(g, f);
  const dir = memberDir(g, f);
  let x = map.sectors[sector]?.x ?? 0;
  let y = map.sectors[sector]?.y ?? 0;
  let stpx = 0;
  let stpy = 0;
  let diffx = 0;
  let diffy = 0;
  switch (dir) {
    case 0:
      stpy = -1;
      diffx = 1;
      break;
    case 1:
      stpx = 1;
      diffy = 1;
      break;
    case 2:
      stpy = 1;
      diffx = -1;
      break;
    case 3:
      stpx = -1;
      diffy = -1;
      break;
  }
  const newx = x + tl.locX * stpx + tl.locY * diffx;
  const newy = y + tl.locX * stpy + tl.locY * diffy;
  let nearest = 0;
  let nearestdst = 0x7fffffff;
  const automapped = g.host.automapped();
  for (let i = 1; i < map.sectors.length; i++) {
    if (!automapped[i]) continue;
    x = (map.sectors[i]!.x ?? 0) - newx;
    y = (map.sectors[i]!.y ?? 0) - newy;
    const dist = x * x + y * y;
    if (dist < nearestdst) {
      nearestdst = dist;
      nearest = i;
    }
  }
  sector = nearest;
  if (mapFlags(g, sector) & MC_NOSUMMON) {
    if (owner >= 0) g.host.text(g.host.texty(88));
    return;
  }
  g.host.teleportParty(sector, dir, 1 << cil, owner === cil);
  afterMemberTeleport(g, cil, owner);
}

function spellSummon(g: Magic, cil: number): void {
  const mobs = g.host.mobs();
  let sector = 0;
  if (cil > 0) sector = memberSector(g, member(g, cil - 1));
  if (cil < 0) sector = mob(g, -cil - 1)?.sector ?? 0;
  let i = 0;
  for (; i < MAX_MOBS; i++) {
    const m = mobs[i];
    if (!m || (~m.vlajky & MOB_LIVE && ~m.vlajky & MOB_RELOAD)) break;
  }
  if (i === MAX_MOBS) return;
  const slc = i;
  const rno = g.host.rnd(256) + 1;
  let rn = rno;
  do {
    for (i = 0; i < MAX_MOBS; i++) {
      const m = mobs[i];
      if (!m) continue;
      if ((m.stayStrategy & (MOB_WATCH | MOB_WALK)) === (MOB_WATCH | MOB_WALK) && m.vlajky & MOB_LIVE && ~m.vlajky & MOB_PASSABLE && ~m.vlajky & MOB_MOBILE) {
        rn--;
        if (!rn) break;
      }
    }
  } while (i === MAX_MOBS && rn !== rno);
  if (i === MAX_MOBS) return;
  const clone = structuredClone(mobs[i]!);
  while (mobs.length < slc) mobs.push({ ...structuredClone(mobs[i]!), vlajky: 0 });
  mobs[slc] = clone;
  let p = mcPlayer(g, sector);
  if (!p) {
    const m = (g.host.mobMap()[sector] ?? 0) - 1;
    const occ = m >= 0 ? mobs[m] : undefined;
    p = occ ? Boolean(occ.stayStrategy & MOB_BIG || occ.next) : false;
  }
  if (p) {
    let stdir = g.host.rnd(4);
    let k = 0;
    for (; k < 4; k++, stdir = (stdir + 1) & 3) if (!g.host.mobCheckNextSector(sector, stdir, clone.stayStrategy, 0)) break;
    if (k === 4) {
      clone.vlajky &= ~MOB_LIVE;
      return;
    }
    sector = stepNext(g, sector, stdir);
  }
  clone.sector = sector;
  if (cil > 0) clone.dir = (memberDir(g, member(g, cil - 1)) + 2) & 3;
  if (cil < 0) clone.dir = mob(g, -cil - 1)?.dir ?? clone.dir;
  g.host.refreshMobMap();
}

function spellManabat(g: Magic, cil: number): void {
  if (cil <= 0) return;
  const p = member(g, cil - 1);
  if (!p) return;
  if (p.manaBattery > p.mana) p.manaBattery = p.mana;
  else p.mana = p.manaBattery;
}

function spellVahyOsudu(g: Magic, zivel: number, povaha: number): void {
  let min = 32767;
  const view = g.host.viewSector();
  const party = g.host.party();
  for (const h of party) if (h.lives && min > h.lives && memberSector(g, h) === view) min = h.lives;
  for (const m of g.host.mobs()) if (m.vlajky & MOB_LIVE && m.vlajky & MOB_IN_BATTLE && m.lives < min) min = m.lives;
  party.forEach((h, i) => {
    if (!h.lives || memberSector(g, h) !== view) return;
    const obr = mgochrana(h.vlastnosti[VLS.OHEN + zivel]!);
    if (!povaha || g.host.rnd(100) <= obr) {
      h.lives = min;
      g.host.spellIcon(1 << i);
    }
  });
  for (const m of g.host.mobs()) {
    if (m.vlajky & MOB_LIVE && m.vlajky & MOB_IN_BATTLE && m.lives < min) {
      const obr = mgochrana(m.vlastnosti[VLS.OHEN + zivel]!);
      if (!povaha || g.host.rnd(100) <= obr) m.lives = min;
    }
  }
  g.host.changed?.();
}

function isTeleportSect(g: Magic, sector: number): boolean {
  const t = g.host.map().sectors[sector]?.sectorType ?? 0;
  return t === S_TELEPORT || (t >= S_USERTELEPORT && t <= S_USERTELEPORT_END);
}

function spellOpenTeleport(g: Magic, cil: number, owner: number): void {
  const map = g.host.map();
  let sector: number;
  let dir: number;
  if (cil < 0) {
    const m = mob(g, -cil - 1);
    sector = m?.sector ?? 0;
    dir = m?.dir ?? 0;
  } else if (cil > 0) {
    const f = member(g, cil - 1);
    sector = memberSector(g, f);
    dir = memberDir(g, f);
  } else return;
  if (stepNext(g, sector, dir) && ~sideFlags(g, sector, dir) & SD_THING_IMPS) sector = stepNext(g, sector, dir);
  if (mapFlags(g, sector) & MC_NOSUMMON) {
    if (owner >= 0) g.host.text(g.host.texty(88));
    return;
  }
  if (g.host.mobMap()[sector]) {
    if (owner >= 0) g.host.text(g.host.texty(85));
    return;
  }
  const sec = map.sectors[sector]!;
  const clearSides = (s: number) => {
    for (let i = 0; i < 4; i++) {
      const side = map.sides[s * 4 + i]!;
      side.flags &= ~SD_SEC_VIS;
      side.secAnim = 0;
      side.sec = 0;
    }
  };
  if (sec.sectorType >= S_USERTELEPORT && sec.sectorType <= S_USERTELEPORT_END) {
    sec.sectorType -= S_USERTELEPORT;
    const otherside = sec.sectorTag ?? 0;
    clearSides(sector);
    sec.sectorTag = 0;
    g.host.spectxtr(sector, 'telep', H_TELEP_CNT);
    g.host.sampleAt('TELEPOUT.WAV', sector);
    if (otherside !== sector && otherside) {
      const other = map.sectors[otherside]!;
      other.sectorType -= S_USERTELEPORT;
      clearSides(otherside);
      other.sectorTag = 0;
      g.host.spectxtr(otherside, 'telep', H_TELEP_CNT);
      g.host.sampleAt('TELEPOUT.WAV', otherside);
    }
    return;
  }
  const type = sec.sectorType;
  let allowed = true;
  if (type !== S_NORMAL && (type < S_SMER || type >= S_VODA)) allowed = false;
  if (allowed && sec.sectorTag) allowed = false;
  if (allowed) for (let i = 0; i < 4; i++) if (map.sides[sector * 4 + i]!.sec) allowed = false;
  if (!allowed) {
    if (owner >= 0) g.host.text(g.host.texty(85));
    return;
  }
  let templateSect = 0;
  for (let i = 0; templateSect === 0 && i < map.sectors.length; i++) {
    if (!isTeleportSect(g, i)) continue;
    for (let j = 0; j < 4 && templateSect === 0; j++) {
      const sd = map.sides[i * 4 + j]!;
      if (sd.sec && sd.flags & SD_SEC_VIS && sd.secAnim !== 0) templateSect = i;
    }
  }
  if (templateSect === 0) {
    if (owner >= 0) g.host.text(g.host.texty(85));
    return;
  }
  sec.sectorType += S_USERTELEPORT;
  for (let i = 0; i < 4; i++) {
    const st = map.sides[sector * 4 + i]!;
    const stt = map.sides[templateSect * 4 + i]!;
    st.flags |= SD_SEC_VIS | SD_SEC_ANIM;
    st.secAnim = stt.secAnim;
    st.sec = stt.sec;
  }
  let i = 0;
  for (; i < map.sectors.length; i++) {
    const t = map.sectors[i]!;
    if (t.sectorType >= S_USERTELEPORT && t.sectorType <= S_USERTELEPORT_END && t.sectorTag === i) break;
  }
  if (i !== map.sectors.length) {
    const t = map.sectors[i]!;
    sec.sectorTag = i;
    sec.sideTag = t.sideTag ?? 0;
    t.sectorTag = sector;
    t.sideTag = (dir + 2) & 3;
  } else {
    sec.sectorTag = sector;
    sec.sideTag = (dir + 2) & 3;
  }
  g.host.spectxtr(sector, 'telep', H_TELEP_CNT);
  g.host.sampleAt('TELEPOUT.WAV', sector);
}

function spellRychlost(g: Magic, num: number, cil: number): void {
  const c = cil > 0 ? member(g, cil - 1)?.vlastnosti : mob(g, -cil - 1)?.vlastnosti;
  if (!c) return;
  if (c[VLS.POHYB]! < 15) zmenVlastnost(g, num, cil, VLS.POHYB, 15 - c[VLS.POHYB]!);
}

export function spellSpecial(g: Magic, num: number, spl: SpellDef, spc: number): void {
  const st = g.state;
  switch (spc) {
    case SP.AUTOMAP4:
      spellAutomap(g, 4, spl.cil);
      break;
    case SP.AUTOMAP8:
      spellAutomap(g, 8, spl.cil);
      break;
    case SP.AUTOMAP15:
      spellAutomap(g, 15, spl.cil);
      break;
    case SP.PRIPOJENI1:
      spellPripojeni(g, 1, spl.cil, spl.owner);
      break;
    case SP.PRIPOJENI3:
      spellPripojeni(g, 3, spl.cil, spl.owner);
      break;
    case SP.PRIPOJENIA:
      spellPripojenia(g, spl.owner);
      break;
    case SP.CHVENI:
      g.host.chveni(100);
      break;
    case SP.DEFAULT_EFFEKT:
      if (spl.cil > 0) g.host.spellIcon(1 << (spl.cil - 1));
      break;
    case SP.TRUE_SEEING:
      st.trueSeeing = true;
      st.flagMap[num] = st.flagMap[num]! | FLG_TRUESEEING;
      break;
    case SP.SCORE:
      st.showLives = true;
      st.flagMap[num] = st.flagMap[num]! | FLG_SCORE;
      break;
    case SP.HALUCINACE:
      st.halucination = true;
      st.flagMap[num] = st.flagMap[num]! | FLG_HALUCINACE;
      st.halSector = g.host.rnd(mapsize(g) - 1) + 1;
      st.halDir = g.host.rnd(4);
      break;
    case SP.TELEPORT:
      if (hodNaUspechSpell(g, spl.cil, spl)) spellTeleport(g, spl.cil, spl.owner, spl.teleportTarget);
      break;
    case SP.PHASEDOOR:
      if (hodNaUspechSpell(g, spl.cil, spl)) spellTeleport(g, spl.cil, spl.owner, -1);
      break;
    case SP.SUMMON:
      spellSummon(g, spl.cil);
      break;
    case SP.HLUBINA1:
      if (st.hlubinaLevel === 0) st.hlubinaLevel = 1;
      st.flagMap[num] = st.flagMap[num]! | FLG_HLUBINA1;
      break;
    case SP.HLUBINA2:
      st.hlubinaLevel = 2;
      st.flagMap[num] = st.flagMap[num]! | FLG_HLUBINA2;
      break;
    case SP.MANABAT:
      spellManabat(g, spl.cil);
      break;
    case SP.VAHY:
      spellVahyOsudu(g, spl.pc, spl.povaha);
      break;
    case SP.RYCHLOST:
      spellRychlost(g, num, spl.cil);
      break;
    case SP.DEMON1:
      spellDemon(g, num, spl, spl.cil, 0);
      break;
    case SP.DEMON2:
      spellDemon(g, num, spl, spl.cil, 1);
      break;
    case SP.DEMON3:
      spellDemon(g, num, spl, spl.cil, 2);
      break;
    case SP.VZPLANUTI1:
      spellVzplanuti(g, spl.cil, 1, st.randValue, true, spl.pc);
      break;
    case SP.VZPLANUTI2:
      spellVzplanuti(g, spl.cil, 5, st.randValue, true, spl.pc);
      break;
    case SP.VZPLANUTI3:
      spellVzplanuti(g, spl.cil, 5, st.randValue, false, spl.pc);
      break;
    case SP.TELEPORT_SECT:
      if (hodNaUspechSpell(g, spl.cil, spl)) spellTeleportSector(g, spl.cil, spl.owner);
      break;
    case SP.OPEN_TELEPORT:
      spellOpenTeleport(g, spl.cil, spl.owner);
      break;
  }
}

function spellDrain(g: Magic, p: SpellDef, cil: number, min: number, max: number): void {
  let drw = (min + crnd(g.host, max - min)) | 0;
  if (cil <= 0) return;
  const h = member(g, cil - 1);
  if (!h) return;
  const sect = memberSector(g, h);
  const dir = memberDir(g, h);
  if (sideFlags(g, sect, dir) & SD_PLAY_IMPS) {
    h.lives -= drw;
    g.host.playerCheckDeath(h, false);
    return;
  }
  const potvora = chooseMob(g, sect, dir);
  if (potvora === -1) return;
  const m = mob(g, potvora)!;
  const ochrana = mgochrana(m.vlastnosti[VLS.OHEN + p.pc]!);
  drw = Math.trunc((ochrana * drw) / 100);
  g.host.mobHit(m, drw);
  g.host.setBattle();
  h.lives += Math.trunc(drw / 4);
  if (h.lives > h.vlastnosti[VLS.MAXHIT]!) h.lives = h.vlastnosti[VLS.MAXHIT]!;
}

function chooseMob(g: Magic, sect: number, dir: number): number {
  if (sideFlags(g, sect, dir) & SD_PLAY_IMPS) return -1;
  const next = stepNext(g, sect, dir);
  const mm = g.host.mobMap()[next] ?? 0;
  if (!next || !mm) return -1;
  const m = mm - 1;
  const second = mob(g, m)!.next;
  if (!second) return m;
  const ch = second - 1;
  const m1 = mob(g, m)!;
  const m2 = mob(g, ch)!;
  if (dir === 2) {
    if (m1.locy < m2.locy) return m;
    if (m1.locy > m2.locy) return ch;
  } else if (dir === 1) {
    if (m1.locx < m2.locx) return m;
    if (m1.locx > m2.locx) return ch;
  } else if (dir === 0) {
    if (m1.locy > m2.locy) return m;
    if (m1.locy < m2.locy) return ch;
  } else {
    if (m1.locx > m2.locx) return m;
    if (m1.locx < m2.locx) return ch;
  }
  return g.host.rnd(2) ? ch : m;
}

function setKondiceMana(g: Magic, kolik: number, p: SpellDef, what: number, clip: boolean): void {
  if (p.cil <= 0) return;
  const h = member(g, p.cil - 1);
  if (!h) return;
  if (what === S.kondice) {
    h.kondice += kolik;
    if (h.kondice < 0) h.kondice = 0;
    if (clip && h.kondice > h.vlastnosti[VLS.KONDIC]!) h.kondice = h.vlastnosti[VLS.KONDIC]!;
  }
  if (what === S.mana) {
    h.mana += kolik;
    if (h.mana < 0) h.mana = 0;
    if (clip && h.mana > h.vlastnosti[VLS.MAXMANA]!) h.mana = h.vlastnosti[VLS.MAXMANA]!;
  }
}

function spellManaSteal(g: Magic, kolik: number, cil: number, owner: number): void {
  if (cil > 0) {
    const h = member(g, cil - 1);
    if (h) {
      h.mana -= Math.trunc((h.vlastnosti[VLS.MAXMANA]! * kolik) / 100);
      if (h.mana < 0) h.mana = 0;
    }
  }
  if (cil < 0 && owner >= 0) {
    const h = member(g, owner);
    if (h && h.mana < h.vlastnosti[VLS.MAXMANA]!) h.mana += Math.trunc((h.vlastnosti[VLS.MAXMANA]! * kolik) / 100);
  }
}

function readString(code: Uint8Array, at: number): { text: string; next: number } {
  let end = at;
  while (end < code.length && code[end] !== 0) end++;
  let text = '';
  for (let i = at; i < end; i++) text += String.fromCharCode(code[i]!);
  return { text, next: end + 1 };
}

export function callSpell(g: Magic, i: number): void {
  const st = g.state;
  const h = g.host;
  const p = st.table[i];
  if (!p) return;
  if (p.cil > 0) {
    const f = member(g, p.cil - 1);
    if (f && f.vlastnosti[VLS.KOUZLA]! & SPL_DEMON && !p.bkdm && !p.delay) p.delay = 1;
  }
  if (p.delay) return;
  if (p.wait) return;
  const code = h.code;
  let c = p.start;
  const word = () => {
    const r = (code[c] ?? 0) + 256 * (code[c + 1] ?? 0);
    c += 2;
    return r;
  };
  let ext = false;
  st.twins = 0;
  do {
    st.twins = st.twins === 3 ? 0 : st.twins;
    const op = code[c++] ?? 0xff;
    switch (op) {
      case S.zivel:
        p.pc = word();
        if (p.owner >= 0) {
          const o = member(g, p.owner);
          if (!h.globEvent(MAGLOB_ONFIREMAGIC + p.pc, memberSector(g, o), memberDir(g, o))) {
            spellEnd(g, i, p.cil, p.owner);
            return;
          }
        }
        break;
      case S.hpnormMin:
        st.parm1 = s16(word());
        st.twins |= 1;
        if (st.twins === 3) spellHit(g, p.cil, st.parm1, st.parm2, p.owner);
        break;
      case S.hpnormMax:
        st.parm2 = s16(word());
        st.twins |= 2;
        if (st.twins === 3) spellHit(g, p.cil, st.parm1, st.parm2, p.owner);
        break;
      case S.hpzivlMin:
        st.parm1 = s16(word());
        st.twins |= 1;
        if (st.twins === 3) spellHitZivel(g, p.cil, st.parm1, st.parm2, p.owner, p.pc);
        break;
      case S.hpzivlMax:
        st.parm2 = s16(word());
        st.twins |= 2;
        if (st.twins === 3) spellHitZivel(g, p.cil, st.parm1, st.parm2, p.owner, p.pc);
        break;
      case S.vlastnost:
        st.parm1 = s16(word());
        st.twins |= 1;
        if (st.twins === 3 && hodNaUspechSpell(g, p.cil, p)) zmenVlastnost(g, i, p.cil, st.parm1, st.parm2);
        break;
      case S.vlsKolik:
        st.parm2 = s16(word());
        st.twins |= 2;
        if (st.twins === 3 && hodNaUspechSpell(g, p.cil, p)) zmenVlastnost(g, i, p.cil, st.parm1, st.parm2);
        break;
      case S.trvani:
        p.delay = word();
        p.wait = 0;
        ext = true;
        break;
      case S.throwItem:
        spellThrow(g, p.cil, word());
        break;
      case S.createItem:
        spellCreate(g, p.cil, word());
        break;
      case S.createWeapon:
        spellCreateWeapon(g, p.cil, word());
        break;
      case S.animace: {
        const s = readString(code, c);
        if (p.owner >= 0 && !p.traceon) h.anim(s.text);
        c = s.next;
        break;
      }
      case S.zvuk: {
        const s = readString(code, c);
        if (p.owner >= 0 && !p.traceon) h.sound(s.text);
        c = s.next;
        break;
      }
      case S.wait:
        p.wait = word();
        if (p.owner >= 0) ext = true;
        break;
      case 0xff:
        spellEnd(g, i, p.cil, p.owner);
        return;
      case S.pvls:
        st.parm2 = s16(word());
        st.twins |= 2;
        if (st.twins === 3 && hodNaUspechSpell(g, p.cil, p)) zmenVlastnostPercent(g, i, p.cil, st.parm1, st.parm2);
        break;
      case S.set:
        st.parm2 = s16(word());
        if (hodNaUspechSpell(g, p.cil, p)) setFlag(g, i, p.cil, u16(st.parm2), true);
        break;
      case S.reset:
        st.parm2 = s16(word());
        if (hodNaUspechSpell(g, p.cil, p)) setFlag(g, i, p.cil, u16(st.parm2), false);
        break;
      case S.special:
        st.parm2 = s16(word());
        spellSpecial(g, i, p, st.parm2);
        break;
      case S.drainMin:
        st.parm1 = s16(word());
        st.twins |= 1;
        if (st.twins === 3) spellDrain(g, p, p.cil, st.parm1, st.parm2);
        break;
      case S.drainMax:
        st.parm2 = s16(word());
        st.twins |= 2;
        if (st.twins === 3) spellDrain(g, p, p.cil, st.parm1, st.parm2);
        break;
      case S.randMin:
        st.parm1 = s16(word());
        st.twins |= 1;
        if (st.twins === 3) st.randValue = s16(st.parm1 + crnd(h, st.parm2 - st.parm1 + 1));
        break;
      case S.randMax:
        st.parm2 = s16(word());
        st.twins |= 2;
        if (st.twins === 3) st.randValue = s16(st.parm1 + crnd(h, st.parm2 - st.parm1 + 1));
        break;
      case S.mana:
        st.parm1 = s16(word());
        setKondiceMana(g, st.parm1, p, S.mana, false);
        break;
      case S.kondice:
        st.parm1 = s16(word());
        setKondiceMana(g, st.parm1, p, S.kondice, true);
        break;
      case S.manaClip:
        st.parm1 = s16(word());
        setKondiceMana(g, st.parm1, p, S.mana, true);
        break;
      case S.manaSteal:
        st.parm1 = s16(word());
        spellManaSteal(g, st.parm1, p.cil, p.owner);
        break;
      case S.locationSector:
        st.parm1 = s16(word());
        st.telep.sector = u16(st.parm1);
        st.telep.locX = 0;
        st.telep.locY = 0;
        break;
      case S.locationMap: {
        const s = readString(code, c);
        st.telep.map = s.text;
        c = s.next;
        break;
      }
      case S.locationDir:
        st.parm1 = s16(word());
        st.telep.dir = u16(st.parm1);
        break;
      case S.locationX:
        st.telep.locX = s16(word());
        st.telep.map = null;
        break;
      case S.locationY:
        st.telep.locY = s16(word());
        st.telep.map = null;
        break;
      default:
        h.text(`Chyba v popisu kouzel: Program narazil na neznamou instrukci ${op} (${op.toString(16).toUpperCase().padStart(2, '0')}) pri zpracovani kouzla s cislem ${p.num}. Kouzlo bylo ukončeno`);
        spellEnd(g, i, p.cil, p.owner);
        return;
    }
  } while (!ext);
  p.start = c;
}

export function addSpell(g: Magic, num: number, cil: number, owner: number, noanim: boolean): number {
  const st = g.state;
  const q = spellDef(g, num);
  if (!q) return -1;
  let accnum = q.accnum;
  let timeAcc = true;
  if (accnum < 0) {
    timeAcc = false;
    accnum = Math.abs(accnum);
  }
  if (!accnum) accnum = -1;
  let nl = -1;
  let i = 0;
  for (; i < MAX_SPELLS; i++) {
    const t = st.table[i];
    if (t && Math.abs(t.accnum) === accnum && t.cil === cil) break;
    if (!t) nl = i;
  }
  if (i === MAX_SPELLS) i = nl;
  if (i === -1) return -1;
  const existing = st.table[i];
  if (existing) {
    if (!timeAcc) return -1;
    spellEnd(g, i, existing.cil, existing.owner);
  }
  const p: SpellDef = { ...q, cil, num, owner, traceon: noanim ? 1 : 0, teleportTarget: u16(st.teleportTarget) };
  st.vls[i] = new Array<number>(VLS_MAX).fill(0);
  if (cil > 0) p.bkdm = (member(g, cil - 1)?.stareVls[VLS.KOUZLA] ?? 0) & SPL_DEMON ? 1 : 0;
  st.table[i] = p;
  if (cil > 0 && owner >= 0) {
    const f = member(g, cil - 1);
    if (f) f.spell = true;
  }
  callSpell(g, i);
  return i;
}

export function kouzlaKola(g: Magic): boolean {
  let busy = false;
  for (let i = 0; i < MAX_SPELLS; i++) {
    const t = g.state.table[i];
    if (t && t.delay) {
      busy = true;
      t.delay = u16(t.delay - 1);
      if (!t.delay) callSpell(g, i);
    }
  }
  return busy;
}

export function kouzlaAnm(g: Magic): boolean {
  let busy = false;
  for (let i = 0; i < MAX_SPELLS; i++) {
    const t = g.state.table[i];
    if (t && t.wait) {
      busy = true;
      t.wait = u16(t.wait - 1);
      if (!t.wait) callSpell(g, i);
    }
  }
  return busy;
}

export function addGroupSpell(g: Magic, num: number, sector: number, owner: number, mode: number, noanim: boolean): boolean {
  let c = true;
  const mm = g.host.mobMap()[sector] ?? 0;
  if (mm) {
    addSpell(g, num, -mm, owner, noanim);
    c = false;
    const next = mob(g, mm - 1)?.next ?? 0;
    if (next) addSpell(g, num, -next, owner, noanim);
  }
  if (mcPlayer(g, sector)) {
    const party = g.host.party();
    if (mode === C.nahodnaPostava) {
      let i = 0;
      let j = g.host.rnd(POCET_POSTAV) + 1;
      do {
        if (i >= POCET_POSTAV) i = 0;
        if (memberSector(g, party[i]) === sector) j--;
        if (j) i++;
      } while (j);
      addSpell(g, num, i + 1, owner, noanim);
    } else {
      party.forEach((f, i) => {
        if (memberSector(g, f) === sector) {
          addSpell(g, num, i + 1, owner, noanim);
          c = false;
        }
      });
    }
  }
  return c;
}

export function cast(g: Magic, num: number, p: Fighter, owner: number, backfire: boolean): void {
  const h = g.host;
  const st = g.state;
  let cil: number;
  let num2: number;
  if (num > 511) {
    cil = num >> 9;
    num2 = num & 511;
  } else {
    cil = 0;
    num2 = num;
  }
  const k = spellDef(g, num2);
  if (!k) return;
  const psect = memberSector(g, p);
  const pdir = memberDir(g, p);
  if (cil > 0 && k.cil !== C.postavaJinde) {
    const h1 = member(g, cil - 1);
    const map = h.map();
    if (h1 && h1.lives) {
      const a = map.sectors[memberSector(g, h1)];
      const b = map.sectors[psect];
      if (Math.abs((a?.x ?? 0) - (b?.x ?? 0)) > 5 || Math.abs((a?.y ?? 0) - (b?.y ?? 0)) > 5) {
        h.text(format(h.texty(37 + (h1.character.female ? 1 : 0)), h1.character.name, p.character.name));
        return;
      }
    }
  }
  if (h.battle() && k.traceon & 1 && h.tracePath(psect, pdir) === -255) return;
  if (!backfire && p.mana < k.mge) return;
  if (p.vlastnosti[VLS.KOUZLA]! & SPL_INVIS) {
    p.stareVls[VLS.KOUZLA] = p.stareVls[VLS.KOUZLA]! & ~SPL_INVIS;
    recalc(g, p);
  }
  if (!backfire && p.vlastnosti[VLS.SMAGIE]! < k.um) {
    const um = p.vlastnosti[VLS.SMAGIE]!;
    if (um * 2 < k.um) return;
    let per1 = Math.trunc(((um - Math.trunc(k.um / 2)) * 128) / k.um);
    let per2 = h.rnd(64);
    if (Math.trunc(per1 / 2) + 32 < per2 && (k.bkdm || ((h.extras ?? 0) & EX_RANDOM_BACKFIRES) !== 0)) {
      p.mana -= k.mge;
      if (((h.extras ?? 0) & EX_RANDOM_BACKFIRES) !== 0) {
        st.teleportTarget = h.lastReachable(psect);
        cast(g, Math.trunc((crand(h) * 105) / RAND_MAX) + cil * 512, p, p.index, true);
        return;
      }
      cast(g, k.bkdm + (cil << 9), p, owner, true);
      return;
    }
    if (per1 < per2) {
      p.mana -= Math.trunc(k.mge / 2);
      return;
    }
    per1 = Math.trunc((64 - per1) / 2);
    per2 = h.rnd(64);
    if (per1 > per2) p.stareVls[VLS.SMAGIE] = p.stareVls[VLS.SMAGIE]! + 1;
  }
  if (!h.globEvent(MAGLOB_BEFOREMAGIC, psect, pdir)) return;
  if (!h.globEvents(MAGLOB_ONSPELLID1, MAGLOB_ONSPELLID9, psect, pdir, num2)) return;
  let skipped = false;
  if (cil && (k.cil === C.postava || k.cil === C.mrtvaPostava || k.cil === C.postavaJinde)) addSpell(g, num2, cil, owner, false);
  else {
    if (k.cil === C.policko && addGroupSpell(g, num2, psect, owner, C.policko, false)) skipped = true;
    if (!skipped && k.cil === C.kouzelnik) addSpell(g, num2, p.index + 1, owner, false);
    if (!skipped && (k.cil === C.polickoPred || k.cil === C.nahodnaPostava)) {
      let s = psect;
      if (!(sideFlags(g, s, pdir) & SD_PLAY_IMPS) && !backfire) s = stepNext(g, s, pdir);
      if (addGroupSpell(g, num2, s, owner, k.cil, false)) skipped = true;
    }
  }
  if (!skipped) {
    if (!backfire) p.mana -= k.mge;
    p.exp += k.mge;
    h.checkNewLevel(p);
    if (p.mana > p.manaBattery) p.mana = p.manaBattery;
    p.manaBattery = 32767;
  }
  h.globEvent(MAGLOB_AFTERMAGIC, psect, pdir);
}

export function mobCast(g: Magic, num: number, m: Mob, mobNum: number): void {
  const k = spellDef(g, num);
  if (!k) return;
  switch (k.cil) {
    case C.postava:
    case C.kouzelnik:
      addSpell(g, num, -(mobNum + 1), -1, true);
      break;
    case C.policko:
      addGroupSpell(g, num, m.sector, -1, C.policko, true);
      break;
    case C.polickoPred:
    case C.nahodnaPostava: {
      let s = m.sector;
      if (!(sideFlags(g, s, m.dir) & SD_PLAY_IMPS)) s = stepNext(g, s, m.dir);
      addGroupSpell(g, num, s, -1, k.cil, true);
      break;
    }
  }
}

export function thingCast(g: Magic, num: number, postava: number, sector: number, victim: number | null, noanim: boolean): void {
  const k = spellDef(g, num);
  if (!k) return;
  const h = member(g, postava);
  if (!h) return;
  if (k.traceon & 2) g.state.teleportTarget = calculatePhaseDoor(g, memberSector(g, h), memberDir(g, h), h.vlastnosti[VLS.SMAGIE]!);
  switch (k.cil) {
    case C.nahodnaPostava:
    case C.postava:
    case C.kouzelnik:
      if (h.lives) addSpell(g, num, postava + 1, postava, noanim);
      break;
    case C.mrtvaPostava:
      if (!h.lives) addSpell(g, num, postava + 1, postava, noanim);
      break;
    case C.policko:
      addGroupSpell(g, num, sector, postava, k.cil, noanim);
      break;
    case C.polickoPred: {
      let s = sector;
      if (~sideFlags(g, s, memberDir(g, h)) & SD_PLAY_IMPS) s = stepNext(g, s, memberDir(g, h));
      addGroupSpell(g, num, s, postava, k.cil, noanim);
      break;
    }
    case C.jinyCil:
      if (victim !== null) addSpell(g, num, -(victim + 1), postava, noanim);
      break;
  }
}

export function areaCast(g: Magic, num: number, sector: number, owner: number, noanim: boolean): void {
  addGroupSpell(g, num, sector, owner, C.policko, noanim);
}

export function reinitKouzlaFull(st: MagicState): void {
  st.table.fill(null);
  st.vls.fill(null);
  st.flagMap.fill(0);
  st.trueSeeing = false;
  st.hlubinaLevel = 0;
  st.showLives = false;
  st.halucination = false;
  st.timers = [];
}

export function removeAllMobSpells(g: Magic): void {
  let a: boolean;
  do {
    a = false;
    for (let i = 0; i < MAX_SPELLS; i++) {
      const t = g.state.table[i];
      if (!t) continue;
      if (t.wait) {
        t.wait = 0;
        callSpell(g, i);
        a = true;
      }
      const t2 = g.state.table[i];
      if (t2 && t2.cil < 0) {
        t2.delay = 0;
        callSpell(g, i);
        a = true;
      }
    }
  } while (a);
}

export function unaffect(g: Magic): void {
  let a: boolean;
  do {
    a = false;
    for (let i = 0; i < MAX_SPELLS; i++) {
      const t = g.state.table[i];
      if (!t || g.state.flagMap[i]! & SPL_DEMON) continue;
      if (t.wait) {
        t.wait = 0;
        callSpell(g, i);
        a = true;
      }
      const t2 = g.state.table[i];
      if (t2 && t2.cil > 0) {
        t2.delay = 0;
        callSpell(g, i);
        a = true;
      }
    }
  } while (a);
}

export function unaffectDemon(g: Magic, cil: number): void {
  cil++;
  for (let i = 0; i < MAX_SPELLS; i++) {
    const spl = g.state.table[i];
    if (!spl || !(g.state.flagMap[i]! & SPL_DEMON) || spl.cil !== cil || !spl.bkdm) continue;
    while (g.state.table[i]) {
      const t = g.state.table[i]!;
      if (t.wait) {
        t.wait = 0;
        callSpell(g, i);
      }
      const t2 = g.state.table[i];
      if (t2 && t2.cil > 0) {
        t2.delay = 0;
        callSpell(g, i);
      }
    }
  }
}

export function isDemon(f: Fighter): boolean {
  return (f.stareVls[VLS.KOUZLA]! & SPL_DEMON) !== 0;
}

export interface SavedSpell {
  spell: SpellDef;
  vls: number[];
  flags: number;
}

export function saveSpells(st: MagicState): SavedSpell[] {
  const out: SavedSpell[] = [];
  for (let i = 0; i < MAX_SPELLS; i++) {
    const t = st.table[i];
    if (t) out.push({ spell: { ...t }, vls: [...(st.vls[i] ?? new Array<number>(VLS_MAX).fill(0))], flags: st.flagMap[i]! });
  }
  return out;
}

export function loadSpells(st: MagicState, saved: readonly SavedSpell[]): void {
  reinitKouzlaFull(st);
  saved.slice(0, MAX_SPELLS).forEach((s, i) => {
    st.table[i] = { ...s.spell };
    st.vls[i] = [...s.vls];
    st.flagMap[i] = s.flags;
  });
  st.trueSeeing = true;
  st.hlubinaLevel = 2;
  st.showLives = true;
  st.halucination = true;
  spellEndGlobal(st);
}
