const keys = { shift: false, control: false, capslock: false };

export function updateKeyState(e: KeyboardEvent): void {
  keys.capslock = e.getModifierState?.('CapsLock') ?? false;
  keys.shift = e.shiftKey;
  keys.control = e.ctrlKey;
}

export function setControlKeyState(v: boolean): void {
  keys.control = v;
}

export function getControlKeyState(): boolean {
  return keys.control;
}

export function getShiftKeyState(): boolean {
  return keys.shift;
}

export function getCapslockState(): boolean {
  return keys.capslock;
}
