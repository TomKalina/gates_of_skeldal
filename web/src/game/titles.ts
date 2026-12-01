import { drawGlyphs16, glyphSize, rgb555, type BitmapFont, type FontColors } from '../gfx/bitmap-font';
import { BGSWITCHBIT } from '../video/mgif-play';
import { rgb888, screenToImage } from '../video/video-player';
import { bar32 } from '../gui/primitives';
import { effectShow, offscreen, waitTimer } from '../gui/effect-show';

export const TITLE_CENTER = 0;
export const TITLE_HEAD = 1;
export const TITLE_NAME = 2;
export const TITLE_TEXT = 3;
export const TITLE_KONEC = 4;

const PITCH = 640;
let titleLine = 0;
const SCROLL_TOP = 60;
const SCROLL_LINES = 360;

export interface TitleFonts {
  big: BitmapFont;
  bold: BitmapFont;
}

export class TitleReader {
  private pos = 0;

  constructor(private readonly data: Uint8Array | null) {}

  next(): Uint8Array {
    const d = this.data;
    if (!d || this.pos >= d.length) return Uint8Array.from([0x2a, 0x4b, 0x4f, 0x4e, 0x45, 0x43]);
    let end = d.indexOf(0x0a, this.pos);
    end = end === -1 ? d.length : end + 1;
    if (end - this.pos > 79) end = this.pos + 79;
    let line = d.subarray(this.pos, end);
    this.pos = end;
    const nl = line.indexOf(0x0a);
    if (nl !== -1) line = line.subarray(0, nl);
    const cr = line.indexOf(0x0d);
    if (cr !== -1) line = line.subarray(0, cr);
    return line;
  }
}

function ascii(bytes: Uint8Array): string {
  return String.fromCharCode(...bytes);
}

function textHeightBytes(font: BitmapFont, codes: Uint8Array): number {
  let h = 0;
  for (const c of codes) h = Math.max(h, glyphSize(font, c).height);
  return h;
}

function textWidthBytes(font: BitmapFont, codes: Uint8Array): number {
  let w = 0;
  for (const c of codes) w += glyphSize(font, c).width;
  return w;
}

function bar16(target: Uint16Array, x1: number, y1: number, x2: number, y2: number, color: number): void {
  for (let y = Math.max(0, y1); y <= Math.min(479, y2); y++) target.fill(color, y * PITCH + Math.max(0, x1), y * PITCH + Math.min(639, x2) + 1);
}

function titleColors(color: number): FontColors {
  const c = color & ~0x20 & 0xffff;
  return [0, c, c, c, c, 0, 0];
}

export class Titles {
  readonly screen = new Uint16Array(PITCH * 480);
  readonly buffer2 = new Uint16Array(PITCH * 480);
  readonly titleLines = new Int32Array(640 * 2);
  mode = TITLE_CENTER;
  speedscroll = 4;
  end = false;
  lcounter = 1;
  private font: BitmapFont;
  private titlefont: BitmapFont;
  private colors: FontColors;

  constructor(
    private readonly reader: TitleReader,
    private readonly fonts: TitleFonts,
    private readonly picture: Uint16Array,
  ) {
    this.screen.fill(BGSWITCHBIT);
    this.buffer2.fill(BGSWITCHBIT);
    this.screen.set(picture.subarray(0, PITCH * 480));
    this.font = fonts.big;
    this.titlefont = fonts.big;
    this.colors = titleColors(rgb888(158, 210, 25));
    this.colors = [this.colors[0]!, 0, ...this.colors.slice(2)];
  }

  private setFont(font: BitmapFont, color: number): void {
    this.font = font;
    this.colors = titleColors(color);
  }

