import { describe, expect, it } from 'vitest';
import { EFFECT_STEPS, effectBands } from './effect-show';

describe('effect_show', () => {
  it('reveals 20-line bands outward from the middle in 12 steps', () => {
    expect(effectBands(0)).toEqual([{ y: 220, height: 20 }, { y: 240, height: 20 }]);
    expect(effectBands(EFFECT_STEPS - 1)).toEqual([{ y: 0, height: 20 }, { y: 460, height: 20 }]);
  });
});
