import { enemyFace } from '../game/mob-world';
import type { Mob } from '../game/mobs';
import type { Fly } from '../game/fly';
import { placedItemsAt, SD_LEFT_ARC, SD_POSITION, SD_PRIM_VIS, SD_RIGHT_ARC, SD_SEC_VIS, SD_TRANSPARENT, SD_TRUESEE, type DungeonMap, type MapSide } from '../formats/map-file';

export const VIEW_WIDTH = 640;
export const VIEW_HEIGHT = 360;
export const FRAME_ROWS = 480 - 17;

const MIDDLE_X = 320;
const MIDDLE_Y = 112;
const TXT_SIZE_Y = 320;
const TXT_SIZE_X_3D = 74;
const TXT_SIZE_X = 500;
const VIEW3D_X = 4;
const VIEW3D_Z = 5;
const START_X1 = 357;
const START_Y1 = 305;
const START_X2 = 357;
const START_Y2 = -150;
const FACTOR_3D = 3.33;
const TAB_SIZE_Y = 600;
const C_YMAP_SIZE = 90;
const F_YMAP_SIZE = 199;
const CF_XMAP_SIZE = 7;
const SHADE_STEPS = 5;
const CTVR = 128;
const SD_SPEC = 0x80000;
const SD_SHIFTUP = 0x80;
const S_LODKA = 3;
const S_SLOUP = 10;
const S_TELEPORT = 12;
const S_SSMRT = 21;

export interface ShadedTexture {
  width: number;
  height: number;
  pixels: Uint8Array;
  palettes: Uint16Array;
}

export interface HiColorTexture {
  width: number;
  height: number;
  pixels: Uint16Array;
  autofade?: boolean;
}

export interface View3dTextures {
  main: ReadonlyMap<number, ShadedTexture>;
  left: ReadonlyMap<number, ShadedTexture>;
  right: ReadonlyMap<number, ShadedTexture>;
  archLeft: ReadonlyMap<number, ShadedTexture>;
  archRight: ReadonlyMap<number, ShadedTexture>;
  item: ReadonlyMap<number, ShadedTexture>;
  itemShiftup?: (item: number) => number | undefined;
  floor: ReadonlyMap<number, HiColorTexture>;
  ceil: ReadonlyMap<number, HiColorTexture>;
  mobs?: ReadonlyMap<string, MobSprites>;
  fly?: ReadonlyMap<number, ShadedTexture>;
  kill?: readonly ShadedTexture[];
  telep?: readonly ShadedTexture[];
  arma?: readonly ShadedTexture[];
  boat?: readonly ShadedTexture[];
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

function idiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

export function rgb888(r: number, g: number, b: number): number {
  return ((r << 7) & 0x7c00) | ((g << 2) & 0x3e0) | (b >> 3);
}

function rgb555(r: number, g: number, b: number): number {
  return ((r << 10) | (g << 5) | b) & 0x7fff;
}

export function paletteShadow(palette: Uint8Array, fade: Rgb): Uint16Array {
  const out = new Uint16Array(2 * SHADE_STEPS * 256);
  const keep = (c: number, t: number, j: number) => (t + idiv((c - t) * (3 * SHADE_STEPS - 3 * j - 1), 3 * SHADE_STEPS - 1)) >> 3;
  for (let j = 0; j < SHADE_STEPS; j++) {
    for (let i = 0; i < 256; i++) {
      const r = palette[i * 3] ?? 0;
      const g = palette[i * 3 + 1] ?? 0;
      const b = palette[i * 3 + 2] ?? 0;
      out[j * 256 + i] = rgb555(keep(r, fade.r, j), keep(g, fade.g, j), keep(b, fade.b, j));
      const dark = (c: number) => idiv(c * (SHADE_STEPS - j), SHADE_STEPS) >> 3;
      out[(j + SHADE_STEPS) * 256 + i] = rgb555(dark(r), dark(g), dark(b));
    }
  }
  return out;
}

export function shadedTexture(width: number, height: number, indices: Uint8Array, palette: Uint8Array, fade: Rgb): ShadedTexture {
  return { width, height, pixels: indices, palettes: paletteShadow(palette, fade) };
}

export function hiColorTexture(width: number, height: number, indices: Uint8Array, palette: Uint8Array): HiColorTexture {
  const lut = new Uint16Array(256);
  for (let i = 0; i < 256; i++) lut[i] = rgb888(palette[i * 3] ?? 0, palette[i * 3 + 1] ?? 0, palette[i * 3 + 2] ?? 0);
  const pixels = new Uint16Array(width * height);
  for (let i = 0; i < pixels.length; i++) pixels[i] = lut[indices[i] ?? 0] ?? 0;
  return { width, height, pixels };
}

const GEOMETRY_DEPTHS = VIEW3D_Z + 1;
const geometryX = new Int32Array((VIEW3D_X + 1) * 2 * GEOMETRY_DEPTHS);
const geometryY = new Int32Array((VIEW3D_X + 1) * 2 * GEOMETRY_DEPTHS);

for (let j = 0; j <= VIEW3D_X; j++) {
  let x1 = START_X1 + 2 * START_X1 * j;
  let y1 = START_Y1;
  let x2 = START_X2 + 2 * START_X1 * j;
  let y2 = START_Y2;
  for (let i = 0; i <= VIEW3D_Z; i++) {
    geometryX[(j * 2) * GEOMETRY_DEPTHS + i] = x1;
    geometryY[(j * 2) * GEOMETRY_DEPTHS + i] = y1;
    geometryX[(j * 2 + 1) * GEOMETRY_DEPTHS + i] = x2;
    geometryY[(j * 2 + 1) * GEOMETRY_DEPTHS + i] = y2;
    x2 = Math.trunc(x2 - x2 / FACTOR_3D);
    y2 = Math.trunc(y2 - y2 / FACTOR_3D);
    x1 = Math.trunc(x1 - x1 / FACTOR_3D);
    y1 = Math.trunc(y1 - y1 / FACTOR_3D);
  }
}

function gx(j: number, edge: number, i: number): number {
  return geometryX[(j * 2 + edge) * GEOMETRY_DEPTHS + i] ?? 0;
}

function gy(j: number, edge: number, i: number): number {
  return geometryY[(j * 2 + edge) * GEOMETRY_DEPTHS + i] ?? 0;
}

function calcXBuffer(txtSizeX: number, len: number, total: number, scale1: number): Int32Array {
  const out = new Int32Array(total);
  let old = -1;
  let z = -1;
  for (let i = 0; i < total; i++) {
    let j: number;
    if (old > txtSizeX) {
      if (z === -1) z = i - 3;
      j = idiv((i - z) * txtSizeX, scale1) + txtSizeX;
    } else j = idiv(i * txtSizeX, len);
    out[i] = j - old - 1;
    old = j;
  }
  return out;
}

function calcYBuffer(txtSizeY: number, len: number, total: number): Int16Array {
  const out = new Int16Array(total);
  let old = -1;
  for (let i = 0; i < total; i++) {
    const j = idiv(i * txtSizeY, len);
    out[i] = j - old;
    old = j;
  }
  return out;
}

interface YInfo {
  drawline: number;
  vertSize: number;
  zoom: Int16Array;
}

interface XInfo {
  used: boolean;
  xpos: number;
  xpos2: number;
  pointTotal: number;
  zoom: Int32Array;
}

interface FloorRow {
  row: number;
  xl: number;
  size: number;
  counter: number;
  textureRow: number;
}

const EMPTY_ZOOM = new Int32Array(VIEW_WIDTH);

function emptyX(): XInfo {
  return { used: false, xpos: 0, xpos2: 0, pointTotal: 0, zoom: EMPTY_ZOOM };
}

const yTable: YInfo[] = [];
for (let y = 0; y <= VIEW3D_Z; y++) {
  const vertSize = gy(1, 0, y) - gy(1, 1, y);
  yTable.push({ drawline: gy(1, 0, y) + MIDDLE_Y, vertSize, zoom: calcYBuffer(TXT_SIZE_Y, vertSize, TAB_SIZE_Y) });
}

const zTable: XInfo[] = Array.from({ length: VIEW3D_X * VIEW3D_Z }, emptyX);
for (let y = 0; y < VIEW3D_Z; y++) {
  for (let x = 0; x < VIEW3D_X; x++) {
    const entry = zTable[x * VIEW3D_Z + y]!;
    if (gx(x, 0, y + 1) > MIDDLE_X) continue;
    const rozdil1 = gx(x, 0, y) - gx(x, 0, y + 1);
    const rozdil3 = gx(0, 0, y) - gx(0, 0, y + 1);
    entry.used = true;
    entry.xpos = MIDDLE_X - gx(x, 0, y);
    entry.pointTotal = rozdil1;
    entry.zoom = calcXBuffer(TXT_SIZE_X_3D, rozdil1, VIEW_WIDTH, rozdil3);
  }
}

const xTable: XInfo[] = Array.from({ length: VIEW3D_X * (VIEW3D_Z + 1) }, emptyX);
for (let y = 0; y < VIEW3D_Z + 1; y++) {
  for (let x = 0; x < VIEW3D_X; x++) {
    if (x && gx(x - 1, 0, y) > TXT_SIZE_X) {
      const clobbered = zTable[x * VIEW3D_Z + y];
      if (clobbered) clobbered.used = false;
      continue;
    }
    const entry = xTable[x * (VIEW3D_Z + 1) + y]!;
    const rozdil1 = gx(1, 0, y + 1) - gx(0, 0, y + 1);
    entry.used = true;
    entry.xpos = MIDDLE_X - gx(x, 0, y + 1);
    if (x !== 0) entry.xpos2 = VIEW_WIDTH - (entry.xpos + rozdil1);
    entry.pointTotal = rozdil1;
    entry.zoom = calcXBuffer(TXT_SIZE_X, rozdil1, VIEW_WIDTH, rozdil1);
  }
}

function lateralSeeds(x: number, edge: number): [number, number] {
  const strd = CF_XMAP_SIZE >> 1;
  if (x < strd) return [-gx(strd - x, edge, 0), -gx(strd - x - 1, edge, 0)];
  if (x === strd) return [-gx(0, edge, 0), gx(0, edge, 0)];
  return [gx(x - strd - 1, edge, 0), gx(x - strd, edge, 0)];
}

function clampColumn(v: number): number {
  return v < 0 ? 0 : v > 639 ? 639 : v;
}

const fTable: FloorRow[] = [];
for (let x = 0; x < CF_XMAP_SIZE; x++) {
  for (let y = 0; y < F_YMAP_SIZE; y++) {
    const y1 = VIEW_HEIGHT - y - MIDDLE_Y;
    let yp = 1;
    while (yp < GEOMETRY_DEPTHS * 2 && gy(0, 0, yp) > y1) yp++;
    const [l, r] = lateralSeeds(x, 0);
    const xl = clampColumn(idiv(l * (y1 + 1), gy(0, 0, 0)) + MIDDLE_X);
    const xr = clampColumn(idiv(r * (y1 + 1), gy(0, 0, 0)) + MIDDLE_X);
    fTable.push({ row: y1 + MIDDLE_Y, xl, size: xr - xl + (xl !== xr ? 1 : 0), counter: y1 - gy(0, 0, yp), textureRow: y1 + MIDDLE_Y - VIEW_HEIGHT + F_YMAP_SIZE });
  }
}

const cTable: FloorRow[] = [];
for (let x = 0; x < CF_XMAP_SIZE; x++) {
  for (let y = 0; y < C_YMAP_SIZE; y++) {
    const y1 = y - MIDDLE_Y;
    let yp = 1;
    while (yp < GEOMETRY_DEPTHS * 2 && gy(0, 1, yp) < y1) yp++;
    const [l, r] = lateralSeeds(x, 1);
    const xl = clampColumn(idiv(l * (y1 - 2), gy(0, 1, 0)) + MIDDLE_X);
    const xr = clampColumn(idiv(r * (y1 - 2), gy(0, 1, 0)) + MIDDLE_X);
    cTable.push({ row: y1 + MIDDLE_Y, xl, size: xr - xl + (xl !== xr ? 1 : 0), counter: gy(0, 1, yp) - y1, textureRow: y1 + MIDDLE_Y });
  }
}

export function sideWallVisible(lateral: number, depth: number): boolean {
  return zTable[Math.abs(lateral) * VIEW3D_Z + depth]?.used ?? false;
}

export function frontWallVisible(lateral: number, depth: number): boolean {
  return xTable[Math.abs(lateral) * (VIEW3D_Z + 1) + depth]?.used ?? false;
}

export class Frame {
  readonly pixels = new Uint16Array(VIEW_WIDTH * FRAME_ROWS);

