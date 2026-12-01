import { describe, expect, it } from 'vitest';
import { podporaStitu, type Fighter } from './fighters';
import { PO, VLS } from './inventory';
import { parseItem } from './items';

function fighter(kondice: number, maxKondice: number, shieldDefense: [number, number]): { f: Fighter; items: ReturnType<typeof parseItem>[] } {
  const shield = parseItem(new Uint8Array(512));
  shield.zmeny = new Array<number>(24).fill(0);
  shield.zmeny[VLS.OBRAN_L] = shieldDefense[0];
  shield.zmeny[VLS.OBRAN_H] = shieldDefense[1];
  const wearing = new Array<number>(9).fill(0);
  wearing[PO.RUKA_L] = 1;
  const vlastnosti = new Array<number>(24).fill(0);
  vlastnosti[VLS.KONDIC] = maxKondice;
  vlastnosti[VLS.OBRAN_L] = 10;
  vlastnosti[VLS.OBRAN_H] = 20;
  vlastnosti[VLS.OBRAT] = 40;
  return { f: { kondice, vlastnosti, character: { wearing } } as unknown as Fighter, items: [shield] };
}

describe('podporaStitu', () => {
  it('scales the shield defence by stamina and uses up one stamina point', () => {
    const { f, items } = fighter(25, 50, [4, 6]);
    const v = [...f.vlastnosti];
    podporaStitu(f, v, items);
    expect([v[VLS.OBRAN_L], v[VLS.OBRAN_H], v[VLS.OBRAT]]).toEqual([10, 20, 40]);
    expect(f.kondice).toBe(24);
  });

  it('cuts dexterity below 20 percent stamina', () => {
    const { f, items } = fighter(5, 50, [4, 6]);
    const v = [...f.vlastnosti];
    podporaStitu(f, v, items);
    expect([v[VLS.OBRAN_L], v[VLS.OBRAN_H], v[VLS.OBRAT]]).toEqual([6, 15, 20]);
  });
});
