import { pushFloorItemGroup, type DungeonMap } from '../formats/map-file';
import { checkNewLevel, EX_SHIELD_BLOCKING, playerCheckDeath, playerEvents, playerHit, podporaStitu, sendWeaponSkill, SPL_DRAIN, SPL_KNOCK, SPL_OKO, SPL_TVAR, TPW_OST, type Fighter } from './fighters';
import type { ItemDef } from './items';
import type { Fly } from './fly';
import { VLS } from './inventory';
import { findPath, mobCheckNextSector, mobExitCount, mobPickExit, type MobMap } from './mob-ai';
import { MOB_START, type Mob, type MobPlacement } from './mobs';

export const MOB_WALK = 0x1;
export const MOB_WATCH = 0x2;
export const MOB_LISTEN = 0x4;
export const MOB_BIG = 0x8;
export const MOB_GUARD = 0x10;
export const MOB_IN_BATTLE = 0x1;
export const MOB_PASSABLE = 0x2;
export const MOB_SENSE = 0x4;
export const MOB_MOBILE = 0x8;
export const MOB_LIVE = 0x80;
export const MOB_ATTACK = 1;
export const MOB_TO_HIT = 4;
export const MOB_DEATH = 5;
const MBA_NONE = 0;
const MBA_FLEE = 2;
const MOB_DIST = 24;
const SD_MONST_IMPS = 0x4;
const SD_PLAY_IMPS = 0x2;
const SD_THING_IMPS = 0x8;
const MOB_ROGUE = 0x80;
const S_SMER = 5;
const VLS_KOUZLA = 23;
const SPL_STONED = 0x2000;
const SPL_BLIND = 0x80;
const SPL_FEAR = 0x1000;
const SPL_DEMON = 0x8000;

export const MOB_GO_X = [128, 255, 128, 0] as const;
export const MOB_GO_Y = [0, 128, 255, 128] as const;
const MOB_BATT_X = [128, 128 + MOB_DIST, 128, 128 - MOB_DIST] as const;
const MOB_BATT_Y = [128 - MOB_DIST, 128, 128 + MOB_DIST, 128] as const;

export type Rnd = (max: number) => number;

export const defaultRnd: Rnd = (max) => (max <= 0 ? 0 : Math.floor(Math.random() * max));

export interface PartyMember {
  sektor: number;
  direction: number;
  lives: number;
  vlastnosti: readonly number[];
}

export interface Party {
  sector: number;
  direction: number;
  members: number;
  fighters?: readonly PartyMember[];
  curGroup?: number;
}

export function players(world: MobWorld): readonly PartyMember[] {
  const list = world.combat?.fighters ?? world.party.fighters;
  if (list) return list;
  return Array.from({ length: world.party.members }, () => ({ sektor: world.party.sector, direction: world.party.direction, lives: 1, vlastnosti: [] }));
}

export function playerOn(world: MobWorld, sector: number): boolean {
  return players(world).some((h) => h.lives && h.sektor >= 0 && h.sektor === sector);
}

export interface MobWorld {
  map: DungeonMap;
  mobs: Mob[];
  mobMap: Uint8Array;
  paths: (number[] | null)[];
  pathPtr: number[];
  party: Party;
  battle: boolean;
  rnd: Rnd;
  combat?: Combat;
  motion?: boolean;
  hitFormula?: (att: readonly number[], def: readonly number[], chaos: number) => number;
  surprise?: boolean;
  attSector?: number;
  flies?: Fly[];
  shoot?: (m: Mob) => void;
  spectxtrs?: SpecTexture[];
  sound?: (name: string, sector: number, listener?: number) => void;
  soundTable?: readonly string[];
  blood?: { block: number; amount: number; phase: number };
  spellTrack?: (spell: number) => boolean;
  mobCast?: (m: Mob) => void;
  areaCast?: (spell: number, sector: number, owner: number) => void;
  hlubinaLevel?: number;
  extras?: number;
  busy?: () => boolean;
  startDialog?: (dialog: number, mob: number) => void;
  knockPlayer?: (h: Fighter, dir: number) => void;
  clearZasahy?: (index: number, dostal: number, delay: number) => void;
  mobSave?: Map<number, { animCounter: number; animPhase: number; dir: number }>;
  mobEvent?: (p: Mob, event: number) => boolean;
  drops?: MobDrops;
  pozdrz?: () => void;
  trackSound?: (track: number, name: string, sector: number, loop: boolean) => void;
  stopTrack?: (track: number) => void;
  recheckButton?: (sector: number) => void;
  corpseItem?: (sector: number, take: boolean) => number;
  spectxtr?: (sector: number) => void;
  killPlayersAt?: (sector: number) => void;
}

export interface MobDrops {
  money(z: number): number;
  randomScaled(p: Mob): number;
  push(sector: number, pos: number, items: number[]): void;
  pop(sector: number, pos: number): number[] | undefined;
  destroyed(): number;
}

const SMPR_WALK = 1;
const SMPR_ATTACK = 2;
const SMPR_KNOCK = 3;
const MOB_PICK = 0x20;
const MOB_RELOAD = 0x10;
const MOB_PICKING = 0x40;
const MOB_SAMPLE_LOOP = 0x40;
const MOBS_INV = 16;
const S_TELEPORT_TYPE = 12;
const S_USERTELEPORT_TYPE = 50;
const S_USERTELEPORT_END_TYPE = 58;

function isTeleportSector(world: MobWorld, sector: number): boolean {
  const t = world.map.sectors[sector]?.sectorType ?? 0;
  return t === S_TELEPORT_TYPE || (t >= S_USERTELEPORT_TYPE && t <= S_USERTELEPORT_END_TYPE);
}

export function mobReload(world: MobWorld, state: { counter: number; last: number }, respawn: boolean): void {
  if (state.counter++ !== 10) return;
  state.counter = 0;
  const reloadable = (m: Mob) => {
    const vl = m.vlajky | (respawn ? MOB_RELOAD : 0);
    return !(vl & MOB_LIVE) && (vl & MOB_RELOAD) !== 0;
  };
  while (state.last < world.mobs.length && !reloadable(world.mobs[state.last]!)) state.last++;
  if (state.last >= world.mobs.length) {
    for (state.last = 0; state.last < world.mobs.length; state.last++) if (reloadable(world.mobs[state.last]!)) break;
  }
  if (state.last >= world.mobs.length) return;
  const m = world.mobs[state.last]!;
  state.last++;
  if (playerOn(world, m.homePos) || world.mobMap[m.homePos]) return;
  m.vlajky |= MOB_LIVE;
  m.vlajky &= ~MOB_IN_BATTLE;
  m.lives = m.vlastnosti[VLS.MAXHIT]!;
  m.sector = m.homePos;
  m.locx = m.headx = m.locy = m.heady = 128;
  m.inv.fill(0);
  world.sound?.('TELEPOUT.WAV', m.homePos);
  world.spectxtr?.(m.homePos);
  world.mobMap.fill(0);
  world.mobs.forEach((mm, i) => {
    if (mm.vlajky & MOB_LIVE && ~mm.vlajky & MOB_MOBILE) {
      mm.next = world.mobMap[mm.sector] ?? 0;
      world.mobMap[mm.sector] = i + MOB_START;
    }
  });
  world.paths[world.mobs.indexOf(m)] = null;
}

export function regenAllMobs(world: MobWorld): void {
  for (const m of world.mobs) if (m.vlajky & MOB_LIVE && m.vlastnosti[VLS.HPREG]) m.lives = m.vlastnosti[VLS.MAXHIT]!;
}

