import { drawGlyphs, fontColors, FONT_TSHADOW_GRAY, rgb555, textHeight, textWidth, type BitmapFont, type FontColors } from '../gfx/bitmap-font';
import { unicodeToKamenicky } from '../formats/enc-file';
import { SD_PLAY_IMPS, SD_SEC_VIS, SD_TRANSPARENT, type DungeonMap } from '../formats/map-file';
import { automappedOf } from './view3d';

const SD_SECRET = 0x20000000;
const SD_TRUESEE = 0x40000000;
const SD_INVIS = 0x80000000;
const MC_SHOW_STAIRS_MASK = 0x600;
const MC_DISCLOSED = 0x40;
const S_SCHODY = 2;
const S_LODKA = 3;
const S_LAVA = 4;
const S_SMER = 5;
const S_VODA = 9;
const S_DIRA = 11;
const S_TELEPORT = 12;
const S_LEAVE = 19;

export const AUTOMAP_FORE = rgb555(18, 17, 14);
export const AUTOMAP_VODA = rgb555(0, 15, 31);
export const AUTOMAP_LAVA = rgb555(31, 16, 0);
export const AUTOMAP_FORE_LVP = rgb555(14, 13, 11);
export const AUTOMAP_LINE1 = rgb555(13, 11, 10);
export const AUTOMAP_LINE2 = rgb555(31, 22, 6);
const AUTOMAP_FONT_COLOR = FONT_TSHADOW_GRAY;
const STAIRS_COLORS: FontColors = [AUTOMAP_LINE1, rgb555(14, 12, 11), rgb555(15, 14, 12), rgb555(16, 15, 12), rgb555(17, 16, 13), 0, 0];
const ARROW_COLORS: FontColors = [AUTOMAP_LINE1, AUTOMAP_FORE, 0, 0, 0, 0, 0];
const WHITE = 0x7fff;

export interface BackmapTexture {
  width: number;
  height: number;
  pixels: Uint8Array;
  palette: Uint16Array;
}

export interface AutomapFonts {
  symbols: BitmapFont;
  font6: BitmapFont;
}

export interface AutomapView {
  depth: number;
  xr: number;
  yr: number;
}

export interface MapNote {
  x: number;
  y: number;
  depth: number;
  text: string;
}

export interface AutomapScene {
  map: DungeonMap;
  sector: number;
  direction: number;
  view: AutomapView;
  backmap?: BackmapTexture;
  fonts?: AutomapFonts;
  clock?: string;
  marked?: Uint8Array;
  notes?: readonly MapNote[];
  noteFont?: BitmapFont;
  editing?: { x: number; y: number; text: string };
  playerMarker?: boolean;
  playerAt?: (sector: number) => { direction: number; color: number } | null;
  trueSeeing?: boolean;
}

function cislovka(i: number): number {
  if (i === 1) return 0;
  if (i > 1 && i < 5) return 1;
  return 2;
}

function formatC(template: string, values: readonly number[]): string {
  let k = 0;
  return template.replace(/%(0?)(\d*)d/g, (_m, zero: string, width: string) => {
    const v = String(values[k++] ?? 0);
    return zero && width ? v.padStart(Number(width), '0') : width ? v.padStart(Number(width), ' ') : v;
  });
}

export function herniCas(gameTime: number, texty: ReadonlyMap<number, string>): string {
  let cas = gameTime;
  const mes = Math.trunc(cas / (360 * 24 * 30));
  cas %= 360 * 24 * 30;
  const den = Math.trunc(cas / (360 * 24));
  cas %= 360 * 24;
  const hod = Math.trunc(cas / 360);
  cas %= 360;
  const min = Math.trunc(cas / 6);
  let s = '';
  if (mes) s += formatC(texty.get(cislovka(mes) + 149) ?? '', [mes]) + ' ';
  if (den) s += formatC(texty.get(cislovka(den) + 146) ?? '', [den]) + ' ';
  return s + formatC(texty.get(152) ?? '', [hod, min]);
}

