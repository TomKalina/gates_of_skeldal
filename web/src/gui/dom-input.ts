import { E_KEYBOARD, E_MOUSE } from './event-tree';
import { MS_EVENT_MOUSE_LPRESS, MS_EVENT_MOUSE_LRELEASE, MS_EVENT_MOUSE_MPRESS, MS_EVENT_MOUSE_MRELEASE, MS_EVENT_MOUSE_RPRESS, MS_EVENT_MOUSE_RRELEASE, type Gui, type MsEvent } from './gui';

export function keyboardCode(e: KeyboardEvent): number {
  switch (e.code) {
    case 'Tab':
      return e.key === 'Unidentified' ? 0x0f00 : 0x0f09;
    case 'Enter':
    case 'NumpadEnter':
      return 0x1c0d;
    case 'Escape':
      return 0x011b;
    case 'Backspace':
      return 0x0e08;
    case 'ArrowRight':
      return 0x4d00;
    case 'ArrowLeft':
      return 0x4b00;
    case 'ArrowUp':
      return 0x4800;
    case 'ArrowDown':
      return 0x5000;
    case 'Delete':
      return 0x5300;
    case 'Home':
      return 0x4700;
    case 'End':
      return 0x4f00;
    case 'PageUp':
      return 0x4900;
    case 'PageDown':
      return 0x5100;
  }
  const f = /^F(\d+)$/.exec(e.code);
  if (f) return (58 + Number(f[1])) << 8;
  if ([...e.key].length === 1) {
    const c = e.key.charCodeAt(0);
    return c < 0x100 ? c : 0xa0;
  }
  return 0;
}

export function mouseEventType(button: number, release: boolean): number {
  if (button === 0) return release ? MS_EVENT_MOUSE_LRELEASE : MS_EVENT_MOUSE_LPRESS;
  if (button === 2) return release ? MS_EVENT_MOUSE_RRELEASE : MS_EVENT_MOUSE_RPRESS;
  return release ? MS_EVENT_MOUSE_MRELEASE : MS_EVENT_MOUSE_MPRESS;
}

export function domMsEvent(buttons: number, eventType: number, x: number, y: number): MsEvent {
  return { eventType, x: Math.floor(x), y: Math.floor(y), tl1: (buttons & 1) !== 0, tl2: (buttons & 2) !== 0, tl3: (buttons & 4) !== 0 };
}

export function sendGuiMouse(gui: Gui, ms: MsEvent): void {
  gui.tree.send({ msg: E_MOUSE, ms });
  gui.poll();
}

export function sendGuiKey(gui: Gui, e: KeyboardEvent): void {
  gui.tree.send({ msg: E_KEYBOARD, key: keyboardCode(e), ...(e.key.length === 1 ? { text: e.key } : {}) });
  gui.poll();
}
