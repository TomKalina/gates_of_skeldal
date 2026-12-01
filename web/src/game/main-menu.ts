import { MENU_ITEMS, MENU_RECT, hitTestMenu, hitTestMenuBands, type MenuChoice } from '../gui/menu-nav';
import type { HotspotMask } from '../gui/hotspot-mask';
import { clientToCanvasPoint } from '../platform/canvas-transform';
import { globalKbd } from '../platform/dump';
import { deviceKeyCode } from '../gui/dom-input';
import { drawAlignedText, fontColors, rgb555, type BitmapFont } from '../gfx/bitmap-font';
import { effectShow, offscreen, TIMER_MS } from '../gui/effect-show';

export interface MainMenuAssets {
  background?: ImageData;
  logo?: { image: ImageData; y: number };
  logoFrames?: readonly ImageData[];
  // MENUVOL5.PCX's raw palette-index data (see gui/hotspot-mask.ts) — the
  // real per-pixel button hit-test. Falls back to hitTestMenuBands' equal-
  // band approximation if this fails to load.
  hotspotMask?: HotspotMask;
  buttonFrames?: readonly ImageData[];
  version?: { font: BitmapFont; text: string };
}

export interface MainMenuHandle {
  choice: Promise<MenuChoice>;
  dispose(): void;
}

export const MENU_SPEED = 3;
export const LOGO_FRAMES = 30;
export const LOGO_Y = 56;
const SELECT = 1;
const UNSELECT = -1;

const curPos = [0, 0, 0, 0, 0];
const curDir = [UNSELECT, UNSELECT, UNSELECT, UNSELECT, UNSELECT];
let animCounter = 0;

export function rozdily(orign: Uint8Array, obr: Uint8Array, palette: Uint8Array, width: number, height: number): ImageData {
  const out = new ImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    const p = ((obr[i]! ^ orign[i]!) & 0xff) * 3;
    out.data[i * 4] = palette[p]!;
    out.data[i * 4 + 1] = palette[p + 1]!;
    out.data[i * 4 + 2] = palette[p + 2]!;
    out.data[i * 4 + 3] = 255;
  }
  return out;
}

export function stepMenuButtons(pos: number[], dir: readonly number[]): number[] {
  const shown: number[] = [];
  for (let i = 0; i < 5; i++) {
    pos[i] = pos[i]! + dir[i]!;
    if (pos[i]! < 0) pos[i] = 0;
    else if (pos[i]! > 4) pos[i] = 4;
    else shown.push(i);
  }
  return shown;
}

export function menuKeyCursor(current: number, code: number): number {
  let cursor = current;
  if (code >> 8 === 0x48) {
    cursor--;
    if (cursor < 0) cursor = 0;
  } else if (code >> 8 === 0x50) {
    cursor++;
    if (cursor > 4) cursor = 4;
  }
  return cursor;
}

export function resetMenuStateForTesting(): void {
  curPos.fill(0);
  curDir.fill(UNSELECT);
  animCounter = 0;
}

