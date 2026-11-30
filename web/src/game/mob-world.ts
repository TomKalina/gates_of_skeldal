import type { DungeonMap } from '../formats/map-file';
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

export const MOB_GO_X = [128, 255, 128, 0] as const;
export const MOB_GO_Y = [0, 128, 255, 128] as const;
const MOB_BATT_X = [128, 128 + MOB_DIST, 128, 128 - MOB_DIST] as const;
const MOB_BATT_Y = [128 - MOB_DIST, 128, 128 + MOB_DIST, 128] as const;

export type Rnd = (max: number) => number;

export const defaultRnd: Rnd = (max) => (max <= 0 ? 0 : Math.floor(Math.random() * max));

export interface Party {
  sector: number;
  direction: number;
  members: number;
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
}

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
    coordFlags: (sector) => (sector === world.party.sector && world.party.members > 0 ? 0x4 : 0),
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

function checkNext(world: MobWorld, sector: number, dir: number, alone: number, passable: number): number {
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
  for (let i = 0; i < world.party.members; i++) {
    const here = coord(world, sector);
    const there = coord(world, world.party.sector);
    const xs = here.x - there.x;
    const ys = here.y - there.y;
    let d = Math.max(Math.abs(xs), Math.abs(ys));
    let ok = false;
    if (d <= p.dohled) {
      if (dir === 0) ok = ys >= 0;
      else if (dir === 1) ok = xs <= 0;
      else if (dir === 2) ok = ys <= 0;
      else ok = xs >= 0;
    }
    let nd = 0;
    if (ok) {
      const shoots = p.stayStrategy & MOB_ROGUE;
      const blockFlag = shoots && Math.min(Math.abs(xs), Math.abs(ys)) === 0 ? SD_THING_IMPS : SD_MONST_IMPS | SD_PLAY_IMPS;
      if (canSee(world, sector, world.party.sector, blockFlag)) {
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
        best = { distance: 0, turnTo: nd, sector: world.party.sector };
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
  const surprised = !(world.party.sector === sector && world.party.direction === ((p.dir + 2) & 3)) && !world.battle;
  if (d === 1) {
    const ss = world.map.sectors[p.sector]?.stepNext[p.dir] ?? 0;
    if (!(ss === world.party.sector && world.party.members > 0)) return false;
  }
  if (d !== 1 && surprised) return false;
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

function testBattle(world: MobWorld, p: Mob): boolean {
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
      if (!world.battle) world.battle = true;
    }
    started = true;
  }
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

export function decideDirection(world: MobWorld, p: Mob): void {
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
  }
  sect = world.map.sectors[sect]?.stepNext[dir] ?? 0;
  if (~p.vlajky & MOB_MOBILE) {
    const c = world.mobMap[sect] ?? 0;
    if (c) {
      p.next = c;
      d = uhniMobe(world, true, num, 0);
      d = d ? uhniMobe(world, true, c - MOB_START, d) : uhniMobe(world, true, c - MOB_START, -MOB_DIST);
    }
    world.mobMap[sect] = numm;
  }
  p.sector = sect;
  p.dir = dir;
  decideDirection(world, p);
  if (p.next) uhniMobe(world, false, num, d);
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
  if (world.battle && p.mode !== MBA_FLEE) stopMob(world, p);
}

export function mobLive(world: MobWorld, num: number): void {
  const p = world.mobs[num]!;
  if ((p.vlastnosti[VLS_KOUZLA] ?? 0) & SPL_STONED && p.lives > 0) {
    p.vlajky &= ~MOB_IN_BATTLE;
    return;
  }
  if (p.headx === p.locx && p.heady === p.locy && !p.animPhase) {
    p.animCounter = -1;
    if (world.battle) {
      if (p.mode === MBA_NONE) return;
      if (p.mode !== MBA_FLEE) return;
      decideDirection(world, p);
      return;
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
    const spd = p.speed;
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
    if (p.locx > 192 || p.locx < 64 || p.locy > 192 || p.locy < 64) mobCheck(world, num, p);
  }
  p.animCounter++;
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
    if (!(mob.dialog > -1 && ~mob.vlajky & MOB_PASSABLE) && mob.stayStrategy & MOB_WATCH) {
      stopMob(world, mob);
      world.battle = true;
    }
    return (mob.vlajky & MOB_PASSABLE) & visit(mob.next);
  };
  return visit(world.mobMap[sector] ?? 0) !== 0;
}