export function checkMobStoned(world: MobWorld, num: number): void {
  const p = world.mobs[num];
  if (!p) return;
  if ((p.vlastnosti[VLS_KOUZLA] ?? 0) & SPL_STONED) {
    world.mobSave ??= new Map();
    const save = world.mobSave.get(num);
    if (!save) world.mobSave.set(num, { animCounter: p.animCounter, animPhase: p.animPhase, dir: p.dir });
    else {
      p.animCounter = save.animCounter;
      p.animPhase = save.animPhase;
      p.dir = save.dir;
      p.headx = p.locx;
      p.heady = p.locy;
    }
  } else world.mobSave?.delete(num);
}

export interface SpecTexture {
  sector: number;
  count: number;
  pos: number;
  repeat: number;
  xpos: number;
  kind?: 'kill' | 'telep' | 'arma';
}

const MAX_SPECTXTRS = 64;
const H_KILL_COUNT = 10;

export function addSpecTexture(world: MobWorld, sector: number, count: number, repeat: number, xpos: number, kind?: 'kill' | 'telep' | 'arma'): void {
  world.spectxtrs ??= [];
  world.spectxtrs.push({ sector, count, pos: 0, repeat, xpos, ...(kind ? { kind } : {}) });
  if (world.spectxtrs.length > MAX_SPECTXTRS) world.spectxtrs.shift();
}

export function calcSpecTextures(world: MobWorld): void {
  for (const sp of world.spectxtrs ?? []) {
    if (!sp.repeat) continue;
    if (++sp.pos >= sp.count) {
      sp.pos = 0;
      if (sp.repeat > 0) sp.repeat--;
    }
  }
  world.spectxtrs = (world.spectxtrs ?? []).filter((sp) => sp.repeat);
}

export interface Combat {
  fighters: Fighter[];
  items: readonly ItemDef[];
  selectPlayer: number;
  vybranaZbran: number;
  log: CombatEvent[];
}

export type CombatEvent = { kind: 'mobHit'; mob: number; amount: number } | { kind: 'mobDied'; mob: number } | { kind: 'partyHit'; member: number; amount: number } | { kind: 'memberDied'; member: number };

function u8(v: number): number {
  return v & 0xff;
}

export function loadEnemies(map: DungeonMap, placements: readonly MobPlacement[], templates: readonly Mob[], party: Party, rnd: Rnd = defaultRnd): MobWorld {
  const mobs: Mob[] = [];
  const mobMap = new Uint8Array(map.sectors.length);
  placements.forEach((placement, i) => {
    const j = templates.findIndex((t) => t.cisloVzoru === placement.templateNumber);
    const template = templates[j];
    let mob: Mob;
    if (template && placement.sector < map.sectors.length && map.sectors[placement.sector]?.sectorType && placement.templateNumber < templates.length) {
      mob = structuredClone(template);
      if (~mob.vlajky & MOB_MOBILE) mobMap[placement.sector] = i + MOB_START;
      mob.palette = mob.palette > 0 ? rnd(mob.palette) : Math.abs(mob.palette);
      mob.sector = placement.sector;
      mob.dir = placement.dir;
      mob.homePos = placement.sector;
      mob.vlajky |= MOB_LIVE;
      mob.id = j;
    } else {
      mob = structuredClone(templates[0] ?? ({} as Mob));
      mob.cisloVzoru = -1;
      mob.vlajky &= ~MOB_LIVE;
    }
    for (let k = 0; k < 6; k++) if (mob.animCounts[k] === 0) mob.animCounts[k] = mob.animCounts[0]!;
    mobs.push(mob);
  });
  return { map, mobs, mobMap, paths: mobs.map(() => null), pathPtr: mobs.map(() => 0), party, battle: false, rnd };
}

function mobMapView(world: MobWorld): MobMap {
  const { map } = world;
  return {
    sectorCount: map.sectors.length,
    sideFlags: (sector, dir) => map.sides[sector * 4 + (dir & 3)]?.flags ?? 0,
    stepNext: (sector, dir) => map.sectors[sector]?.stepNext[dir & 3] ?? 0,
    coordFlags: (sector) => (playerOn(world, sector) ? 0x4 : 0),
    mobsOnSector: (sector) => mobsOnSector(world, sector),
    mobAt: (sector) => {
      const num = world.mobMap[sector] ?? 0;
      return num ? world.mobs[num - MOB_START]! : null;
    },
  };
}

function mobsOnSector(world: MobWorld, sector: number): number {
  let count = 0;
  for (let m = world.mobMap[sector] ?? 0; m; m = world.mobs[m - MOB_START]!.next) count++;
  return count;
}

export function checkNext(world: MobWorld, sector: number, dir: number, alone: number, passable: number): number {
  return mobCheckNextSector(mobMapView(world), sector, dir & 3, alone, passable);
}

function miriMiddle(world: MobWorld, p: Mob): boolean {
  return (world.map.sides[p.sector * 4 + p.dir]?.lclip ?? 0) !== 0;
}

function coord(world: MobWorld, sector: number): { x: number; y: number; layer: number } {
  const s = world.map.sectors[sector];
  return { x: s?.x ?? 0, y: s?.y ?? 0, layer: s?.layer ?? 0 };
}

export function canSee(world: MobWorld, sector1: number, sector2: number, flag: number): boolean {
  const { map } = world;
  const a = coord(world, sector1);
  const b = coord(world, sector2);
  if (a.layer !== b.layer) return false;
  const xs = a.x - b.x;
  const ys = a.y - b.y;
  if (xs === 0 && ys === 0) return true;
  const side = (s: number, d: number) => map.sides[s * 4 + d]?.flags ?? 0;
  const next = (s: number, d: number) => map.sectors[s]?.stepNext[d] ?? 0;
  let s = sector1;
  let ly = 0;
  const climb = (y: number): boolean => {
    while (y > ly) {
      if (side(s, 0) & flag) return false;
      s = next(s, 0);
      ly++;
    }
    while (y < ly) {
      if (side(s, 2) & flag) return false;
      s = next(s, 2);
      ly--;
    }
    return true;
  };
  if (xs >= 0) {
    for (let x = 0; x <= xs; x++) {
      if (!climb(Math.trunc(((x + 1) * ys) / (xs + 1)))) return false;
      if (x !== xs) {
        if (side(s, 3) & flag) return false;
        s = next(s, 3);
      }
    }
  } else {
    for (let x = 0; x >= xs; x--) {
      if (!climb(Math.trunc(((x - 1) * ys) / (xs - 1)))) return false;
      if (x !== xs) {
        if (side(s, 1) & flag) return false;
        s = next(s, 1);
      }
    }
  }
  return s === sector2;
}

interface Sight {
  distance: number;
  turnTo: number;
  sector: number;
}

