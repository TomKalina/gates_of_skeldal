import { drawBitmapText, fontColors, rgb555, textHeight, textWidth, type BitmapFont, type FontColors } from '../gfx/bitmap-font';
import { BAR_COLOR } from '../gui/message-box';
import { domMsEvent, mouseEventType, sendGuiKey, sendGuiMouse } from '../gui/dom-input';
import { Gui, MS_EVENT_MOUSE_MOVE } from '../gui/gui';
import { message } from './interfac-gui';
import { clientToCanvasPoint } from '../platform/canvas-transform';
import { bar32, drawBorder, highlight, transBar32, zalamovani, type IndexedImage } from '../gui/primitives';
import { guiButton, texturedWindow } from './shop-screen';
import { clkLoadMenu, findInClickMap, MS_EVENT_MOUSE_LPRESS, MS_EVENT_MOUSE_RPRESS } from './click-map';

export const SCREEN_OFFLINE = 17;
export const SLOTS_MAX = 10;
export const SLOT_SPACE = 33;
export const SAVE_SLOT_S = 34;
export const LOAD_SLOT_S = 372 + 34;
export const SAVE_SLOT_E = 34 + 203;
export const LOAD_SLOT_E = 372 + 34 + 203;
export const STORY_X = 57;
export const STORY_Y = 50;
export const STORY_XS = 298 - 57;
export const STORY_YS = 302 - 50;
export const SLOT_AUTOSAVE_TEXT = 'auto';
const SELECT_COLOR = rgb555(31, 31, 31);
const NORMAL_COLOR = rgb555(16, 31, 16);
const NOSHADOW_BLACK = 0x8000;

export const SAVELOAD_SAVE = 1;
export const SAVELOAD_LOAD = 0;
export const SAVELOAD_ERROR = 2;
export const SAVELOAD_MENU = 4;

export interface SaveSlot {
  file: string | null;
  name: string;
  autosave: boolean;
}

export interface SaveLoadScreen {
  mode: number;
  clickMode: number;
  force: boolean;
  slots: SaveSlot[];
  topLine: number;
  lastSelect: number;
  story: string[] | null;
  storyPos: number;
  hold: { id: number; x: number; y: number } | null;
}

export interface SaveLoadAssets {
  saveload?: ImageData;
  svitek?: ImageData;
  bold?: BitmapFont;
  litt5?: BitmapFont;
  font6?: BitmapFont;
}

export type SaveLoadAction =
  | { kind: 'none' }
  | { kind: 'redraw' }
  | { kind: 'save'; pos: number }
  | { kind: 'load'; pos: number }
  | { kind: 'close' }
  | { kind: 'switch'; save: boolean }
  | { kind: 'back' }
  | { kind: 'setup' }
  | { kind: 'book' }
  | { kind: 'map' }
  | { kind: 'konec' }
  | { kind: 'sleep' }
  | { kind: 'inventory'; x: number; y: number };

export type StoryReader = (file: string | null) => string | null;

export function openSaveLoad(mode: number, slots: SaveSlot[], emptyName: string): SaveLoadScreen {
  const force = (mode & 1) === 1;
  let list = slots;
  if (mode === SAVELOAD_SAVE) list = [{ file: null, name: emptyName, autosave: false }, ...slots.map((s) => ({ ...s, autosave: false }))];
  return { mode, clickMode: mode, force, slots: list, topLine: 0, lastSelect: -1, story: null, storyPos: 0, hold: null };
}

export function wrapStory(font: BitmapFont, text: string | null): string[] | null {
  if (text === null) return null;
  const ls: string[] = [];
  let pos = 0;
  let size = text.length;
  while (size > 0) {
    let d = pos;
    while (size > 0 && text[d] !== '\r' && text[d] !== '\n') {
      d++;
      size--;
    }
    if (!size) break;
    const line = text.slice(pos, d);
    for (const l of zalamovani(font, line, STORY_XS).lines) {
      if (!l) break;
      ls.push(l);
    }
    pos = d + 1;
    size--;
    if (size > 0 && (text[pos] === '\n' || text[pos] === '\r')) {
      pos++;
      size--;
    }
  }
  return ls;
}

