import { drawAlignedText, drawBitmapText, fontColors, FONT_TSHADOW, rgb555, type BitmapFont, type FontColors } from '../gfx/bitmap-font';
import { putIndexed, type IndexedImage } from '../gui/primitives';

export const SCREEN_OFFLINE = 17;
export const TIMERSPEED = 25;
export const CHECK_BOX_ANIM = 6;
export const SETUP_COL2 = rgb555(31, 31, 16) | FONT_TSHADOW;
const COLOR_TOPBAR: FontColors = [0, rgb555(22, 14, 4), rgb555(24, 16, 6), rgb555(25, 17, 7), 0, 0, 0];
const TEXT_X = [75, 75, 435, 435, 434, 535, 535, 535, 434, 434, 434, 434, 434, 35, 410, 510];
const TEXT_Y = [275, 305, 65, 95, 125, 65, 95, 125, 185, 215, 245, 275, 305, 235, 40, 40];
const TEXT_C = [53, 99, 56, 57, 58, 56, 57, 58, 140, 141, 142, 143, 144, 51, 55, 59];

export interface GameSettings {
  swap: boolean;
  outFilter: boolean;
  zoomSpeed: number;
  turnSpeed: number;
  showNames: boolean;
  enableSort: boolean;
  autoattack: boolean;
  autosave: boolean;
  fastBattle: boolean;
  gvolume: number;
  music: number;
  gfx: number;
  trebl: number;
  bass: number;
  timerspeed: number;
}

export function defaultSettings(): GameSettings {
  return { swap: false, outFilter: false, zoomSpeed: 1, turnSpeed: 1, showNames: false, enableSort: false, autoattack: false, autosave: true, fastBattle: false, gvolume: 256, music: 64, gfx: 256, trebl: 0, bass: 0, timerspeed: TIMERSPEED };
}

export interface SetupAssets {
  desktop: IndexedImage;
  checkbox: IndexedImage;
  slider: IndexedImage;
  ok: IndexedImage;
  bold: BitmapFont;
  tiny: BitmapFont;
}

export interface SetupObject {
  id: number;
  kind: 'checkbox' | 'slider' | 'ok';
  x: number;
  y: number;
  xs: number;
  ys: number;
  value: number;
  range?: number;
}

export interface SetupScreen {
  objects: SetupObject[];
  labels: { text: string; x: number; y: number }[];
  okText: string;
}

const SLIDER_FIELDS = ['gvolume', 'music', 'gfx', 'trebl', 'bass'] as const;

function abs(x: number, y: number): { x: number; y: number } {
  return { x, y: y + SCREEN_OFFLINE };
}

export function newSetup(s: GameSettings, texty: ReadonlyMap<number, string>): SetupScreen {
  const objects: SetupObject[] = [];
  const checkbox = (id: number, x: number, y: number, xs: number, on: boolean) => objects.push({ id, kind: 'checkbox', ...abs(x, y), xs, ys: 20, value: on ? 1 : 0 });
  checkbox(10, 50, 270, 190, s.swap);
  checkbox(20, 50, 300, 190, s.outFilter);
  for (let i = 0; i < 3; i++) checkbox(30 + i * 10, 410, 60 + i * 30, 90, s.zoomSpeed === i);
  for (let i = 0; i < 3; i++) checkbox(60 + i * 10, 510, 60 + i * 30, 90, s.turnSpeed === i);
  const flags = [s.showNames, s.enableSort, s.autoattack, s.autosave, s.fastBattle];
  for (let i = 0; i < 5; i++) checkbox((i + 9) * 10, 410, 180 + i * 30, 190, flags[i]!);
  const labels = TEXT_C.map((c, i) => ({ text: texty.get(c) ?? '', ...abs(TEXT_X[i]!, TEXT_Y[i]! - 1) }));
  SLIDER_FIELDS.forEach((field, i) => objects.push({ id: 200 + i * 10, kind: 'slider', ...abs(50 + i * 60, 30), xs: 30, ys: 200, value: s[field], range: field === 'music' ? 127 : 255 }));
  objects.push({ id: 250, kind: 'slider', ...abs(50 + 5 * 60, 30), xs: 30, ys: 200, value: s.timerspeed > TIMERSPEED ? 0 : TIMERSPEED - s.timerspeed, range: TIMERSPEED - 1 });
  objects.push({ id: 300, kind: 'ok', ...abs(559, 336), xs: 81, ys: 21, value: 0 });
  return { objects, labels, okText: texty.get(174) ?? '' };
}