  fill(color: number, fromRow = 0, toRow = VIEW_HEIGHT): void {
    this.pixels.fill(color, fromRow * VIEW_WIDTH, toRow * VIEW_WIDTH);
  }

  fillRect(x1: number, y1: number, x2: number, y2: number, color: number): void {
    const top = Math.max(0, Math.min(y1, y2));
    const bottom = Math.min(FRAME_ROWS - 1, Math.max(y1, y2));
    const left = Math.max(0, Math.min(x1, x2));
    const right = Math.min(VIEW_WIDTH - 1, Math.max(x1, x2));
    for (let y = top; y <= bottom; y++) this.pixels.fill(color, y * VIEW_WIDTH + left, y * VIEW_WIDTH + right + 1);
  }

  toRgba(rows = VIEW_HEIGHT + 1): Uint8ClampedArray<ArrayBuffer> {
    const out = new Uint8ClampedArray(new ArrayBuffer(VIEW_WIDTH * rows * 4));
    for (let i = 0; i < VIEW_WIDTH * rows; i++) {
      const c = this.pixels[i] ?? 0;
      const r = (c >> 10) & 31;
      const g = (c >> 5) & 31;
      const b = c & 31;
      out[i * 4] = (r << 3) | (r >> 2);
      out[i * 4 + 1] = (g << 3) | (g >> 2);
      out[i * 4 + 2] = (b << 3) | (b >> 2);
      out[i * 4 + 3] = 255;
    }
    return out;
  }
}

interface Zoom {
  row: number;
  column: number;
  step: 1 | -1;
  texture: ShadedTexture;
  start: number;
  end: number;
  xzoom: Int32Array;
  xzoomStart: number;
  yzoom: Int16Array;
  palette: number;
  ycount: number;
  xmax: number;
  alpha: boolean;
}

function sikma(frame: Frame, z: Zoom): void {
  const { pixels } = z.texture;
  const palettes = z.texture.palettes;
  let row = z.row;
  let pixmap = z.start;
  let yi = 0;
  for (let cy = z.ycount & 0xffff; cy > 0 && pixmap < z.end && row >= 0; cy--) {
    let xi = z.xzoomStart;
    let column = z.column;
    let p = pixmap;
    for (let cx = z.xmax & 0xffff; cx > 0; cx--) {
      const pb = pixels[p++] ?? 0;
      p += z.xzoom[xi++] ?? 0;
      if (pb === 1) break;
      if (pb !== 0 && row < FRAME_ROWS && column >= 0 && column < VIEW_WIDTH) {
        const at = row * VIEW_WIDTH + column;
        const color = palettes[z.palette + pb] ?? 0;
        frame.pixels[at] = z.alpha ? ((frame.pixels[at]! & 0x7bde) + (color & 0x7bde)) >> 1 : color;
      }
      column += z.step;
    }
    pixmap += z.texture.width * (z.yzoom[yi++] ?? 0);
    row--;
  }
}

function paletteBase(depth: number, dark: boolean): number {
  return (depth + (dark ? SHADE_STEPS : 0)) * 256;
}

export function showCel(frame: Frame, celx: number, cely: number, texture: ShadedTexture | undefined, xofs: number, yofs: number, rev: number, dark: boolean, alpha = false): void {
  if (!texture) return;
  const plac = rev >> 5;
  rev &= 3;
  const x3d = zTable[Math.abs(celx) * VIEW3D_Z + cely];
  const x0d = zTable[cely];
  if (!x3d?.used || !x0d) return;
  const yd = yTable[cely]!;
  const yp = yTable[cely + 1]!;
  const txtsx = texture.width;
  const txtsy = texture.height;
  if (rev < 2) {
    xofs -= idiv((txtsx >> 1) * TXT_SIZE_X, TXT_SIZE_X_3D);
    yofs -= txtsy >> 1;
  }
  rev &= 1;
  const yss = idiv((gy(0, 0, cely) - gy(0, 0, cely + 1)) * xofs, TXT_SIZE_X);
  const ysd = idiv((gy(0, 1, cely) - gy(0, 1, cely + 1)) * xofs, TXT_SIZE_X);
  yofs = idiv(yofs * (yd.vertSize - yss + ysd), TXT_SIZE_Y) + yss;
  xofs = idiv(xofs * x3d.pointTotal, TXT_SIZE_X);
  let realsx: number;
  if (txtsx > x3d.pointTotal && celx) {
    realsx = idiv(txtsx * x0d.pointTotal, TXT_SIZE_X_3D);
    realsx += x3d.pointTotal - x0d.pointTotal;
  } else realsx = idiv(txtsx * x3d.pointTotal, TXT_SIZE_X_3D);
  let realsy = idiv(txtsy * yd.vertSize, TXT_SIZE_Y) - 1;
  let x = x3d.xpos + xofs;
  if (-x > realsx) return;
  let p = 0;
  const end = txtsx * txtsy;
  let i = 0;
  while (x < 0) {
    p += (x3d.zoom[i++] ?? 0) + 1;
    realsx--;
    x++;
  }
  if (x + realsx > VIEW_WIDTH) realsx = VIEW_WIDTH - x;
  if (realsx <= 0) return;
  yofs = yd.drawline - yofs;
  yofs += plac === 1 ? -yp.vertSize + gy(0, 0, cely + 1) - gy(0, 0, cely) : plac === 2 ? yd.vertSize : 0;
  if (yofs > VIEW_HEIGHT) {
    const r = yofs - VIEW_HEIGHT;
    if (r > realsy) return;
    p += txtsx * idiv(r * txtsy, realsy);
    realsy -= r;
    yofs = VIEW_HEIGHT;
  }
  if (yofs - realsy < 0) realsy = yofs;
  sikma(frame, {
    row: yofs,
    column: rev ? 639 - x : x,
    step: rev ? -1 : 1,
    texture,
    start: p,
    end,
    xzoom: x3d.zoom,
    xzoomStart: i,
    yzoom: yd.zoom,
    palette: paletteBase(cely, dark),
    ycount: realsy + 1,
    xmax: realsx,
    alpha,
  });
}

export function showCel2(frame: Frame, celx: number, cely: number, texture: ShadedTexture | undefined, xofs: number, yofs: number, rev: number, dark: boolean, alpha = false): void {
  if (!texture) return;
  const plac = rev >> 5;
  rev &= 3;
  if (rev === 2) celx = -celx;
  const x3d = xTable[Math.abs(celx) * (VIEW3D_Z + 1) + cely];
  if (!x3d?.used) return;
  const yd = yTable[cely + 1]!;
  const txtsx = texture.width;
  const txtsy = texture.height;
  if (!rev) {
    xofs -= txtsx >> 1;
    yofs -= txtsy >> 1;
  }
  yofs = idiv(yofs * yd.vertSize, TXT_SIZE_Y);
  xofs = idiv(xofs * x3d.pointTotal, TXT_SIZE_X);
  let realsx = idiv(txtsx * x3d.pointTotal, TXT_SIZE_X);
  let realsy = idiv(txtsy * yd.vertSize, TXT_SIZE_Y);
  let x = (celx <= 0 ? x3d.xpos : x3d.xpos2) + xofs;
  if (-x > realsx) return;
  let p = 0;
  const end = txtsx * txtsy;
  let i = 0;
  while (x < 0) {
    p += (x3d.zoom[i++] ?? 0) + 1;
    realsx--;
    x++;
  }
  if (x + realsx > VIEW_WIDTH) realsx = VIEW_WIDTH - x;
  if (realsx <= 0) return;
  yofs = yd.drawline - yofs;
  yofs += plac === 1 ? -yd.vertSize : plac === 2 ? yd.vertSize : 0;
  if (yofs > VIEW_HEIGHT) {
    const r = yofs - VIEW_HEIGHT;
    if (r > realsy) return;
    realsy -= r;
    p += txtsx * idiv(r * txtsy, realsy + r);
    yofs = VIEW_HEIGHT;
  }
  if (yofs - realsy < 0) realsy = yofs;
  sikma(frame, {
    row: yofs,
    column: rev === 2 ? 639 - x : x,
    step: rev === 2 ? -1 : 1,
    texture,
    start: p,
    end,
    xzoom: x3d.zoom,
    xzoomStart: 0,
    yzoom: yd.zoom,
    palette: paletteBase(cely, dark),
    ycount: realsy + 1,
    xmax: realsx,
    alpha,
  });
}

function fcdraw(frame: Frame, texture: HiColorTexture, table: readonly FloorRow[], start: number): void {
  for (let t = start; t < table.length; t++) {
    const entry = table[t]!;
    if (entry.row >= 0 && entry.row < FRAME_ROWS) {
      const src = entry.textureRow * texture.width + entry.xl;
      const dst = entry.row * VIEW_WIDTH + entry.xl;
      for (let k = 0; k < entry.size; k++) frame.pixels[dst + k] = texture.pixels[src + k] ?? 0;
    }
    if (entry.counter === 0) return;
  }
}

export function drawFloorCeil(frame: Frame, celx: number, cely: number, ceiling: boolean, texture: HiColorTexture | undefined): void {
  if (!texture) return;
  if (!ceiling) {
    let y = VIEW_HEIGHT - MIDDLE_Y - gy(0, 0, cely) + 1;
    if (y < 1) y = 1;
    fcdraw(frame, texture, fTable, (celx + 3) * F_YMAP_SIZE + y);
  } else {
    let y = gy(0, 1, cely) + MIDDLE_Y + 1;
    if (y < 0) y = 0;
    fcdraw(frame, texture, cTable, (celx + 3) * C_YMAP_SIZE + y);
  }
}

export function checkAutofade(texture: HiColorTexture | undefined, ceil: boolean, dark: boolean, autofadefc: number, backColor: number): HiColorTexture | undefined {
  if (!texture || texture.autofade === false) return texture;
  if (autofadefc === 1) {
    let br = backColor >> 10;
    let bg = (backColor >> 5) & 0x1f;
    let bb = backColor & 0x1f;
    if (dark) br = bg = bb = 0;
    let p = 0;
    for (let y = 0; y < texture.height; y++) {
      let factor = Math.fround(Math.fround(y) / (texture.height - 1));
      if (!ceil) factor = Math.fround(1 - factor);
      factor = Math.fround(Math.fround(factor * factor) * factor);
      for (let x = 0; x < texture.width; x++, p++) {
        const c = texture.pixels[p]!;
        const r = c >> 10;
        const g = (c >> 5) & 0x1f;
        const b = c & 0x1f;
        texture.pixels[p] = (Math.trunc(Math.fround(r + Math.fround(factor * (br - r)))) << 10) | (Math.trunc(Math.fround(g + Math.fround(factor * (bg - g)))) << 5) | Math.trunc(Math.fround(b + Math.fround(factor * (bb - b))));
      }
    }
  }
  texture.autofade = false;
  return texture;
}

export interface MapPoint {
  x: number;
  y: number;
  scale: number;
}

export function mapPos(celx: number, cely: number, posx: number, posy: number, posz: number): MapPoint {
  let negate = false;
  if (celx < 0) {
    negate = true;
    posx = CTVR - posx;
    celx = -celx;
  }
  const p1 = gy(0, 0, cely) - gy(0, 1, cely);
  const p2 = gy(0, 0, cely + 1) - gy(0, 1, cely + 1);
  const scale = idiv(posy * (p2 - p1), CTVR) + p1;
  const y = gy(0, 0, cely) - idiv(posy * (gy(0, 0, cely) - gy(0, 0, cely + 1)), CTVR) - idiv(scale * posz, CTVR);
  const xr = gx(celx, 0, cely) - idiv(posy * (gx(celx, 0, cely) - gx(celx, 0, cely + 1)), CTVR);
  const xl = celx ? gx(celx - 1, 0, cely) - idiv(posy * (gx(celx - 1, 0, cely) - gx(celx - 1, 0, cely + 1)), CTVR) : -xr;
  let x = xl + idiv((xr - xl) * posx, CTVR);
  if (negate) x = -x;
  return { x: x + MIDDLE_X, y: y + MIDDLE_Y, scale };
}

function enemyDraw(frame: Frame, texture: ShadedTexture, x0: number, row0: number, palette: number, scale: number, maxspace: number, clipl: number, clipr: number, mirror = false): void {
  if (maxspace >= 470 || scale <= 0) return;
  const pcx = texture.width;
  const rows: number[] = [];
  let rwofs = pcx * (texture.height - 1);
  let accu = 0;
  for (let sp = maxspace; sp > 0 && rwofs >= 0; sp--) {
    rows.push(rwofs);
    accu += 320;
    while (accu >= scale && rwofs >= 0) {
      accu -= scale;
      rwofs -= pcx;
    }
  }
  const columns: number[] = [];
  accu = 0;
  if (mirror) {
    for (let ofs = pcx - 1; ofs >= 0; ) {
      columns.push(ofs);
      accu += 320;
      while (accu >= scale) {
        accu -= scale;
        ofs--;
      }
    }
  } else {
    for (let ofs = 0; ofs < pcx; ) {
      columns.push(ofs);
      accu += 320;
      while (accu >= scale) {
        accu -= scale;
        ofs++;
      }
    }
  }
  if (clipl > columns.length) return;
  rows.forEach((rowOffset, yi) => {
    const row = row0 - yi;
    if (row < 0 || row >= FRAME_ROWS) return;
    for (let xi = clipl; xi < clipr && xi < columns.length; xi++) {
      const p = texture.pixels[rowOffset + columns[xi]!] ?? 0;
      if (p === 0) continue;
      const column = x0 + xi - clipl;
      if (column >= VIEW_WIDTH) continue;
      const at = row * VIEW_WIDTH + column;
      frame.pixels[at] = p === 1 ? ((frame.pixels[at] ?? 0) & 0x7bde) >> 1 : (texture.palettes[palette + p] ?? 0);
    }
  });
}

export interface SpriteFrame {
  width: number;
  height: number;
  pixels: Uint8Array;
}

export interface MobSprites {
  frames: readonly (SpriteFrame | undefined)[];
  palettes: readonly Uint16Array[];
}

export interface SceneMobs {
  mobs: readonly Mob[];
  mobMap: Uint8Array;
  sprites: (mob: Mob) => MobSprites | undefined;
}

export function drawSpecTexture(frame: Frame, texture: ShadedTexture | undefined, celx: number, cely: number, xpos: number, dark: boolean): void {
  if (!texture) return;
  const pos = mapPos(celx, cely, 64, 64, 0);
  let x = pos.x - idiv(((texture.width >> 1) + xpos) * pos.scale * 2, 320);
  let clipl = 0;
  if (x < 0) {
    clipl = -x;
    x = 0;
  }
  const clipr = VIEW_WIDTH - x;
  if (clipr > 0) enemyDrawTransp(frame, texture, x, pos.y, texture.palettes, paletteBase(cely, dark), pos.scale * 2, pos.y, clipl, clipr, false);
}

function enemyDrawTransp(frame: Frame, texture: SpriteFrame, x0: number, row0: number, palette: Uint16Array, base: number, scale: number, maxspace: number, clipl: number, clipr: number, mirror: boolean): void {
  if (maxspace >= 470 || scale <= 0) return;
  const pcx = texture.width;
  const rows: number[] = [];
  let rwofs = pcx * (texture.height - 1);
  let accu = 0;
  for (let sp = maxspace; sp > 0 && rwofs >= 0; sp--) {
    rows.push(rwofs);
    accu += 320;
    while (accu >= scale && rwofs >= 0) {
      accu -= scale;
      rwofs -= pcx;
    }
  }
  const columns: number[] = [];
  accu = 0;
  if (mirror) {
    for (let ofs = pcx - 1; ofs >= 0; ) {
      columns.push(ofs);
      accu += 320;
      while (accu >= scale) {
        accu -= scale;
        ofs--;
      }
    }
  } else {
    for (let ofs = 0; ofs < pcx; ) {
      columns.push(ofs);
      accu += 320;
      while (accu >= scale) {
        accu -= scale;
        ofs++;
      }
    }
  }
  if (clipl > columns.length) return;
  rows.forEach((rowOffset, yi) => {
    const row = row0 - yi;
    if (row < 0 || row >= FRAME_ROWS) return;
    for (let xi = clipl; xi < clipr && xi < columns.length; xi++) {
      const p = texture.pixels[rowOffset + columns[xi]!] ?? 0;
      if (p === 0) continue;
      const column = x0 + xi - clipl;
      if (column < 0 || column >= VIEW_WIDTH) continue;
      const at = row * VIEW_WIDTH + column;
      const color = palette[base + p] ?? 0;
      frame.pixels[at] = p & 0x80 ? (((frame.pixels[at] ?? 0) & 0x7bde) + (color & 0x7bde)) >> 1 : color;
    }
  });
}

interface Clip {
  left: number;
  right: number;
}

export function mobClip(celx: number, cely: number, lc: number, rc: number): Clip {
  let left = 0;
  let right = 640;
  if (celx >= 0) {
    if (rc) {
      const x = gx(celx, 0, cely) + MIDDLE_X;
      const xs = gx(celx, 0, cely) - gx(celx, 0, cely + 1);
      right = x - idiv(rc * xs, TXT_SIZE_X_3D);
      if (right > 640) right = 640;
    }
    if (celx > 0 && lc) {
      left = gx(celx - 1, 0, cely) + MIDDLE_X;
      if (left > right) left = right;
    }
  }
  if (celx <= 0) {
    if (lc) {
      const cc = -celx;
      const x = -gx(cc, 0, cely) + MIDDLE_X;
      const xs = gx(cc, 0, cely) - gx(cc, 0, cely + 1);
      left = x + idiv(lc * xs, TXT_SIZE_X_3D);
      if (left < 0) left = 0;
    }
    if (celx < 0 && rc) {
      right = -gx(-celx - 1, 0, cely) + MIDDLE_X;
      if (right < left) right = left;
    }
  }
  return { left, right };
}

function getPos(x: number, y: number, dir: number): { posx: number; posy: number } {
  switch (dir & 3) {
    case 0:
      return { posx: x, posy: -y };
    case 1:
      return { posx: y, posy: x };
    case 2:
      return { posx: -x, posy: y };
    default:
      return { posx: -y, posy: -x };
  }
}

const SPL_INVIS = 0x1;
const SPL_STONED = 0x2000;
const HUMAN_ADJUST = 97;

export interface SceneLabel {
  x: number;
  y: number;
  text: string;
  color: number;
}

export function stonedPalette(palette: Uint16Array): Uint16Array {
  const out = new Uint16Array(palette.length);
  for (let i = 0; i < palette.length; i++) {
    const col = palette[i]!;
    let bw = idiv(((col & 0xf800) >> 8) + ((col & 0x07e0) >> 3) + ((col & 0x001f) << 3), 3);
    if (bw > 255) bw = 255;
    out[i] = rgb888(bw, bw, bw);
  }
  return out;
}

function drawEnemy(frame: Frame, mob: Mob, sprites: MobSprites, curdir: number, celx: number, cely: number, shiftup: number, clip: Clip, dark: boolean, trueSeeing = false, label?: (label: SceneLabel) => void): void {
  const view = enemyFace(mob, curdir);
  const texture = (mob.vlastnosti[23] ?? 0) & SPL_INVIS && !trueSeeing ? undefined : sprites.frames[view.face];
  let palette = sprites.palettes[mob.palette] ?? sprites.palettes[0];
  if (palette && (mob.vlastnosti[23] ?? 0) & SPL_STONED) palette = stonedPalette(palette);
  if (!texture || !palette) return;
  let { posx, posy } = getPos(mob.locx - 128, mob.locy - 128, curdir);
  posx += 64;
  if (!(shiftup & 0x8)) posy += 32;
  if (shiftup & 0x1) posy += 128;
  if (posy < 0 || posy > 127) return;
  const pos = mapPos(celx, cely, posx, posy, 0);
  if (((texture.width * pos.scale) / 320) << 16 >> 16 > 640) return;
  let grcel = cely;
  if (posy > 64) grcel++;
  if (grcel) grcel--;
  let x = pos.x - idiv((mob.adjusting[view.face] ?? 0) * pos.scale, 320);
  let clipl = 0;
  if (x < clip.left) {
    clipl = clip.left - x;
    x = clip.left;
  }
  const clipr = clip.right - x;
  if (clipr > 0) enemyDrawTransp(frame, texture, x, pos.y, palette, paletteBase(grcel, dark), pos.scale, pos.y + 1, clipl, clipr, view.mirror);
  label?.({ x: pos.x, y: pos.y - idiv(pos.scale * 5, 6), text: String(mob.lives), color: rgb555(31, 31, 0) });
}

export interface ScenePlayer {
  sektor: number;
  direction: number;
  lives: number;
  groupnum: number;
  name: string;
  texture: ShadedTexture | undefined;
}

export interface ScenePlayers {
  list: readonly ScenePlayer[];
  viewSector: number;
  bones?: ShadedTexture | undefined;
  showNames: boolean;
  nameColor: (groupnum: number) => number;
}

const P_PLACE_TABLE: readonly (readonly number[])[] = [
  [0, 1, 4, 2, 3],
  [1, 2, 4, 3, 0],
  [2, 3, 4, 0, 1],
  [3, 0, 4, 1, 2],
];
const P_POSITIONS_X = [-32, 32, 32, -32, 0] as const;
const P_POSITIONS_Y = [32, 32, -32, -32, 0] as const;

function drawPlayer(frame: Frame, texture: ShadedTexture | undefined, celx: number, cely: number, posx: number, posy: number, adjust: number, dark: boolean, name: string | null, label: ((label: SceneLabel) => void) | undefined, color: number): void {
  const pos = mapPos(celx, cely, posx + 64, posy + 64, 0);
  let x = pos.x;
  const lx = x;
  x -= idiv(adjust * pos.scale, 320);
  const yc = idiv(20 * pos.scale, 320) + pos.y;
  let clipl = 0;
  if (x < 0) {
    clipl = -x;
    x = 0;
  }
  const clipr = VIEW_WIDTH - x;
  if (clipr > 0 && texture) enemyDraw(frame, texture, x, yc, paletteBase(cely, dark), pos.scale, pos.y, clipl, clipr);
  if (name !== null) label?.({ x: lx, y: pos.y - idiv(pos.scale * 5, 6), text: name, color });
}

function drawPlayers(frame: Frame, players: ScenePlayers, sector: number, dir: number, celx: number, cely: number, dark: boolean, label: ((label: SceneLabel) => void) | undefined): void {
  if (!players.list.some((p) => p.sektor === sector)) return;
  const freep = [0, 0, 0, 0, 0];
  let pp = 0;
  let f = 0;
  for (let i = 0; i < players.list.length; i++) {
    const p = players.list[i]!;
    if (p.sektor !== sector || !((!p.lives && p.groupnum === 0) || p.sektor !== players.viewSector)) continue;
    pp++;
    const d = (p.direction - dir) & 3;
    let j: number;
    if (p.lives) for (j = 0; j < 5 && freep[P_PLACE_TABLE[d]![j]!]; j++);
    else for (j = 4; j >= 0 && freep[P_PLACE_TABLE[d]![j]!]; j--);
    if (j === 5 || j === -1) break;
    freep[(f = P_PLACE_TABLE[d]![j]!)] = i + 1;
  }
  if (pp === 1 && freep[f]! & 1) {
    pp = (f + 1) & 3;
    freep[pp] = freep[f]!;
    freep[f] = 0;
  }
  for (let i = 0; i < 5; i++) {
    const d = P_PLACE_TABLE[0]![i]!;
    const j = freep[d]!;
    if (!j) continue;
    const p = players.list[j - 1]!;
    if (p.lives) drawPlayer(frame, p.texture, celx, cely, P_POSITIONS_X[d]!, P_POSITIONS_Y[d]!, HUMAN_ADJUST, dark, players.showNames ? p.name : null, label, players.nameColor(p.groupnum));
    else drawPlayer(frame, players.bones, celx, cely, P_POSITIONS_X[d]!, P_POSITIONS_Y[d]! - 32, HUMAN_ADJUST, dark, null, label, 0);
  }
}

const ITEMS_INDEX_TAB: readonly (readonly [number, number])[] = [
  [0, 0],
  [-1, 3],
  [1, 7],
  [-1, 7],
  [1, 10],
  [-1, 10],
  [0, 10],
  [-2, 15],
];

export function drawItem(frame: Frame, celx: number, cely: number, posx: number, posy: number, texture: ShadedTexture | undefined, index: number, dark: boolean): void {
  if (!texture) return;
  const [randx, randy] = ITEMS_INDEX_TAB[7 - (index & 7)]!;
  const pos = mapPos(celx, cely, 42 * posx + 42 + randx, 72 * posy + randy, 0);
  let x = pos.x - idiv(idiv(texture.width, 2) * pos.scale, 320);
  let clipl = 0;
  if (x < 0) {
    clipl = -x;
    x = 0;
  }
  const clipr = VIEW_WIDTH - x;
  if (clipr > 0) enemyDraw(frame, texture, x, pos.y, paletteBase(cely, dark), pos.scale, pos.y, clipl, clipr);
}

const ITEM2_INDEX_TAB: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, 1],
  [1, 0],
  [-1, 0],
  [1, 2],
  [-1, 1],
  [-2, 1],
  [2, 1],
];

