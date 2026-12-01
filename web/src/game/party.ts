import type { AttributeRanges } from './attribute-wheel';
import { baseVlastnosti, computeVlastnosti, maxHlad, maxZizen, VLS } from './inventory';
import { ItemPlace, type ItemDef } from './items';

// POCET_POSTAV in globals.h
export const MAX_PARTY_SIZE = 6;
export const PORTRAIT_COUNT = 8;

export interface RolledStats {
  strength: number;
  magic: number;
  speed: number;
  dexterity: number;
  maxHp: number;
  maxMana: number;
  stamina: number;
  hpRegen: number;
  mpRegen: number;
  staminaRegen: number;
}

// game/globals.h's THUMAN: `short wearing[HUMAN_PLACES]` (9 equip slots, 0 =
// empty — see game/inv.c's PO_* enum for slot meaning), `short prsteny[
// HUMAN_RINGS]` (4 ring slots), `short sipy` (arrow count), `short inv_size`
// (backpack size, 6-30 — starts at 6, grows via a worn PL_BATOH item's
// `nosnost`: `inv_size = 6 + item.nosnost`), `short inv[MAX_INV]` (30-slot
// backpack). All real item references here are 1-based indices into
// ITEMS.DAT's item list (see formats/items-file.ts), 0 = empty, same
// convention as A_MAPITEM's floor piles.
export const HUMAN_PLACES = 9;
export const HUMAN_RINGS = 4;
export const MAX_INV = 30;

export interface Character {
  name: string;
  portraitIndex: number;
  female: boolean;
  stats: RolledStats;
  level: number;
  exp: number;
  bonusPoints: number;
  wearing: readonly number[];
  rings: readonly number[];
  arrows: number;
  invSize: number;
  inv: readonly number[];
  stareVls?: readonly number[];
  lives?: number;
  mana?: number;
  kondice?: number;
  jidlo?: number;
  voda?: number;
  groupnum?: number;
  sektor?: number;
  direction?: number;
  inmap?: string;
  dostal?: number;
  utek?: number;
  bonusZbrani?: readonly number[];
  weaponExpy?: readonly number[];
  spell?: boolean;
  manaBattery?: number;
  demonSave?: Character;
}

// chargen.c displays the 8 portraits in this file-index order (poradi[]),
// and flags the display SLOT — not the file index — as female (women[]):
// slot 4 (portrait file 1) is female even though portraits 2-4 aren't, so
// this isn't a simple threshold on the raw index.
export const PORTRAIT_DISPLAY_ORDER = [0, 2, 3, 4, 1, 5, 6, 7] as const;
const FEMALE_PORTRAITS = new Set<number>(
  PORTRAIT_DISPLAY_ORDER.filter((_, slot) => slot >= 4),
);

export function isPortraitFemale(portraitIndex: number): boolean {
  return FEMALE_PORTRAITS.has(portraitIndex);
}

function rollInRange(low: number, high: number, rng: () => number): number {
  return low + Math.floor(rng() * (high - low + 1));
}

// generuj_postavu: rolls the 4 primary stats from the wheel-selected ranges,
// then derives HP/mana/stamina exactly as the original does. Equipment-based
// recalculation (prepocitat_postavu) and the hunger/thirst/mana-battery
// fields it also sets are skipped — there's no inventory/equipment or game
// clock system yet (#13/#14).
export function rollCharacterStats(ranges: AttributeRanges, rng: () => number = Math.random): RolledStats {
  const strength = rollInRange(ranges.strengthLow, ranges.strengthHigh, rng);
  const magic = rollInRange(ranges.magicLow, ranges.magicHigh, rng);
  const speed = rollInRange(ranges.speedLow, ranges.speedHigh, rng);
  const dexterity = rollInRange(ranges.dexterityLow, ranges.dexterityHigh, rng);
  return {
    strength,
    magic,
    speed,
    dexterity,
    maxHp: Math.floor((strength * 3 + speed) / 2),
    maxMana: magic * 2,
    stamina: dexterity * 2,
    hpRegen: ranges.hpRegen,
    mpRegen: ranges.mpRegen,
    staminaRegen: ranges.staminaRegen,
  };
}

