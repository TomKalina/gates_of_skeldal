import { describe, expect, it } from 'vitest';
import { dumpFileName, saveDumpBmp } from './dump';

describe('save_dump', () => {
  it('names the files like dump.cpp', () => {
    expect(dumpFileName(0)).toBe('dump0000.bmp');
    expect(dumpFileName(42)).toBe('dump0042.bmp');
  });

  it('writes the 24-bit BMP header of dump.cpp', () => {
    const bmp = saveDumpBmp(new Uint8Array(2 * 1 * 4), 2, 1);
    const v = new DataView(bmp.buffer);
    expect(bmp.length).toBe(0x36 + 6);
    expect(String.fromCharCode(bmp[0]!, bmp[1]!)).toBe('BM');
    expect(v.getInt32(2, true)).toBe(0x36 + 6);
    expect(v.getInt32(10, true)).toBe(0x36);
    expect(v.getInt32(14, true)).toBe(0x28);
    expect(v.getInt32(18, true)).toBe(2);
    expect(v.getInt32(22, true)).toBe(1);
    expect(v.getInt16(26, true)).toBe(1);
    expect(v.getInt16(28, true)).toBe(24);
    expect(v.getInt32(34, true)).toBe(6);
  });

  it('converts the 15-bit screen pixel with the shifts of dump.cpp, bottom row first', () => {
    const rgba = new Uint8Array([255, 255, 255, 255, 0x80, 0x40, 0x20, 255, 0, 0, 0, 255, 0x08, 0x10, 0x18, 255]);
    const bmp = saveDumpBmp(rgba, 2, 2);
    const px = (i: number): number[] => Array.from(bmp.subarray(0x36 + i * 3, 0x36 + i * 3 + 3));
    expect(px(0)).toEqual([0, 0, 0]);
    const i = (1 << 10) | (2 << 5) | 3;
    expect(px(1)).toEqual([(i & 0x1f) << 3, (i & 0x7ff) >> 3, i >> 8]);
    expect(px(2)).toEqual([0xf8, 0xff, 0x7f]);
    const j = (16 << 10) | (8 << 5) | 4;
    expect(px(3)).toEqual([(j & 0x1f) << 3, (j & 0x7ff) >> 3, j >> 8]);
  });
});