export function nicheTouchOffset(): { x: number; y: number } {
  return { x: MIDDLE_X - gx(0, 1, 1), y: MIDDLE_Y + gy(0, 1, 1) };
}

export function calcItemShiftup(texture: ShadedTexture): number {
  const { width: xs, height: ys, pixels } = texture;
  let c = xs * ys - 1;
  let t = 0;
  let y = 0;
  while (y < ys && t < 254) {
    for (let x = 0; x < xs; x++, c--) if (pixels[c] !== 0) return t;
    y++;
    t++;
  }
  return t;
}

export function drawItem2(frame: Frame, celx: number, cely: number, xpos: number, ypos: number, texture: ShadedTexture | undefined, index: number, dark: boolean): void {
  if (!texture) return;
  celx--;
  const asc = celx < 0;
  let abc = Math.abs(celx);
  if (asc) abc--;
  let x = gx(abc, 0, cely + 1);
  let y = gy(abc, 0, cely + 1);
  const x3d = xTable[cely]!;
  const xs = gx(0, 0, cely + 1) < MIDDLE_X ? x3d.pointTotal : MIDDLE_X;
  const ys = yTable[cely + 1]!.vertSize;
  const [ix, iy] = ITEM2_INDEX_TAB[7 - index] ?? [0, 0];
  xpos += ix;
  ypos += iy;
  xpos -= texture.width >> 1;
  xpos = idiv(xs * xpos, 500);
  ypos = idiv(ys * ypos, 320);
  if (asc) x = -x;
  x += MIDDLE_X;
  y += MIDDLE_Y;
  x += xpos;
  y -= ypos;
  let clipl = 0;
  if (x < 0) {
    clipl = -x;
    x = 0;
  }
  const clipr = VIEW_WIDTH - x;
  if (clipr > 0) enemyDraw(frame, texture, x, y, paletteBase(cely, dark), ys, y, clipl, clipr);
}