export function storyListCount(story: readonly string[] | null): number {
  if (!story) return 0;
  return story.length - 1 - 20;
}

export function readStory(s: SaveLoadScreen, font: BitmapFont, text: string | null): void {
  s.story = wrapStory(font, text);
  s.storyPos = storyListCount(s.story);
  if (s.storyPos < 0) s.storyPos = 0;
}

export function selectSlot(s: SaveLoadScreen, i: number, font: BitmapFont | undefined, reader: StoryReader): void {
  let rel = i - s.topLine;
  while (rel < 0) {
    s.topLine--;
    rel++;
  }
  while (rel > SLOTS_MAX - 1) {
    s.topLine++;
    rel--;
  }
  if (s.lastSelect !== i) {
    s.lastSelect = i;
    if (i !== -1 && i < s.slots.length && font) readStory(s, font, reader(s.slots[i]!.file));
  }
}

export function brightSlot(s: SaveLoadScreen, yr: number, font: BitmapFont | undefined, reader: StoryReader): number {
  const id = Math.trunc(yr / SLOT_SPACE) + s.topLine;
  selectSlot(s, id, font, reader);
  return id;
}

export function updownScroll(s: SaveLoadScreen, id: number): boolean {
  if (!s.story) return false;
  s.storyPos += id;
  const count = storyListCount(s.story);
  if (s.storyPos > count) s.storyPos = count;
  if (s.storyPos < 0) s.storyPos = 0;
  return true;
}

function drawTextEx(ctx: CanvasRenderingContext2D, font: BitmapFont, text: string, x: number, y: number, colors: FontColors, space: number): void {
  for (const ch of text) {
    drawBitmapText(ctx, font, ch, x, y, colors);
    x += textWidth(font, ch) + space;
  }
}

function placeName(ctx: CanvasRenderingContext2D, s: SaveLoadScreen, i: number, sel: boolean, assets: SaveLoadAssets): void {
  const p = i + s.topLine;
  if (p >= s.slots.length || !assets.bold) return;
  const x = s.force ? SAVE_SLOT_S : LOAD_SLOT_S;
  const slot = s.slots[p]!;
  const colors = fontColors(sel ? SELECT_COLOR : NORMAL_COLOR);
  const w = textWidth(assets.bold, slot.name);
  let spc = 0;
  if (w > 210) {
    const extra = Math.trunc((w - 210) / [...slot.name].length);
    spc = -extra - 1;
  }
  const z = i * SLOT_SPACE + 21 + SCREEN_OFFLINE;
  drawTextEx(ctx, assets.bold, slot.name, x, z, colors, spc);
  if (slot.autosave && assets.litt5) {
    const ax = x + 204 + SLOT_AUTOSAVE_TEXT.length - textWidth(assets.litt5, SLOT_AUTOSAVE_TEXT);
    const ay = z - (textHeight(assets.litt5, SLOT_AUTOSAVE_TEXT) >> 1);
    drawTextEx(ctx, assets.litt5, SLOT_AUTOSAVE_TEXT, ax, ay, colors, -1);
  }
}

function drawStoryBar(ctx: CanvasRenderingContext2D, s: SaveLoadScreen, assets: SaveLoadAssets): void {
  if (!s.story || !assets.font6) return;
  const x = s.force ? STORY_X + 274 : STORY_X;
  let y = SCREEN_OFFLINE + STORY_Y;
  let ys = STORY_YS;
  const colors = fontColors(NOSHADOW_BLACK);
  for (let i = s.storyPos; i < s.story.length; i++) {
    const line = s.story[i]!;
    const h = textHeight(assets.font6, line);
    if (ys < 2 * h) break;
    drawBitmapText(ctx, assets.font6, line, x, y, colors);
    ys -= h;
    y += h;
  }
}

export function drawSaveLoad(ctx: CanvasRenderingContext2D, s: SaveLoadScreen, assets: SaveLoadAssets): void {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 17, 640, 361);
  if (s.force) {
    if (assets.saveload) ctx.putImageData(assets.saveload, 0, SCREEN_OFFLINE);
    if (assets.svitek) ctx.putImageData(assets.svitek, 274, SCREEN_OFFLINE);
  } else {
    if (assets.svitek) ctx.putImageData(assets.svitek, 0, SCREEN_OFFLINE);
    if (assets.saveload) ctx.putImageData(assets.saveload, 372, SCREEN_OFFLINE);
  }
  for (let i = 0; i < SLOTS_MAX; i++) placeName(ctx, s, i, i + s.topLine === s.lastSelect, assets);
  drawStoryBar(ctx, s, assets);
}

interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function inRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2;
}

function scrollRect(s: SaveLoadScreen, id: number): Rect {
  const dx = s.mode === SAVELOAD_SAVE ? 274 : 0;
  return id < 0 ? { x1: 59 + dx, y1: 14 + SCREEN_OFFLINE, x2: 306 + dx, y2: 46 + SCREEN_OFFLINE } : { x1: 59 + dx, y1: 310 + SCREEN_OFFLINE, x2: 306 + dx, y2: 332 + SCREEN_OFFLINE };
}

function slotRect(s: SaveLoadScreen): Rect {
  return s.force ? { x1: SAVE_SLOT_S, y1: SCREEN_OFFLINE, x2: SAVE_SLOT_E, y2: 350 } : { x1: LOAD_SLOT_S, y1: SCREEN_OFFLINE, x2: LOAD_SLOT_E, y2: 350 };
}

const TOP_BUTTONS: { rect: Rect; kind: 'map' | 'book' | 'setup' | 'konec' | 'sleep' }[] = [
  { rect: { x1: 337, y1: 0, x2: 357, y2: 14 }, kind: 'map' },
  { rect: { x1: 291, y1: 0, x2: 313, y2: 14 }, kind: 'book' },
  { rect: { x1: 87, y1: 0, x2: 142, y2: 14 }, kind: 'setup' },
  { rect: { x1: 30, y1: 0, x2: 85, y2: 14 }, kind: 'konec' },
];
const SAVE_BUTTON: Rect = { x1: 147, y1: 0, x2: 205, y2: 14 };
const LOAD_BUTTON: Rect = { x1: 207, y1: 0, x2: 265, y2: 14 };
const SLEEP_BUTTON: Rect = { x1: 267, y1: 0, x2: 289, y2: 15 };
const INVENTORY_RECT: Rect = { x1: 54, y1: 378, x2: 497, y2: 479 };
const KONEC_RECT: Rect = { x1: 30, y1: 0, x2: 85, y2: 14 };

export function saveLoadMouseMove(s: SaveLoadScreen, x: number, y: number, font: BitmapFont | undefined, reader: StoryReader): boolean {
  if (s.hold) {
    s.hold.x = x;
    s.hold.y = y;
  }
  if (!inRect(slotRect(s), x, y)) return false;
  const before = s.lastSelect;
  brightSlot(s, y - SCREEN_OFFLINE - 18, font, reader);
  return before !== s.lastSelect;
}

function slotClick(s: SaveLoadScreen, y: number, font: BitmapFont | undefined, reader: StoryReader): SaveLoadAction {
  const id = brightSlot(s, y - SCREEN_OFFLINE - 18, font, reader);
  if (s.mode === SAVELOAD_SAVE) return id >= 0 ? { kind: 'save', pos: id } : { kind: 'redraw' };
  if (id >= 0 && id < s.slots.length) return { kind: 'load', pos: id };
  return { kind: 'redraw' };
}

function scrollClick(s: SaveLoadScreen, x: number, y: number): SaveLoadAction | null {
  for (const id of [-1, 1]) {
    if (!inRect(scrollRect(s, id), x, y)) continue;
    if (!updownScroll(s, id)) return { kind: 'none' };
    s.hold = { id, x, y };
    return { kind: 'redraw' };
  }
  return null;
}

