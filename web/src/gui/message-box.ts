import { drawAlignedText, drawBitmapText, rgb555, textHeight, textWidth, type BitmapFont, type FontColors } from '../gfx/bitmap-font';
import { bar32, drawBorder, flatColor, highlight, texturedBar, transBar32, zalamovani, type IndexedImage } from './primitives';

export const MES_MAXSIZE = 500;
export const BAR_COLOR = rgb555(15, 13, 11);
const MSG_COLOR1 = rgb555(30, 30, 23);
const MSG_COLOR_T: FontColors = [0x8000, rgb555(24, 31, 24), rgb555(24, 31, 24), rgb555(24, 31, 24), rgb555(24, 31, 24), 0, 0];
const WHITE = rgb555(31, 31, 31);

export interface MessageButton {
  id: number;
  x: number;
  y: number;
  xs: number;
  ys: number;
  text: string;
}

export interface MessageBox {
  x: number;
  y: number;
  xs: number;
  ys: number;
  lines: { text: string; x: number; y: number }[];
  buttons: MessageButton[];
  keys: string;
  def: number;
  canc: number;
  pressed: number | null;
}

export interface MessageBoxAssets {
  font: BitmapFont;
  texture?: IndexedImage;
}

export function openMessageWin(font: BitmapFont, texts: readonly string[], keys = '', def = 0, canc = 0): MessageBox {
  const wrapped = zalamovani(font, texts[0] ?? '', MES_MAXSIZE);
  let maxxs = wrapped.xs;
  let maxys = wrapped.ys;
  let maxws = 0;
  let wsys = 0;
  for (let i = 1; i < texts.length; i++) {
    maxws = Math.max(maxws, textWidth(font, texts[i]!));
    wsys = Math.max(wsys, textHeight(font, texts[i]!));
  }
  maxws += 10;
  if (maxws < 50) maxws = 50;
  const wscelk = (texts.length - 1) * (maxws + 20);
  if (wscelk > maxxs) maxxs = wscelk;
  const wsy = 10 + wsys;
  maxys += wsy + 40;
  if (maxys < 50) maxys = 50;
  maxxs += 20;
  let x = 320 - (maxxs >> 1);
  let y = 180 - (maxys >> 1);
  const xs = (maxxs + 10) & ~1;
  const ys = maxys + 10;
  if (x <= 2) x = 2;
  if (y <= 2) y = 2;
  if (x >= 640 - 2 - xs) x = 640 - 2 - xs - 1;
  if (y >= 480 - 2 - ys) y = 480 - 2 - ys - 1;
  const lines: MessageBox['lines'] = [];
  let ly = 10;
  for (const text of wrapped.lines) {
    if (!text) break;
    lines.push({ text, x: x + 10, y: y + ly });
    ly += textHeight(font, text);
  }
  const buttons: MessageButton[] = [];
  let wsx = (maxxs - wscelk) >> 1;
  for (let i = 1; i < texts.length; i++) {
    const bxs = maxws + 10;
    const bys = wsys + 10;
    buttons.push({ id: i - 1, x: x + wsx + 10, y: y + ys - (wsy + bys), xs: bxs, ys: bys, text: texts[i]! });
    wsx += maxws + 20;
  }
  return { x, y, xs, ys, lines, buttons, keys: keys.toUpperCase(), def, canc, pressed: null };
}

export function drawMessageBox(ctx: CanvasRenderingContext2D, box: MessageBox, assets: MessageBoxAssets): void {
  const { x, y } = box;
  const xs = box.xs - 10;
  const ys = box.ys - 10;
  if (assets.texture) texturedBar(ctx, assets.texture, x, y, xs, ys, 0, 0);
  for (let i = 1; i >= 0; i--) {
    transBar32(ctx, x + i, y + i, xs - (i << 1), 1, WHITE);
    transBar32(ctx, x + i, y + ys - i - 1, xs - (i << 1), 1, 0);
    transBar32(ctx, x + i, y + i, 1, ys - (i << 1), WHITE);
    transBar32(ctx, x + xs - i - 1, y + i, 1, ys - (i << 1), 0);
  }
  transBar32(ctx, x + 10, y + box.ys - 10, box.xs - 10, 10, 0);
  transBar32(ctx, x + box.xs - 10, y + 10, 10, box.ys - 20, 0);
  for (const line of box.lines) drawBitmapText(ctx, assets.font, line.text, line.x, line.y, MSG_COLOR_T);
  for (const b of box.buttons) drawMessageButton(ctx, b, box.pressed === b.id, assets.font);
}

function drawMessageButton(ctx: CanvasRenderingContext2D, b: MessageButton, pressed: boolean, font: BitmapFont): void {
  const hl = highlight(BAR_COLOR);
  drawBorder(ctx, b.x, b.y, b.xs, b.ys, { ...hl, bsize: 1, ctldef: 1 });
  const x1 = b.x;
  const y1 = b.y;
  const x2 = b.x + b.xs;
  const y2 = b.y + b.ys;
  bar32(ctx, x1, y1, x2, y2, BAR_COLOR);
  const w = pressed ? 1 : 0;
  drawBorder(ctx, x1 + 2, y1 + 2, x2 - x1 - 4, y2 - y1 - 4, { ...hl, bsize: 2 - w, ctldef: (w << 1) + w });
  drawAlignedText(ctx, font, b.text, ((x1 + x2) >> 1) + (w << 1), ((y1 + y2) >> 1) + (w << 1), 1, 1, flatColor(MSG_COLOR1));
}

export function messageButtonAt(box: MessageBox, x: number, y: number): number | null {
  for (const b of box.buttons) if (x >= b.x && x <= b.x + b.xs && y >= b.y && y <= b.y + b.ys) return b.id;
  return null;
}

export function messageKey(box: MessageBox, key: string): number | null {
  if (key === 'Enter') return box.def;
  if (key === 'Escape') return box.canc;
  if (key.length !== 1) return null;
  const i = box.keys.indexOf(key.toUpperCase());
  return i >= 0 ? i : null;
}