export function automapClock(gameTime: number, texty: ReadonlyMap<number, string>): string {
  return `${texty.get(145) ?? ''} ${herniCas(gameTime, texty)}`;
}

function channel(v: number): number {
  return (v << 3) | (v >> 2);
}

class Screen {
  constructor(readonly image: ImageData) {}

  get(x: number, y: number): number {
    const at = (y * this.image.width + x) * 4;
    const d = this.image.data;
    return rgb555(d[at]! >> 3, d[at + 1]! >> 3, d[at + 2]! >> 3);
  }

  set(x: number, y: number, color: number): void {
    if (x < 0 || y < 0 || x >= this.image.width || y >= this.image.height) return;
    const at = (y * this.image.width + x) * 4;
    const d = this.image.data;
    d[at] = channel((color >> 10) & 31);
    d[at + 1] = channel((color >> 5) & 31);
    d[at + 2] = channel(color & 31);
    d[at + 3] = 255;
  }

  transBar(x: number, y: number, xs: number, ys: number, color: number): void {
    const x1 = Math.max(0, x);
    const y1 = Math.max(0, y);
    const x2 = Math.min(this.image.width - 1, x + xs - 1);
    const y2 = Math.min(this.image.height - 1, y + ys - 1);
    for (let j = y1; j <= y2; j++) for (let i = x1; i <= x2; i++) this.set(i, j, ((this.get(i, j) & 0x7bde) + (color & 0x7bde)) >> 1);
  }

  horLine(x1: number, y: number, x2: number, color: number): void {
    if (y < 0 || y >= this.image.height) return;
    for (let x = Math.max(0, Math.min(x1, x2)); x <= Math.min(this.image.width - 1, Math.max(x1, x2)); x++) this.set(x, y, color);
  }

  verLine(x: number, y1: number, y2: number, color: number): void {
    if (x < 0 || x >= this.image.width) return;
    for (let y = Math.max(0, Math.min(y1, y2)); y <= Math.min(this.image.height - 1, Math.max(y1, y2)); y++) this.set(x, y, color);
  }

  texturedBar(texture: BackmapTexture, x: number, y: number, xs: number, ys: number, xofs: number, yofs: number): void {
    xofs %= texture.width;
    yofs %= texture.height;
    if (xofs < 0) xofs += texture.width;
    if (yofs < 0) yofs += texture.height;
    for (let j = 0; j < ys; j++) {
      const row = ((yofs + j) % texture.height) * texture.width;
      for (let i = 0; i < xs; i++) {
        const c = texture.pixels[row + ((i + xofs) % texture.width)] ?? 0;
        if (c) this.set(x + i, y + j, texture.palette[c] ?? 0);
      }
    }
  }

  text(font: BitmapFont, x: number, y: number, codes: Uint8Array, colors: FontColors): void {
    drawGlyphs(this.image, font, codes, x, y, colors);
  }
}

function symbol(screen: Screen, fonts: AutomapFonts | undefined, x: number, y: number, code: number, colors: FontColors): void {
  if (fonts) screen.text(fonts.symbols, x + 1, y + 1, Uint8Array.of(code), colors);
}

export function sectorFillColor(sectorType: number): number {
  if (sectorType === S_VODA || sectorType === S_LODKA) return AUTOMAP_VODA;
  if (sectorType === S_LAVA) return AUTOMAP_LAVA;
  if (sectorType === S_LEAVE) return AUTOMAP_FORE_LVP;
  return AUTOMAP_FORE;
}

export function sideLineColor(map: DungeonMap, sector: number, side: number, line1: number, line2: number, j = side, trueSeeing = false): number | null {
  const flags = map.sides[sector * 4 + side]?.flags ?? 0;
  let color: number;
  if (!(flags & SD_TRANSPARENT) || flags & SD_SECRET) color = line1;
  else if (flags & SD_PLAY_IMPS && (trueSeeing || (flags & SD_TRUESEE) === 0)) {
    const next = map.sectors[sector]?.stepNext[side] ?? 0;
    if (next && !trueSeeing && (map.sides[next * 4 + ((j + 2) & 3)]?.flags ?? 0) & SD_TRUESEE) return null;
    color = line2;
  } else color = AUTOMAP_FORE;
  if (flags & SD_INVIS) color = AUTOMAP_FORE;
  return color === AUTOMAP_FORE ? null : color;
}