export function saveLoadMouseDown(s: SaveLoadScreen, x: number, y: number, button: number, font: BitmapFont | undefined, reader: StoryReader): SaveLoadAction {
  const left = button === 0;
  const right = button === 2;
  if (s.clickMode === SAVELOAD_ERROR || s.clickMode === SAVELOAD_MENU) {
    if (left) {
      const sc = scrollClick(s, x, y);
      if (sc) return sc;
      if (inRect(slotRect(s), x, y)) return slotClick(s, y, font, reader);
      if (s.clickMode === SAVELOAD_ERROR && inRect(KONEC_RECT, x, y)) return { kind: 'back' };
    }
    if (s.clickMode === SAVELOAD_MENU && right) return { kind: 'back' };
    return { kind: 'none' };
  }
  if (left && inRect(slotRect(s), x, y)) return slotClick(s, y, font, reader);
  if (left) {
    const sc = scrollClick(s, x, y);
    if (sc) return sc;
  }
  if ((left || right) && inRect(INVENTORY_RECT, x, y)) return { kind: 'inventory', x, y };
  if (left) {
    for (const b of TOP_BUTTONS) if (inRect(b.rect, x, y)) return { kind: b.kind };
    if (s.force && inRect(LOAD_BUTTON, x, y)) return { kind: 'switch', save: false };
    if (!s.force && inRect(SAVE_BUTTON, x, y)) return { kind: 'switch', save: true };
    if (inRect(SLEEP_BUTTON, x, y)) return { kind: 'sleep' };
  }
  if (right) return { kind: 'close' };
  return { kind: 'none' };
}

export function saveLoadMouseUp(s: SaveLoadScreen): void {
  s.hold = null;
}

export function saveLoadHoldTick(s: SaveLoadScreen): boolean {
  const h = s.hold;
  if (!h) return false;
  if (!inRect(scrollRect(s, h.id), h.x, h.y) || !updownScroll(s, h.id)) {
    s.hold = null;
    return false;
  }
  return true;
}

export function saveLoadKey(s: SaveLoadScreen, code: string, font: BitmapFont | undefined, reader: StoryReader): SaveLoadAction {
  if (s.mode === SAVELOAD_ERROR) return { kind: 'none' };
  const menu = s.mode === SAVELOAD_MENU;
  switch (code) {
    case 'Escape':
      return menu ? { kind: 'back' } : { kind: 'close' };
    case 'KeyW':
    case 'ArrowUp':
      if (s.lastSelect > 0) selectSlot(s, s.lastSelect - 1, font, reader);
      return { kind: 'redraw' };
    case 'KeyS':
    case 'ArrowDown':
      if (s.lastSelect < s.slots.length - 1) selectSlot(s, s.lastSelect + 1, font, reader);
      return { kind: 'redraw' };
    case 'Enter':
    case 'NumpadEnter':
      if (menu) return s.lastSelect >= 0 && s.lastSelect < s.slots.length ? { kind: 'load', pos: s.lastSelect } : { kind: 'none' };
      if (s.lastSelect >= 0) return s.force ? { kind: 'save', pos: s.lastSelect } : { kind: 'load', pos: s.lastSelect };
      return { kind: 'none' };
  }
  if (menu) return { kind: 'none' };
  switch (code) {
    case 'F2':
      return s.force ? { kind: 'close' } : { kind: 'switch', save: true };
    case 'F3':
      return !s.force ? { kind: 'close' } : { kind: 'switch', save: false };
    case 'F1':
      return { kind: 'setup' };
    case 'F6':
      return { kind: 'book' };
  }
  return { kind: 'none' };
}

export const ASK_WIN = { x: 170, y: 130, xs: 300, ys: 100 };
export const ASK_INPUT = { x: 180, y: 160, xs: 270, ys: 13 };
export const ASK_CANCEL = { id: 20, x: 390, y: 190, xs: 60, ys: 20 };
export const ASK_OK = { id: 30, x: 320, y: 190, xs: 60, ys: 20 };
export const ASK_REMOVE = { id: 40, x: 180, y: 190, xs: 70, ys: 20 };
export const ASK_INPUT_ID = 10;
const WHITE = rgb555(31, 31, 31);

export interface AskSaveDialog {
  text: string;
  cursor: number;
  start: number;
  clear: boolean;
  len: number;
  allowRemove: boolean;
  pressed: number | null;
  cursorOn: boolean;
  focus: number;
}

export function openAskSave(name: string, nameSize: number, allowRemove: boolean): AskSaveDialog {
  return { text: name, cursor: 0, start: 0, clear: true, len: nameSize - 1, allowRemove, pressed: null, cursorOn: false, focus: ASK_INPUT_ID };
}

