import { describe, expect, it } from 'vitest';
import { redrawSvitekDisables } from './character-creation';
import { createEmptyRoster, withMember, type Character } from './party';

const member = { name: 'A' } as Character;

describe('chargen.c redraw_svitek button locks', () => {
  it('keeps every button but Vše znovu locked while bonus points are left', () => {
    expect(redrawSvitekDisables(withMember(createEmptyRoster(), 0, member), 5, false, 0x7)).toBe(0x7);
  });

  it('enables Přijmout and Vymazat until the third member exists, then Start hry', () => {
    let roster = withMember(createEmptyRoster(), 0, member);
    expect(redrawSvitekDisables(roster, 0, false, 0x7)).toBe(0x2);
    roster = withMember(withMember(roster, 1, member), 2, member);
    expect(redrawSvitekDisables(roster, 0, false, 0x7)).toBe(0x1);
    expect(redrawSvitekDisables(roster, 0, true, 0x7)).toBe(0x5);
  });
});
