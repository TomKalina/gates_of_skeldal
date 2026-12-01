import { checkNext, MOB_BIG, MOB_GO_X, MOB_GO_Y, MOB_IN_BATTLE, MOB_LISTEN, MOB_WALK, playerOn, players, spreadNoise, stopMob, type MobWorld } from './mob-world';
import type { Mob } from './mobs';

export const SMPR_WALK = 1;
export const SMPR_ATTACK = 2;
export const SMPR_KNOCK = 3;
const SD_MONST_IMPS = 0x4;
const SD_PASS_ACTION = 0x40;
const SD_SECRET = 0x20;
const VLS_OBRAN_H = 8;
const KOUZLA = [3, 8, 13, 18, 80] as const;

export interface MobProcHost {
  world: MobWorld;
  aTouch(sector: number, dir: number): void;
  flagMap(sid: number): number;
}

function mobGo(m: Mob): void {
  if (m.dir & 1) m.headx = MOB_GO_X[m.dir & 3]!;
  else m.heady = MOB_GO_Y[m.dir & 3]!;
}

function stepNext(w: MobWorld, sector: number, i: number): number {
  return w.map.sectors[sector]?.stepNext[i] ?? 0;
}

function sideFlags(w: MobWorld, sid: number): number {
  return w.map.sides[sid]?.flags ?? 0;
}

function getDangerousPlace(w: MobWorld, sector: number): boolean {
  for (let i = 0; i < 4; i++) {
    const s = stepNext(w, sector, i);
    if (s && playerOn(w, s)) return true;
  }
  return false;
}

function mobOpenDoor(h: MobProcHost, event: number, m: Mob): boolean {
  const w = h.world;
  if (event !== SMPR_WALK) return false;
  if (m.userData < 128 || m.userData > 192) {
    const sector = m.sector;
    let i = 0;
    for (; i < 4; i++) {
      const side = w.map.sides[(sector << 2) + i];
      if (side && side.flags & SD_MONST_IMPS && side.sectorTag !== 0 && (~side.flags & (SD_PASS_ACTION | SD_SECRET)) === (SD_PASS_ACTION | SD_SECRET)) break;
    }
    if (i !== 4) {
      m.dir = i;
      stopMob(w, m);
      if (h.flagMap((sector << 2) + i) & SD_MONST_IMPS) h.aTouch(sector, m.dir);
      m.userData = 128;
      return true;
    }
    const back = (m.dir + 2) & 3;
    const side = w.map.sides[(sector << 2) + back];
    if (side && ~side.flags & SD_MONST_IMPS && side.sectorTag !== 0 && (~side.flags & (SD_PASS_ACTION | SD_SECRET)) === (SD_PASS_ACTION | SD_SECRET)) {
      const ss = stepNext(w, sector, back);
      let j = w.mobMap[ss] ?? 0;
      while (j) {
        if (w.mobs[j - 1]!.dir === m.dir) return false;
        j = w.mobs[j - 1]!.next;
      }
      h.aTouch(sector, back);
      return false;
    }
    return false;
  }
  if (m.userData >= 128 && m.userData < 192) m.userData++;
  if (~sideFlags(w, (m.sector << 2) + m.dir) & SD_MONST_IMPS) {
    mobGo(m);
    m.userData = playerOn(w, stepNext(w, m.sector, m.dir)) ? 255 : 127;
  }
  return m.userData < 144;
}

function mobDokola(event: number, m: Mob): boolean {
  if (event !== SMPR_WALK) return false;
  m.dir = (m.dir + 1) & 3;
  mobGo(m);
  return true;
}

function mobCarodej(w: MobWorld, event: number, m: Mob): boolean {
  if (event === SMPR_ATTACK) m.casting = KOUZLA[w.rnd(5)]!;
  return false;
}