function charWidth(font: BitmapFont, ch: string): number {
  return textWidth(font, ch) & 0xff;
}

function cursorTick(d: AskSaveDialog, font: BitmapFont, xs: number): number {
  const chars = [...d.text];
  let xpos = 0;
  do {
    xpos = 0;
    for (let i = d.start; i < d.cursor; i++) {
      const w = charWidth(font, chars[i] ?? '');
      xpos += w === 0 ? 1 : w;
    }
    if (xpos >= xs) d.start++;
    if (xpos === 0) d.start--;
    if (d.start < 0) d.start = 0;
  } while ((xpos === 0 || xpos >= xs) && d.cursor);
  return xpos;
}

export function inputLineKey(d: AskSaveDialog, key: string, font: BitmapFont, xs: number): void {
  const chars = [...d.text];
  const slen = chars.length;
  switch (key) {
    case 'ArrowRight':
      if (d.cursor < slen) d.cursor++;
      break;
    case 'ArrowLeft':
      if (d.cursor > 0) d.cursor--;
      break;
    case 'Delete':
      if (d.cursor < slen) chars.splice(d.cursor, 1);
      break;
    case 'Home':
      d.cursor = 0;
      break;
    case 'End':
      d.cursor = slen;
      break;
    case 'Backspace':
      if (d.cursor > 0) {
        chars.splice(d.cursor - 1, 1);
        d.cursor--;
      }
      break;
    default:
      if ([...key].length === 1 && key >= ' ' && (slen < d.len || d.clear)) {
        if (d.clear) {
          chars.length = 0;
          d.cursor = 0;
        }
        chars.splice(d.cursor, 0, key);
        d.cursor++;
      }
  }
  d.text = chars.join('');
  if (!d.cursor) d.start = 0;
  cursorTick(d, font, xs);
  d.cursorOn = true;
  d.clear = false;
}

export function askSaveKey(d: AskSaveDialog, e: { key: string; code?: string }, font: BitmapFont): 'ok' | 'cancel' | null {
  if (e.key === 'Enter') return 'ok';
  if (e.key === 'Escape') return 'cancel';
  if (d.focus === ASK_INPUT_ID) inputLineKey(d, e.key, font, ASK_INPUT.xs);
  if (e.code === 'Tab') askSaveFocus(d, askSaveNextId(d, e.key === 'Tab' ? 1 : -1));
  return null;
}

function askSaveIds(d: AskSaveDialog): number[] {
  return d.allowRemove ? [ASK_INPUT_ID, ASK_CANCEL.id, ASK_OK.id, ASK_REMOVE.id] : [ASK_INPUT_ID, ASK_CANCEL.id, ASK_OK.id];
}

function askSaveNextId(d: AskSaveDialog, step: number): number {
  const ids = askSaveIds(d);
  return ids[(ids.indexOf(d.focus) + step + ids.length) % ids.length]!;
}

function askSaveRect(id: number): { x: number; y: number; xs: number; ys: number } {
  return id === ASK_INPUT_ID ? ASK_INPUT : id === ASK_CANCEL.id ? ASK_CANCEL : id === ASK_OK.id ? ASK_OK : ASK_REMOVE;
}

function inAskSaveObject(id: number, x: number, y: number): boolean {
  const r = askSaveRect(id);
  return x >= r.x && x <= r.x + r.xs && y >= r.y && y <= r.y + r.ys;
}

export function askSaveObjectAt(d: AskSaveDialog, x: number, y: number): number | null {
  return askSaveIds(d).find((id) => inAskSaveObject(id, x, y)) ?? null;
}

export function askSaveFocus(d: AskSaveDialog, id: number): void {
  if (d.focus === ASK_INPUT_ID) {
    d.cursor = 0;
    d.start = 0;
    d.cursorOn = false;
  } else d.pressed = null;
  d.focus = id;
  if (id === ASK_INPUT_ID) {
    d.cursor = 0;
    d.clear = true;
  } else d.pressed = null;
}

