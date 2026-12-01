import { drawAlignedText, drawBitmapText, fontColors, FONT_TSHADOW, rgb555, textHeight, textWidth, type BitmapFont, type FontColors } from '../gfx/bitmap-font';
import { BAR_COLOR } from '../gui/message-box';
import { bar32, drawBorder, highlight, putIndexed, texturedBar, transBar32, zalamovani, type IndexedImage } from '../gui/primitives';
import type { ItemDef } from './items';
import { SHOP_SLOTS, type Shop } from './shops';
import { imageDataToCanvas } from './portraits';

export const BUYBOX_X = 0;
export const BUYBOX_Y = 197;
export const SHP_ICSIZX = 54;
export const SHP_ICSIZY = 60;
export const SHP_ICPLCX = 30;
export const SHP_ICPLCY = 29;
export const SHOP_PICTURE_X = 5;
export const SHOP_PICTURE_Y = 17;

export const SHOP_BLOCK_BACK = { x: 2 + BUYBOX_X, y: 39 + BUYBOX_Y, width: 20, height: 37 };
export const SHOP_BLOCK_NEXT = { x: 246 + BUYBOX_X, y: 39 + BUYBOX_Y, width: 20, height: 37 };
export const SHOP_KEEPER_RECT = { x: BUYBOX_X + SHP_ICPLCX, y: 17, width: 4 * SHP_ICSIZX, height: BUYBOX_Y + SHP_ICPLCY + 2 * SHP_ICSIZY - 17 };
export const SHOP_KEEPER_LEFT = { x: 0, y: 17, width: BUYBOX_X + SHP_ICPLCX, height: BUYBOX_Y - 17 };

const INV_NAME_COL = rgb555(10, 31, 31) | FONT_TSHADOW;
const WHITE = rgb555(31, 31, 31);
const MSG_COLOR1 = rgb555(30, 30, 23);

export interface ShopAssets {
  panel: IndexedImage;
  picture(name: string): ImageData | undefined;
}

export function keeperSlotAt(xa: number, ya: number): number | null {
  let xr = xa - BUYBOX_X - SHP_ICPLCX;
  let yr = ya - BUYBOX_Y - SHP_ICPLCY;
  if (xr < 0 || yr < 0) return null;
  xr = Math.trunc(xr / SHP_ICSIZX);
  yr = Math.trunc(yr / SHP_ICSIZY);
  const i = yr * 4 + xr;
  return i < SHOP_SLOTS && i >= 0 ? i : null;
}

export function keeperHoverAt(x: number, y: number): number | null {
  const xr = x - (BUYBOX_X + SHP_ICPLCX);
  const yr = y - (BUYBOX_Y + SHP_ICPLCY);
  if (xr > 0 && yr > 0 && xr < 4 * SHP_ICSIZX && yr < 2 * SHP_ICSIZY) return 4 * Math.trunc(yr / SHP_ICSIZY) + Math.trunc(xr / SHP_ICSIZX);
  return null;
}

export function displayKeepersItems(
  ctx: CanvasRenderingContext2D,
  shop: Shop,
  map: readonly number[],
  items: readonly ItemDef[],
  panel: IndexedImage,
  bold: BitmapFont,
  icon: (icon: number) => ImageData | undefined,
): void {
  putIndexed(ctx, panel, BUYBOX_X, BUYBOX_Y);
  let i = 0;
  for (let y = 0; y < 2 * SHP_ICSIZY; y += SHP_ICSIZY)
    for (let x = 0; x < 4 * SHP_ICSIZX; x += SHP_ICSIZX) {
      const id = map[i++] ?? 0;
      if (!id) continue;
      const img = icon(items[id - 1]?.ikona ?? -1);
      if (img) ctx.drawImage(imageDataToCanvas(img), BUYBOX_X + SHP_ICPLCX + x, BUYBOX_Y + SHP_ICPLCY + y);
    }
  drawAlignedText(ctx, bold, shop.keeper, 135 + BUYBOX_X, 17 + BUYBOX_Y, 1, 1, fontColors(INV_NAME_COL));
}

