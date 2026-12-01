import { describe, expect, it } from 'vitest';
import { lianaPhase, otocObrazPodleMatice } from './liana';

function picture(): Uint8ClampedArray {
  const p = new Uint8ClampedArray(640 * 360 * 4);
  for (let y = 0; y < 360; y++) {
    for (let x = 0; x < 640; x++) {
      const i = (y * 640 + x) * 4;
      p[i] = x & 0xff;
      p[i + 1] = y & 0xff;
      p[i + 2] = x >> 8;
      p[i + 3] = 255;
    }
  }
  return p;
}

function at(p: Uint8ClampedArray, x: number, y: number): [number, number, number] {
  const i = (y * 640 + x) * 4;
  return [p[i]!, p[i + 1]!, p[i + 2]!];
}

describe('OtaceniObrazu', () => {
  it('clamps the phase at 500 ms', () => {
    expect(lianaPhase(0)).toBe(0);
    expect(lianaPhase(250)).toBe(0.5);
    expect(lianaPhase(900)).toBe(1);
  });

  it('copies the picture unchanged at phase 0', () => {
    const src = picture();
    const dst = new Uint8ClampedArray(src.length);
    otocObrazPodleMatice(src, dst, 0);
    expect(dst).toEqual(src);
  });

  it('turns the picture upside down at phase 1 and blacks out the uncovered edge', () => {
    const src = picture();
    const dst = new Uint8ClampedArray(src.length);
    otocObrazPodleMatice(src, dst, 1);
    expect(at(dst, 0, 0)).toEqual([0, 0, 0]);
    const [lo, y, hi] = at(dst, 100, 50);
    expect(Math.abs(lo + hi * 256 - 540)).toBeLessThanOrEqual(1);
    expect(Math.abs(y - (310 & 0xff))).toBeLessThanOrEqual(1);
  });
});
