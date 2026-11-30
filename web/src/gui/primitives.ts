import { BG_BLEND, COLOR_SKIP, textHeight, textWidth, type BitmapFont, type FontColors } from '../gfx/bitmap-font';

export interface IndexedImage {
  width: number;
  height: number;
  pixels: Uint8Array;
  palette: Uint16Array;
}

export interface Ctl3d {
  light: number;
  shadow: number;
  bsize: number;
  ctldef: number;
}

export const VEL_RAMEC = 12;
export const COL_RAMEC = (31 << 10) | (31 << 5) | 26;

function channel(v: number): number {
  return (v << 3) | (v >> 2);
}

function put(data: Uint8ClampedArray, at: number, color: number): void {
  data[at] = channel((color >> 10) & 31);
  data[at + 1] = channel((color >> 5) & 31);
  data[at + 2] = channel(color & 31);
  data[at + 3] = 255;
}

function read(data: Uint8ClampedArray, at: number): number {
  return ((data[at]! >> 3) << 10) | ((data[at + 1]! >> 3) << 5) | (data[at + 2]! >> 3);
}

function region(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, fn: (data: Uint8ClampedArray, at: number) => void): void {
  const mx = ctx.canvas.width - 1;
  const my = ctx.canvas.height - 1;
  if (x1 > x2) [x1, x2] = [x2, x1];
  if (y1 > y2) [y1, y2] = [y2, y1];
  x1 = Math.max(0, x1);
  y1 = Math.max(0, y1);
  x2 = Math.min(mx, x2);
  y2 = Math.min(my, y2);
  if (x2 < x1 || y2 < y1) return;
  const image = ctx.getImageData(x1, y1, x2 - x1 + 1, y2 - y1 + 1);
  for (let at = 0; at < image.data.length; at += 4) fn(image.data, at);
  ctx.putImageData(image, x1, y1);
}

export function bar32(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: number): void {
  region(ctx, x1, y1, x2, y2, (d, at) => put(d, at, color & 0x7fff));
}

export function horLine32(ctx: CanvasRenderingContext2D, x1: number, y: number, x2: number, color: number): void {
  if (y < 0 || y > ctx.canvas.height - 1) return;
  bar32(ctx, x1, y, x2, y, color);
}

export function verLine32(ctx: CanvasRenderingContext2D, x: number, y1: number, y2: number, color: number): void {
  if (x < 0 || x > ctx.canvas.width - 1) return;
  bar32(ctx, x, y1, x, y2, color);
}

export function transBar32(ctx: CanvasRenderingContext2D, x: number, y: number, xs: number, ys: number, color: number): void {
  region(ctx, x, y, x + xs - 1, y + ys - 1, (d, at) => put(d, at, ((read(d, at) & 0x7bde) + (color & 0x7bde)) >> 1));
}

export function texturedBar(ctx: CanvasRenderingContext2D, tex: IndexedImage, x: number, y: number, xs: number, ys: number, xofs: number, yofs: number): void {
  xofs %= tex.width;
  yofs %= tex.height;
  if (xofs < 0) xofs += tex.width;
  if (yofs < 0) yofs += tex.height;
  const left = Math.max(0, x);
  const top = Math.max(0, y);
  const right = Math.min(ctx.canvas.width, x + xs);
  const bottom = Math.min(ctx.canvas.height, y + ys);
  if (right <= left || bottom <= top) return;
  const image = ctx.getImageData(left, top, right - left, bottom - top);
  for (let j = top; j < bottom; j++) {
    const row = ((yofs + j - y) % tex.height) * tex.width;
    for (let i = left; i < right; i++) {
      const c = tex.pixels[row + ((i - x + xofs) % tex.width)] ?? 0;
      if (c) put(image.data, ((j - top) * image.width + (i - left)) * 4, tex.palette[c] ?? 0);
    }
  }
  ctx.putImageData(image, left, top);
}

export function putIndexed(ctx: CanvasRenderingContext2D, img: IndexedImage, x: number, y: number, startLine = 0, velx = img.width, vely = img.height - startLine): void {
  const left = Math.max(0, x);
  const top = Math.max(0, y);
  const right = Math.min(ctx.canvas.width, x + velx);
  const bottom = Math.min(ctx.canvas.height, y + vely);
  if (right <= left || bottom <= top) return;
  const image = ctx.getImageData(left, top, right - left, bottom - top);
  for (let j = top; j < bottom; j++) {
    const row = (startLine + j - y) * img.width;
    for (let i = left; i < right; i++) {
      const c = img.pixels[row + i - x] ?? 0;
      if (c) put(image.data, ((j - top) * image.width + (i - left)) * 4, img.palette[c] ?? 0);
    }
  }
  ctx.putImageData(image, left, top);
}

