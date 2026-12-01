import { baseVlastnosti, computeVlastnosti, maxHlad, maxZizen, PO, VLS } from './inventory';
import { ItemType, type ItemDef } from './items';
import type { Character } from './party';

export const TPW_OST = 6;
export const TPW_MAX = 7;
const MAX_WEAPON_SKILL = 10;
const ITF_NOREMOVE = 0x2;
export const SPL_INVIS = 0x1;
export const SPL_OKO = 0x2;
export const SPL_TVAR = 0x4;
export const SPL_DRAIN = 0x8;
export const SPL_MANASHIELD = 0x10;
export const SPL_BLIND = 0x80;
export const SPL_REGEN = 0x100;
export const SPL_KNOCK = 0x800;
export const SPL_FEAR = 0x1000;
export const SPL_STONED = 0x2000;
export const SPL_DEMON = 0x8000;
export const EX_BAG_EXTENDED = 32;
export const EX_SHIELD_BLOCKING = 64;

export const LEVEL_MAP = [
  400, 1000, 1800, 2800, 5000, 8400, 13000, 20000, 30000, 45000, 70000, 110000, 180000, 300000, 500000, 800000, 1300000, 2000000, 3000000, 4500000,
  6500000, 10000000, 11000000, 13000000, 16000000, 20000000, 25000000, 32000000, 40000000, 50000000, 60000000, 70000000, 80000000, 90000000,
  100000000, 110000000, 120000000, 130000000, 140000000, 0x7fffffff,
] as const;

export const WEAPON_SKILL = [20, 40, 80, 160, 320, 640, 1280, 2560, 5120, 10240, 65535] as const;

export type Rnd = (max: number) => number;

export interface HumAction {
  action: number;
  data1: number;
  data2: number;
}

export interface Fighter {
  index: number;
  character: Character;
  stareVls: number[];
  vlastnosti: number[];
  lives: number;
  mana: number;
  kondice: number;
  jidlo: number;
  voda: number;
  exp: number;
  level: number;
  bonus: number;
  groupnum: number;
  sektor: number;
  direction: number;
  inmap: string;
  dying: boolean;
  actions: number;
  programovano: number;
  program: HumAction[];
  cursor: number;
  utek: number;
  dostal: number;
  bonusZbrani: number[];
  weaponExpy: number[];
  spell: boolean;
  manaBattery: number;
}

export function createFighter(character: Character, index: number, items: readonly ItemDef[]): Fighter {
  const vlastnosti = computeVlastnosti(character, items, index);
  return {
    index,
    character,
    stareVls: character.stareVls ? [...character.stareVls] : baseVlastnosti(character, index),
    vlastnosti,
    lives: character.lives ?? vlastnosti[VLS.MAXHIT]!,
    mana: character.mana ?? vlastnosti[VLS.MAXMANA]!,
    kondice: character.kondice ?? vlastnosti[VLS.KONDIC]!,
    jidlo: character.jidlo ?? maxHlad(vlastnosti),
    voda: character.voda ?? maxZizen(vlastnosti),
    exp: character.exp,
    level: character.level,
    bonus: character.bonusPoints,
    groupnum: character.groupnum ?? 1,
    sektor: character.sektor ?? 0,
    direction: character.direction ?? 0,
    inmap: character.inmap ?? '',
    dying: false,
    actions: 0,
    programovano: 0,
    program: [],
    cursor: 0,
    utek: character.utek ?? 0,
    dostal: character.dostal ?? 0,
    bonusZbrani: [...(character.bonusZbrani ?? new Array<number>(TPW_MAX).fill(0))],
    weaponExpy: [...(character.weaponExpy ?? new Array<number>(TPW_MAX).fill(0))],
    spell: character.spell ?? false,
    manaBattery: character.manaBattery ?? 32767,
  };
}

export function fighterToCharacter(f: Fighter): Character {
  return {
    ...f.character,
    stareVls: f.stareVls,
    lives: f.lives,
    mana: f.mana,
    kondice: f.kondice,
    jidlo: f.jidlo,
    voda: f.voda,
    exp: f.exp,
    level: f.level,
    bonusPoints: f.bonus,
    groupnum: f.groupnum,
    sektor: f.sektor,
    direction: f.direction,
    inmap: f.inmap,
    dostal: f.dostal,
    utek: f.utek,
    bonusZbrani: f.bonusZbrani,
    weaponExpy: f.weaponExpy,
    spell: f.spell,
    manaBattery: f.manaBattery,
  };
}