// chargen.c/chargen2.c's generuj_postavu: a fresh character always starts
// with an empty backpack/equipment and inv_size=6 (verified: both real
// callers set `p->inv_size=6` directly, nothing else touches wearing/
// prsteny/sipy/inv for a newly-rolled character).
export function createCharacter(
  name: string,
  portraitIndex: number,
  ranges: AttributeRanges,
  rng: () => number = Math.random,
): Character {
  const character: Character = {
    name,
    portraitIndex,
    female: isPortraitFemale(portraitIndex),
    stats: rollCharacterStats(ranges, rng),
    level: 1,
    exp: 0,
    bonusPoints: 5,
    wearing: new Array(HUMAN_PLACES).fill(0),
    rings: new Array(HUMAN_RINGS).fill(0),
    arrows: 0,
    invSize: 6,
    inv: new Array(MAX_INV).fill(0),
  };
  const vls = computeVlastnosti(character, []);
  return { ...character, lives: vls[VLS.MAXHIT]!, mana: vls[VLS.MAXMANA]!, kondice: vls[VLS.KONDIC]!, jidlo: maxHlad(vls), voda: maxZizen(vls) };
}

// game/inv.c's put_item_to_inv(): flattens a floor-pickup group (container
// contents included — abs() strips the "inside a container" negative tag,
// see map-file.ts's popFloorItemGroup) into separate backpack slots, one
// per item, filling the first empty inv[] slot for each. Processes the
// group in reverse, matching the source's own `while(i) { i--; ... }`
// countdown, and stops entirely (not skip-and-continue) the moment
// inv_size is exhausted — the source's real early exit. Returns whichever
// leading items didn't fit, unchanged, for the caller to keep "on the
// cursor". The real PL_SIP arrow-merge shortcut (arrows go into `arrows`
// instead of a slot) isn't ported yet.
export function depositItems(
  character: Character,
  items: readonly number[],
  defs: readonly ItemDef[] = [],
  neprezbrojit = false,
): { character: Character; leftover: readonly number[] } {
  const it = items[0] ?? 0;
  if (it && defs[it - 1]?.umisteni === ItemPlace.SIP && !neprezbrojit) {
    const u = defs[it - 1]!.userValue || 1;
    if (character.arrows + u < 100) return { character: { ...character, arrows: character.arrows + u }, leftover: [] };
  }
  const inv = character.inv.slice();
  let pos = 0;
  let i = items.length;
  while (i > 0) {
    while (pos < character.invSize && inv[pos]) pos++;
    if (pos >= character.invSize) break;
    i--;
    inv[pos] = Math.abs(items[i]!);
  }
  return { character: { ...character, inv }, leftover: items.slice(0, i) };
}

export function validateCharacterName(name: string): boolean {
  return name.trim().length > 0;
}

export type PrimaryStat = 'strength' | 'magic' | 'speed' | 'dexterity';

const PRIMARY_INDEX: Record<PrimaryStat, number> = { strength: 0, magic: 1, speed: 2, dexterity: 3 };

function addVls(plus: number, vls: number, factor: number): number {
  const f = Math.fround(factor);
  const oldv = Math.trunc(Math.fround(vls * f));
  const newv = Math.trunc(Math.fround((vls + plus) * f));
  return newv - oldv;
}

export interface AdvanceTarget {
  vls: number[];
  lives: number;
  mana: number;
  kondice: number;
}