function drawSector(screen: Screen, fonts: AutomapFonts | undefined, map: DungeonMap, x: number, y: number, sector: number, mode: number, turn: number, line1 = AUTOMAP_LINE1, line2 = AUTOMAP_LINE2, trueSeeing = false): void {
  const data = map.sectors[sector];
  if (!data) return;
  if (!mode) {
    screen.transBar(x, y, 8, 8, sectorFillColor(data.sectorType));
    const stairs = ((data.mapFlags ?? 0) & MC_SHOW_STAIRS_MASK) >> 9;
    if (stairs) {
      if (stairs === 2) symbol(screen, fonts, x, y, 's'.charCodeAt(0), STAIRS_COLORS);
      else if (stairs === 1) symbol(screen, fonts, x, y, 4 + ((data.sectorType - S_SMER + 4 - turn) & 3), ARROW_COLORS);
      return;
    }
    if (data.sectorType === S_SCHODY) symbol(screen, fonts, x, y, 's'.charCodeAt(0), STAIRS_COLORS);
    else if (data.sectorType === S_TELEPORT) {
      let open = false;
      for (let i = 0; i < 4; i++) if ((map.sides[sector * 4 + i]?.flags ?? 0) & SD_SEC_VIS) open = true;
      if (open) symbol(screen, fonts, x, y, 'T'.charCodeAt(0), fontColors(0x3e0));
    } else if (data.sectorType === S_DIRA) symbol(screen, fonts, x, y, 'N'.charCodeAt(0), fontColors(AUTOMAP_FONT_COLOR));
    return;
  }
  for (let j = 0; j < 4; j++) {
    const side = (j + turn) & 3;
    const color = sideLineColor(map, sector, side, line1, line2, j, trueSeeing);
    if (color === null) continue;
    if (j === 0) screen.horLine(x, y, x + 8, color);
    else if (j === 1) screen.verLine(x + 8, y, y + 8, color);
    else if (j === 2) screen.horLine(x, y + 8, x + 8, color);
    else screen.verLine(x, y, y + 8, color);
  }
}

export function automapLayerExists(map: DungeonMap, layer: number): boolean {
  const automapped = automappedOf(map);
  return map.sectors.some((sector, i) => automapped[i] && (sector.layer ?? 0) === layer);
}

export function initialAutomapView(map: DungeonMap, sector: number): AutomapView {
  const automapped = automappedOf(map);
  const here = map.sectors[sector];
  let rect: { left: number; top: number; right: number; bottom: number } | null = null;
  for (let i = 1; i < map.sectors.length; i++) {
    if (!automapped[i]) continue;
    const x = map.sectors[i]!.x ?? 0;
    const y = map.sectors[i]!.y ?? 0;
    if (!rect) rect = { left: x, right: x, top: y, bottom: y };
    else {
      rect.left = Math.min(rect.left, x);
      rect.top = Math.min(rect.top, y);
      rect.right = Math.max(rect.right, x);
      rect.bottom = Math.max(rect.bottom, y);
    }
  }
  rect ??= { left: 0, top: 0, right: 0, bottom: 0 };
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const dx = clamp(Math.trunc((rect.left + rect.right) / 2) - (here?.x ?? 0), -35, 35);
  const dy = clamp(Math.trunc((rect.top + rect.bottom) / 2) - (here?.y ?? 0), -18, 18);
  return { depth: here?.layer ?? 0, xr: -dx, yr: -dy };
}

export function automapOrigin(map: DungeonMap, sector: number, view: AutomapView): { mapXr: number; mapYr: number } {
  const here = map.sectors[sector];
  return { mapXr: (here?.x ?? 0) * 8 - view.xr * 8, mapYr: (here?.y ?? 0) * 8 - view.yr * 8 };
}