function putPixel(image: ImageData, x: number, y: number, ox: number, oy: number, color: number): void {
  const px = x - ox;
  const py = y - oy;
  if (px < 0 || py < 0 || px >= image.width || py >= image.height) return;
  const at = (py * image.width + px) * 4;
  image.data[at] = (((color >> 10) & 31) << 3) | (((color >> 10) & 31) >> 2);
  image.data[at + 1] = (((color >> 5) & 31) << 3) | (((color >> 5) & 31) >> 2);
  image.data[at + 2] = ((color & 31) << 3) | ((color & 31) >> 2);
  image.data[at + 3] = 255;
}

function circleQuarter(image: ImageData, ox: number, oy: number, cx: number, cy: number, r: number, quadrant: number, color: number): void {
  let x = 0;
  let y = r;
  let d = 3 - 2 * r;
  while (x <= y) {
    switch (quadrant) {
      case 0:
        putPixel(image, cx - x, cy - y, ox, oy, color);
        putPixel(image, cx - y, cy - x, ox, oy, color);
        break;
      case 1:
        putPixel(image, cx + x, cy - y, ox, oy, color);
        putPixel(image, cx + y, cy - x, ox, oy, color);
        break;
      case 2:
        putPixel(image, cx + x, cy + y, ox, oy, color);
        putPixel(image, cx + y, cy + x, ox, oy, color);
        break;
      case 3:
        putPixel(image, cx - x, cy + y, ox, oy, color);
        putPixel(image, cx - y, cy + x, ox, oy, color);
        break;
    }
    if (d < 0) d += 4 * x + 6;
    else {
      d += 4 * (x - y) + 10;
      y--;
    }
    x++;
  }
}

export function drawRoundedRectangle(ctx: CanvasRenderingContext2D, x: number, y: number, xs: number, ys: number, radius: number, stroke: number, fill: number): void {
  if (radius * 2 > xs) radius = Math.trunc(xs / 2);
  if (radius * 2 > ys) radius = Math.trunc(ys / 2);
  const left = Math.max(0, x - 1);
  const top = Math.max(0, y - 1);
  const right = Math.min(ctx.canvas.width, x + xs + 1);
  const bottom = Math.min(ctx.canvas.height, y + ys + 1);
  if (right <= left || bottom <= top) return;
  const image = ctx.getImageData(left, top, right - left, bottom - top);
  const rsq = radius * radius;
  for (let j = y; j < y + ys; j++)
    for (let i = x; i < x + xs; i++) {
      let draw = true;
      if (radius > 0) {
        let cx = 0;
        let cy = 0;
        let corner = true;
        if (i < x + radius && j < y + radius) [cx, cy] = [x + radius, y + radius];
        else if (i >= x + xs - radius && j < y + radius) [cx, cy] = [x + xs - radius - 1, y + radius];
        else if (i < x + radius && j >= y + ys - radius) [cx, cy] = [x + radius, y + ys - radius - 1];
        else if (i >= x + xs - radius && j >= y + ys - radius) [cx, cy] = [x + xs - radius - 1, y + ys - radius - 1];
        else corner = false;
        if (corner && (i - cx) * (i - cx) + (j - cy) * (j - cy) > rsq) draw = false;
      }
      if (draw) putPixel(image, i, j, left, top, fill);
    }
  if (radius > 0) {
    for (let i = x + radius; i < x + xs - radius; i++) {
      putPixel(image, i, y, left, top, stroke);
      putPixel(image, i, y + ys - 1, left, top, stroke);
    }
    for (let j = y + radius; j < y + ys - radius; j++) {
      putPixel(image, x, j, left, top, stroke);
      putPixel(image, x + xs - 1, j, left, top, stroke);
    }
    circleQuarter(image, left, top, x + radius, y + radius, radius, 0, stroke);
    circleQuarter(image, left, top, x + xs - radius - 1, y + radius, radius, 1, stroke);
    circleQuarter(image, left, top, x + xs - radius - 1, y + ys - radius - 1, radius, 2, stroke);
    circleQuarter(image, left, top, x + radius, y + ys - radius - 1, radius, 3, stroke);
  } else {
    for (let i = x; i < x + xs; i++) {
      putPixel(image, i, y, left, top, stroke);
      putPixel(image, i, y + ys - 1, left, top, stroke);
    }
    for (let j = y; j < y + ys; j++) {
      putPixel(image, x, j, left, top, stroke);
      putPixel(image, x + xs - 1, j, left, top, stroke);
    }
  }
  ctx.putImageData(image, left, top);
}