  insertNextLine(ztrata: number): number {
    let ll = -1;
    let c: Uint8Array = new Uint8Array(0);
    do {
      if (this.mode !== TITLE_KONEC) c = this.reader.next();
      else c = new Uint8Array(0);
      if (c[0] === 0x2a) {
        const cmd = ascii(c).toUpperCase();
        const arg = cmd.slice(1);
        if (arg === 'HEAD') {
          this.mode = TITLE_HEAD;
          this.setFont(this.titlefont, rgb888(146, 187, 142));
        } else if (arg === 'NAME') {
          this.mode = TITLE_NAME;
          this.setFont(this.titlefont, rgb888(186, 227, 182));
        } else if (arg === 'CENTER') {
          this.mode = TITLE_CENTER;
          this.setFont(this.titlefont, rgb888(255, 248, 240));
        } else if (arg === 'TEXT') {
          this.mode = TITLE_TEXT;
          this.setFont(this.titlefont, rgb888(255, 248, 240));
        } else if (arg === 'KONEC') {
          this.mode = TITLE_KONEC;
        } else if (arg.startsWith('LINE')) {
          const n = parseInt(cmd.slice(5), 10);
          if (!Number.isNaN(n)) titleLine = n;
        } else if (arg.startsWith('SMALL')) this.titlefont = this.fonts.bold;
        else if (arg.startsWith('BIG')) this.titlefont = this.fonts.big;
        else if (arg.startsWith('SPEED')) {
          const n = parseInt(cmd.slice(6), 10);
          if (!Number.isNaN(n)) this.speedscroll = n;
        }
      } else {
        ll = textHeightBytes(this.font, c);
        if (ll === 0) ll = textHeightBytes(this.font, Uint8Array.of(0x57));
        if (ll < titleLine) ll = titleLine;
        const y = 360 + ztrata;
        bar16(this.buffer2, 0, y, 639, y + ll, BGSWITCHBIT);
        let x = 0;
        switch (this.mode) {
          case TITLE_TEXT:
          case TITLE_HEAD:
            x = 50;
            break;
          case TITLE_NAME:
            x = 100;
            break;
          case TITLE_CENTER:
            x = 320 - (textWidthBytes(this.font, c) >> 1);
            break;
        }
        const colors = [rgb555(0, 0, 1), ...this.colors.slice(1)];
        drawGlyphs16(this.buffer2, PITCH, this.font, c, x, y, colors);
      }
    } while (c[0] === 0x2a);
    if (this.mode === TITLE_KONEC) ll = -1;
    return ll;
  }

  scanLines(start: number, poc: number): void {
    for (let n = 0; n < poc; n++, start++) {
      const row = start * PITCH;
      let first = 0;
      let last = 0;
      let i = 0;
      for (; i < 640; i++) if (!(this.buffer2[row + i]! & BGSWITCHBIT)) break;
      if (i !== 640) {
        first = i;
        last = i;
        for (; i < 640; i++) if (!(this.buffer2[row + i]! & BGSWITCHBIT)) last = i;
      }
      first &= ~1;
      if (last) last += 2;
      last &= ~1;
      this.titleLines[start * 2] = first;
      this.titleLines[start * 2 + 1] = last;
    }
  }

  scrollAndCopy(shift: number): void {
    const shiftofs = shift * PITCH;
    const pic = this.picture;
    for (let y = 0; y < SCROLL_LINES; y++) {
      const left = Math.min(this.titleLines[y * 2]!, this.titleLines[y * 2 + 2]!);
      const right = Math.max(this.titleLines[y * 2 + 1]!, this.titleLines[y * 2 + 3]!);
      const sld = y * PITCH;
      const trg = (SCROLL_TOP + y) * PITCH;
      for (let x = left; x <= right; x++) {
        const c = this.buffer2[sld + x + shiftofs]!;
        this.buffer2[sld + x] = c;
        this.screen[trg + x] = c & BGSWITCHBIT ? pic[trg + x]! : c;
      }
    }
  }

  step(skip: number): void {
    if (skip > 10) skip = 10;
    this.scanLines(360, skip);
    this.scrollAndCopy(skip);
    this.titleLines.copyWithin(0, skip * 2);
    this.buffer2.copyWithin(359 * PITCH, (359 + skip) * PITCH, (359 + skip + 40) * PITCH);
    this.lcounter -= skip;
  }

