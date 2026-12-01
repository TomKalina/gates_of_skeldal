let used = false;

export function markJoystickUsed(): void {
  used = true;
}

export function isJoystickUsed(): boolean {
  return used;
}

if (typeof window !== 'undefined') window.addEventListener('gamepadconnected', markJoystickUsed);
