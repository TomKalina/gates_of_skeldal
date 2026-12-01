import { HUMAN_PLACES, type Character } from './party';
import { PO } from './inventory';
import type { ItemDef } from './items';

export const PO_XS = 194;
export const PO_YS = 340;
const PO_XSS = PO_XS >> 1;
const SPL_INVIS = 0x1;
const SPL_STONED = 0x2000;

export interface IndexedPicture {
  width: number;
  height: number;
  indices: Uint8Array;
}

export interface HumanSpriteSource {
  body(portrait: number): (IndexedPicture & { palette?: Uint8Array }) | undefined;
  worn(vzhled: number, female: boolean): IndexedPicture | undefined;
}

export interface HumanPicture extends IndexedPicture {
  palette: Uint8Array;
  stoned: boolean;
}

export function putPicture2Picture(source: IndexedPicture, target: IndexedPicture, xp: number, yp: number): void {
  let t = target.width * yp + xp;
  let src = 0;
  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      const v = source.indices[src + x]!;
      const at = t + x;
      if (v && at >= 0 && at < target.indices.length) target.indices[at] = v;
    }
    t += target.width;
    src += source.width;
  }
}

export function buildItemsWearing(h: Character, spells: number, items: readonly ItemDef[], sprites: HumanSpriteSource): HumanPicture | undefined {
  const p = sprites.body(h.portraitIndex);
  if (!p) return undefined;
  const ob: IndexedPicture = { width: PO_XS, height: PO_YS, indices: new Uint8Array(PO_XS * PO_YS) };
  putPicture2Picture(p, ob, PO_XSS - (p.width >> 1), PO_YS - p.height - 20);
  for (let i = 1; i < HUMAN_PLACES; i++) {
    const it = h.wearing[i] ?? 0;
    if (!it) continue;
    const itt = items[it - 1];
    if (!itt) continue;
    const w = sprites.worn(itt.vzhled, h.female);
    if (!w) continue;
    const [x, y] = i === PO.RUKA_L ? itt.polohy[1] : itt.polohy[0];
    putPicture2Picture(w, ob, PO_XSS - (w.width >> 1) + x, PO_YS - w.height - y - 20);
  }
  const stoned = (spells & SPL_STONED) !== 0;
  if (!stoned && spells & SPL_INVIS) for (let i = 0; i < ob.indices.length; i++) if (ob.indices[i]) ob.indices[i] = 1;
  return { ...ob, palette: p.palette ?? new Uint8Array(768), stoned };
}
