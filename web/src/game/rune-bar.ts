import { transBar } from '../gfx/bitmap-font';
import type { HotspotMask } from '../gui/hotspot-mask';
import { imageDataToCanvas } from './portraits';

export interface RuneAssets {
  bars: ImageData[];
  hole: ImageData;
  mask: HotspotMask;
  powerBar: ImageData;
  powerLed: ImageData;
  spellDef?: ImageData;
  postup?: ImageData;
}

export const RUNE_PANEL = { x: 520, y: 378, width: 120, height: 102 };
export const RUNE_COORDS: readonly (readonly [number, number])[] = [
  [3, 26],
  [32, 26],
  [61, 26],
  [90, 26],
  [18, 64],
  [47, 64],
  [76, 64],
];
const POWER_COORDS: readonly (readonly [number, number])[] = [
  [20, 11],
  [20, 41],
  [20, 71],
];
export const POWER_ROWS: readonly { x1: number; y1: number; x2: number; y2: number }[] = [
  { x1: 535, y1: 391, x2: 637, y2: 411 },
  { x1: 535, y1: 421, x2: 637, y2: 441 },
  { x1: 535, y1: 451, x2: 637, y2: 471 },
];

export function runeMaskAt(mask: HotspotMask, xr: number, yr: number): number {
  return mask.indices[Math.trunc(yr) * mask.width + Math.trunc(xr)] ?? 0;
}

export function fillRuneData(data: Uint8ClampedArray, width: number, mask: HotspotMask, index: number): void {
  for (let y = 0; y < RUNE_PANEL.height; y++) {
    for (let x = 0; x < RUNE_PANEL.width; x++) {
      if (mask.indices[y * mask.width + x] !== index) continue;
      const at = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = data[at + c]! >> 3;
        const n = v - ((v & 28) >> 2);
        data[at + c] = (n << 3) | (n >> 2);
      }
    }
  }
}

export function fillRune(ctx: CanvasRenderingContext2D, mask: HotspotMask, index: number): void {
  const image = ctx.getImageData(RUNE_PANEL.x, RUNE_PANEL.y, RUNE_PANEL.width, RUNE_PANEL.height);
  fillRuneData(image.data, RUNE_PANEL.width, mask, index);
  ctx.putImageData(image, RUNE_PANEL.x, RUNE_PANEL.y);
}

export function drawRuneBar(ctx: CanvasRenderingContext2D, assets: RuneAssets, selZivel: number, runes: number, enabled: (strnum: number) => boolean): void {
  const bar = assets.bars[selZivel];
  if (bar) ctx.drawImage(imageDataToCanvas(bar), RUNE_PANEL.x, RUNE_PANEL.y);
  let c = runes;
  for (let i = 0; i < 7; i++, c >>= 1) {
    const [x, y] = RUNE_COORDS[i]!;
    if (!(c & 1)) ctx.drawImage(imageDataToCanvas(assets.hole), RUNE_PANEL.x + x, RUNE_PANEL.y + y);
    else if (!enabled((selZivel * 7 + i) * 3)) fillRune(ctx, assets.mask, i + 6);
  }
  if (selZivel) transBar(ctx, 520, 378, selZivel * 24, 22, 0);
  if (selZivel !== 4) transBar(ctx, 544 + selZivel * 24, 378, 96 - selZivel * 24, 22, 0);
}

export function drawPowerBar(ctx: CanvasRenderingContext2D, assets: RuneAssets, powers: readonly number[], selected: number | null): void {
  ctx.drawImage(imageDataToCanvas(assets.powerBar), RUNE_PANEL.x, RUNE_PANEL.y);
  const led = imageDataToCanvas(assets.powerLed);
  for (let i = 0; i < 3; i++) {
    const [x, y] = POWER_COORDS[i]!;
    ctx.drawImage(led, 0, 24 * (powers[i] ?? 0), 21, 24, RUNE_PANEL.x + x, RUNE_PANEL.y + y, 21, 24);
  }
  if (selected !== null) transBar(ctx, 520 + 44, 378 + 11 + 30 * selected, 76, 24, 0x7fff);
}

export function powerRowAt(x: number, y: number): number | null {
  const i = POWER_ROWS.findIndex((r) => r.x1 <= x && r.x2 >= x && r.y1 <= y && r.y2 >= y);
  return i < 0 ? null : i;
}

export function drawSpellDef(ctx: CanvasRenderingContext2D, image: ImageData, x: number, phase: number): void {
  ctx.drawImage(imageDataToCanvas(image), 0, phase * 75, 54, 75, x + 3, 378 + 12, 54, 75);
}

export function drawSmallIcon(ctx: CanvasRenderingContext2D, image: ImageData, num: number, x: number): void {
  ctx.drawImage(imageDataToCanvas(image), num * 13, 0, 13, 13, x + 3 + 1 + num * 13, 378 + 12 + 1, 13, 13);
}

export function extractByMask(image: ImageData, mask: HotspotMask, index: number): ImageData | null {
  let left = 0x7fff;
  let right = 0;
  let top = 0x7fff;
  let bottom = 0;
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      if (mask.indices[y * mask.width + x] !== index) continue;
      if (left > x) left = x;
      if (right < x) right = x;
      if (bottom < y) bottom = y;
      if (top > y) top = y;
    }
  }
  if (left > right || top > bottom) return null;
  const nxs = right - left + 1;
  const nys = bottom - top + 1;
  const out = new ImageData(nxs, nys);
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      if (mask.indices[y * mask.width + x] !== index) continue;
      const src = (y * image.width + x) * 4;
      const dst = ((y - top) * nxs + (x - left)) * 4;
      out.data.set(image.data.subarray(src, src + 4), dst);
    }
  }
  return out;
}
