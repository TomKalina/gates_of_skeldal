import { computeVlastnosti, maxHlad, maxZizen, PO, VLS } from './inventory';
import type { ItemDef } from './items';
import { HUMAN_PLACES, HUMAN_RINGS, MAX_INV, type Character } from './party';

const VLS_COUNT = 24;

function intAt(line: string | undefined): number | null {
  const match = /^\s*(-?\d+)/.exec(line ?? '');
  return match ? Number(match[1]) : null;
}

export function parsePostavyDat(text: string, items: readonly ItemDef[]): Character[] {
  const lines = text.split('\n').map((line) => line.replace(/\r$/, ''));
  const party: Character[] = [];
  let pos = 0;
  while (pos < lines.length && party.length < 20) {
    const stareVls = new Array<number>(VLS_COUNT).fill(0);
    const wearing = new Array<number>(HUMAN_PLACES).fill(0);
    const inv = new Array<number>(MAX_INV).fill(0);
    let name = '';
    let female = false;
    let portraitIndex = 0;
    let level = 0;
    let exp = 0;
    let invSize = 6;
    let arrows = 0;
    let invCount = 0;
    let any = false;
    while (pos < lines.length && lines[pos] !== '') {
      const key = intAt(lines[pos]);
      if (key === null) break;
      any = true;
      pos++;
      const value = intAt(lines[pos]);
      if (key >= 64 && key <= 68) {
        while (intAt(lines[pos]) !== null && intAt(lines[pos]) !== -1) pos++;
      } else if (key === 128) name = (lines[pos] ?? '').slice(1, 15);
      else if (key === 129) female = value !== 0;
      else if (key === 130) portraitIndex = value ?? 0;
      else if (key === 131) level = value ?? 0;
      else if (key === 132) exp = value ?? 0;
      else if (key === 133) {
        while (intAt(lines[pos]) !== null && intAt(lines[pos]) !== -1) {
          if (invCount < MAX_INV) inv[invCount++] = intAt(lines[pos])! + 1;
          pos++;
        }
      } else if (key === 134) {
        invSize = 6 + (items[value ?? 0]?.nosnost ?? 0);
        wearing[PO.BATOH] = (value ?? 0) + 1;
      } else if (key === 135) {
        pos++;
        if (value !== null) wearing[value] = (intAt(lines[pos]) ?? 0) + 1;
      } else if (key === 136) arrows = value ?? 0;
      else if (key < VLS_COUNT) stareVls[key] = value ?? 0;
      pos++;
    }
    pos++;
    if (!any) continue;
    const character: Character = {
      name,
      portraitIndex,
      female,
      stats: { strength: stareVls[VLS.SILA]!, magic: stareVls[VLS.SMAGIE]!, speed: stareVls[VLS.POHYB]!, dexterity: stareVls[VLS.OBRAT]!, maxHp: stareVls[VLS.MAXHIT]!, maxMana: stareVls[VLS.MAXMANA]!, stamina: stareVls[VLS.KONDIC]!, hpRegen: stareVls[VLS.HPREG]!, mpRegen: stareVls[VLS.MPREG]!, staminaRegen: stareVls[VLS.VPREG]! },
      level,
      exp,
      bonusPoints: 0,
      wearing,
      rings: new Array<number>(HUMAN_RINGS).fill(0),
      arrows,
      invSize,
      inv,
      stareVls,
      groupnum: 1,
    };
    party.push(withFullStrength(character, items));
  }
  return party;
}

export function withFullStrength(character: Character, items: readonly ItemDef[]): Character {
  const vls = computeVlastnosti(character, items);
  return { ...character, lives: vls[VLS.MAXHIT]!, kondice: vls[VLS.KONDIC]!, mana: vls[VLS.MAXMANA]!, jidlo: maxHlad(vls), voda: maxZizen(vls) };
}

export function parsePostavyRunes(text: string): number[] {
  const lines = text.split('\n').map((line) => line.replace(/\r$/, ''));
  const runes = [0, 0, 0, 0, 0];
  let pos = 0;
  let count = 0;
  while (pos < lines.length && count < 20) {
    let any = false;
    while (pos < lines.length && lines[pos] !== '') {
      const key = intAt(lines[pos]);
      if (key === null) break;
      any = true;
      pos++;
      if (key >= 64 && key <= 68) {
        for (let z = intAt(lines[pos]); z !== null && z !== -1; z = intAt(lines[pos])) {
          runes[key - 64] = (runes[key - 64]! | (1 << (z - 1))) & 0xff;
          pos++;
        }
      } else if (key === 133) {
        while (intAt(lines[pos]) !== null && intAt(lines[pos]) !== -1) pos++;
      } else if (key === 135) pos++;
      pos++;
    }
    pos++;
    if (any) count++;
  }
  return runes;
}