function seesParty(world: MobWorld, sector: number, dir: number, p: Mob): Sight | null {
  const spells = p.vlastnosti[VLS_KOUZLA] ?? 0;
  if (spells & SPL_BLIND || spells & SPL_FEAR) return null;
  if (p.fleeNum === 100) return null;
  let best: Sight | null = null;
  let dis = 255;
  for (const ps of players(world)) {
    if (ps.sektor < 0) continue;
    const here = coord(world, sector);
    const there = coord(world, ps.sektor);
    const xs = here.x - there.x;
    const ys = here.y - there.y;
    let d = Math.max(Math.abs(xs), Math.abs(ys));
    let ok = false;
    if (d <= p.dohled && (!((ps.vlastnosti[VLS_KOUZLA] ?? 0) & SPL_INVIS_FLAG) || p.vlajky & MOB_SENSE) && ps.lives) {
      if (dir === 0) ok = ys >= 0;
      else if (dir === 1) ok = xs <= 0;
      else if (dir === 2) ok = ys <= 0;
      else ok = xs >= 0;
    }
    let nd = 0;
    if (ok) {
      const shoots = p.stayStrategy & MOB_ROGUE;
      const blockFlag = shoots && Math.min(Math.abs(xs), Math.abs(ys)) === 0 ? SD_THING_IMPS : SD_MONST_IMPS | SD_PLAY_IMPS;
      if (canSee(world, sector, ps.sektor, blockFlag)) {
        let alt = 0;
        if (ys >= Math.abs(xs)) {
          nd = 0;
          alt = xs > 0 ? 3 : 1;
        } else if (xs >= Math.abs(ys)) {
          nd = 3;
          alt = ys > 0 ? 0 : 2;
        } else if (ys <= -Math.abs(xs)) {
          nd = 2;
          alt = xs > 0 ? 1 : 3;
        } else {
          nd = 1;
          alt = ys > 0 ? 2 : 0;
        }
        const big = p.stayStrategy & MOB_BIG;
        const passable = p.vlajky & MOB_PASSABLE;
        if (checkNext(world, p.sector, nd, big, passable) === 1) {
          nd = alt;
          if (checkNext(world, p.sector, nd, big, passable) === 1) {
            nd = (alt + 2) & 3;
            if (checkNext(world, p.sector, nd, big, passable) === 1) nd = (alt + 3) & 3;
          }
        }
      } else d = 255;
    } else d = 255;
    if (d !== 255) {
      d *= 2;
      if (xs !== 0 && ys !== 0) d += 3;
      if (d < dis || (d === dis && world.rnd(10) < 3)) {
        dis = d;
        best = { distance: 0, turnTo: nd, sector: ps.sektor };
      }
    }
  }
  if (!best) return null;
  best.distance = Math.trunc(dis / 2);
  return best;
}

function shouldStartBattle(world: MobWorld, p: Mob, d: number, sector: number): boolean {
  if ((p.vlastnosti[VLS_KOUZLA] ?? 0) & (SPL_STONED | SPL_FEAR)) return false;
  if (d > p.dosah) return false;
  const surprised = !players(world).some((h) => h.sektor === sector && h.direction === ((p.dir + 2) & 3)) && !world.battle;
  if (d === 1) {
    const ss = world.map.sectors[p.sector]?.stepNext[p.dir] ?? 0;
    if (!playerOn(world, ss)) return false;
  }
  if (world.battle && p.vlajky & MOB_CASTING && world.spellTrack?.(p.casting)) {
    world.surprise = surprised;
    return true;
  }
  if (d !== 1 && surprised) return false;
  world.surprise = surprised;
  return true;
}

function uhniMobe(world: MobWorld, on: boolean, num: number, kolik: number): number {
  const p = world.mobs[num]!;
  if (miriMiddle(world, p)) kolik = 0;
  if (on) {
    if (p.headx !== 255 && p.headx !== 0 && p.headx !== 128) return 128 - p.headx;
    if (p.heady !== 255 && p.heady !== 0 && p.heady !== 128) return 128 - p.heady;
  }
  if (p.headx !== 255 && p.headx !== 0) p.headx = u8(128 + kolik);
  if (p.heady !== 255 && p.heady !== 0) p.heady = u8(128 + kolik);
  return -kolik;
}

export function stopMob(world: MobWorld, p: Mob): void {
  p.mode = MBA_NONE;
  const num1 = world.mobMap[p.sector] ?? 0;
  let q: Mob | null = num1 ? world.mobs[num1 - MOB_START]! : p;
  if (p === q) q = p.next ? world.mobs[p.next - MOB_START]! : null;
  if (p.stayStrategy & MOB_BIG) {
    p.headx = 128;
    p.heady = 128;
    return;
  }
  if (q && p.dir !== q.dir) {
    p.headx = MOB_BATT_X[p.dir & 3]!;
    p.heady = MOB_BATT_Y[p.dir & 3]!;
    q.headx = MOB_BATT_X[q.dir & 3]!;
    q.heady = MOB_BATT_Y[q.dir & 3]!;
    return;
  }
  if (q && p.dir === q.dir) {
    if (miriMiddle(world, q)) {
      p.dir = (p.dir + 1) & 3;
      stopMob(world, q);
    }
  } else {
    if (p.dir & 1) {
      p.headx = MOB_BATT_X[p.dir & 3]!;
      if (p.heady === 255 || p.heady === 0) p.heady = 128;
    } else {
      p.heady = MOB_BATT_Y[p.dir & 3]!;
      if (p.headx === 255 || p.headx === 0) p.headx = 128;
    }
    return;
  }
  if (!q) return;
  if (p.dir === 0 || p.dir === 2) {
    if (q.headx === 128) q.headx = p.headx < 128 ? 128 + MOB_DIST : 128 - MOB_DIST;
    p.headx = u8(-q.headx);
    p.heady = MOB_BATT_Y[p.dir & 3]!;
  } else {
    if (q.heady === 128) q.heady = p.heady < 128 ? 128 + MOB_DIST : 128 - MOB_DIST;
    p.heady = u8(-q.heady);
    p.headx = MOB_BATT_X[p.dir & 3]!;
  }
}

export function testBattle(world: MobWorld, p: Mob): boolean {
  if (!(p.stayStrategy & MOB_WATCH)) return false;
  const sight = seesParty(world, p.sector, p.dir, p);
  if (!sight) return false;
  let started = false;
  p.stayStrategy |= MOB_WALK;
  const x = sight.turnTo;
  if (checkNext(world, p.sector, x, p.stayStrategy & MOB_BIG, p.vlajky & MOB_PASSABLE) !== 1) {
    const pt = p.headx === p.locx && p.heady === p.locy;
    if (p.dir !== x || pt) {
      p.dir = x;
      if (!(p.stayStrategy & MOB_BIG) || pt) {
        p.headx = MOB_GO_X[x & 3]!;
        p.heady = MOB_GO_Y[x & 3]!;
      } else {
        p.headx = 128;
        p.heady = 128;
      }
    }
    if (shouldStartBattle(world, p, sight.distance, sight.sector)) {
      stopMob(world, p);
      p.vlajky |= MOB_IN_BATTLE;
      if (!world.battle) {
        world.battle = true;
        world.attSector = sight.sector;
      }
    }
    started = true;
  }
  if (started) mobSoundEvent(world, p, 0);
  return started;
}

function returnHome(world: MobWorld, p: Mob): number | null {
  const big = p.stayStrategy & MOB_BIG;
  const i = p.dir;
  if (!checkNext(world, p.sector, (i + 1) & 3, big, 0) || !checkNext(world, p.sector, (i + 3) & 3, big, 0)) return null;
  if (p.sector === p.homePos) return null;
  const path = findPath(mobMapView(world), p.sector, p.homePos, SD_MONST_IMPS, big ? 1 : 2);
  if (!path || path.length === 0) return null;
  const sectorData = world.map.sectors[p.sector];
  let dir = 0;
  while (dir < 4 && sectorData?.stepNext[dir] !== path[0]) dir++;
  if (dir === 4) return null;
  if (checkNext(world, p.sector, dir, big, 0)) return null;
  return dir;
}

function followPath(world: MobWorld, old: number, p: Mob, index: number): number {
  if (p.mode === MBA_FLEE && !p.actions--) {
    p.mode = 0;
    p.vlajky &= ~MOB_IN_BATTLE;
    return old;
  }
  const path = world.paths[index];
  if (!path) return old;
  const target = path[world.pathPtr[index]!];
  if (target === undefined) {
    world.paths[index] = null;
    p.mode = 0;
    p.vlajky &= ~MOB_IN_BATTLE;
    return old;
  }
  const sectorData = world.map.sectors[p.sector];
  let i = 0;
  while (i < 4 && sectorData?.stepNext[i] !== target) i++;
  if (i === 4) return old;
  world.pathPtr[index]!++;
  return i;
}

