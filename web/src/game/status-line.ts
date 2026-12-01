import { drawBitmapText, fontColors, textHeight, BG_BLEND, type BitmapFont } from '../gfx/bitmap-font';
import { createFrame, zalamovani, type IndexedImage } from '../gui/primitives';

export const MSG_DELAY = 50 * 10;
export const BOTT_Y = 378;

export interface BottTextAssets {
  background?: ImageData;
  ramecek: IndexedImage;
  font: BitmapFont;
}

export function drawBottText(ctx: CanvasRenderingContext2D, assets: BottTextAssets, text: string): void {
  if (assets.background) ctx.putImageData(assets.background, 0, BOTT_Y);
  createFrame(ctx, assets.ramecek, 70, BOTT_Y + 20, 400, 50, true);
  const { lines } = zalamovani(assets.font, text, 390);
  const colors = fontColors(BG_BLEND);
  let y = 20;
  let i = 0;
  do {
    const line = lines[i] ?? '';
    drawBitmapText(ctx, assets.font, line, 70, BOTT_Y + y, colors);
    y += textHeight(assets.font, line);
    i++;
  } while (lines[i]);
}

export interface BottTimer {
  text: string;
  counter: number;
}

export function bottDispText(timer: BottTimer, text: string | null | undefined): void {
  timer.text = text ?? 'Chybi popisek!!';
  timer.counter = MSG_DELAY;
}

export function bottTimerTick(timer: BottTimer, ticks: number): boolean {
  if (!timer.text) return false;
  timer.counter -= ticks;
  if (timer.counter > 0) return false;
  timer.text = '';
  return true;
}
