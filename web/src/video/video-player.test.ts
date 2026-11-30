import { describe, expect, it } from 'vitest';
import { rgb888, stretchImageHQ } from './video-player';
import { ANIM_HEIGHT, ANIM_WIDTH } from './mgif-play';

describe('mgifmapmem.c StretchImageHQ', () => {
  it('doubles the frame, averages the odd columns and darkens the odd rows', () => {
    const src = new Uint16Array(ANIM_WIDTH * ANIM_HEIGHT).fill(0x7fff);
    src[0] = 0;
    const trg = new Uint16Array(640 * 480).fill(0x1234);
    stretchImageHQ(src, trg, 0, 640);
    expect(trg[0]).toBe(0);
    expect(trg[2]).toBe(0x7fff);
    expect(trg[1]).toBe(0x39ce);
    expect(trg[639]).toBe(0x1234);
    expect(trg[640 * 3 + 100]).toBe(0x3def);
    expect(trg[640 * 359 + 5]).toBe(0x1234);
  });

  it('packs RGB888 like the platform macro', () => {
    expect(rgb888(200, 200, 200)).toBe((25 << 10) | (25 << 5) | 25);
    expect(rgb888(158, 210, 25)).toBe((19 << 10) | (26 << 5) | 3);
  });
});
