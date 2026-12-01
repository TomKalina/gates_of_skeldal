import type { BitmapFont } from '../gfx/bitmap-font';

export function monoFont(width: number, height: number): BitmapFont {
  const data = new Uint8Array(512 + 3);
  const at = 512;
  data[at] = width;
  data[at + 1] = height;
  data[at + 2] = 255;
  for (let c = 1; c < 256; c++) {
    data[c * 2] = at & 255;
    data[c * 2 + 1] = at >> 8;
  }
  return { data };
}
