import { drawBitmapText, fontColors, rgb555, textHeight, type BitmapFont } from '../gfx/bitmap-font';
import { bar32, putIndexed, texturedBar, type IndexedImage } from '../gui/primitives';
import { DESC_X, DESC_Y, PIC_X, PIC_Y, TEXT_STEP, TEXT_X, TEXT_XS, TEXT_Y, TEXT_YS, type Dialog } from './dialogs';

export interface DialogAssets {
  background: IndexedImage;
  picture(name: string): ImageData | undefined;
}

const SCREEN_OFFLINE = 17;
const DESC_COLOR1 = rgb555(28, 28, 21);
const NOSHADOW = 0x8000;

function channel(v: number): number {
  return (v << 3) | (v >> 2);
}

export function decodeHiPicture(data: Uint8Array): ImageData | undefined {
  if (data.length < 6) return undefined;
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const xs = dv.getUint16(0, true);
  const ys = dv.getUint16(2, true);
  const mode = dv.getUint16(4, true);
  if ((mode !== 15 && mode !== 16) || !xs || !ys || data.length < 6 + xs * ys * 2) return undefined;
  const image = new ImageData(xs, ys);
  for (let i = 0; i < xs * ys; i++) {
    const c = dv.getUint16(6 + i * 2, true);
    image.data[i * 4] = channel((c >> 10) & 31);
    image.data[i * 4 + 1] = channel((c >> 5) & 31);
    image.data[i * 4 + 2] = channel(c & 31);
    image.data[i * 4 + 3] = 255;
  }
  return image;
}

export function createBackPic(screen: ImageData): ImageData {
  const out = new ImageData(340, 200);
  let skpx = 4;
  let skpy = 5;
  let sy = SCREEN_OFFLINE;
  for (let yp = 0; yp < 200; yp++) {
    let sx = 0;
    for (let xp = 0; xp < 340; xp++) {
      const src = (sy * screen.width + sx) * 4;
      const dst = (yp * 340 + xp) * 4;
      out.data[dst] = screen.data[src] ?? 0;
      out.data[dst + 1] = screen.data[src + 1] ?? 0;
      out.data[dst + 2] = screen.data[src + 2] ?? 0;
      out.data[dst + 3] = 255;
      sx++;
      if (!skpx) skpx = 8;
      else {
        sx++;
        skpx--;
      }
    }
    sy++;
    if (!skpy) skpy = 4;
    else {
      sy++;
      skpy--;
    }
  }
  return out;
}

export function showDesc(ctx: CanvasRenderingContext2D, d: Dialog, assets: DialogAssets, bold: BitmapFont): void {
  bar32(ctx, 0, SCREEN_OFFLINE, 639, SCREEN_OFFLINE + 359, 0);
  putIndexed(ctx, assets.background, 0, SCREEN_OFFLINE);
  if (!d.descript) return;
  let y = DESC_Y;
  for (const line of d.descript) {
    drawBitmapText(ctx, bold, line, DESC_X, y, fontColors(DESC_COLOR1));
    y += textHeight(bold, line);
  }
}

export function redrawDialogText(ctx: CanvasRenderingContext2D, d: Dialog, assets: DialogAssets, bold: BitmapFont): void {
  const bg = assets.background;
  texturedBar(ctx, bg, TEXT_X, TEXT_Y, TEXT_XS, TEXT_YS, TEXT_X, TEXT_Y - SCREEN_OFFLINE);
  if (d.history.length <= d.hisLine) return;
  const unselect = bg.palette[254] ?? 0;
  const select = bg.palette[255] ?? 0;
  let y = TEXT_Y;
  let ys = TEXT_YS;
  for (let i = d.hisLine; i < d.history.length; i++) {
    const line = d.history[i]!;
    const c = line.charAt(0);
    let color: number;
    if (c === 'E') color = NOSHADOW;
    else if (c === 'M') color = NOSHADOW + unselect;
    else if (c.charCodeAt(0) - 48 === d.vybVolba) color = NOSHADOW + select;
    else color = NOSHADOW + unselect;
    drawBitmapText(ctx, bold, line.slice(1), TEXT_X, y, fontColors(color));
    y += TEXT_STEP;
    ys -= TEXT_STEP;
    if (ys < TEXT_STEP) break;
  }
}

export function drawDialogScreen(
  ctx: CanvasRenderingContext2D,
  d: Dialog,
  assets: DialogAssets,
  bold: BitmapFont,
  backPic: ImageData | null,
  otherDraw: () => void,
  anim?: ImageData | null,
): void {
  showDesc(ctx, d, assets, bold);
  otherDraw();
  const pic = d.backPicEnable ? backPic : d.picture ? assets.picture(d.picture) : undefined;
  if (pic) ctx.putImageData(pic, PIC_X, PIC_Y);
  if (anim) ctx.putImageData(anim, PIC_X, PIC_Y);
  redrawDialogText(ctx, d, assets, bold);
}

export function dialogTextAt(x: number, y: number): number | null {
  if (x < TEXT_X || x > TEXT_X + TEXT_XS || y < TEXT_Y || y > TEXT_Y + TEXT_YS) return null;
  return y - TEXT_Y;
}