export function drawPlacedTexture(frame: Frame, texture: ShadedTexture | undefined, celx: number, cely: number, posx: number, posy: number, posz: number, turn: boolean, dark: boolean): void {
  if (!texture) return;
  const pos = mapPos(celx, cely, posx, posy, posz);
  let x = pos.x - idiv(idiv(texture.width, 2) * pos.scale, 320);
  let y = pos.y + idiv(idiv(texture.height, 2) * pos.scale, 320);
  if (y > 400) y = 400;
  let clipl = 0;
  if (x < 0) {
    clipl = -x;
    x = 0;
  }
  const clipr = VIEW_WIDTH - x;
  if (clipr > 0) enemyDraw(frame, texture, x, y, paletteBase(cely, dark), pos.scale, y, clipl, clipr, turn);
}

const ENTER_TAB: readonly (readonly number[])[] = [
  [4, 3, 3, 3, 3, 3, 3, 3, 4],
  [4, 3, 3, 2, 3, 2, 3, 3, 4],
  [4, 3, 3, 2, 4, 2, 3, 3, 4],
  [4, 3, 1, 1, 4, 1, 1, 3, 4],
  [4, 1, 1, 1, 4, 1, 1, 1, 4],
];

export type Minimap = number[][];

const MC_AUTOMAP = 0x1;

