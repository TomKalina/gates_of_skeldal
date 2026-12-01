import { describe, expect, it } from 'vitest';
import { enemyDrawPicture } from './inventory-view';

function image(w: number, h: number, fill: number): ImageData {
  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(fill), colorSpace: 'srgb' };
}

function palette(): Uint8Array {
  const p = new Uint8Array(768);
  p.set([248, 0, 0], 2 * 3);
  p.set([0, 248, 0], 3 * 3);
  return p;
}

describe('enemyDrawPicture', () => {
  it('draws the picture bottom up from the bottom row with transparency and the shadow index', () => {
    const img = image(4, 4, 255);
    const pic = { width: 2, height: 2, indices: Uint8Array.from([2, 0, 1, 3]), palette: palette(), stoned: false };
    enemyDrawPicture(img, pic, 1, 3, 348);
    const px = (x: number, y: number) => Array.from(img.data.slice((y * 4 + x) * 4, (y * 4 + x) * 4 + 3));
    expect(px(1, 2)).toEqual([255, 0, 0]);
    expect(px(2, 2)).toEqual([255, 255, 255]);
    expect(px(1, 3)).toEqual([123, 123, 123]);
    expect(px(2, 3)).toEqual([0, 255, 0]);
  });

  it('greys the colours of a stoned member', () => {
    const img = image(1, 1, 0);
    const pic = { width: 1, height: 1, indices: Uint8Array.from([3]), palette: palette(), stoned: true };
    enemyDrawPicture(img, pic, 0, 0, 348);
    const [r, g, b] = Array.from(img.data.slice(0, 3));
    expect(r).toBe(g);
    expect(g).toBe(b);
    expect(r).toBeGreaterThan(0);
  });

  it('stops after maxspace rows', () => {
    const img = image(1, 2, 255);
    const pic = { width: 1, height: 2, indices: Uint8Array.from([2, 2]), palette: palette(), stoned: false };
    enemyDrawPicture(img, pic, 0, 1, 1);
    expect(Array.from(img.data.slice(0, 3))).toEqual([255, 255, 255]);
    expect(Array.from(img.data.slice(4, 7))).toEqual([255, 0, 0]);
  });
});