export function testclip(x: number, y: number): boolean {
  return y >= 16 && y < 360 + 16 && x >= 8 && x < 630;
}

function noteColors(): FontColors {
  return fontColors(AUTOMAP_FONT_COLOR);
}

export function drawMapNotes(image: ImageData, notes: readonly MapNote[], font: BitmapFont, origin: { mapXr: number; mapYr: number }, depth: number): void {
  for (const note of notes) {
    const x = note.x - origin.mapXr + 320;
    const y = note.y - origin.mapYr + 197;
    if (note.depth !== depth) continue;
    let codes = unicodeToKamenicky(note.text);
    if (testclip(x, y)) {
      while (codes.length > 0 && codesWidth(font, codes) + x > 640) codes = codes.subarray(0, codes.length - 1);
      drawGlyphs(image, font, codes, x, y, noteColors());
    } else if (x < 8 && x + textWidth(font, note.text) > 10 && y > 16 && y < 376) {
      let px = x;
      let k = 0;
      while (px < 10 && k < codes.length) px += glyphWidth(font, codes[k++]!);
      drawGlyphs(image, font, codes.subarray(k), px, y, noteColors());
    }
  }
}

export function drawNoteEditor(image: ImageData, font: BitmapFont, editing: { x: number; y: number; text: string }): void {
  const codes = unicodeToKamenicky(`${editing.text}_`);
  drawGlyphs(image, font, codes, editing.x, editing.y, noteColors());
}

function codesWidth(font: BitmapFont, codes: Uint8Array): number {
  let w = 0;
  for (const c of codes) w += glyphWidth(font, c);
  return w;
}

function glyphWidth(font: BitmapFont, code: number): number {
  const at = font.data[code * 2]! | (font.data[code * 2 + 1]! << 8);
  return at ? font.data[at]! : 0;
}

export function saveTextToMap(notes: MapNote[], x: number, y: number, depth: number, text: string, origin: { mapXr: number; mapYr: number }): void {
  if (!text || !text.trim()) return;
  notes.push({ x: x - 320 + origin.mapXr, y: y - 197 + origin.mapYr, depth, text: text.slice(0, 499) });
}

export function hledejPoznamku(notes: readonly MapNote[], font: BitmapFont, x: number, y: number, depth: number, origin: { mapXr: number; mapYr: number }): number {
  x = x - 320 + origin.mapXr;
  y = y - 197 + origin.mapYr;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i]!;
    const xs = textWidth(font, n.text);
    const ys = textHeight(font, n.text);
    if (x >= n.x && y >= n.y && x <= n.x + xs && y <= n.y + ys && n.depth === depth) {
      const xas = n.x + 320 - origin.mapXr;
      const yas = n.y + 197 - origin.mapYr;
      if (xas > 0 && xas + xs < 640 && yas > 16 && yas + ys < 360 + 16) return i;
      return -2;
    }
  }
  return -1;
}

export interface MediumMapScene {
  map: DungeonMap;
  sector: number;
  direction: number;
  fonts: AutomapFonts;
  battle: boolean;
  mobVisible(sector: number): boolean;
  partyColor(sector: number): number | null;
  trueSeeing?: boolean;
}

export const MEDIUM_MAP = 9;
export const MEDIUM_MMAP = 4;
const MEDIUM_MAP_LINE1 = rgb555(25, 20, 17);
const MEDIUM_MAP_LINE2 = rgb555(31, 22, 6);
const AUTOMAP_MOB = rgb555(31, 8, 8);

