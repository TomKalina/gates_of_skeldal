import { describe, expect, it } from 'vitest';
import { buildItemsWearing, PO_XS, PO_YS, putPicture2Picture } from './human-sprite';
import type { Character } from './party';
import type { ItemDef } from './items';

describe('put_picture2picture', () => {
  it('copies non-zero indices with linear addressing', () => {
    const target = { width: 3, height: 2, indices: new Uint8Array(6) };
    putPicture2Picture({ width: 2, height: 1, indices: Uint8Array.of(7, 0) }, target, 2, 0);
    expect([...target.indices]).toEqual([0, 0, 7, 0, 0, 0]);
  });
});

describe('build_items_wearing', () => {
  const body = { width: 4, height: 2, indices: Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8), palette: new Uint8Array(768) };
  const sword = { width: 2, height: 1, indices: Uint8Array.of(9, 9) };
  const items = [{ vzhled: 3, polohy: [[0, 0], [10, 4]] } as unknown as ItemDef];
  const hero = { portraitIndex: 2, female: false, wearing: [0, 0, 0, 0, 0, 0, 0, 1, 0] } as unknown as Character;
  const sprites = { body: (p: number) => (p === 2 ? body : undefined), worn: (v: number) => (v === 3 ? sword : undefined) };

  it('places the body and the left-hand item by polohy[1]', () => {
    const pic = buildItemsWearing(hero, 0, items, sprites)!;
    expect(pic.width).toBe(PO_XS);
    const bodyAt = (PO_YS - 2 - 20) * PO_XS + (97 - 2);
    expect(pic.indices[bodyAt]).toBe(1);
    const swordAt = (PO_YS - 1 - 4 - 20) * PO_XS + (97 - 1 + 10);
    expect(pic.indices[swordAt]).toBe(9);
    expect(pic.stoned).toBe(false);
  });

  it('turns invisible members into shadow pixels unless stoned', () => {
    const invis = buildItemsWearing(hero, 0x1, items, sprites)!;
    expect(new Set(invis.indices)).toEqual(new Set([0, 1]));
    const stoned = buildItemsWearing(hero, 0x2001, items, sprites)!;
    expect(stoned.stoned).toBe(true);
    expect(stoned.indices.includes(9)).toBe(true);
  });
});