function mobStrelec(w: MobWorld, event: number, m: Mob): boolean {
  if (event === SMPR_ATTACK) {
    if (m.dostal === 0 && ~m.userData & 128) return false;
    let i = 0;
    for (; i < 4; i++) {
      const l = stepNext(w, m.sector, i);
      if (l !== 0 && playerOn(w, l)) break;
    }
    if (i === 4) {
      if (m.userData & 128) {
        let s = m.sector;
        m.userData &= ~128;
        i = (m.dir + 2) & 3;
        while (s && !playerOn(w, s)) s = sideFlags(w, (s << 2) + i) & SD_MONST_IMPS ? 0 : stepNext(w, s, i);
        if (s) m.dir = i;
        else return true;
      }
      return false;
    }
    i = (i + 2) & 3;
    if (checkNext(w, m.sector, i, m.stayStrategy & MOB_BIG, 0)) {
      let l = 4;
      let max = 0x7fff;
      for (i = 0; i < 4; i++) {
        if (!checkNext(w, m.sector, i, m.stayStrategy & MOB_BIG, 0)) {
          const s = stepNext(w, m.sector, i);
          let z = 0;
          if (!getDangerousPlace(w, s) && (z = w.rnd(0x8000)) < max) {
            max = z;
            l = i;
          }
        }
      }
      if (l === 4) return false;
      i = l;
    }
    m.dir = i;
    mobGo(m);
    m.userData |= 128;
    return true;
  }
  if (m.userData & 128) {
    const here = w.map.sectors[m.sector];
    for (const h of players(w)) {
      if (!h.lives || h.sektor < 0) continue;
      const there = w.map.sectors[h.sektor];
      if (Math.abs((there?.x ?? 0) - (here?.x ?? 0)) < 2 && Math.abs((there?.y ?? 0) - (here?.y ?? 0)) < 2) {
        stopMob(w, m);
        return true;
      }
    }
  }
  return false;
}

function mobKrikloun(w: MobWorld, event: number, m: Mob): boolean {
  if (event === SMPR_ATTACK) spreadNoise(w, m.sector);
  return false;
}

function taktikRecurse(w: MobWorld, recall: boolean, sector: number, st: { minObr: number; csect: number; cdir: number }, big: number): boolean {
  let nasel = false;
  for (let i = 0; i < 4; i++) {
    const s = stepNext(w, sector, i);
    if (!s) continue;
    if (checkNext(w, sector, i, big, 0) === 1) continue;
    const here = players(w).filter((h) => h.lives && h.sektor >= 0 && h.sektor === s);
    if (here.length) {
      for (const h of here) {
        if ((h.vlastnosti[VLS_OBRAN_H] ?? 0) < st.minObr) {
          st.csect = sector;
          st.cdir = i;
          st.minObr = h.vlastnosti[VLS_OBRAN_H] ?? 0;
          nasel = true;
        }
      }
    } else if (recall && taktikRecurse(w, false, s, st, big)) st.cdir = i;
  }
  return nasel;
}

function mobTaktik(w: MobWorld, event: number, m: Mob): boolean {
  if (event !== SMPR_ATTACK) return false;
  const st = { minObr: 1000, csect: m.sector, cdir: -1 };
  taktikRecurse(w, true, m.sector, st, m.stayStrategy & MOB_BIG);
  if (st.cdir === -1) return false;
  m.dir = st.cdir;
  if (m.sector !== st.csect) {
    mobGo(m);
    return true;
  }
  return false;
}

function mobStoji(w: MobWorld, event: number, m: Mob): boolean {
  if (event === SMPR_ATTACK) {
    for (let i = 0; i < 4; i++) {
      const s = stepNext(w, m.sector, i);
      if (s && playerOn(w, s)) return false;
    }
    m.headx = m.locx;
    m.heady = m.locy;
    m.stayStrategy &= ~(MOB_WALK | MOB_LISTEN);
    m.vlajky &= ~MOB_IN_BATTLE;
    return true;
  }
  if (event === SMPR_WALK) {
    m.headx = m.locx;
    m.heady = m.locy;
  } else if (event === SMPR_KNOCK) return true;
  return false;
}

export function callMobEvent(h: MobProcHost, event: number, m: Mob): boolean {
  const w = h.world;
  switch (m.specproc) {
    case 2:
      return mobDokola(event, m);
    case 3:
      return mobCarodej(w, event, m);
    case 4:
      return mobStrelec(w, event, m);
    case 5:
      return mobOpenDoor(h, event, m);
    case 6:
      if (event === SMPR_ATTACK) m.specproc = 5;
      return false;
    case 7:
      return mobKrikloun(w, event, m);
    case 8:
      return mobTaktik(w, event, m);
    case 9:
      return mobStoji(w, event, m);
    default:
      return false;
  }
}