function askSaveObjectPress(d: AskSaveDialog, x: number, button: number, font: BitmapFont): void {
  if (button !== 0) return;
  if (d.focus !== ASK_INPUT_ID) {
    d.pressed = d.focus;
    return;
  }
  const chars = [...d.text];
  const msx = x - ASK_INPUT.x;
  let xpos = 0;
  for (d.cursor = d.start; d.cursor < chars.length; d.cursor++) {
    xpos += charWidth(font, chars[d.cursor]!);
    if (xpos > msx) break;
  }
  d.cursorOn = false;
}

export function askSaveMouseDown(d: AskSaveDialog, x: number, y: number, button: number, font: BitmapFont): void {
  if (inAskSaveObject(d.focus, x, y)) {
    askSaveObjectPress(d, x, button, font);
    return;
  }
  const p = askSaveObjectAt(d, x, y);
  askSaveFocus(d, p ?? d.focus);
  if (p !== null) askSaveObjectPress(d, x, button, font);
}

export function askSaveMouseUp(d: AskSaveDialog, x: number, y: number, button: number): number | null {
  if (button === 2) return 0;
  if (button !== 0 || d.focus === ASK_INPUT_ID || d.pressed !== d.focus || !inAskSaveObject(d.focus, x, y)) return null;
  d.pressed = null;
  return askSaveResult(d.focus);
}

export function askSaveCursorOwner(d: AskSaveDialog): { cursorOn: boolean } {
  return d.focus === ASK_INPUT_ID ? d : { cursorOn: false };
}

export function askSaveButtonAt(d: AskSaveDialog, x: number, y: number): number | null {
  for (const b of d.allowRemove ? [ASK_CANCEL, ASK_OK, ASK_REMOVE] : [ASK_CANCEL, ASK_OK]) if (x >= b.x && x <= b.x + b.xs && y >= b.y && y <= b.y + b.ys) return b.id;
  return null;
}

export function askSaveResult(id: number): number {
  return id === 40 ? 2 : id === 30 ? 1 : 0;
}

export function drawAskSave(ctx: CanvasRenderingContext2D, d: AskSaveDialog, bold: BitmapFont, wintxtr: IndexedImage | undefined, texty: (n: number) => string): void {
  const { x, y, xs, ys } = ASK_WIN;
  texturedWindow(ctx, wintxtr, x, y, xs - 10, ys - 10, 3, 20, 20);
  transBar32(ctx, x + 10, y + ys - 10, xs - 10, 10, 0);
  transBar32(ctx, x + xs - 10, y + 10, 10, ys - 20, 0);
  const white = fontColors(WHITE);
  drawBitmapText(ctx, bold, texty(98), x + 10, y + 15, white);
  const inp = ASK_INPUT;
  drawBorder(ctx, inp.x, inp.y, inp.xs, inp.ys, { ...highlight(BAR_COLOR), bsize: 1, ctldef: 1 });
  bar32(ctx, inp.x, inp.y, inp.x + inp.xs, inp.y + inp.ys, 0);
  const chars = [...d.text];
  let shift = d.start;
  if (shift >= chars.length) shift = 0;
  let px = inp.x;
  for (let i = shift; i < chars.length; i++) {
    const w = textWidth(bold, chars[i]!);
    if (px + w >= inp.x + inp.xs) break;
    drawBitmapText(ctx, bold, chars[i]!, px, inp.y, white);
    px += w;
  }
  let cx = inp.x;
  for (let i = d.start; i < d.cursor; i++) {
    const w = charWidth(bold, chars[i] ?? '');
    cx += w === 0 ? 1 : w;
  }
  if (d.cursorOn) {
    const img = ctx.getImageData(cx, inp.y, 1, inp.ys);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = 255 - img.data[i]!;
      img.data[i + 1] = 255 - img.data[i + 1]!;
      img.data[i + 2] = 255 - img.data[i + 2]!;
    }
    ctx.putImageData(img, cx, inp.y);
  }
  guiButton(ctx, ASK_CANCEL, texty(239), d.pressed === ASK_CANCEL.id, bold, white);
  guiButton(ctx, ASK_OK, texty(80), d.pressed === ASK_OK.id, bold, white);
  if (d.allowRemove) guiButton(ctx, ASK_REMOVE, texty(172), d.pressed === ASK_REMOVE.id, bold, white);
}

export interface LoadMenuAssets extends SaveLoadAssets {
  topbarE?: ImageData;
  desk?: ImageData;
  wintxtr?: IndexedImage;
}

