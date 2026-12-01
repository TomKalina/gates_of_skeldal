import { kamenickyToUnicode } from '../formats/enc-file';
import { createKeyboardDevice, getBiosCode, keyboardDevice } from '../platform/keyboard-map';
import { E_KEYBOARD, E_MOUSE } from './event-tree';
import { MS_EVENT_MOUSE_LPRESS, MS_EVENT_MOUSE_LRELEASE, MS_EVENT_MOUSE_MPRESS, MS_EVENT_MOUSE_MRELEASE, MS_EVENT_MOUSE_RPRESS, MS_EVENT_MOUSE_RRELEASE, type Gui, type MsEvent } from './gui';

export function keyboardCode(e: KeyboardEvent): number {
  if (e.code === 'Enter' && e.altKey) return 0;
  return getBiosCode(e.code, e.shiftKey, e.ctrlKey);
}

export function keyText(code: number): string | undefined {
  const c = code & 0xff;
  return c >= 32 ? kamenickyToUnicode(new Uint8Array([c])) : undefined;
}

const guiKeyboardDevice = createKeyboardDevice();

export function deviceKeyCode(e: KeyboardEvent): number | null {
  if (e.metaKey) return null;
  const code = keyboardCode(e);
  if (!code) return null;
  return keyboardDevice(guiKeyboardDevice, code, e.getModifierState?.('CapsLock') ?? false);
}

export function mouseEventType(button: number, release: boolean): number {
  if (button === 0) return release ? MS_EVENT_MOUSE_LRELEASE : MS_EVENT_MOUSE_LPRESS;
  if (button === 2) return release ? MS_EVENT_MOUSE_RRELEASE : MS_EVENT_MOUSE_RPRESS;
  return release ? MS_EVENT_MOUSE_MRELEASE : MS_EVENT_MOUSE_MPRESS;
}

export function domMsEvent(buttons: number, eventType: number, x: number, y: number): MsEvent {
  return { eventType, x: Math.floor(x), y: Math.floor(y), tl1: (buttons & 1) !== 0, tl2: (buttons & 2) !== 0, tl3: (buttons & 4) !== 0 };
}

export function mergeMsEvent(pending: MsEvent | null, next: MsEvent): MsEvent {
  return pending ? { ...next, eventType: pending.eventType | next.eventType } : next;
}

export function sendGuiMouse(gui: Gui, ms: MsEvent): void {
  gui.tree.send({ msg: E_MOUSE, ms });
  gui.poll();
}

export function sendGuiKey(gui: Gui, e: KeyboardEvent): void {
  const key = deviceKeyCode(e);
  if (key === null) return;
  const text = keyText(key);
  gui.tree.send({ msg: E_KEYBOARD, key, ...(text !== undefined ? { text } : {}) });
  gui.poll();
}
