export const LIANA_ROTATE_MS = 500;
export const LIANA_HOLD_MS = 1000;
const W = 640;
const H = 360;
const f = Math.fround;

export function lianaPhase(curtime: number): number {
  const phase = f(curtime / f(LIANA_ROTATE_MS));
  return phase > 1 ? 1 : phase;
}

export function otocObrazPodleMatice(picture: Uint8ClampedArray, trg: Uint8ClampedArray, phase: number): void {
  const uhel = f(phase * f(3.14159265));
  const cosuhel = f(Math.cos(uhel));
  const sinuhel = f(Math.sin(uhel));
  const m00 = cosuhel;
  const m01 = sinuhel;
  const m10 = f(-sinuhel);
  const m11 = cosuhel;
  for (let y = 0; y < H; y++) {
    const oldy = y - 180;
    for (let x = 0; x < W; x++) {
      const oldx = x - 320;
      const newx = Math.trunc(f(f(f(oldx * m00) + f(oldy * m10)) + 320));
      const newy = Math.trunc(f(f(f(oldx * m01) + f(oldy * m11)) + 180));
      const t = (y * W + x) * 4;
      if (newx >= 0 && newx < W && newy >= 0 && newy < H) {
        const s = (newy * W + newx) * 4;
        trg[t] = picture[s]!;
        trg[t + 1] = picture[s + 1]!;
        trg[t + 2] = picture[s + 2]!;
      } else {
        trg[t] = 0;
        trg[t + 1] = 0;
        trg[t + 2] = 0;
      }
      trg[t + 3] = 255;
    }
  }
}