export function mobSoundEvent(world: MobWorld, m: Mob, event: number): void {
  const z = m.sounds[event] ?? 0;
  if (!z || !(m.vlajky & MOB_LIVE) || (m.vlastnosti[VLS_KOUZLA] ?? 0) & SPL_STONED) return;
  const name = world.soundTable?.[z - 1];
  if (!name) return;
  if (event === 0 && world.trackSound) world.trackSound(world.mobs.indexOf(m) + 256, name, m.sector, (m.vlajky & MOB_SAMPLE_LOOP) !== 0);
  else world.sound?.(name, m.sector);
}

export function decideDirection(world: MobWorld, p: Mob): void {
  decideDirectionCore(world, p);
  if (p.headx !== p.locx || p.heady !== p.locy) mobSoundEvent(world, p, 0);
}

function decideDirectionCore(world: MobWorld, p: Mob): void {
  const index = world.mobs.indexOf(p);
  const alone = p.stayStrategy & MOB_BIG;
  const passable = p.vlajky & MOB_PASSABLE;
  const sect = p.sector;
  let dir = p.dir;
  let vdir = -1;
  let c = world.paths[index] ? followPath(world, -1, p, index) : -1;
  if (c !== -1) {
    if (!checkNext(world, sect, c, alone, passable)) {
      p.headx = MOB_GO_X[c & 3]!;
      p.heady = MOB_GO_Y[c & 3]!;
      p.dir = c;
      return;
    }
    if (world.pathPtr[index]! > 1) world.pathPtr[index]! -= 2;
  }
  if (p.vlajky & MOB_IN_BATTLE) {
    stopMob(world, p);
    return;
  }
  if (world.mobEvent?.(p, SMPR_WALK)) return;
  const oldwalk = p.walkData;
  if (testBattle(world, p)) return;
  p.vlajky &= ~MOB_IN_BATTLE;
  c = (world.map.sectors[sect]?.sectorType ?? 0) - S_SMER;
  if (c >= 0 && c < 4 && !checkNext(world, sect, c, alone, passable)) {
    dir = p.headx === p.locx && p.heady === p.locy ? c + 4 : c;
  } else {
    let v = mobExitCount(mobMapView(world), sect, dir);
    if (v === p.walkData && !checkNext(world, sect, dir, alone, passable)) {
      dir = p.headx === p.locx && p.heady === p.locy ? p.dir + 4 : p.dir;
    } else {
      let r: number | null = 1;
      if (v === 0) v = 1;
      p.walkData = u8(v);
      if (v === 1 && p.stayStrategy & MOB_GUARD) {
        const home = returnHome(world, p);
        if (home !== null) {
          dir = home;
          r = 0;
        }
      }
      if (r) {
        r = v < 2 ? 1 : world.rnd(v) + 1;
        vdir = dir = mobPickExit(mobMapView(world), r, sect, dir, alone, passable);
      }
    }
  }
  if (dir === -1) {
    p.dir = (p.dir + 2) & 3;
    stopMob(world, p);
    p.walkData = u8(world.rnd(32) + 223);
    if (vdir !== -1) p.dir = vdir;
  } else if (p.dir !== dir || miriMiddle(world, p)) {
    if (p.stayStrategy & MOB_BIG && (p.locx !== p.headx || p.locy !== p.heady)) {
      stopMob(world, p);
      p.walkData = oldwalk;
    } else if (((p.dir - dir) & 3) === 2 && (p.headx !== p.locx || p.heady !== p.locy)) {
      stopMob(world, p);
      p.walkData = 0;
    } else {
      dir &= 3;
      p.headx = MOB_GO_X[dir]!;
      p.heady = MOB_GO_Y[dir]!;
      p.dir = dir;
    }
  }
}

function turnMob(world: MobWorld, p: Mob): void {
  p.walkData = 255;
  decideDirection(world, p);
}

function mobCheckTeleport(world: MobWorld, sect: number, num: number): number {
  if (!isTeleportSector(world, sect)) return sect;
  world.sound?.('TELEPOUT.WAV', sect);
  world.spectxtr?.(sect);
  sect = world.map.sectors[sect]?.sectorTag ?? 0;
  world.sound?.('TELEPOUT.WAV', sect);
  world.spectxtr?.(sect);
  if (playerOn(world, sect)) {
    const combat = world.combat;
    if (combat) {
      for (const h of combat.fighters) if (h.sektor === sect) playerHit(h, h.lives, world.battle, combat.items);
    } else world.killPlayersAt?.(sect);
  }
  const m = world.mobs[num]!;
  m.locx = 128;
  m.locy = 128;
  return sect;
}

function stepNext(world: MobWorld, num: number, sect: number, dir: number, axis: 'locx' | 'locy'): void {
  const p = world.mobs[num]!;
  p[axis] = u8(p[axis] + 128);
  const numm = num + MOB_START;
  let d = 0;
  if (~p.vlajky & MOB_MOBILE) {
    const c = world.mobMap[sect] ?? 0;
    if (c !== numm) {
      if (c) world.mobs[c - MOB_START]!.next = 0;
    } else world.mobMap[sect] = p.next;
    p.next = 0;
    world.recheckButton?.(sect);
  }
  sect = world.map.sectors[sect]?.stepNext[dir] ?? 0;
  if (~p.vlajky & MOB_MOBILE) {
    sect = mobCheckTeleport(world, sect, num);
    const c = world.mobMap[sect] ?? 0;
    if (c) {
      p.next = c;
      d = uhniMobe(world, true, num, 0);
      d = d ? uhniMobe(world, true, c - MOB_START, d) : uhniMobe(world, true, c - MOB_START, -MOB_DIST);
    }
    world.mobMap[sect] = numm;
    world.recheckButton?.(sect);
  }
  p.sector = sect;
  p.dir = dir;
  decideDirection(world, p);
  if (p.next) uhniMobe(world, false, num, d);
  if (p.stayStrategy & MOB_PICKING) {
    let c = 0;
    for (; c < 4; c++) if (world.map.placedItems.get((p.sector << 2) + c)?.length) break;
    if (c === 4 && pickItemCorpse(world, p, false)) c = 0;
    if (c !== 4) {
      stopMob(world, p);
      p.stayStrategy |= MOB_PICK;
    }
  }
}

function pickItemCorpse(world: MobWorld, m: Mob, take: boolean): boolean {
  if (!world.corpseItem) return false;
  if (!take) return world.corpseItem(m.sector, false) !== 0;
  let i = 0;
  for (; i < MOBS_INV; i++) if (!m.inv[i]) break;
  if (i === MOBS_INV) return false;
  const it = world.corpseItem(m.sector, true);
  if (!it) return false;
  m.inv[i] = it;
  return true;
}

function seberPredmet(world: MobWorld, m: Mob): boolean {
  const drops = world.drops;
  if (!drops) return true;
  let c = 0;
  for (let j = 0; j < MOBS_INV; j++) c += m.inv[j] === 0 ? 1 : 0;
  let i = 0;
  let p: number[] | undefined;
  let z = 0;
  do {
    for (; i < 4 && !p; i += p ? 0 : 1) p = drops.pop(m.sector, i);
    if (i === 4) return true;
    z = p!.length;
    if (z > c) {
      drops.push(m.sector, i, p!);
      p = undefined;
    }
    i++;
  } while (z > c);
  if (z <= c && p) {
    let q = 0;
    for (let j = 0; j < MOBS_INV && q < p.length; j++) if (m.inv[j] === 0) m.inv[j] = Math.abs(p[q++]!);
  }
  return false;
}