const CLK_LOAD_MENU = clkLoadMenu(-1, -1);

export function runLoadMenu(ctx: CanvasRenderingContext2D, assets: LoadMenuAssets, slots: SaveSlot[], texty: (n: number) => string, reader: StoryReader, error: boolean): Promise<string | null> {
  const canvas = ctx.canvas;
  const s = openSaveLoad(SAVELOAD_MENU, slots, texty(75));
  const gui = new Gui(ctx);
  let box = false;
  let resolve!: (file: string | null) => void;
  const result = new Promise<string | null>((r) => {
    resolve = r;
  });

  function draw(): void {
    if (assets.topbarE) ctx.putImageData(assets.topbarE, 0, 0);
    if (assets.desk) ctx.putImageData(assets.desk, 0, 378);
    drawSaveLoad(ctx, s, assets);
    if (box) gui.paint('L');
  }

  function finish(file: string | null): void {
    window.removeEventListener('keydown', onKeydown);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('contextmenu', onContextMenu);
    window.clearInterval(timer);
    resolve(file);
  }

  function act(a: SaveLoadAction): void {
    if (a.kind === 'back') finish(null);
    else if (a.kind === 'load') finish(s.slots[a.pos]?.file ?? null);
    else if (a.kind === 'redraw') draw();
  }

  function onKeydown(e: KeyboardEvent): void {
    if (box) {
      if (e.key.length === 1 || e.key === 'Enter' || e.key === 'Escape' || e.code === 'Tab') e.preventDefault();
      sendGuiKey(gui, e);
      return;
    }
    if (e.code === 'Enter' || e.code === 'Escape') e.preventDefault();
    act(saveLoadKey(s, e.code, assets.font6, reader));
  }

  function onMouseDown(e: MouseEvent): void {
    const { x, y } = clientToCanvasPoint(canvas, e.clientX, e.clientY);
    if (box) {
      sendGuiMouse(gui, domMsEvent(e.buttons, mouseEventType(e.button, false), x, y));
      return;
    }
    const mask = e.button === 0 ? MS_EVENT_MOUSE_LPRESS : e.button === 2 ? MS_EVENT_MOUSE_RPRESS : 0;
    findInClickMap(Math.floor(x), Math.floor(y), CLK_LOAD_MENU, mask, {
      updown_scroll: (id, xa, ya) => {
        if (!updownScroll(s, id)) return false;
        s.hold = { id, x: xa, y: ya };
        draw();
        return true;
      },
      clk_load_proc_menu: (_id, _xa, _ya, _xr, yr) => {
        const id = brightSlot(s, yr - 18, assets.font6, reader);
        if (e.button === 0 && id >= 0 && id < s.slots.length) finish(s.slots[id]?.file ?? null);
        else draw();
        return true;
      },
      clk_load_konec: () => {
        finish(null);
        return true;
      },
      empty_clk: () => true,
    });
  }

  function onMouseUp(e: MouseEvent): void {
    saveLoadMouseUp(s);
    if (!box) return;
    const { x, y } = clientToCanvasPoint(canvas, e.clientX, e.clientY);
    sendGuiMouse(gui, domMsEvent(e.buttons, mouseEventType(e.button, true), x, y));
  }

  function onMouseMove(e: MouseEvent): void {
    const { x, y } = clientToCanvasPoint(canvas, e.clientX, e.clientY);
    if (box) {
      sendGuiMouse(gui, domMsEvent(e.buttons, MS_EVENT_MOUSE_MOVE, x, y));
      return;
    }
    if (saveLoadMouseMove(s, x, y, assets.font6, reader)) draw();
  }

  function onContextMenu(e: MouseEvent): void {
    e.preventDefault();
  }

  const timer = window.setInterval(() => {
    if (saveLoadHoldTick(s)) draw();
  }, 25);
  window.addEventListener('keydown', onKeydown);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('contextmenu', onContextMenu);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 640, 480);
  draw();
  if (error && assets.bold) {
    box = true;
    message(gui, assets.bold, assets.wintxtr, [texty(79), texty(80)], '', 0, 0, () => {
      box = false;
      draw();
    });
  }
  return result;
}