export function showBuble(ctx: CanvasRenderingContext2D, tiny: BitmapFont, x: number, y: number, xs: number, text: string): void {
  const colors = fontColors(0x8000);
  const wrapped = zalamovani(tiny, text, xs - 10);
  const lines: string[] = [];
  for (const line of wrapped.lines) {
    if (!line) break;
    lines.push(line);
  }
  const lxs = wrapped.xs + 10;
  const lys = wrapped.ys + 10;
  y -= wrapped.ys + 10;
  x += Math.trunc((xs - lxs) / 2);
  drawRoundedRectangle(ctx, x, y, lxs, lys, 8, 0, WHITE);
  for (const line of lines) {
    drawBitmapText(ctx, tiny, line, x + 5, y + 5, colors);
    y += textHeight(tiny, line);
  }
}

export const HAGGLE_WIN = { x: 170, y: 130, xs: 300, ys: 100 };
export const HAGGLE_INPUT = { x: 320, y: 160, xs: 100, ys: 13 };
export const HAGGLE_CANCEL = { id: 20, x: 370, y: 190, xs: 80, ys: 20 };
export const HAGGLE_OK = { id: 30, x: 280, y: 190, xs: 80, ys: 20 };
const HAGGLE_LEN = 7;

export interface HaggleWindow {
  cena: number;
  text: string;
  cursor: number;
  clear: boolean;
  pressed: number | null;
  cursorOn: boolean;
}

const CURSOR_SPEED = 5;
let cursorTick = CURSOR_SPEED;

export function openHaggle(cena: number): HaggleWindow {
  return { cena, text: '', cursor: 0, clear: true, pressed: null, cursorOn: false };
}

export function inputLineCursorTick(h: { cursorOn: boolean }, ticks: number): boolean {
  let changed = false;
  for (let i = 0; i < ticks; i++) {
    if (cursorTick--) continue;
    cursorTick = CURSOR_SPEED;
    h.cursorOn = !h.cursorOn;
    changed = true;
  }
  return changed;
}

export function haggleButtonAt(x: number, y: number): number | null {
  for (const b of [HAGGLE_CANCEL, HAGGLE_OK]) if (x >= b.x && x <= b.x + b.xs && y >= b.y && y <= b.y + b.ys) return b.id;
  return null;
}

export function haggleKey(h: HaggleWindow, e: { key: string }): 'ok' | 'cancel' | null {
  const len = h.text.length;
  switch (e.key) {
    case 'Enter':
      return 'ok';
    case 'Escape':
      return 'cancel';
    case 'ArrowRight':
      if (h.cursor < len) h.cursor++;
      break;
    case 'ArrowLeft':
      if (h.cursor > 0) h.cursor--;
      break;
    case 'Delete':
      if (h.cursor < len) h.text = h.text.slice(0, h.cursor) + h.text.slice(h.cursor + 1);
      break;
    case 'Home':
      h.cursor = 0;
      break;
    case 'End':
      h.cursor = len;
      break;
    case 'Backspace':
      if (h.cursor > 0) {
        h.text = h.text.slice(0, h.cursor - 1) + h.text.slice(h.cursor);
        h.cursor--;
      }
      break;
    default:
      if (e.key.length === 1 && e.key >= ' ' && (len < HAGGLE_LEN || h.clear)) {
        if (h.clear) {
          h.text = '';
          h.cursor = 0;
        }
        h.text = h.text.slice(0, h.cursor) + e.key + h.text.slice(h.cursor);
        h.cursor++;
      } else return null;
  }
  h.clear = false;
  h.cursorOn = true;
  return null;
}

