import { MGIF_COPY, MGIF_DELTA, MGIF_LZW, MGIF_PAL, MGIF_SOUND, parseMgif } from './mgif';
import { ANIM_HEIGHT, ANIM_WIDTH, lzwDecode, showDelta, showFull } from './mgif-play';
import { drawAlignedText, fontColors, textHeight, type BitmapFont } from '../gfx/bitmap-font';
import { bar32 } from '../gui/primitives';
import type { SoundDevice } from '../audio/sound-device';

export const VIDEO_SOUND_FREQ = 22050;
export const VIDEO_SOUND_BUFFER = 226 * 1024;
export const VIDEO_SOUND_WRITE_POS = 65536;
const VIDEO_HEIGHT = 360;
const SOUND_WAIT_MS = 5;

export function rgb888(r: number, g: number, b: number): number {
  return ((r << 7) & 0x7c00) | ((g << 2) & 0x3e0) | (b >> 3);
}

function avgPixels(a: number, b: number): number {
  return ((a & 0x7bde) + (b & 0x7bde)) >> 1;
}

export function stretchImageHQ(src: Uint16Array, trg: Uint16Array, offset: number, linelen: number): void {
  const xs = ANIM_WIDTH;
  const ys = ANIM_HEIGHT;
  let row = offset;
  for (let y = 0; y < ys; y++) {
    for (let x = 0; x < xs; x++) trg[row + 2 * x] = src[y * xs + x]!;
    row += 2 * linelen;
  }
  row = offset;
  for (let y = 0; y < ys; y++) {
    for (let x = 0; x < xs - 1; x++) {
      const n1 = trg[row + 2 * x]!;
      const n2 = trg[row + 2 * x + 2]!;
      const n3 = x > 0 ? trg[row + 2 * x - 2]! : n1;
      const n4 = x < xs - 2 ? trg[row + 2 * x + 2]! : n2;
      trg[row + 2 * x + 1] = avgPixels(avgPixels(n1, n2), avgPixels(n3, n4));
    }
    row += 2 * linelen;
  }
  row = offset;
  for (let y = 0; y < ys - 1; y++) {
    for (let x = 0; x < 2 * xs; x++) {
      const n1 = trg[row + x]!;
      const n2 = trg[row + x + 2 * linelen]!;
      const n3 = y > 1 ? trg[row + x - 2 * linelen]! : n1;
      const n4 = y < ys - 2 ? trg[row + x + 4 * linelen]! : n2;
      trg[row + x + linelen] = avgPixels(avgPixels(avgPixels(n1, n2), avgPixels(n3, n4)), 0);
    }
    row += 2 * linelen;
  }
}

function channel(v: number): number {
  return (v << 3) | (v >> 2);
}

export function screenToImage(screen: Uint16Array, y: number, height: number): ImageData {
  const out = new ImageData(640, height);
  for (let i = 0; i < 640 * height; i++) {
    const c = screen[y * 640 + i]!;
    out.data[i * 4] = channel((c >> 10) & 31);
    out.data[i * 4 + 1] = channel((c >> 5) & 31);
    out.data[i * 4 + 2] = channel(c & 31);
    out.data[i * 4 + 3] = 255;
  }
  return out;
}

export function imageToScreen(image: ImageData, screen: Uint16Array, y: number): void {
  for (let i = 0; i < image.width * image.height; i++) {
    screen[y * 640 + i] = ((image.data[i * 4]! >> 3) << 10) | ((image.data[i * 4 + 1]! >> 3) << 5) | (image.data[i * 4 + 2]! >> 3);
  }
}

export class TitleShow {
  private lasty = 478;

  constructor(
    private readonly titles: ReadonlyMap<number, string>,
    private readonly font: BitmapFont,
  ) {}

