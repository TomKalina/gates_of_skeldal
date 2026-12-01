import { describe, expect, it } from 'vitest';
import { parsePostavyDat } from './postavy';
import type { ItemDef } from './items';

const SAMPLE = ['64', '1', '-1', '128', '$Roland', '129', '0', '130', '8', '131', '5', '132', '4000', '0', '18', '2', '25', '3', '27', '4', '45', '5', '50', '6', '30', '134', '1', '133', '42', '39', '-1', '135', '1', '1', '136', '12', '', '128', '$Erik', '130', '13', '4', '40', '5', '30', '6', '0', ''].join('\r\n');

const items = [{ nosnost: 0, zmeny: [] }, { nosnost: 8, zmeny: [] }, { nosnost: 0, zmeny: [] }] as unknown as ItemDef[];

describe('parsePostavyDat', () => {
  it('reads the predefined party like definuj_postavy', () => {
    const [roland, erik] = parsePostavyDat(SAMPLE, items);
    expect(roland).toMatchObject({ name: 'Roland', female: false, portraitIndex: 8, level: 5, exp: 4000, arrows: 12, invSize: 14 });
    expect(roland!.stareVls!.slice(0, 7)).toEqual([18, 0, 25, 27, 45, 50, 30]);
    expect(roland!.inv.slice(0, 3)).toEqual([43, 40, 0]);
    expect(roland!.wearing[0]).toBe(2);
    expect(roland!.wearing[1]).toBe(2);
    expect(erik).toMatchObject({ name: 'Erik', portraitIndex: 13 });
  });

  it('starts everyone with full lives, stamina and mana', () => {
    const [roland, erik] = parsePostavyDat(SAMPLE, items);
    expect(roland).toMatchObject({ lives: 45, kondice: 50, mana: 30, groupnum: 1 });
    expect(erik).toMatchObject({ lives: 40, kondice: 30, mana: 0 });
  });
});