function mobCheck(world: MobWorld, num: number, p: Mob): void {
  const sect = p.sector;
  const q = p.stayStrategy & MOB_BIG;
  const z = p.vlajky & MOB_PASSABLE;
  if (p.locy < 64) {
    if (checkNext(world, sect, 0, q, z)) turnMob(world, p);
    else stepNext(world, num, sect, 0, 'locy');
  } else if (p.locx > 191) {
    if (checkNext(world, sect, 1, q, z)) turnMob(world, p);
    else stepNext(world, num, sect, 1, 'locx');
  } else if (p.locy > 191) {
    if (checkNext(world, sect, 2, q, z)) turnMob(world, p);
    else stepNext(world, num, sect, 2, 'locy');
  } else if (p.locx < 64) {
    if (checkNext(world, sect, 3, q, z)) turnMob(world, p);
    else stepNext(world, num, sect, 3, 'locx');
  }
  if (world.battle && p.mode !== MBA_FLEE) {
    mobSoundEvent(world, p, 0);
    stopMob(world, p);
  }
}

export function sleepEnemy(world: MobWorld, regen: boolean): void {
  world.mobs.forEach((m, i) => {
    if (!(m.vlajky & MOB_LIVE) || m.lives <= 0) return;
    if (regen) {
      m.lives += m.vlastnosti[VLS.HPREG]!;
      if (m.lives > m.vlastnosti[VLS.MAXHIT]!) m.lives = m.vlastnosti[VLS.MAXHIT]!;
    }
    if (m.stayStrategy & MOB_WALK) {
      m.locx = m.headx;
      m.locy = m.heady;
      mobCheck(world, i, m);
      if (m.locx < 64 || m.locx > 192) m.locx = 128;
      if (m.locy < 64 || m.locy > 192) m.locy = 128;
      if (m.locx === m.headx && m.locy === m.heady) decideDirection(world, m);
    }
  });
}

export function mobLive(world: MobWorld, num: number): void {
  const p = world.mobs[num]!;
  if ((p.vlastnosti[VLS_KOUZLA] ?? 0) & SPL_STONED && p.lives > 0) {
    p.vlajky &= ~MOB_IN_BATTLE;
    return;
  }
  if (p.headx === p.locx && p.heady === p.locy && !p.animPhase) {
    p.animCounter = -1;
    world.stopTrack?.(num + 256);
    if (world.battle) {
      if (p.mode !== MBA_NONE && p.mode !== MBA_FLEE) {
        world.motion = true;
        p.animPhase = MOB_ATTACK;
        p.animCounter = 0;
        mobSoundEvent(world, p, 1);
        mobLive(world, num);
        return;
      }
      if (p.mode === MBA_NONE) return;
      decideDirection(world, p);
      return;
    }
    if (p.stayStrategy & MOB_PICK) {
      if (!seberPredmet(world, p)) return;
      if (pickItemCorpse(world, p, true)) return;
      p.stayStrategy &= ~MOB_PICK;
    }
    if (p.stayStrategy & MOB_WALK) {
      if (p.walkData >= 224) {
        p.walkData = u8(p.walkData + 1);
        if (p.walkData < 255) {
          p.animCounter = -1;
          return;
        }
      }
      p.animCounter = 0;
      decideDirection(world, p);
    } else if (world.mobMap[p.sector] === num + MOB_START && !p.next) {
      p.headx = 128;
      p.heady = 128;
    }
    return;
  }
  if (p.animPhase < MOB_ATTACK) {
    let spd = p.speed;
    if (p.mode === MBA_FLEE) {
      const a = coord(world, p.sector);
      const b = coord(world, world.party.sector);
      spd = Math.abs(a.x - b.x) > 3 || Math.abs(a.y - b.y) > 3 ? 100 : 2 * p.speed;
    }
    let xs = p.headx - p.locx;
    let ys = p.heady - p.locy;
    if (ys !== 0 && xs !== 0) {
      if (p.dir === 1 || p.dir === 3) xs = 0;
      else ys = 0;
    }
    xs = Math.max(-spd, Math.min(spd, xs));
    ys = Math.max(-spd, Math.min(spd, ys));
    p.locx += xs;
    p.locy += ys;
    if (xs !== 0 || ys !== 0) world.motion = true;
    if (p.locx > 192 || p.locx < 64 || p.locy > 192 || p.locy < 64) mobCheck(world, num, p);
  }
  p.animCounter++;
  if (p.animPhase === MOB_ATTACK) {
    world.motion = true;
    if (p.animCounter === p.hitPos) mobsHit(world, p);
    if (p.animCounter >= p.animCounts[4]!) {
      p.animPhase = p.lives < 1 ? MOB_TO_HIT : 0;
      p.animCounter = -1;
      p.mode = MBA_NONE;
    }
  } else if (p.animPhase === MOB_TO_HIT && p.animCounter >= p.animCounts[5]!) {
    world.motion = true;
    p.animPhase = 0;
    p.animCounter = -1;
    mobCheckDeath(world, num, p);
  } else if (p.animPhase === MOB_DEATH) {
    world.motion = true;
    if (p.animCounter === 2) mobCheckDeath(world, num, p);
    else if (p.animCounter > 12) {
      p.animPhase = 0;
      p.animCounter = -1;
    }
  }
}

const MBA_ATTACK = 3;
const MBA_SPELL = 1;
const MOB_CASTING = 0x20;
const SD_PLAY_IMPS_FLAG = 0x2;
const SPL_INVIS_FLAG = 0x1;
const VLS_MAXHIT = 4;
const VLS_SMAGIE = 1;
const VLS_POHYB = 2;
const VLS_UTOK_L = 9;
const VLS_UTOK_H = 10;
const VLS_DAMAGE = 22;
const PO_RUKA_L = 7;
const PO_RUKA_R = 8;

function aliveFighters(world: MobWorld, sector: number): Fighter[] {
  return (world.combat?.fighters ?? []).filter((f) => f.lives > 0 && f.sektor >= 0 && f.sektor === sector);
}

export function mobsOn(world: MobWorld, sector: number): number {
  return mobsOnSector(world, sector);
}

export function chooseTarget(world: MobWorld, sect: number, dir: number): { mob: number; chaos: number } | null {
  if ((world.map.sides[sect * 4 + dir]?.flags ?? 0) & SD_PLAY_IMPS_FLAG) return null;
  const next = world.map.sectors[sect]?.stepNext[dir] ?? 0;
  if (!next || !world.mobMap[next]) return null;
  const m = world.mobMap[next] - MOB_START;
  const second = world.mobs[m]!.next;
  const chaos = (second !== 0 ? 1 : 0) + 1;
  if (!second) return { mob: m, chaos };
  const ch = second - MOB_START;
  const m1 = world.mobs[m]!;
  const m2 = world.mobs[ch]!;
  if (dir === 2) {
    if (m1.locy < m2.locy) return { mob: m, chaos };
    if (m1.locy > m2.locy) return { mob: ch, chaos };
  } else if (dir === 1) {
    if (m1.locx < m2.locx) return { mob: m, chaos };
    if (m1.locx > m2.locx) return { mob: ch, chaos };
  } else if (dir === 0) {
    if (m1.locy > m2.locy) return { mob: m, chaos };
    if (m1.locy < m2.locy) return { mob: ch, chaos };
  } else {
    if (m1.locx > m2.locx) return { mob: m, chaos };
    if (m1.locx < m2.locx) return { mob: ch, chaos };
  }
  return world.rnd(2) ? { mob: ch, chaos } : { mob: m, chaos };
}

export function sendExperience(world: MobWorld, p: Mob, dostal: number): void {
  const combat = world.combat;
  if (!combat || combat.selectPlayer < 0) return;
  const attacker = combat.fighters[combat.selectPlayer];
  if (!attacker) return;
  if (attacker.stareVls[VLS_KOUZLA]! & SPL_DEMON) return;
  if (p.lives <= 0) {
    for (const f of combat.fighters) {
      if (f.lives) {
        f.exp += p.bonus;
        checkNewLevel(f, combat.items, world.rnd);
      }
    }
    if (world.hlubinaLevel === 1) {
      attacker.lives = 0;
      playerCheckDeath(attacker, world.battle, false, combat.items);
    }
  }
  if (dostal > 0) attacker.exp += Math.trunc((p.experience * dostal) / (p.vlastnosti[VLS_MAXHIT] || 1));
  checkNewLevel(attacker, combat.items, world.rnd);
}

