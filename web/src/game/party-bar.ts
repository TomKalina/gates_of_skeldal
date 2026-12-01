import { drawAlignedText, fontColors, rgb555, type BitmapFont } from '../gfx/bitmap-font';
import { imageDataToCanvas } from './portraits';

export const PARTY_BAR_Y = 378;
const FACE = { x: 3, y: 12, width: 54, height: 75 };
const SEL_COLOR = rgb555(31, 31, 31);
const BARS = { top: 13, height: 72 };
const BAR_COLUMNS = { lives: [60, 62], stamina: [64, 66], mana: [68, 70] } as const;

export interface PartyBarAssets {
  desk?: ImageData | undefined;
  okno?: ImageData | undefined;
  faces?: ReadonlyMap<number, ImageData> | undefined;
  nameFont?: BitmapFont | undefined;
  death?: ImageData | undefined;
  postup?: ImageData | undefined;
}

export interface PartyBarMember {
  name: string;
  portraitIndex: number;
  group: number;
  fill?: { lives: number; stamina: number; mana: number };
  empty?: { lives: number; stamina: number; mana: number };
  faceFrame?: number;
  dead?: boolean;
  index?: number;
  nameColor?: number;
  groupLabel?: string;
  dim?: boolean;
  icons?: readonly number[];
}

function channel(v: number): number {
  return (v << 3) | (v >> 2);
}

export function transBar25(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  const left = Math.max(0, x);
  const top = Math.max(0, y);
  const right = Math.min(ctx.canvas.width, x + width);
  const bottom = Math.min(ctx.canvas.height, y + height);
  if (right <= left || bottom <= top) return;
  const image = ctx.getImageData(left, top, right - left, bottom - top);
  const d = image.data;
  for (let at = 0; at < d.length; at += 4) {
    const back = rgb555(d[at]! >> 3, d[at + 1]! >> 3, d[at + 2]! >> 3);
    const half = (back & 0x7bde) >> 1;
    const c = ((back & 0x7bde) + (half & 0x7bde)) >> 1;
    d[at] = channel((c >> 10) & 31);
    d[at + 1] = channel((c >> 5) & 31);
    d[at + 2] = channel(c & 31);
  }
  ctx.putImageData(image, left, top);
}

export const PARTY_SLOT = { firstX: 54, y: 378 } as const;

export function faceFrameForLives(lives: number, maxLives: number): number {
  if (lives >= maxLives || maxLives <= 0) return 0;
  return 3 - Math.trunc(((lives - 1) * 4) / maxLives);
}

export function barEmpty(value: number, max: number, clamp = false): number {
  if (max <= 0) return BARS.height;
  const y = BARS.height - Math.trunc((value * BARS.height) / max);
  return clamp && y < 0 ? 0 : y;
}

export function partySlotRect(okno: ImageData, slot: number): { x: number; y: number; width: number; height: number } {
  return { x: PARTY_SLOT.firstX + okno.width * slot, y: PARTY_SLOT.y, width: okno.width, height: okno.height };
}

export function drawPartyBar(ctx: CanvasRenderingContext2D, assets: PartyBarAssets, members: readonly PartyBarMember[]): void {
  if (assets.desk) ctx.putImageData(assets.desk, 0, PARTY_BAR_Y);
  const okno = assets.okno;
  if (!okno) return;
  const oknoCanvas = imageDataToCanvas(okno);
  members.forEach((member, slot) => {
    const x = PARTY_SLOT.firstX + okno.width * slot;
    ctx.drawImage(oknoCanvas, x, PARTY_BAR_Y);
    const face = assets.faces?.get(member.portraitIndex);
    if (member.dead) {
      if (assets.death) ctx.drawImage(imageDataToCanvas(assets.death), x + FACE.x, PARTY_BAR_Y + FACE.y);
    } else if (face) {
      const top = (member.faceFrame ?? 0) * FACE.height;
      ctx.drawImage(imageDataToCanvas(face), 0, top, FACE.width, FACE.height, x + FACE.x, PARTY_BAR_Y + FACE.y, FACE.width, FACE.height);
    }
    if (!member.dead && assets.postup) {
      for (const num of member.icons ?? []) ctx.drawImage(imageDataToCanvas(assets.postup), num * 13, 0, 13, 13, x + FACE.x + 1 + num * 13, PARTY_BAR_Y + FACE.y + 1, 13, 13);
    }
    if (member.fill) {
      ctx.fillStyle = '#000';
      for (const key of ['lives', 'stamina', 'mana'] as const) {
        const empty = member.empty ? member.empty[key] : BARS.height - Math.trunc(member.fill[key] * BARS.height);
        const [from, to] = BAR_COLUMNS[key];
        if (empty > 0) ctx.fillRect(x + from, PARTY_BAR_Y + BARS.top, to - from + 1, empty + 1);
      }
    }
    if (member.dim) transBar25(ctx, x, PARTY_BAR_Y, 74, 102);
    const font = assets.nameFont;
    if (!font) return;
    const colors = fontColors(member.nameColor ?? SEL_COLOR);
    drawAlignedText(ctx, font, member.name, x + 36, PARTY_BAR_Y + 92, 1, 0, colors);
    drawAlignedText(ctx, font, member.groupLabel ?? String(member.group), x + 5, PARTY_BAR_Y + 86, 0, 2, colors);
  });
}
