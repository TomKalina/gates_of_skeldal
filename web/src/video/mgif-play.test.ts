import { describe, expect, it } from 'vitest';
import { ANIM_HEIGHT, ANIM_WIDTH, BGSWITCHBIT, klicovaniAnm, lzwDecode, showDelta, showFull } from './mgif-play';

function pack(codes: readonly number[], bits: number): Uint8Array {
  const out = new Uint8Array(Math.ceil((codes.length * bits) / 8) + 4);
  let pos = 0;
  for (const c of codes) {
    for (let b = 0; b < bits; b++, pos++) if (c & (1 << b)) out[pos >> 3]! |= 1 << (pos & 7);
  }
  return out;
}

describe('lzwDecode', () => {
  it('expands literals and dictionary codes as a running sum', () => {
    const target = new Uint8Array(16);
    lzwDecode(pack([65, 66, 258, 257], 9), target);
    expect(Array.from(target.subarray(0, 4))).toEqual([65, 131, 196, 6]);
  });

  it('restarts after a clear code', () => {
    const target = new Uint8Array(8);
    lzwDecode(pack([1, 256, 2, 257], 9), target);
    expect(Array.from(target.subarray(0, 2))).toEqual([1, 2]);
  });
});

describe('frame blits', () => {
  const pal = new Uint16Array(256).map((_, i) => i * 3);

  it('showFull maps every pixel through the palette', () => {
    const t = new Uint16Array(ANIM_WIDTH * ANIM_HEIGHT);
    const b = new Uint8Array(ANIM_WIDTH * ANIM_HEIGHT).fill(2);
    showFull(t, b, pal);
    expect(t[0]).toBe(6);
    expect(t[ANIM_WIDTH * ANIM_HEIGHT - 1]).toBe(6);
  });

  it('showDelta skips, copies pairs and jumps lines', () => {
    const t = new Uint16Array(ANIM_WIDTH * ANIM_HEIGHT);
    const map = [1, 1, 0xc0, 0, 1, 0xff, 0xff, 0xc0 | (ANIM_HEIGHT - 130)];
    const data = [4, 5, 6, 7];
    const buff = new Uint8Array([map.length, 0, 0, 0, ...map, ...data]);
    showDelta(t, buff, pal);
    expect(Array.from(t.subarray(0, 4))).toEqual([0, 0, 12, 15]);
    expect(Array.from(t.subarray(ANIM_WIDTH, ANIM_WIDTH + 2))).toEqual([18, 21]);
  });
});

describe('klicovaniAnm', () => {
  it('doubles opaque pixels and mirrors on request', () => {
    const src = new Uint16Array(ANIM_WIDTH * ANIM_HEIGHT).fill(BGSWITCHBIT);
    src[0] = 7;
    const t = new Uint16Array(640 * 360);
    klicovaniAnm(t, 640, src, false);
    expect([t[0], t[1], t[640], t[641], t[2]]).toEqual([7, 7, 7, 7, 0]);
    const m = new Uint16Array(640 * 360);
    klicovaniAnm(m, 640, src, true);
    expect([m[638], m[639], m[640 + 638], m[0]]).toEqual([7, 7, 7, 0]);
  });
});