function find(screen: SetupScreen, id: number): SetupObject {
  return screen.objects.find((o) => o.id === id)!;
}

export function drawSetup(ctx: CanvasRenderingContext2D, screen: SetupScreen, assets: SetupAssets): void {
  putIndexed(ctx, assets.desktop, 0, SCREEN_OFFLINE);
  const colors = fontColors(SETUP_COL2);
  for (const o of screen.objects) {
    const y2 = o.y + o.ys;
    if (o.kind === 'checkbox') {
      const w = assets.checkbox.width;
      putIndexed(ctx, assets.checkbox, o.x, o.y, (CHECK_BOX_ANIM - (o.value >> 1)) * 20, w, w);
    } else if (o.kind === 'slider') {
      const pic = assets.slider;
      const total = y2 - o.y - pic.height;
      putIndexed(ctx, pic, o.x, y2 - pic.height - Math.trunc((o.value * total) / o.range!));
    } else {
      if (o.value) putIndexed(ctx, assets.ok, o.x, o.y);
    }
  }
  for (const l of screen.labels) drawBitmapText(ctx, assets.bold, l.text, l.x, l.y, colors);
  const ok = find(screen, 300);
  drawAlignedText(ctx, assets.tiny, screen.okText, (ok.x + 10 + ok.x + ok.xs) >> 1, (ok.y + ok.y + ok.ys) >> 1, 1, 1, COLOR_TOPBAR);
}

export function animateCheckbox(screen: SetupScreen, firstId: number, lastId: number, step: number): boolean {
  let changed = false;
  for (let i = firstId; i <= lastId; i += step) {
    const o = screen.objects.find((x) => x.id === i);
    if (!o) continue;
    const pos = o.value >> 1;
    if (o.value & 1 && pos < CHECK_BOX_ANIM) {
      o.value += 2;
      changed = true;
    } else if (~o.value & 1 && pos > 0) {
      o.value -= 2;
      changed = true;
    }
  }
  return changed;
}

export function setupObjectAt(screen: SetupScreen, x: number, y: number): SetupObject | null {
  for (const o of screen.objects) if (x >= o.x && x <= o.x + o.xs && y >= o.y && y <= o.y + o.ys) return o;
  return null;
}

export function sliderValue(o: SetupObject, y: number, picHeight: number): number {
  const total = o.ys - picHeight;
  const ypos = y - o.y + (picHeight >> 1);
  const v = Math.trunc(((o.ys - ypos) * o.range!) / total);
  return Math.max(0, Math.min(o.range!, v));
}

export function clickCheckbox(screen: SetupScreen, o: SetupObject, s: GameSettings): void {
  o.value ^= 1;
  if (o.id >= 30 && o.id < 60) {
    for (let i = 30; i < 60; i += 10) find(screen, i).value = (find(screen, i).value & ~1) | (i === o.id ? 1 : 0);
    s.zoomSpeed = (o.id - 30) / 10;
  } else if (o.id >= 60 && o.id < 90) {
    for (let i = 60; i < 90; i += 10) find(screen, i).value = (find(screen, i).value & ~1) | (i === o.id ? 1 : 0);
    s.turnSpeed = (o.id - 60) / 10;
  } else if (o.id === 10) s.swap = (o.value & 1) === 1;
  else if (o.id === 20) s.outFilter = (o.value & 1) === 1;
}

export function changeSlider(o: SetupObject, s: GameSettings): void {
  if (o.id === 250) s.timerspeed = TIMERSPEED - o.value;
  else s[SLIDER_FIELDS[o.id / 10 - 20]!] = o.value;
}

export function unwireSetup(screen: SetupScreen, s: GameSettings): void {
  s.showNames = (find(screen, 90).value & 1) === 1;
  s.enableSort = (find(screen, 100).value & 1) === 1;
  s.autoattack = (find(screen, 110).value & 1) === 1;
  s.autosave = (find(screen, 120).value & 1) === 1;
  s.fastBattle = (find(screen, 130).value & 1) === 1;
}
