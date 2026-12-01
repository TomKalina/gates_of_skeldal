import { describe, expect, it } from 'vitest';
import { faceFrameForLives } from './party-bar';

describe('faceFrameForLives', () => {
  it('follows bott_draw_normal: full health is frame 0, then 4 bands down to frame 3', () => {
    expect(faceFrameForLives(40, 40)).toBe(0);
    expect(faceFrameForLives(39, 40)).toBe(0);
    expect(faceFrameForLives(30, 40)).toBe(1);
    expect(faceFrameForLives(20, 40)).toBe(2);
    expect(faceFrameForLives(1, 40)).toBe(3);
  });
});

describe('bott_draw_normal bars', () => {
  it('uses the integer division of the original', async () => {
    const { barEmpty } = await import('./party-bar');
    expect(barEmpty(1, 3)).toBe(72 - 24);
    expect(barEmpty(10, 30)).toBe(48);
    expect(barEmpty(0, 0)).toBe(72);
    expect(barEmpty(50, 40, true)).toBe(0);
    expect(barEmpty(50, 40)).toBe(-18);
  });
});