export function recalcFighter(f: Fighter, items: readonly ItemDef[]): void {
  f.character = { ...f.character, stareVls: f.stareVls };
  f.vlastnosti = computeVlastnosti(f.character, items, f.index);
  if (f.lives > f.vlastnosti[VLS.MAXHIT]!) f.lives = f.vlastnosti[VLS.MAXHIT]!;
  if (f.kondice > f.vlastnosti[VLS.KONDIC]!) f.kondice = f.vlastnosti[VLS.KONDIC]!;
  f.jidlo = Math.min(f.jidlo, maxHlad(f.vlastnosti));
  f.voda = Math.min(f.voda, maxZizen(f.vlastnosti));
}

export function calculateWeight(c: Character, items: readonly ItemDef[]): number {
  const weight = (id: number) => items[id - 1]?.hmotnost ?? 0;
  let suma = 0;
  for (let i = 0; i < c.invSize; i++) if (c.inv[i]) suma += weight(c.inv[i]!);
  suma = Math.trunc((suma * 3) / 2);
  for (const id of c.wearing) if (id) suma += weight(id);
  for (const id of c.rings) if (id) suma += weight(id);
  return suma;
}

export function weightDefect(f: Fighter, items: readonly ItemDef[]): number {
  const wh = calculateWeight(f.character, items);
  const limit = f.vlastnosti[VLS.SILA]! * 20;
  return wh > limit ? Math.trunc((wh - limit) / 200) : 0;
}

function rozdelitSkryteBonusy(f: Fighter, items: readonly ItemDef[], rnd: Rnd): void {
  const vls = f.vlastnosti;
  const p = [VLS.SILA, VLS.SMAGIE, VLS.OBRAT] as number[];
  const swap = (a: number, b: number) => {
    const t = p[a]!;
    p[a] = p[b]!;
    p[b] = t;
  };
  if (vls[p[0]!]! < vls[p[1]!]!) swap(0, 1);
  if (vls[p[1]!]! < vls[p[2]!]!) swap(1, 2);
  if (vls[p[0]!]! < vls[p[1]!]!) swap(0, 1);
  const h = [rnd(5) + 1, rnd(3) + 1, 1];
  for (let i = 0; i < 3; i++) {
    if (p[i] === VLS.SILA) {
      f.stareVls[VLS.MAXHIT]! += h[i]!;
      f.lives += h[i]!;
    } else if (p[i] === VLS.SMAGIE) {
      if (f.stareVls[VLS.SMAGIE]) {
        f.stareVls[VLS.MAXMANA]! += h[i]!;
        f.mana += h[i]!;
      }
    } else {
      f.stareVls[VLS.KONDIC]! += h[i]!;
      f.kondice += h[i]!;
    }
  }
  recalcFighter(f, items);
}

export function checkNewLevel(f: Fighter, items: readonly ItemDef[], rnd: Rnd): void {
  let u = f.level - 1;
  while ((LEVEL_MAP[u] ?? 0x7fffffff) <= f.exp) {
    u++;
    f.bonus += 5;
    rozdelitSkryteBonusy(f, items, rnd);
    recalcFighter(f, items);
  }
  f.level = u + 1;
}

export function sendWeaponSkill(f: Fighter, druh: number): void {
  const level = f.bonusZbrani[druh] ?? 0;
  if (level >= MAX_WEAPON_SKILL || level >= MAX_WEAPON_SKILL - 1) return;
  f.weaponExpy[druh] = (f.weaponExpy[druh] ?? 0) + 1;
  if (f.weaponExpy[druh] >= WEAPON_SKILL[level]!) f.bonusZbrani[druh] = level + 1;
}

export const demonDeath: { handler?: (f: Fighter) => void } = {};
export const playerEvents: { died?: (f: Fighter) => void; hit?: (f: Fighter) => boolean; audible: boolean } = { audible: true };