export function mobHit(world: MobWorld, mm: Mob, dostal: number): void {
  if (mm.vlajky & MOB_PASSABLE) return;
  if (dostal > mm.vlastnosti[VLS_MAXHIT]!) dostal = mm.vlastnosti[VLS_MAXHIT]!;
  mm.headx = mm.locx;
  mm.heady = mm.locy;
  mm.lives -= dostal;
  mm.dostal += dostal;
  if (dostal > 0) mm.vlajky |= MOB_IN_BATTLE;
  mm.dialogFlags |= 0x2;
  if (mm.lives > mm.vlastnosti[VLS_MAXHIT]!) mm.lives = mm.vlastnosti[VLS_MAXHIT]!;
  if (dostal <= 0) return;
  sendExperience(world, mm, dostal);
  world.combat?.log.push({ kind: 'mobHit', mob: world.mobs.indexOf(mm), amount: dostal });
  const ch = dostal < mm.lives ? Math.trunc((dostal * 3) / mm.lives) : 2;
  if (mm.lives < 1) {
    const xpos = [-(mm.locx - 128), -(mm.locy - 128), mm.locx - 128, mm.locy - 128][world.party.direction & 3]!;
    addSpecTexture(world, mm.sector, H_KILL_COUNT, 1, Math.trunc((xpos * 23) / 10));
  }
  const blood = world.blood;
  world.blood = { block: ch + 1, amount: blood && blood.phase < 3 ? blood.amount + dostal : dostal, phase: 0 };
  mm.animPhase = mm.lives < 1 ? MOB_DEATH : MOB_TO_HIT;
  mm.animCounter = 0;
  mm.mode = MBA_NONE;
  mobSoundEvent(world, mm, 2);
  world.battle = true;
  const combat = world.combat;
  if (combat && combat.vybranaZbran > -1) {
    const druh = combat.vybranaZbran !== 0 ? (combat.items[combat.vybranaZbran - 1]?.typZbrane ?? TPW_OST) : TPW_OST;
    const attacker = combat.fighters[combat.selectPlayer];
    if (attacker && !(attacker.stareVls[VLS_KOUZLA]! & SPL_DEMON)) sendWeaponSkill(attacker, druh);
    combat.vybranaZbran = -1;
  }
}

function dropPlace(world: MobWorld, p: Mob): number {
  const x = p.locx > 128 ? 1 : p.locx < 128 ? -1 : world.rnd(2) * 2 - 1;
  const y = p.locy > 128 ? 1 : p.locy < 128 ? -1 : world.rnd(2) * 2 - 1;
  let pl = x > 0 ? 1 : 0;
  if (y > 0) pl = 3 - pl;
  return pl;
}

function dropInventory(world: MobWorld, p: Mob): void {
  const drops = world.drops;
  if (!drops) {
    p.inv.forEach((item, i) => {
      if (!item) return;
      pushFloorItemGroup(world.map, p.sector, dropPlace(world, p), [item]);
      p.inv[i] = 0;
    });
    return;
  }
  for (let i = -1; i < MOBS_INV; i++) {
    if (i < 0 ? !((p.vlastnosti[VLS_KOUZLA] ?? 0) || p.money) : !p.inv[i]) continue;
    const pl = dropPlace(world, p);
    let c: number;
    if (i < 0) {
      const z = p.money + Math.trunc(((world.rnd(40) - 20) * p.money) / 100);
      c = drops.money(z);
    } else {
      c = p.inv[i]!;
      p.inv[i] = 0;
    }
    drops.push(p.sector, pl, c ? [c] : []);
  }
  const last = drops.destroyed();
  if (last) drops.push(p.sector, dropPlace(world, p), [last]);
}

function dropRandomMobItem(world: MobWorld, p: Mob): void {
  const drops = world.drops;
  if (!drops) return;
  if (world.rnd(100) >= 10) return;
  const c = drops.randomScaled(p);
  if (!c) return;
  drops.push(p.sector, dropPlace(world, p), [c]);
}

export function mobCheckDeath(world: MobWorld, num: number, p: Mob): void {
  if (p.lives > 0) return;
  const sect = p.sector;
  p.vlajky &= ~MOB_IN_BATTLE & ~MOB_LIVE;
  world.paths[num] = null;
  dropInventory(world, p);
  dropRandomMobItem(world, p);
  if (world.mobMap[sect] === num + MOB_START) world.mobMap[sect] = p.next;
  else if (world.mobMap[sect]) world.mobs[world.mobMap[sect] - MOB_START]!.next = 0;
  world.combat?.log.push({ kind: 'mobDied', mob: num });
  world.pozdrz?.();
}

function knockMobBack(world: MobWorld, mm: Mob, dir: number): void {
  if (world.mobEvent?.(mm, SMPR_KNOCK)) return;
  const mms = mm.sector;
  const mnum = world.mobs.indexOf(mm) + MOB_START;
  if (checkNext(world, mms, dir, mm.stayStrategy, mm.vlajky)) return;
  const sek = world.map.sectors[mms]?.stepNext[dir] ?? 0;
  const i = world.mobMap[sek] ?? 0;
  if (world.mobMap[mms] !== mnum) {
    if (world.mobMap[mms]) world.mobs[world.mobMap[mms] - MOB_START]!.next = 0;
  } else world.mobMap[mms] = mm.next;
  if (i) {
    mm.next = i;
    uhniMobe(world, true, i - 1, 0);
  } else mm.next = 0;
  world.mobMap[sek] = mnum;
  mm.sector = sek;
}

export function attackSector(world: MobWorld, f: Fighter, mm: Mob, chaos: number, bonus: number, ruka: number, direction: number, hit: (att: readonly number[], def: readonly number[], chaos: number, bonus: number, finesse: boolean) => number): number {
  const combat = world.combat!;
  let vls = f.vlastnosti;
  if (ruka === PO_RUKA_L || ruka === PO_RUKA_R) {
    vls = [...f.vlastnosti];
    const other = f.character.wearing[ruka === PO_RUKA_L ? PO_RUKA_R : PO_RUKA_L] ?? 0;
    const it = other ? combat.items[other - 1] : undefined;
    if (it && it.druh === 1) for (const k of [VLS_UTOK_H, VLS_UTOK_L, VLS_DAMAGE]) vls[k] = vls[k]! - (it.zmeny[k] ?? 0);
  }
  let dostal = hit(vls, mm.vlastnosti, chaos, bonus, ruka !== 9);
  mobHit(world, mm, dostal);
  if (dostal && f.vlastnosti[VLS_KOUZLA]! & SPL_KNOCK) knockMobBack(world, mm, direction);
  if (mm.vlastnosti[VLS_KOUZLA]! & SPL_OKO) {
    f.lives -= dostal;
    playerHit(f, 0, world.battle, combat.items);
  }
  world.sound?.(dostal ? `SWD_HIT${world.rnd(2)}.WAV` : `SWD_MIS${world.rnd(2)}.WAV`, world.party.sector);
  if (dostal) {
    mm.dir = (direction + 2) & 3;
    if (f.vlastnosti[VLS_KOUZLA]! & SPL_DRAIN) {
      const roll = world.rnd(16) + 16;
      f.lives += Math.trunc((dostal * 8) / roll);
      if (f.lives > f.vlastnosti[VLS_MAXHIT]!) f.lives = f.vlastnosti[VLS_MAXHIT]!;
    }
  } else dostal = 0;
  mm.vlajky |= MOB_IN_BATTLE;
  world.motion = true;
  return dostal;
}

