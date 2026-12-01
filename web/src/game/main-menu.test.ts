import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { menuKeyCursor, rozdily, stepMenuButtons } from './main-menu';

class FakeImageData {
  readonly data: Uint8ClampedArray;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }
}

describe('menu.c logo animation', () => {
  const original = (globalThis as { ImageData?: unknown }).ImageData;
  beforeEach(() => {
    (globalThis as { ImageData?: unknown }).ImageData = FakeImageData;
  });
  afterEach(() => {
    (globalThis as { ImageData?: unknown }).ImageData = original;
  });

  it('rozdily maps the xor of frame and LOGO00 indices through the frame palette', () => {
    const palette = new Uint8Array(768);
    palette.set([10, 20, 30], 3 * 3);
    palette.set([40, 50, 60], 0);
    const out = rozdily(Uint8Array.of(1, 7), Uint8Array.of(2, 7), palette, 2, 1);
    expect(Array.from(out.data)).toEqual([10, 20, 30, 255, 40, 50, 60, 255]);
  });
});

describe('menu.c buttons', () => {
  it('moves each button one frame and reports only the ones still inside 0..4', () => {
    const pos = [0, 4, 2, 0, 1];
    const shown = stepMenuButtons(pos, [-1, 1, 1, 1, -1]);
    expect(pos).toEqual([0, 4, 3, 1, 0]);
    expect(shown).toEqual([2, 3, 4]);
  });

  it('moves the keyboard cursor like klavesnice', () => {
    expect(menuKeyCursor(-1, 0x4800)).toBe(0);
    expect(menuKeyCursor(-1, 0x5000)).toBe(0);
    expect(menuKeyCursor(4, 0x5000)).toBe(4);
    expect(menuKeyCursor(2, 0x4800)).toBe(1);
    expect(menuKeyCursor(2, 0x5032)).toBe(3);
    expect(menuKeyCursor(2, 0x1177)).toBe(2);
  });
});
