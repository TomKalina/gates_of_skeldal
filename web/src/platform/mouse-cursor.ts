import { SCREEN_HEIGHT, SCREEN_WIDTH } from './canvas-context';

export const H_MS_DEFAULT = 51;
export const H_MS_SOUBOJ = 52;
export const H_MS_WHO = 53;
export const H_MS_ZARE = 55;

export interface CursorImage {
  image: CanvasImageSource;
  hotX: number;
  hotY: number;
}

export interface MouseCursorState {
  current: CursorImage | null;
  x: number;
  y: number;
}

const cursors = new Map<number, CursorImage>();
const state: MouseCursorState = { current: null, x: -1000, y: -1000 };
let overlay: CanvasRenderingContext2D | null = null;

export function registerCursor(id: number, image: CanvasImageSource): void {
  cursors.set(id, { image, hotX: 0, hotY: 0 });
}

export function mouseCursorState(): Readonly<MouseCursorState> {
  return state;
}

export function screenPoint(canvas: HTMLCanvasElement, clientX: number, clientY: number): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);
  const offX = rect.left + (rect.width - canvas.width * scale) / 2;
  const offY = rect.top + (rect.height - canvas.height * scale) / 2;
  return { x: (clientX - offX) / scale, y: (clientY - offY) / scale };
}

function redraw(): void {
  if (!overlay) return;
  overlay.clearRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  const c = state.current;
  if (c) overlay.drawImage(c.image, Math.trunc(state.x) - c.hotX, Math.trunc(state.y) - c.hotY);
}

export function attachMouseCursor(game: HTMLCanvasElement): void {
  const root = game.parentElement;
  if (!root) return;
  const canvas = document.createElement('canvas');
  canvas.width = SCREEN_WIDTH;
  canvas.height = SCREEN_HEIGHT;
  canvas.style.imageRendering = 'pixelated';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.objectFit = 'contain';
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.pointerEvents = 'none';
  root.style.position = 'relative';
  root.appendChild(canvas);
  overlay = canvas.getContext('2d');
  game.style.cursor = 'none';
  game.addEventListener('mousemove', (e) => {
    const p = screenPoint(game, e.clientX, e.clientY);
    state.x = p.x;
    state.y = p.y;
    redraw();
  });
  game.addEventListener('mouseleave', () => {
    state.x = -1000;
    state.y = -1000;
    redraw();
  });
}

function resolve(cursor: number | CursorImage): CursorImage | null {
  return typeof cursor === 'number' ? cursors.get(cursor) ?? null : cursor;
}

export function mouseSetCursor(cursor: number | CursorImage): void {
  const c = resolve(cursor);
  if (c === state.current) return;
  state.current = c;
  redraw();
}

export function mouseSetDefault(cursor: number | CursorImage): void {
  mouseSetCursor(cursor);
}

export function itemCursor(image: CanvasImageSource): CursorImage {
  return { image, hotX: 45 >> 1, hotY: 55 >> 1 };
}

export function fingerCursor(id: number, hotX: number, hotY: number): CursorImage | null {
  const c = cursors.get(id);
  return c ? { image: c.image, hotX, hotY } : null;
}