  fill(): void {
    while (this.lcounter <= 0 && !this.end) {
      const c = this.insertNextLine(this.lcounter);
      this.scanLines(360 + this.lcounter, -this.lcounter);
      if (c === -1) {
        this.end = true;
        this.lcounter = 360;
      } else this.lcounter += c;
    }
  }

  finished(): boolean {
    return this.end && this.lcounter <= 0;
  }
}

export interface TitlesEnv {
  ctx: CanvasRenderingContext2D;
  fonts: TitleFonts;
  picture: Uint16Array;
  timerspeed: number;
  target?: Window;
  snapLines?: number;
}

export interface TitlesMusic {
  createPlaylist(list: string | null): void;
  getNextMusicFromPlaylist(): string | null;
  changeMusic(name: string | null): void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function timerValue(timerspeed: number): number {
  return Math.trunc(performance.now() / timerspeed);
}

export function titlesKeyWaiter(target: Window = window): { pressed: () => boolean; wait: () => Promise<void>; dispose: () => void } {
  let pressed = false;
  let wake: (() => void) | null = null;
  const onKey = (e: KeyboardEvent): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
    pressed = true;
    wake?.();
  };
  target.addEventListener('keydown', onKey, { capture: true });
  return {
    pressed: () => pressed,
    wait: () => (pressed ? Promise.resolve() : new Promise<void>((resolve) => (wake = resolve))),
    dispose: () => target.removeEventListener('keydown', onKey, { capture: true }),
  };
}

export async function titles(env: TitlesEnv, data: Uint8Array | null, stop: () => boolean): Promise<void> {
  const { ctx } = env;
  const t = new Titles(new TitleReader(data), env.fonts, env.picture);
  await effectShow(ctx, screenToImage(t.screen, 0, 480));
  let newc = timerValue(env.timerspeed);
  let total = 0;
  while (!(stop() || t.finished())) {
    const counter = timerValue(env.timerspeed);
    let skip = Math.trunc((counter - newc) / t.speedscroll);
    if (env.snapLines !== undefined && skip > env.snapLines - total) skip = env.snapLines - total;
    if (skip > 0) {
      if (skip > 10) skip = 10;
      total += skip;
      newc += skip * t.speedscroll;
      t.step(skip);
      ctx.putImageData(screenToImage(t.screen, SCROLL_TOP, SCROLL_LINES), 0, SCROLL_TOP);
      await waitTimer();
    } else await sleep(5);
    t.fill();
    if (env.snapLines !== undefined && total === env.snapLines) return;
  }
}

export async function runTitles(env: TitlesEnv, data: Uint8Array | null): Promise<void> {
  const keys = titlesKeyWaiter(env.target);
  try {
    await titles(env, data, keys.pressed);
  } finally {
    keys.dispose();
  }
}

async function waitTimerUnits(timerspeed: number, units: number): Promise<void> {
  const start = timerValue(timerspeed);
  while (timerValue(timerspeed) - start < units) await sleep(5);
}

async function blackScreen(ctx: CanvasRenderingContext2D): Promise<void> {
  const back = offscreen(640, 480);
  bar32(back, 0, 0, 639, 479, 0);
  await effectShow(ctx, back.getImageData(0, 0, 640, 480));
}

export async function konecHry(env: TitlesEnv, music: TitlesMusic, playlist: string | null, endtext: Uint8Array | null, titulky: Uint8Array | null): Promise<void> {
  await blackScreen(env.ctx);
  music.createPlaylist(playlist);
  music.changeMusic(music.getNextMusicFromPlaylist());
  await waitTimerUnits(env.timerspeed, 150);
  let keys = titlesKeyWaiter(env.target);
  try {
    await titles(env, endtext, keys.pressed);
  } finally {
    keys.dispose();
  }
  await waitTimer();
  await waitTimer();
  keys = titlesKeyWaiter(env.target);
  try {
    await titles(env, titulky, keys.pressed);
    await keys.wait();
  } finally {
    keys.dispose();
  }
  music.changeMusic(null);
  await blackScreen(env.ctx);
  await waitTimerUnits(env.timerspeed, 150);
}
