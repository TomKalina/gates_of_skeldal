import { describe, expect, it } from 'vitest';
import { fillRuneData, powerRowAt, runeMaskAt } from './rune-bar';
import { parsePostavyRunes } from './postavy';

describe('rune panel', () => {
  const mask = { width: 120, height: 102, indices: new Uint8Array(120 * 102) };
  mask.indices[3 * 120 + 5] = 7;

  it('reads the rune mask under the cursor', () => {
    expect(runeMaskAt(mask, 5, 3)).toBe(7);
    expect(runeMaskAt(mask, 6, 3)).toBe(0);
  });

  it('darkens masked pixels like fill_rune', () => {
    const data = new Uint8ClampedArray(120 * 102 * 4).fill(255);
    fillRuneData(data, 120, mask, 7);
    const at = (3 * 120 + 5) * 4;
    expect(data[at]! >> 3).toBe(31 - 7);
    expect(data[0]).toBe(255);
  });

  it('maps clicks to power rows', () => {
    expect(powerRowAt(540, 400)).toBe(0);
    expect(powerRowAt(540, 430)).toBe(1);
    expect(powerRowAt(540, 460)).toBe(2);
    expect(powerRowAt(540, 415)).toBeNull();
  });
});

describe('parsePostavyRunes', () => {
  it('collects rune bits from every character block', () => {
    const text = ['64', '1', '-1', '66', '1', '2', '-1', '128', '$A', '', '65', '3', '-1', '133', '5', '-1', ''].join('\n');
    expect(parsePostavyRunes(text)).toEqual([1, 4, 3, 0, 0]);
  });
});