export function automappedOf(map: DungeonMap): Uint8Array {
  if (!map.automapped || map.automapped.length !== map.sectors.length) {
    map.automapped = Uint8Array.from(map.sectors, (sector) => ((sector.mapFlags ?? 0) & MC_AUTOMAP ? 1 : 0));
  }
  return map.automapped;
}

export function createMinimap(map: DungeonMap, sector: number, direction: number, automapped?: Uint8Array): Minimap {
  const minimap: Minimap = Array.from({ length: VIEW3D_Z + 1 }, () => new Array<number>(VIEW3D_X * 2 + 1).fill(0));
  const dirs = [(direction - 1) & 3, direction, (direction + 1) & 3];
  let enter = 0;
  const stepNext = (s: number, d: number) => map.sectors[s]?.stepNext[d] ?? 0;
  const sideFlags = (s: number, d: number) => map.sides[s * 4 + d]?.flags ?? 0;
  const enterAt = (y: number, x: number) => ENTER_TAB[y]?.[x] ?? 0;

  function visit(s: number, itrx: number, itry: number, automap: number): void {
    if (itrx === VIEW3D_X && itry === 0) enter = 0;
    if (itrx < 0 || itrx > VIEW3D_X * 2 || itry > VIEW3D_Z) return;
    const row = minimap[itry]!;
    if (row[itrx]) return;
    row[itrx] = s;
    if (automapped && automap && itrx <= VIEW3D_X + 1 && itrx >= VIEW3D_X - 1) automapped[s] = 1;
    if (itrx <= VIEW3D_X) {
      const next = stepNext(s, dirs[0]!);
      if (next && sideFlags(s, dirs[0]!) & SD_TRANSPARENT && enter >= 0) {
        const saved = enter;
        enter = -enterAt(itry, itrx);
        visit(next, itrx - 1, itry, automap & sideFlags(s, dirs[0]!) & 1);
        enter = saved;
      }
    }
    if (itrx >= VIEW3D_X) {
      const next = stepNext(s, dirs[2]!);
      if (next && sideFlags(s, dirs[2]!) & SD_TRANSPARENT && enter <= 0) {
        const saved = enter;
        enter = enterAt(itry, itrx);
        visit(next, itrx + 1, itry, automap & sideFlags(s, dirs[2]!) & 1);
        enter = saved;
      }
    }
    const next = stepNext(s, dirs[1]!);
    if (next && sideFlags(s, dirs[1]!) & SD_TRANSPARENT) {
      const saved = enter;
      enter -= Number(enter > 0) - Number(enter < 0);
      visit(next, itrx, itry + 1, automap & sideFlags(s, dirs[1]!) & 1);
      enter = saved;
    }
  }

  visit(sector, VIEW3D_X, 0, 1);
  return minimap;
}