export function playerCheckDeath(f: Fighter, battle: boolean, afterRound: boolean, items: readonly ItemDef[]): boolean {
  f.dying = false;
  if (f.lives <= 0 && f.groupnum) {
    if (!battle || afterRound) {
      if (f.stareVls[VLS.KOUZLA]! & SPL_DEMON && demonDeath.handler) {
        demonDeath.handler(f);
        return false;
      }
      const wearing = [...f.character.wearing];
      wearing.forEach((id, i) => {
        if (id && (items[id - 1]?.flags ?? 0) & ITF_NOREMOVE) wearing[i] = 0;
      });
      f.character = { ...f.character, wearing };
      f.groupnum = 0;
      f.lives = 0;
      f.mana = 0;
      playerEvents.died?.(f);
      return true;
    }
    if (f.lives < 0) f.lives = 0;
    f.dying = true;
  }
  if (f.lives > f.vlastnosti[VLS.MAXHIT]!) f.lives = f.vlastnosti[VLS.MAXHIT]!;
  return false;
}

export function playerHit(f: Fighter, zraneni: number, battle: boolean, items: readonly ItemDef[], manashield = false): boolean {
  if (!f.lives) return false;
  if (zraneni > 0) {
    if (zraneni > f.lives) zraneni = f.lives;
    f.dostal = zraneni;
    if (manashield && f.vlastnosti[VLS.KOUZLA]! & SPL_MANASHIELD) {
      f.mana -= f.mana > zraneni ? zraneni : f.mana;
      if (!f.mana) f.vlastnosti[VLS.KOUZLA] = f.vlastnosti[VLS.KOUZLA]! & ~SPL_MANASHIELD;
    } else f.lives -= zraneni;
    playerEvents.audible = playerEvents.hit ? playerEvents.hit(f) : true;
    return playerCheckDeath(f, battle, false, items);
  }
  f.lives -= zraneni;
  if (f.lives > f.vlastnosti[VLS.MAXHIT]!) f.lives = f.vlastnosti[VLS.MAXHIT]!;
  return false;
}

export function isUseableWeapon(items: readonly ItemDef[], id: number): boolean {
  if (!id) return false;
  const druh = items[id - 1]?.druh;
  return druh === ItemType.UTOC || druh === ItemType.VRHACI || druh === ItemType.STRELNA || druh === ItemType.SVITEK;
}

export function selectWeapon(f: Fighter, items: readonly ItemDef[], rnd: Rnd): number {
  const li = f.character.wearing[PO.RUKA_L] ?? 0;
  const ri = f.character.wearing[PO.RUKA_R] ?? 0;
  const lp = isUseableWeapon(items, li);
  const rp = isUseableWeapon(items, ri);
  if (!lp && !rp) return 2;
  if (lp && !rp) return 0;
  if (!lp && rp) return 1;
  if (items[li - 1]?.druh === items[ri - 1]?.druh && items[li - 1]?.druh === ItemType.UTOC) return 2;
  return rnd(2);
}

export function weaponBonus(f: Fighter, items: readonly ItemDef[], weapon: number): number {
  if (weapon < 0) return 0;
  if (weapon > 0) return f.bonusZbrani[items[weapon - 1]?.typZbrane ?? TPW_OST] ?? 0;
  return f.bonusZbrani[TPW_OST] ?? 0;
}

export function getAp(vls: readonly number[]): number {
  const pohyb = vls[VLS.POHYB] ?? 0;
  return pohyb > 0 && pohyb < 15 ? 1 : Math.trunc(pohyb / 15);
}

export function podporaStitu(h: Fighter, vlastnosti: number[], items: readonly ItemDef[]): void {
  const factor = Math.trunc((h.kondice * 100) / h.vlastnosti[VLS.KONDIC]!) || 0;
  for (const pos of [PO.RUKA_L, PO.RUKA_R]) {
    const id = h.character.wearing[pos] ?? 0;
    if (!id) continue;
    const it = items[id - 1];
    if (!it) continue;
    const l = it.zmeny[VLS.OBRAN_L] ?? 0;
    const hh = it.zmeny[VLS.OBRAN_H] ?? 0;
    if (!l && !hh) continue;
    vlastnosti[VLS.OBRAN_L] = vlastnosti[VLS.OBRAN_L]! - l + Math.trunc((2 * l * factor) / 100);
    vlastnosti[VLS.OBRAN_H] = vlastnosti[VLS.OBRAN_H]! - hh + Math.trunc((2 * hh * factor) / 100);
  }
  if (factor < 20) vlastnosti[VLS.OBRAT] = Math.trunc((vlastnosti[VLS.OBRAT]! * factor) / 20);
  if (h.kondice) h.kondice--;
}