export function runMainMenu(ctx: CanvasRenderingContext2D, assets: MainMenuAssets = {}): MainMenuHandle {
  const canvas = ctx.canvas;
  let picked: MenuChoice | null = null;
  let waitTicks = -1;
  let timer = 0;
  let disposed = false;
  let resolveChoice!: (choice: MenuChoice) => void;
  const choice = new Promise<MenuChoice>((resolve) => {
    resolveChoice = resolve;
  });

  function selectedIndex(): MenuChoice | null {
    const i = curDir.indexOf(SELECT);
    return i === -1 ? null : (i as MenuChoice);
  }

  function vymacknout(): void {
    curDir.fill(UNSELECT);
  }

  function drawFallback(): void {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ccc';
    ctx.font = '28px monospace';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Gates of Skeldal', 40, 80);
    const bandHeight = MENU_RECT.height / MENU_ITEMS.length;
    const current = selectedIndex();
    ctx.font = '20px monospace';
    ctx.textBaseline = 'middle';
    MENU_ITEMS.forEach((label, i) => {
      const y = MENU_RECT.y + i * bandHeight + bandHeight / 2;
      ctx.fillStyle = i === current ? '#ffe38c' : '#8899aa';
      ctx.fillText(label, MENU_RECT.x, y);
    });
  }

  function logoFrame(i: number): ImageData | undefined {
    return assets.logoFrames?.[i] ?? (i === 0 ? assets.logo?.image : undefined);
  }

  function drawStatic(target: CanvasRenderingContext2D): void {
    target.fillStyle = '#000';
    target.fillRect(0, 0, 640, 480);
    if (assets.background) target.putImageData(assets.background, 0, 0);
    const logo = logoFrame(0);
    if (logo) target.putImageData(logo, 0, assets.logo?.y ?? LOGO_Y);
    if (assets.version) drawAlignedText(target, assets.version.font, assets.version.text, 639, 479, 2, 2, fontColors(rgb555(31, 31, 31)));
  }

  function zobrazPodleMasky(barva: number, anim: number): void {
    const frame = assets.buttonFrames?.[anim];
    const mask = assets.hotspotMask;
    if (!frame || !mask) return;
    const width = frame.width;
    const height = Math.min(frame.height, mask.height);
    const out = ctx.getImageData(MENU_RECT.x, MENU_RECT.y, width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (mask.indices[y * width + x] !== barva) continue;
        const at = (y * width + x) * 4;
        out.data[at] = frame.data[at]!;
        out.data[at + 1] = frame.data[at + 1]!;
        out.data[at + 2] = frame.data[at + 2]!;
        out.data[at + 3] = 255;
      }
    }
    ctx.putImageData(out, MENU_RECT.x, MENU_RECT.y);
  }

  function prehrajAnimaciVMenu(): void {
    if (animCounter % MENU_SPEED === 0) {
      const logo = logoFrame(animCounter / MENU_SPEED);
      if (logo) ctx.putImageData(logo, 0, LOGO_Y);
      for (const i of stepMenuButtons(curPos, curDir)) zobrazPodleMasky(i + 1, curPos[i]!);
    }
    animCounter++;
    if (animCounter >= MENU_SPEED * LOGO_FRAMES) animCounter = 0;
  }

  function onTimer(): void {
    if (assets.background) prehrajAnimaciVMenu();
    if (picked === null) return;
    if (waitTicks < 0) {
      if (curPos[picked] === 0 || !assets.buttonFrames) waitTicks = 1;
      return;
    }
    if (waitTicks-- > 0) return;
    const done = picked;
    dispose();
    resolveChoice(done);
  }

  function select(index: MenuChoice): void {
    if (picked !== null) return;
    detachInput();
    picked = index;
    curDir[index] = UNSELECT;
  }

  function click(): void {
    const i = selectedIndex();
    if (i !== null) select(i);
  }

  function onKeydown(e: KeyboardEvent): void {
    const key = deviceKeyCode(e);
    if (key === null) return;
    e.preventDefault();
    if (key >> 8 === 28 || key >> 8 === 57) {
      click();
      return;
    }
    const current = selectedIndex() ?? -1;
    const cursor = menuKeyCursor(current, key);
    for (let i = 0; i < 5; i++) curDir[i] = i === cursor ? SELECT : UNSELECT;
    if (!assets.background) drawFallback();
    globalKbd(key, canvas);
  }

  function hitTest(x: number, y: number): MenuChoice | null {
    return assets.hotspotMask ? hitTestMenu(assets.hotspotMask, x, y) : hitTestMenuBands(x, y);
  }

  function insideRegion(x: number, y: number): boolean {
    return x >= MENU_RECT.x && x <= MENU_RECT.x + MENU_RECT.width && y >= MENU_RECT.y && y <= MENU_RECT.y + MENU_RECT.height;
  }

  function promacknuti(x: number, y: number): void {
    vymacknout();
    if (!insideRegion(x, y)) return;
    const hit = hitTest(x, y);
    if (hit !== null) curDir[hit] = SELECT;
  }

  function onMouseMove(e: MouseEvent): void {
    const { x, y } = clientToCanvasPoint(canvas, e.clientX, e.clientY);
    promacknuti(x, y);
    if (!assets.background) drawFallback();
  }

  function onMouseDown(e: MouseEvent): void {
    if (e.button !== 0) return;
    const { x, y } = clientToCanvasPoint(canvas, e.clientX, e.clientY);
    promacknuti(x, y);
    if (insideRegion(x, y)) click();
    if (!assets.background) drawFallback();
  }

  function detachInput(): void {
    window.removeEventListener('keydown', onKeydown);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
  }

  function dispose(): void {
    disposed = true;
    detachInput();
    window.clearInterval(timer);
  }

  function start(): void {
    if (disposed) return;
    timer = window.setInterval(onTimer, TIMER_MS);
    window.addEventListener('keydown', onKeydown);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
  }

  if (assets.background) {
    const back = offscreen(canvas.width, canvas.height);
    drawStatic(back);
    void effectShow(ctx, back.getImageData(0, 0, canvas.width, canvas.height)).then(start);
  } else {
    drawFallback();
    start();
  }

  return { choice, dispose };
}