export function texturedWindow(ctx: CanvasRenderingContext2D, tex: IndexedImage | undefined, x: number, y: number, xs: number, ys: number, bsize: number, txtx: number, txty: number): void {
  if (tex) texturedBar(ctx, tex, x, y, xs, ys, txtx, txty);
  for (let i = bsize - 1; i >= 0; i--) {
    transBar32(ctx, x + i, y + i, xs - (i << 1), 1, WHITE);
    transBar32(ctx, x + i, y + ys - i - 1, xs - (i << 1), 1, 0);
    transBar32(ctx, x + i, y + i, 1, ys - (i << 1), WHITE);
    transBar32(ctx, x + xs - i - 1, y + i, 1, ys - (i << 1), 0);
  }
}

export function guiButton(ctx: CanvasRenderingContext2D, b: { x: number; y: number; xs: number; ys: number }, text: string, pressed: boolean, font: BitmapFont, colors: FontColors): void {
  const hl = highlight(BAR_COLOR);
  drawBorder(ctx, b.x, b.y, b.xs, b.ys, { ...hl, bsize: 1, ctldef: 1 });
  const x2 = b.x + b.xs;
  const y2 = b.y + b.ys;
  bar32(ctx, b.x, b.y, x2, y2, BAR_COLOR);
  const w = pressed ? 1 : 0;
  drawBorder(ctx, b.x + 2, b.y + 2, b.xs - 4, b.ys - 4, { ...hl, bsize: 2 - w, ctldef: (w << 1) + w });
  drawAlignedText(ctx, font, text, ((b.x + x2) >> 1) + (w << 1), ((b.y + y2) >> 1) + (w << 1), 1, 1, colors);
}

export function drawHaggle(ctx: CanvasRenderingContext2D, h: HaggleWindow, bold: BitmapFont, wintxtr: IndexedImage | undefined, texty: (n: number) => string): void {
  const { x, y, xs, ys } = HAGGLE_WIN;
  texturedWindow(ctx, wintxtr, x, y, xs - 10, ys - 10, 3, 20, 20);
  transBar32(ctx, x + 10, y + ys - 10, xs - 10, 10, 0);
  transBar32(ctx, x + xs - 10, y + 10, 10, ys - 20, 0);
  const white = fontColors(WHITE);
  const msg = fontColors(MSG_COLOR1);
  drawBitmapText(ctx, bold, texty(241), x + 10, y + 15, white);
  drawBitmapText(ctx, bold, String(h.cena), x + 150, y + 15, white);
  drawBitmapText(ctx, bold, texty(238), x + 10, y + 30, msg);
  const inp = HAGGLE_INPUT;
  drawBorder(ctx, inp.x, inp.y, inp.xs, inp.ys, { ...highlight(BAR_COLOR), bsize: 1, ctldef: 1 });
  bar32(ctx, inp.x, inp.y, inp.x + inp.xs, inp.y + inp.ys, 0);
  let px = inp.x;
  for (const ch of h.text) {
    const w = textWidth(bold, ch);
    if (px + w >= inp.x + inp.xs) break;
    drawBitmapText(ctx, bold, ch, px, inp.y, msg);
    px += w;
  }
  let cx = inp.x;
  for (const ch of h.text.slice(0, h.cursor)) cx += textWidth(bold, ch) || 1;
  if (h.cursorOn) {
    const img = ctx.getImageData(cx, inp.y, 1, inp.ys);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = 255 - img.data[i]!;
      img.data[i + 1] = 255 - img.data[i + 1]!;
      img.data[i + 2] = 255 - img.data[i + 2]!;
    }
    ctx.putImageData(img, cx, inp.y);
  }
  guiButton(ctx, HAGGLE_CANCEL, texty(239), h.pressed === HAGGLE_CANCEL.id, bold, msg);
  guiButton(ctx, HAGGLE_OK, texty(230), h.pressed === HAGGLE_OK.id, bold, msg);
}