export function advanceVls(h: AdvanceTarget, id: number): number {
  const vls = h.vls;
  let d: number;
  switch (id) {
    case 0:
      if (vls[VLS.SILA]! >= 100) return 0;
      d = addVls(1, vls[VLS.SILA]!, 1.5);
      vls[VLS.MAXHIT]! += d;
      h.lives += d;
      vls[VLS.HPREG]! += addVls(1, vls[VLS.SILA]!, 0.08);
      vls[VLS.SILA]!++;
      return 1;
    case 1:
      if (vls[VLS.SMAGIE]! >= 100) return 0;
      d = addVls(1, vls[VLS.SMAGIE]!, 2);
      vls[VLS.MAXMANA]! += d;
      h.mana += d;
      vls[VLS.MPREG]! += addVls(1, vls[VLS.SMAGIE]!, 0.1);
      vls[VLS.SMAGIE]!++;
      return 1;
    case 2:
      if (vls[VLS.POHYB]! >= 100) return 0;
      d = addVls(1, vls[VLS.POHYB]!, 0.5);
      vls[VLS.MAXHIT]! += d;
      h.lives += d;
      d = addVls(1, vls[VLS.POHYB]!, 0.25);
      vls[VLS.KONDIC]! += d;
      h.kondice += d;
      vls[VLS.POHYB]!++;
      return 1;
    case 3:
      if (vls[VLS.OBRAT]! >= 100) return 0;
      d = addVls(1, vls[VLS.OBRAT]!, 0.5);
      vls[VLS.KONDIC]! += d;
      h.kondice += d;
      vls[VLS.VPREG]! += addVls(1, vls[VLS.OBRAT]!, 0.1);
      vls[VLS.OBRAT]!++;
      return 1;
  }
  return 0;
}

// The reference stat-review screen shows "Bonus: 5" alongside a [+] next to
// each of the 4 primary stats — points the player allocates immediately
// during character creation (not saved for later level-ups). Spending one
// recomputes derived HP/mana/stamina the same way generuj_postavu does,
// since they're a function of the primary stats.
export function spendBonusPoint(character: Character, stat: PrimaryStat, items: readonly ItemDef[] = [], partyIndex?: number): Character {
  if (character.bonusPoints <= 0) return character;
  const before = computeVlastnosti(character, items, partyIndex);
  const mh = Math.fround((character.jidlo ?? maxHlad(before)) / maxHlad(before));
  const mv = Math.fround((character.voda ?? maxZizen(before)) / maxZizen(before));
  const h: AdvanceTarget = {
    vls: baseVlastnosti(character, partyIndex),
    lives: character.lives ?? before[VLS.MAXHIT]!,
    mana: character.mana ?? before[VLS.MAXMANA]!,
    kondice: character.kondice ?? before[VLS.KONDIC]!,
  };
  const i = advanceVls(h, PRIMARY_INDEX[stat]);
  const next: Character = { ...character, stareVls: h.vls, lives: h.lives, mana: h.mana, kondice: h.kondice, bonusPoints: character.bonusPoints - i };
  const after = computeVlastnosti(next, items, partyIndex);
  if (next.lives! > after[VLS.MAXHIT]!) next.lives = after[VLS.MAXHIT]!;
  if (next.kondice! > after[VLS.KONDIC]!) next.kondice = after[VLS.KONDIC]!;
  next.jidlo = Math.trunc(Math.fround(mh * maxHlad(after)));
  next.voda = Math.trunc(Math.fround(mv * maxZizen(after)));
  return next;
}

export function finishGenerator(members: readonly Character[]): Character[] {
  return members.map((m, i) => {
    if (i >= 3) return m;
    const vls = computeVlastnosti(m, []);
    const stareVls = baseVlastnosti(m);
    if (vls[VLS.SILA]! > 20) stareVls[VLS.UTOK_H]!++;
    if (vls[VLS.OBRAT]! > 20) stareVls[VLS.OBRAN_H]!++;
    return { ...m, stareVls };
  });
}

export type PartyRoster = readonly (Character | null)[];

export function createEmptyRoster(): PartyRoster {
  return Array.from({ length: MAX_PARTY_SIZE }, () => null);
}

export function firstEmptySlot(roster: PartyRoster): number {
  return roster.findIndex((member) => member === null);
}

export function withMember(roster: PartyRoster, slot: number, character: Character | null): PartyRoster {
  const next = roster.slice();
  next[slot] = character;
  return next;
}

export function usedPortraits(roster: PartyRoster): ReadonlySet<number> {
  const used = new Set<number>();
  for (const member of roster) {
    if (member) used.add(member.portraitIndex);
  }
  return used;
}

export function partySize(roster: PartyRoster): number {
  return roster.filter((member) => member !== null).length;
}

export function isPartyReady(roster: PartyRoster): boolean {
  return partySize(roster) > 0;
}