export function mobBattleAction(world: MobWorld, m: Mob): boolean {
  if (~m.vlajky & MOB_LIVE) return true;
  const maxhit = m.vlastnosti[VLS_MAXHIT]!;
  let dper = Math.trunc((m.dostal * 100) / (m.lives + m.dostal || 1));
  const corlives = maxhit - Math.trunc((m.fleeNum * (maxhit - m.lives)) / 100);
  let perlives = Math.trunc(((100 - m.fleeNum) * corlives * mobsOnSector(world, m.sector)) / (maxhit || 1));
  perlives += world.rnd(m.fleeNum);
  dper += world.rnd(m.fleeNum);
  if (dper > perlives || (m.vlastnosti[VLS_KOUZLA] ?? 0) & SPL_FEAR) {
    if (fleeMonster(world, m)) return true;
    m.dostal = 0;
  }
  if (world.mobEvent?.(m, SMPR_ATTACK)) {
    if (m.locx !== m.headx || m.locy !== m.heady) mobSoundEvent(world, m, 0);
    return false;
  }
  let sect = world.map.sectors[m.sector]?.stepNext[m.dir] ?? 0;
  let flg = world.map.sides[m.sector * 4 + m.dir]?.flags ?? 0;
  if (!(flg & SD_PLAY_IMPS_FLAG) && aliveFighters(world, sect).length > 0) {
    if ((m.vlajky & MOB_CASTING && world.spellTrack?.(m.casting)) || m.stayStrategy & MOB_ROGUE) {
      stopAllMobsOnSector(world, m.sector);
      smerujMoba(m, 0);
    } else stopMob(world, m);
    m.csektor = sect;
    m.mode = m.vlajky & MOB_CASTING && world.rnd(100) <= m.vlastnosti[VLS_SMAGIE]! ? MBA_SPELL : MBA_ATTACK;
    return false;
  }
  for (let i = 0; i < 4; i++) {
    sect = world.map.sectors[m.sector]?.stepNext[i] ?? 0;
    flg = world.map.sides[m.sector * 4 + i]?.flags ?? 0;
    if (!(flg & SD_MONST_IMPS) && aliveFighters(world, sect).some((f) => !(f.vlastnosti[VLS_KOUZLA]! & SPL_INVIS_FLAG))) {
      m.dir = i;
      stopMob(world, m);
      return true;
    }
  }
  const sight = seesParty(world, m.sector, m.dir, m);
  if (sight) {
    const here = coord(world, m.sector);
    const there = coord(world, sight.sector);
    if (((m.vlajky & MOB_CASTING && world.spellTrack?.(m.casting)) || m.stayStrategy & MOB_ROGUE) && (here.x === there.x || here.y === there.y) && trackMob(world, m.sector, m.dir)) {
      m.dir = sight.turnTo;
      stopAllMobsOnSector(world, m.sector);
      m.mode = ~m.stayStrategy & MOB_ROGUE ? MBA_SPELL : MBA_ATTACK;
      smerujMoba(m, 0);
      return false;
    }
    const path = findPath(mobMapView(world), m.sector, sight.sector, SD_MONST_IMPS, m.stayStrategy & MOB_BIG ? 1 : 2);
    if (path && path.length) {
      let j = 0;
      while (j < 4 && world.map.sectors[m.sector]?.stepNext[j] !== path[0]) j++;
      m.dir = j & 3;
      if (m.dir & 1) m.headx = MOB_GO_X[m.dir]!;
      else m.heady = MOB_GO_Y[m.dir]!;
    }
    return true;
  }
  decideDirection(world, m);
  if (m.dir & 1) m.headx = MOB_GO_X[m.dir & 3]!;
  else m.heady = MOB_GO_Y[m.dir & 3]!;
  m.vlajky &= ~MOB_IN_BATTLE;
  return true;
}

function adjustByStamina(f: Fighter): number | null {
  if (f.kondice < Math.trunc(f.vlastnosti[VLS_POHYB]! / 2) || f.vlastnosti[VLS_POHYB]! < 4) return 999;
  f.kondice--;
  return null;
}

export function mobsHit(world: MobWorld, p: Mob, hit?: (att: readonly number[], def: readonly number[], chaos: number) => number): void {
  const combat = world.combat;
  if (p.mode === MBA_SPELL) {
    world.mobCast?.(p);
    p.dostal = 0;
    return;
  }
  if (!combat) {
    p.dostal = 0;
    return;
  }
  if (p.stayStrategy & MOB_ROGUE) {
    world.shoot?.(p);
    p.dostal = 0;
    return;
  }
  const targets = aliveFighters(world, p.csektor);
  let pocet = targets.length;
  if (!pocet) return;
  let obet = 1 + world.rnd(pocet);
  let i = 0;
  for (; obet > 0; ) {
    i++;
    if (i >= combat.fighters.length) i = 0;
    const f = combat.fighters[i]!;
    if (targets.includes(f)) obet--;
  }
  const h = combat.fighters[i]!;
  if (h.utek) {
    pocet = 10;
    h.utek--;
  }
  const vls = [...h.vlastnosti];
  const spec = vls[VLS_KOUZLA]!;
  if ((world.extras ?? 0) & EX_SHIELD_BLOCKING) podporaStitu(h, vls, combat.items);
  else pocet = adjustByStamina(h) ?? pocet;
  const dostal = (hit ?? world.hitFormula ?? (() => 0))(p.vlastnosti, vls, pocet);
  h.dostal = dostal;
  if (dostal) p.dostal = 0;
  if (spec & SPL_OKO) {
    combat.vybranaZbran = -1;
    mobHit(world, p, dostal);
    mobCheckDeath(world, world.mobs.indexOf(p), p);
  }
  if (dostal && (p.vlastnosti[VLS_KOUZLA] ?? 0) & SPL_KNOCK) world.knockPlayer?.(h, p.dir);
  if ((p.vlastnosti[VLS_KOUZLA] ?? 0) & SPL_DRAIN) {
    p.lives += dostal;
    if (p.lives > p.vlastnosti[VLS_MAXHIT]!) p.lives = p.vlastnosti[VLS_MAXHIT]!;
  }
  const dead = playerHit(h, dostal, world.battle, combat.items, true);
  if (dostal > 0 && playerEvents.audible) world.sound?.(`JAUU${world.rnd(2) + 1}${h.character.female ? 'F' : 'M'}.WAV`, world.party.sector, h.sektor);
  if (h.lives > h.vlastnosti[VLS_MAXHIT]!) h.lives = h.vlastnosti[VLS_MAXHIT]!;
  if (spec & SPL_TVAR && spec & SPL_OKO) h.lives = 0;
  world.clearZasahy?.(i, h.dostal, 100);
  combat.log.push({ kind: 'partyHit', member: i, amount: dostal });
  if (dead) combat.log.push({ kind: 'memberDied', member: i });
  if (dead && (world.hlubinaLevel ?? 0) > 0) {
    combat.selectPlayer = i;
    combat.vybranaZbran = -1;
    mobHit(world, p, p.lives);
  }
}

export function refreshMobMap(world: MobWorld): void {
  world.mobMap.fill(0);
  world.mobs.forEach((m, i) => {
    if (m.vlajky & MOB_LIVE && ~m.vlajky & MOB_MOBILE) {
      m.next = world.mobMap[m.sector] ?? 0;
      world.mobMap[m.sector] = i + MOB_START;
    }
  });
}

export function calcMobs(world: MobWorld): void {
  world.mobs.forEach((mob, i) => {
    if (mob.vlajky & MOB_LIVE) mobLive(world, i);
  });
}

export function checkAllMobs(world: MobWorld): void {
  let b = false;
  for (const p of world.mobs) {
    if (!(p.vlajky & MOB_LIVE)) continue;
    testBattle(world, p);
    if (p.vlajky & MOB_IN_BATTLE) b = true;
  }
  world.battle = b;
}