const POSSX = [0, 1, 1, 0] as const;
const POSSY = [1, 1, 0, 0] as const;

export function floorCeilNumber(map: DungeonMap, viewSector: number, direction: number, s: number, floor: boolean, animCounter: number): number {
  const data = map.sectors[s];
  if (!data) return 0;
  const basic = floor ? data.floor : data.ceil;
  const flags = data.flags ?? 0;
  const mode = floor ? flags & 0xf : flags >> 4;
  const here = map.sectors[viewSector];
  const xy = (here?.x ?? 0) + (here?.y ?? 0);
  if (mode & 0x8) return basic + (animCounter % ((mode & 0x7) + 1));
  switch (mode) {
    case 1:
      return basic + ((xy + direction) & 1);
    case 2:
      return basic + (direction & 1);
    case 3:
      return basic + (direction & 1) * 2 + ((xy + (direction >> 1)) & 1);
    case 4:
      return basic + direction;
    case 5:
      return basic + direction * 2 + ((xy + (direction >> 1)) & 1);
    default:
      return basic;
  }
}

export interface SceneOptions {
  map: DungeonMap;
  textures: View3dTextures;
  sector: number;
  direction: number;
  animCounter?: number;
  mobs?: SceneMobs;
  flies?: readonly Fly[];
  flySprite?: (fly: Fly, smr: number) => ShadedTexture | undefined;
  spectxtrs?: readonly { sector: number; pos: number; xpos: number; kind?: 'kill' | 'telep' | 'arma' }[];
  players?: ScenePlayers;
  trueSeeing?: boolean;
  ghostWalls?: boolean;
  showLives?: boolean;
  label?: (label: SceneLabel) => void;
  onMob?: (index: number) => void;
}