export function drawMediumMap(image: ImageData, scene: MediumMapScene): void {
  const screen = new Screen(image);
  const { map, fonts } = scene;
  const xp = MEDIUM_MMAP * 8 + 5;
  const yp = MEDIUM_MMAP * 8 + 20;
  const here = map.sectors[scene.sector];
  const layer = here?.layer ?? 0;
  const xr = here?.x ?? 0;
  const yr = here?.y ?? 0;
  const turn = scene.direction & 3;
  const automapped = automappedOf(map);
  screen.transBar(0, 17, MEDIUM_MAP * 8 + 6 * 2, MEDIUM_MAP * 8 + 4 * 2, 0);
  for (let j = 0; j < 2; j++) {
    for (let i = 1; i < map.sectors.length; i++) {
      const data = map.sectors[i]!;
      if (!automapped[i] || (data.layer ?? 0) !== layer) continue;
      const mx = data.x ?? 0;
      const my = data.y ?? 0;
      let xc = 0;
      let yc = 0;
      if (turn === 0) {
        xc = mx - xr;
        yc = my - yr;
      } else if (turn === 1) {
        yc = -mx + xr;
        xc = my - yr;
      } else if (turn === 2) {
        xc = -mx + xr;
        yc = -my + yr;
      } else {
        yc = mx - xr;
        xc = -my + yr;
      }
      if (xc < -MEDIUM_MMAP || yc < -MEDIUM_MMAP || yc > MEDIUM_MMAP || xc > MEDIUM_MMAP) continue;
      const x = xc * 8 + xp;
      const y = yc * 8 + yp;
      drawSector(screen, fonts, map, x, y, i, j, turn, MEDIUM_MAP_LINE1, MEDIUM_MAP_LINE2, scene.trueSeeing);
      if (j && scene.battle && scene.mobVisible(i)) screen.text(fonts.symbols, x + 1, y + 1, Uint8Array.of(78), fontColors(AUTOMAP_MOB));
      const color = scene.partyColor(i);
      if (color !== null) screen.text(fonts.symbols, x + 1, y + 1, Uint8Array.of(77), fontColors(color));
    }
  }
}

export function drawAutomap(image: ImageData, { map, sector, direction, view, backmap, fonts, clock, marked, notes, noteFont, editing, playerMarker = true, playerAt, trueSeeing = false }: AutomapScene): void {
  const screen = new Screen(image);
  const { xr, yr, depth } = view;
  if (backmap) screen.texturedBar(backmap, 0, 17, 640, 360, -xr * 8, -yr * 8);
  const automapped = automappedOf(map);
  const here = map.sectors[sector];
  const xp = (here?.x ?? 0) * 8;
  const yp = (here?.y ?? 0) * 8;
  for (let k = 0; k < 2; k++) {
    for (let i = 1; i < map.sectors.length; i++) {
      const data = map.sectors[i]!;
      const shown = automapped[i] || (k !== 0 && (data.mapFlags ?? 0) & MC_DISCLOSED);
      if (!shown || (marked && !marked[i]) || (data.layer ?? 0) !== depth) continue;
      let x = (data.x ?? 0) * 8 + xr * 8 - xp;
      let y = (data.y ?? 0) * 8 + yr * 8 - yp;
      if (!(y >= -178 && y < 170 && x >= -312 && x < 310)) continue;
      x += 320;
      y += 197;
      drawSector(screen, fonts, map, x, y, i, k, 0, AUTOMAP_LINE1, AUTOMAP_LINE2, trueSeeing);
      if (k === 1 && playerMarker && playerAt) {
        const pl = playerAt(i);
        if (pl) symbol(screen, fonts, x, y, pl.direction + 4, fontColors(pl.color));
      } else if (k === 1 && i === sector && playerMarker) symbol(screen, fonts, x, y, direction + 4, fontColors(WHITE));
    }
  }
  if (notes && noteFont) drawMapNotes(image, notes, noteFont, automapOrigin(map, sector, view), depth);
  if (fonts && clock !== undefined) screen.text(fonts.font6, 635 - textWidth(fonts.font6, clock), 372 - textHeight(fonts.font6, clock), unicodeToKamenicky(clock), fontColors(AUTOMAP_FONT_COLOR));
  if (fonts) screen.text(fonts.font6, 5, 372 - textHeight(fonts.font6, map.mapName), unicodeToKamenicky(map.mapName), fontColors(AUTOMAP_FONT_COLOR));
  if (editing && noteFont) drawNoteEditor(image, noteFont, editing);
}