export function highlight(color: number): { light: number; shadow: number } {
  let light = (color << 1) & 0xffff;
  if (light & 0x0020) light = (light & ~31) | 31;
  if (light & 0x0400) light = (light & ~(31 << 5)) | (31 << 5);
  if (light & 0x8000) light = (light & ~(31 << 10)) | (31 << 10);
  const shadow = (color & ((30 << 10) | (30 << 5) | 31)) >> 1;
  return { light, shadow };
}

export function drawBorder(ctx: CanvasRenderingContext2D, x: number, y: number, xs: number, ys: number, ctl: Ctl3d): void {
  let j = ctl.ctldef;
  for (let i = 0; i < ctl.bsize; i++) {
    x--;
    y--;
    xs += 2;
    ys += 2;
    let c = j & 1 ? ctl.shadow : ctl.light;
    horLine32(ctx, x, y, xs + x, c);
    verLine32(ctx, x, y, ys + y, c);
    c = j & 1 ? ctl.light : ctl.shadow;
    horLine32(ctx, x, y + ys, xs + x, c);
    verLine32(ctx, x + xs, y, ys + y, c);
    j >>= 1;
  }
}

export function createFrame(ctx: CanvasRenderingContext2D, ramecek: IndexedImage, x: number, y: number, xs: number, ys: number, clear: boolean): void {
  x -= VEL_RAMEC;
  y -= VEL_RAMEC;
  xs = Math.trunc((xs + VEL_RAMEC - 1) / VEL_RAMEC) + 1;
  ys = Math.trunc((ys + VEL_RAMEC - 1) / VEL_RAMEC) + 1;
  const tile = (n: number, tx: number, ty: number) => putIndexed(ctx, ramecek, tx, ty, VEL_RAMEC * n, VEL_RAMEC, VEL_RAMEC);
  tile(0, x, y);
  for (let i = 1; i < xs; i++) tile(1, x + i * VEL_RAMEC, y);
  tile(2, x + xs * VEL_RAMEC, y);
  let line = y + VEL_RAMEC;
  for (let i = 1; i < ys; i++) {
    tile(3, x, line);
    tile(4, x + VEL_RAMEC * xs, line);
    line += VEL_RAMEC;
  }
  tile(5, x, line);
  for (let i = 1; i < xs; i++) tile(6, x + i * VEL_RAMEC, line);
  tile(7, x + xs * VEL_RAMEC, line);
  if (clear) {
    const bx = x + VEL_RAMEC;
    const by = y + VEL_RAMEC;
    bar32(ctx, bx, by, bx + (xs - 1) * VEL_RAMEC - 1, by + (ys - 1) * VEL_RAMEC - 1, COL_RAMEC);
  }
}

export function zalamovani(font: BitmapFont, source: string, maxxs: number): { lines: string[]; xs: number; ys: number } {
  const lines: string[] = [];
  let xs = 0;
  let ys = 0;
  for (const part of source.split('\n')) {
    if ((xs = textWidth(font, part)) > maxxs) {
      const chars = [...part];
      let ps = 0;
      let cs = 0;
      let c = '';
      do {
        let ls: number | null = null;
        let sum = 0;
        while (sum < maxxs || ls === null) {
          c = ps < chars.length ? chars[ps++]! : '';
          if (c === '') {
            ps++;
            ls = null;
            break;
          }
          if (c === ' ') ls = ps - 1;
          sum += textWidth(font, c);
        }
        let end = Math.min(ps, chars.length);
        if (ls !== null) {
          end = ls;
          ps = ls + 1;
        }
        const line = chars.slice(cs, end).join('');
        lines.push(line);
        ys += textHeight(font, line);
        cs = ps;
      } while (c !== '');
      xs = maxxs;
    } else {
      lines.push(part);
      ys += textHeight(font, part);
    }
  }
  return { lines, xs, ys };
}

export function flatColor(color: number): FontColors {
  return [COLOR_SKIP, color, color, color, color, color, color];
}

export function alphaShadowColors(color: number): FontColors {
  return [BG_BLEND, color, color, color, color, 0, 0];
}
