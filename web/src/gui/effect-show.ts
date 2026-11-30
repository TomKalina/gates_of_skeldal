export const EFFECT_STEPS = 12;
export const EFFECT_BAND = 20;
export const TIMER_MS = 25;

export function effectBands(step: number): { y: number; height: number }[] {
  return [
    { y: 240 - step * EFFECT_BAND - EFFECT_BAND, height: EFFECT_BAND },
    { y: 240 + step * EFFECT_BAND, height: EFFECT_BAND },
  ];
}

export function waitTimer(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, TIMER_MS));
}

export async function effectShow(ctx: CanvasRenderingContext2D, frame: ImageData, wait: () => Promise<void> = waitTimer): Promise<void> {
  for (let i = 0; i < EFFECT_STEPS; i++) {
    for (const band of effectBands(i)) {
      const top = Math.max(0, band.y);
      const bottom = Math.min(frame.height, band.y + band.height);
      if (bottom > top) ctx.putImageData(frame, 0, 0, 0, top, frame.width, bottom - top);
    }
    await wait();
  }
}

export function offscreen(width = 640, height = 480): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas context unavailable');
  return ctx;
}