export function mobBlocks(world: MobWorld, sector: number): boolean {
  for (let m = world.mobMap[sector] ?? 0; m; m = world.mobs[m - MOB_START]!.next) {
    if (!(world.mobs[m - MOB_START]!.vlajky & MOB_PASSABLE)) return true;
  }
  return false;
}

export interface EnemyFace {
  pos: number;
  face: number;
  mirror: boolean;
}

export function enemyFace(p: Mob, curdir: number): EnemyFace {
  let dirmob = p.dir;
  let pos: number;
  if (p.animPhase === MOB_ATTACK) pos = 4;
  else if (p.animPhase === MOB_TO_HIT) pos = 5;
  else if (p.animPhase === MOB_DEATH) return { pos: 0, face: 0, mirror: false };
  else {
    let xs = p.headx - p.locx;
    let ys = p.heady - p.locy;
    if (ys !== 0 && xs !== 0) {
      if (p.dir === 1 || p.dir === 3) xs = 0;
      else ys = 0;
    }
    if (xs) dirmob = xs < 0 ? 3 : 1;
    if (ys) dirmob = ys < 0 ? 0 : 2;
    pos = (2 + dirmob - curdir) & 3;
  }
  let mirror = false;
  if (pos === 3) {
    mirror = true;
    pos = 1;
  }
  const face = p.animCounter === -1 ? pos * 16 : pos * 16 + (p.animCounter % Math.max(p.animCounts[pos] ?? 0, 1)) + 1;
  return { pos, face, mirror };
}

export function mobAlter(world: MobWorld, sector: number): boolean {
  const visit = (num: number): number => {
    const index = num - MOB_START;
    if (index < 0) return 0xff;
    const mob = world.mobs[index]!;
    if (mob.dialog > -1 && ~mob.vlajky & MOB_PASSABLE) world.startDialog?.(mob.dialog, index);
    else if (mob.stayStrategy & MOB_WATCH) {
      stopMob(world, mob);
      world.battle = true;
    }
    return (mob.vlajky & MOB_PASSABLE) & visit(mob.next);
  };
  return visit(world.mobMap[sector] ?? 0) !== 0;
}

export function krokMoba(world: MobWorld, p: Mob): void {
  if (!checkNext(world, p.sector, p.dir, p.stayStrategy, p.vlajky)) {
    p.headx = MOB_GO_X[p.dir & 3]!;
    p.heady = MOB_GO_Y[p.dir & 3]!;
  }
}

export function smerujMoba(m: Mob, smer: number): void {
  const val = 128 + MOB_DIST * smer;
  if (m.dir === 0) m.headx = u8(val);
  else if (m.dir === 1) m.heady = u8(val);
  else if (m.dir === 2) m.headx = u8(-val);
  else m.heady = u8(-val);
}

export function stopAllMobsOnSector(world: MobWorld, sector: number): void {
  for (let mm = world.mobMap[sector] ?? 0; mm; ) {
    const m = world.mobs[mm - MOB_START]!;
    stopMob(world, m);
    mm = m.next;
  }
}

export function trackMob(world: MobWorld, sect: number, dir: number): boolean {
  const thing = 0x8;
  if ((world.map.sides[sect * 4 + dir]?.flags ?? 0) & thing) return false;
  sect = world.map.sectors[sect]?.stepNext[dir] ?? 0;
  for (let guard = 0; guard < world.map.sectors.length; guard++) {
    if (playerOn(world, sect)) return true;
    let i = -1;
    for (let mm = world.mobMap[sect] ?? 0; mm; ) {
      const m = world.mobs[mm - MOB_START]!;
      if (m.stayStrategy & MOB_BIG) return false;
      if (m.dir !== i && i !== -1) return false;
      stopMob(world, m);
      if (!m.next && i === -1 && (m.headx === 128 || m.heady === 128)) smerujMoba(m, 1);
      i = m.dir;
      mm = m.next;
    }
    if ((world.map.sides[sect * 4 + dir]?.flags ?? 0) & thing) return true;
    sect = world.map.sectors[sect]?.stepNext[dir] ?? 0;
  }
  return true;
}

export function labyrinthFindPath(world: MobWorld, start: number, goal: number, flag: number, valid: (sector: number) => boolean): number[] | null {
  const seen = new Set<number>([start]);
  const queue = [start];
  const parent = [-1];
  let cur = 0;
  let found = false;
  for (; cur < queue.length && !found; cur++) {
    const ss = queue[cur]!;
    for (let i = 0; i < 4; i++) {
      if ((world.map.sides[ss * 4 + i]?.flags ?? 0) & flag) continue;
      const d = world.map.sectors[ss]?.stepNext[i] ?? 0;
      if (!seen.has(d) && valid(d)) {
        seen.add(d);
        queue.push(d);
        parent.push(cur);
      }
      if (d === goal) {
        found = true;
        break;
      }
    }
  }
  if (!found) return null;
  const path: number[] = [];
  for (let p = queue.length - 1; queue[p] !== start && p >= 0; p = parent[p]!) path.push(queue[p]!);
  return path.reverse();
}

export function fleeMonster(world: MobWorld, m: Mob): boolean {
  const marked = new Set<number>();
  for (const h of players(world)) {
    if (!h.lives || h.sektor < 0) continue;
    const s = h.sektor;
    for (let i = 0; i < 4; i++) if (~(world.map.sides[s * 4 + i]?.flags ?? 0) & 0x2) marked.add(world.map.sectors[s]?.stepNext[i] ?? 0);
    marked.add(s);
  }
  let last = 0;
  const valid = (sector: number): boolean => {
    last = sector;
    if (marked.has(sector)) return false;
    const count = mobsOnSector(world, sector);
    if (count === 2) return false;
    if (m.stayStrategy & MOB_BIG && count) return false;
    const type = world.map.sectors[sector]?.sectorType;
    return type !== 11 && type !== 12;
  };
  labyrinthFindPath(world, m.sector, 65535, SD_MONST_IMPS, valid);
  const path = labyrinthFindPath(world, m.sector, last, SD_MONST_IMPS, valid);
  if (!path) return false;
  const index = world.mobs.indexOf(m);
  world.paths[index] = path;
  world.pathPtr[index] = 0;
  m.mode = MBA_FLEE;
  m.headx = u8(m.locx + 1);
  m.actions = 6;
  m.dostal = 0;
  return true;
}

export function spreadNoise(world: MobWorld, start: number): void {
  const seen = new Set<number>([start]);
  const queue = [start];
  for (let cur = 0; cur < queue.length; cur++) {
    const ss = queue[cur]!;
    for (let i = 0; i < 4; i++) {
      if ((world.map.sides[ss * 4 + i]?.flags ?? 0) & 0x10) continue;
      const d = world.map.sectors[ss]?.stepNext[i] ?? 0;
      if (seen.has(d)) continue;
      seen.add(d);
      queue.push(d);
      const mob = (world.mobMap[d] ?? 0) - MOB_START;
      if (mob >= 0) {
        reactToNoise(world, mob, (i + 2) & 3);
        const next = world.mobs[mob]!.next - MOB_START;
        if (next >= 0) reactToNoise(world, next, (i + 2) & 3);
      }
    }
  }
}

function reactToNoise(world: MobWorld, index: number, smer: number): void {
  const m = world.mobs[index]!;
  if (m.stayStrategy & MOB_LISTEN && !(m.vlajky & MOB_IN_BATTLE)) {
    m.dir = smer;
    if (!world.battle) {
      m.headx = MOB_GO_X[smer & 3]!;
      m.heady = MOB_GO_Y[smer & 3]!;
    }
    m.stayStrategy |= MOB_WALK;
  }
}