export function renderScene(frame: Frame, { map, textures, sector, direction, animCounter = 0, mobs, flies, flySprite, spectxtrs, players, trueSeeing = false, ghostWalls = false, showLives = false, label, onMob }: SceneOptions): Minimap {
  const minimap = createMinimap(map, sector, direction, automappedOf(map));
  const dirs = [(direction - 1) & 3, direction, (direction + 1) & 3] as const;
  const backColor = rgb888(map.fadeColor.r, map.fadeColor.g, map.fadeColor.b);
  const shaded = (s: number) => map.sectors[s]?.shaded ?? false;
  const side = (s: number, d: number): MapSide | undefined => map.sides[s * 4 + d];
  const tmask = trueSeeing ? SD_TRUESEE : 0;
  const alphaOf = (q: MapSide) => ghostWalls || (q.flags & tmask) !== 0;
  let leftShiftup = 0;
  let rightShiftup = 0;

  frame.fill(backColor);
  for (let i = -VIEW3D_X + 1; i < VIEW3D_X; i++) {
    const s = minimap[VIEW3D_Z - 1]![VIEW3D_X + i]!;
    if (s && shaded(s)) backClear(frame, i, 0);
  }

  function drawBasicFloor(celx: number, cely: number, s: number): void {
    const data = map.sectors[s];
    if (!data) return;
    const dark = shaded(s);
    if (data.floor) drawFloorCeil(frame, celx, cely, false, checkAutofade(textures.floor.get(floorCeilNumber(map, sector, direction, s, true, animCounter)), false, dark, map.autofadefc ?? 0, backColor));
    if (data.ceil) drawFloorCeil(frame, celx, cely, true, checkAutofade(textures.ceil.get(floorCeilNumber(map, sector, direction, s, false, animCounter)), true, dark, map.autofadefc ?? 0, backColor));
  }

  function drawBasicSector(celx: number, cely: number, s: number, dark: boolean): void {
    let q = side(s, dirs[1]);
    if (q && cely < VIEW3D_Z) {
      const obl = (q.oblouk & 0xf) + (q.primAnim >> 4);
      if (q.flags & SD_LEFT_ARC && obl) showCel2(frame, celx, cely, textures.archLeft.get(obl), 0, 0, 1, dark, ghostWalls);
      if (q.flags & SD_RIGHT_ARC && q.oblouk & 0x0f) showCel2(frame, celx, cely, textures.archRight.get(obl), 0, 0, 2, dark, ghostWalls);
      if (q.flags & (SD_PRIM_VIS | tmask) && q.prim) showCel2(frame, celx, cely, textures.main.get(q.prim + (q.primAnim >> 4)), 0, 0, 1 + (q.oblouk & SD_POSITION), dark, alphaOf(q));
      if (q.flags & (SD_SEC_VIS | tmask) && q.sec) {
        const texture = textures.main.get(q.sec + (q.secAnim >> 4));
        if (q.sideTag & SD_SHIFTUP) {
          if (cely !== 0) showCel2(frame, celx, cely - 1, texture, 0, 0, 1, dark, alphaOf(q));
        } else showCel2(frame, celx, cely, texture, ((q.xsec ?? 0) & 0xff) << 1, ((q.ysec ?? 0) & 0xff) << 1, 0, dark, alphaOf(q));
      }
      if (q.oblouk & 0x10) drawVyklenek(celx, cely, s, dirs[1], dark);
    }
    if (celx <= 0) {
      q = side(s, dirs[0]);
      if (leftShiftup) {
        showCel(frame, celx, cely, textures.left.get(leftShiftup), 0, 0, 2, dark, ghostWalls);
        leftShiftup = 0;
      }
      if (q && q.flags & (SD_PRIM_VIS | tmask) && q.prim) showCel(frame, -celx, cely, textures.left.get(q.prim + (q.primAnim >> 4)), 0, 0, 2 + (q.oblouk & SD_POSITION), dark, alphaOf(q));
      if (q && q.flags & (SD_SEC_VIS | tmask) && q.sec) {
        const index = q.sec + (q.secAnim >> 4);
        if (q.sideTag & SD_SHIFTUP) leftShiftup = celx !== 0 ? index : 0;
        else if (q.flags & SD_SPEC) showCel(frame, celx, cely, textures.left.get(index), 0, 0, 2, dark, alphaOf(q));
        else showCel(frame, celx, cely, textures.left.get(index), ((q.xsec ?? 0) & 0xff) << 1, ((q.ysec ?? 0) & 0xff) << 1, 0, dark, alphaOf(q));
      }
    }
    if (celx >= 0) {
      q = side(s, dirs[2]);
      if (rightShiftup) {
        showCel(frame, celx, cely, textures.right.get(rightShiftup), 0, 0, 3, dark, ghostWalls);
        rightShiftup = 0;
      }
      if (q && q.flags & (SD_PRIM_VIS | tmask) && q.prim) showCel(frame, celx, cely, textures.right.get(q.prim + (q.primAnim >> 4)), 0, 0, 3 + (q.oblouk & SD_POSITION), dark, alphaOf(q));
      if (q && q.flags & (SD_SEC_VIS | tmask) && q.sec) {
        const index = q.sec + (q.secAnim >> 4);
        if (q.sideTag & SD_SHIFTUP) rightShiftup = celx !== 0 ? index : 0;
        else if (q.flags & SD_SPEC) showCel(frame, celx, cely, textures.right.get(index), 0, 0, 3, dark, alphaOf(q));
        else showCel(frame, celx, cely, textures.right.get(index), 500 - (((q.xsec ?? 0) & 0xff) << 1), ((q.ysec ?? 0) & 0xff) << 1, 1, dark, alphaOf(q));
      }
    }
  }

  function drawSloupSector(celx: number, cely: number, s: number, dark: boolean): void {
    let q = side(s, dirs[1]);
    if (q) {
      const obl = (q.oblouk & 0xf) + (q.primAnim >> 4);
      if (q.flags & SD_LEFT_ARC && q.oblouk) showCel2(frame, celx, cely, textures.archLeft.get(obl), 0, 0, 1, dark, ghostWalls);
      if (q.flags & SD_RIGHT_ARC && q.oblouk) showCel2(frame, celx, cely, textures.archRight.get(obl), 0, 0, 2, dark, ghostWalls);
      if (q.flags & (SD_PRIM_VIS | tmask) && q.prim) showCel2(frame, celx, cely, textures.main.get(q.prim + (q.primAnim >> 4)), 0, 0, 1 + (q.oblouk & SD_POSITION), dark, alphaOf(q));
    }
    if (celx <= 0) {
      q = side(s, dirs[0]);
      if (q && q.flags & (SD_PRIM_VIS | tmask) && q.prim) showCel(frame, -celx, cely, textures.left.get(q.prim + (q.primAnim >> 4)), 0, 0, 2 + (q.oblouk & SD_POSITION), dark, alphaOf(q));
    }
    if (celx >= 0) {
      q = side(s, dirs[2]);
      if (q && q.flags & (SD_PRIM_VIS | tmask) && q.prim) showCel(frame, celx, cely, textures.right.get(q.prim + (q.primAnim >> 4)), 0, 0, 3 + (q.oblouk & SD_POSITION), dark, alphaOf(q));
    }
    q = side(s, dirs[1]);
    if (q && q.flags & (SD_SEC_VIS | tmask) && q.sec && cely !== 0) {
      const texture = textures.main.get(q.sec + (q.secAnim >> 4));
      if (q.flags & SD_SPEC) showCel2(frame, celx, cely - 1, texture, 0, 0, 2, dark, alphaOf(q));
      else showCel2(frame, celx, cely - 1, texture, (((q.xsec ?? 0) & 0xff) << 1) + idiv(celx * (gx(0, 0, cely) - gx(0, 0, cely - 1)), 2), ((q.ysec ?? 0) & 0xff) << 1, 0, dark, alphaOf(q));
    }
  }

  function drawVyklenek(celx: number, cely: number, s: number, dir: number, dark: boolean): void {
    const v = map.niches?.find((n) => n.sector === s && n.dir === dir);
    if (!v) return;
    v.items.forEach((j, i) => {
      const texture = textures.item.get(j);
      if (!texture) return;
      const sh = textures.itemShiftup?.(j);
      const shiftup = sh === undefined || sh === 0xff ? calcItemShiftup(texture) : sh;
      drawItem2(frame, celx, cely, v.xpos, v.ypos - shiftup, texture, i, dark);
    });
  }

  function drawPlacedItems(celx: number, cely: number, s: number, dark: boolean): void {
    const count = cely === 0 ? 2 : 4;
    for (let i = 0; i < count; i++) {
      const pile = placedItemsAt(map, s, (i + direction) & 3);
      pile.forEach((item, k) => {
        if (item > 0) drawItem(frame, celx, cely, POSSX[i]!, POSSY[i]!, textures.item.get(item), k, dark);
      });
    }
  }

  function drawMob(s: number, curdir: number, celx: number, cely: number, shiftup: number, dark: boolean): void {
    if (!mobs) return;
    const num = mobs.mobMap[s] ?? 0;
    if (!num) return;
    const clip = mobClip(celx, cely, map.sides[s * 4 + ((curdir + 3) & 3)]?.lclip ?? 0, map.sides[s * 4 + ((curdir + 1) & 3)]?.lclip ?? 0);
    onMob?.(num - 1);
    const p = mobs.mobs[num - 1];
    if (!p) return;
    const shift = shiftup | (p.stayStrategy & 0x8);
    if (p.next) onMob?.(p.next - 1);
    const q = p.next ? mobs.mobs[p.next - 1] : undefined;
    const draw = (m: Mob) => {
      const sprites = mobs.sprites(m);
      if (sprites) drawEnemy(frame, m, sprites, curdir, celx, cely, shift, clip, dark, trueSeeing, showLives ? label : undefined);
    };
    if (!q) {
      draw(p);
      return;
    }
    const p1 = getPos(p.locx - 128, p.locy - 128, curdir).posy;
    const p2 = getPos(q.locx - 128, q.locy - 128, curdir).posy;
    if (p1 > p2) {
      draw(p);
      draw(q);
    } else {
      draw(q);
      draw(p);
    }
  }

  function drawSpecTextures(celx: number, cely: number, s: number, dark: boolean): void {
    for (const sp of spectxtrs ?? []) if (sp.sector === s) drawSpecTexture(frame, textures[sp.kind ?? 'kill']?.[sp.pos], celx, cely, sp.xpos, dark);
  }

  function drawFlyItems(celx: number, cely: number, s: number, dark: boolean): void {
    if (!flies || !flySprite) return;
    for (const p of flies) {
      if (p.sector !== s || !p.items.length) continue;
      let smr = (p.smer - direction) & 3;
      let xpos: number;
      let ypos: number;
      let turn: boolean;
      if (smr === 0) {
        xpos = p.ypos;
        ypos = p.xpos;
        turn = celx * 128 + xpos < 0;
      } else if (smr === 1) {
        xpos = p.xpos;
        ypos = -p.ypos;
        turn = true;
      } else if (smr === 2) {
        xpos = -p.ypos;
        ypos = -p.xpos;
        turn = celx * 128 + xpos < 0;
      } else {
        xpos = -p.xpos;
        ypos = p.ypos;
        turn = false;
      }
      if (p.flags & 4) smr = 3;
      else if (smr === 3) smr = 1;
      drawPlacedTexture(frame, flySprite(p, smr), celx, cely, xpos + 64, ypos + 64, p.zpos, turn, dark);
    }
  }

  function drawSector(celx: number, cely: number, s: number): void {
    const dark = shaded(s);
    drawBasicFloor(celx, cely, s);
    if ((map.sides[s * 4 + direction]?.flags ?? 0) & SD_TRANSPARENT) drawMob(map.sectors[s]?.stepNext[direction] ?? 0, direction, celx, cely, 1, dark);
    const type = map.sectors[s]?.sectorType;
    if (type === S_SLOUP || type === S_SSMRT || type === S_TELEPORT) drawSloupSector(celx, cely, s, dark);
    else drawBasicSector(celx, cely, s, dark);
    if (type !== S_LODKA || cely === 0) drawPlacedItems(celx, cely, s, dark);
    if (type === S_LODKA && cely !== 0) showCel2(frame, celx, cely - 1, textures.boat?.[animCounter & 7], 250, 80, 0, dark);
  }

  for (let i = VIEW3D_Z - 1; i >= 0; i--) {
    const row = minimap[i]!;
    leftShiftup = 0;
    rightShiftup = 0;
    for (let j = VIEW3D_X - 1; j >= 0; j--) {
      const right = row[VIEW3D_X + j]!;
      if (right) drawSector(j, i, right);
      const left = j ? row[VIEW3D_X - j]! : 0;
      if (left) drawSector(-j, i, left);
    }
    for (let j = VIEW3D_X - 1; j >= 0; j--) {
      const right = row[VIEW3D_X + j]!;
      if (right) {
        if (players) drawPlayers(frame, players, right, direction, j, i, shaded(right), label);
        drawMob(right, direction, j, i, 0, shaded(right));
        drawFlyItems(j, i, right, shaded(right));
        drawSpecTextures(j, i, right, shaded(right));
      }
      const left = j ? row[VIEW3D_X - j]! : 0;
      if (left) {
        if (players) drawPlayers(frame, players, left, direction, -j, i, shaded(left), label);
        drawMob(left, direction, -j, i, 0, shaded(left));
        drawFlyItems(-j, i, left, shaded(left));
        drawSpecTextures(-j, i, left, shaded(left));
      }
    }
  }
  return minimap;
}

function backClear(frame: Frame, celx: number, color: number): void {
  const y1 = gy(0, 0, VIEW3D_Z) + MIDDLE_Y;
  const y2 = gy(0, 1, VIEW3D_Z) + MIDDLE_Y;
  let x2 = gx(0, 1, VIEW3D_Z) + MIDDLE_X;
  let x1 = -gx(0, 1, VIEW3D_Z) + MIDDLE_X;
  const xc = (x2 - x1 + 2) * celx;
  x1 = x1 + xc - 1;
  x2 = x2 + xc;
  if (x1 < 0) x1 = 0;
  if (x2 > VIEW_WIDTH) x2 = VIEW_WIDTH;
  if (x1 < x2) frame.fillRect(x1, y1, x2, y2, color);
}