  show(ctx: CanvasRenderingContext2D, frame: number): void {
    if (frame < 2) this.lasty = 478;
    const title = this.titles.get(frame);
    if (title === undefined) return;
    const h = textHeight(this.font, title) + 2;
    let y = 479 - 2 * h;
    const yt = y;
    bar32(ctx, 0, this.lasty, 639, 479, 0);
    const colors = fontColors(rgb888(200, 200, 200));
    const nl = title.indexOf('\n');
    const first = nl === -1 ? title : title.slice(0, nl);
    drawAlignedText(ctx, this.font, first, 320, y, 1, 0, colors);
    if (nl !== -1) {
      y += h;
      drawAlignedText(ctx, this.font, title.slice(nl + 1), 320, y, 1, 0, colors);
    }
    this.lasty = yt;
  }
}

export interface VideoOptions {
  posy: number;
  titles?: ReadonlyMap<number, string> | null;
  titleFont?: BitmapFont;
  sound?: SoundDevice | null;
  target?: Window;
  onFrame?: (frame: number) => boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function playAnimation(ctx: CanvasRenderingContext2D, data: Uint8Array | null, opts: VideoOptions): Promise<void> {
  const sound = opts.sound ?? null;
  sound?.changeMusic(null);
  if (!data) return;
  const file = parseMgif(data);
  if (!file) return;
  const target = opts.target ?? window;
  let skip = false;
  const onKey = (e: KeyboardEvent): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
    skip = true;
  };
  target.addEventListener('keydown', onKey, { capture: true });
  const screen = new Uint16Array(640 * 480);
  imageToScreen(ctx.getImageData(0, opts.posy, 640, VIDEO_HEIGHT), screen, opts.posy);
  const picture = new Uint16Array(ANIM_WIDTH * ANIM_HEIGHT);
  const lzw = new Uint8Array(64000 + 1024);
  const paleta = new Uint16Array(256);
  const accnums = new Int16Array(2);
  const writepos = { v: VIDEO_SOUND_WRITE_POS };
  const titles = opts.titles && opts.titleFont ? new TitleShow(opts.titles, opts.titleFont) : null;
  sound?.prepareVideoSound(VIDEO_SOUND_FREQ, VIDEO_SOUND_BUFFER);
  const header = file.header;
  const show = (act: number, chunk: Uint8Array): void => {
    if (act === MGIF_DELTA) showDelta(picture, chunk, paleta);
    else showFull(picture, chunk, paleta);
  };
  try {
    for (let curFrame = 0; curFrame < header.frames; ) {
      let waited = false;
      let scrSav: Uint8Array | null = null;
      let scrAct = -1;
      for (const chunk of file.frames[curFrame] ?? []) {
        if (chunk.type === MGIF_LZW || chunk.type === MGIF_DELTA) {
          lzwDecode(chunk.data, lzw);
          scrSav = lzw;
          scrAct = chunk.type;
        } else if (chunk.type === MGIF_COPY) {
          scrSav = chunk.data;
          scrAct = chunk.type;
        } else if (chunk.type === MGIF_PAL) {
          for (let i = 0; i < 256; i++) paleta[i] = (chunk.data[i * 2] ?? 0) | ((chunk.data[i * 2 + 1] ?? 0) << 8);
        } else if (chunk.type === MGIF_SOUND && sound) {
          while (!sound.loadNextVideoFrame(chunk.data, header.amplTable, accnums, writepos)) {
            if (skip) break;
            waited = true;
            await sleep(SOUND_WAIT_MS);
          }
        }
      }
      if (scrAct !== -1 && scrSav) show(scrAct, scrSav);
      curFrame++;
      stretchImageHQ(picture, screen, opts.posy * 640, 640);
      ctx.putImageData(screenToImage(screen, opts.posy, VIDEO_HEIGHT), 0, opts.posy);
      titles?.show(ctx, curFrame);
      if (skip || opts.onFrame?.(curFrame)) break;
      if (!waited) await sleep(0);
      if (skip) break;
    }
  } finally {
    target.removeEventListener('keydown', onKey, { capture: true });
    sound?.doneVideoSound();
  }
}
