import { iniGetBoolean } from './ini';
import { getControlKeyState, setControlKeyState } from './input-context';
import { mouseCursorState } from './mouse-cursor';
import { SDL_SCANCODE_DOWN, SDL_SCANCODE_END, SDL_SCANCODE_ESCAPE, SDL_SCANCODE_LEFT, SDL_SCANCODE_PAGEDOWN, SDL_SCANCODE_RETURN, SDL_SCANCODE_RIGHT, SDL_SCANCODE_SPACE, SDL_SCANCODE_UP } from './keyboard-map';

let used = false;

export function markJoystickUsed(): void {
  used = true;
}

export function isJoystickUsed(): boolean {
  return used;
}

export type JoystickButton =
  | 'disabled'
  | 'enter'
  | 'space'
  | 'ctrl'
  | 'lclick'
  | 'rclick'
  | 'ctrl_lclick'
  | 'escape'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'turn_left'
  | 'turn_right'
  | 'merge'
  | 'split1'
  | 'split2'
  | 'split3'
  | 'split4'
  | 'split5'
  | 'split6'
  | 'map'
  | 'F1'
  | 'F2'
  | 'F3'
  | 'F4'
  | 'F5'
  | 'F6'
  | 'F7'
  | 'F8'
  | 'F9'
  | 'F10'
  | 'F11'
  | 'F12'
  | 'backspace'
  | 'mod_key';

export interface JoystickConfig {
  enabled: boolean;
  swapAxis: boolean;
  walkDeadzone: number;
  cursorDeadzone: number;
  buttons: JoystickButton[];
  buttonsMod: JoystickButton[];
}

const BUTTON_NAMES: Readonly<Record<string, JoystickButton>> = {
  enter: 'enter',
  space: 'space',
  ctrl: 'ctrl',
  lclick: 'lclick',
  rclick: 'rclick',
  'ctrl+lclick': 'ctrl_lclick',
  escape: 'escape',
  up: 'up',
  down: 'down',
  left: 'left',
  right: 'right',
  turn_left: 'turn_left',
  turn_right: 'turn_right',
  merge_group: 'merge',
  split1: 'split1',
  split2: 'split2',
  split3: 'split3',
  split4: 'split4',
  split5: 'split5',
  split6: 'split6',
  map: 'map',
  F1: 'F1',
  F2: 'F2',
  F3: 'F3',
  F4: 'F4',
  F5: 'F5',
  F6: 'F6',
  F7: 'F7',
  F8: 'F8',
  F9: 'F9',
  F10: 'F10',
  F11: 'F11',
  F12: 'F12',
  backspace: 'backspace',
  mod_key: 'mod_key',
};

export function buttonFromString(s: string): JoystickButton {
  return BUTTON_NAMES[s] ?? 'disabled';
}

function iniGetInt(value: string | null, defval: number): number {
  if (value === null) return defval;
  const n = Number.parseInt(value, 10);
  return Number.isNaN(n) ? defval : n;
}

function toShort(v: number): number {
  return (v << 16) >> 16;
}

export function joystickConfig(get: (key: string) => string | null): JoystickConfig {
  const buttons: JoystickButton[] = Array.from({ length: 32 }, () => 'disabled');
  const buttonsMod: JoystickButton[] = Array.from({ length: 32 }, () => 'disabled');
  buttons[0] = 'lclick';
  buttons[1] = 'rclick';
  buttons[2] = 'enter';
  buttons[3] = 'space';
  buttons[5] = 'F1';
  buttons[4] = 'F2';
  buttonsMod[4] = 'F5';
  buttons[6] = 'F3';
  buttons[8] = 'ctrl_lclick';
  buttons[10] = 'mod_key';
  buttonsMod[10] = 'mod_key';
  buttons[11] = 'map';
  buttons[12] = 'merge';
  buttons[14] = 'left';
  buttons[13] = 'right';
  buttons[9] = 'backspace';
  buttonsMod[5] = 'escape';
  buttonsMod[9] = 'F4';
  buttonsMod[14] = 'F6';
  buttonsMod[2] = 'F7';
  buttonsMod[3] = 'F8';
  buttonsMod[1] = 'F9';
  buttonsMod[0] = 'F10';
  buttonsMod[11] = 'F11';
  buttonsMod[14] = 'F12';
  buttonsMod[13] = 'backspace';
  const cfg: JoystickConfig = {
    enabled: iniGetBoolean(get('enabled'), 1) !== 0,
    swapAxis: iniGetBoolean(get('swap_sticks'), 0) !== 0,
    walkDeadzone: toShort(iniGetInt(get('walk_deadzone'), 0x4000)),
    cursorDeadzone: toShort(iniGetInt(get('cursor_deadzone'), 0x800)),
    buttons,
    buttonsMod,
  };
  for (let i = 0; i < 32; i++) {
    const v = get(`button${i}`);
    if (v !== null) {
      const n = (cfg.buttons[i] = buttonFromString(v));
      if (n === 'mod_key') cfg.buttonsMod[i] = n;
    }
    const m = get(`mod+button${i}`);
    if (m !== null) cfg.buttonsMod[i] = buttonFromString(m);
  }
  return cfg;
}

export interface JoystickState {
  cfg: JoystickConfig;
  modKey: boolean;
  used: boolean;
  axis1Cooldown: number;
  axis2Cooldown: number;
}

export function createJoystickState(cfg: JoystickConfig): JoystickState {
  return { cfg, modKey: false, used: false, axis1Cooldown: -1, axis2Cooldown: -1 };
}

export type JoyEffect = { kind: 'start' } | { kind: 'key'; scan: string } | { kind: 'ctrl'; on: boolean } | { kind: 'mouse'; button: 0 | 2; up: boolean };

const BUTTON_SCANCODES: Partial<Record<JoystickButton, string>> = {
  enter: SDL_SCANCODE_RETURN,
  space: SDL_SCANCODE_SPACE,
  escape: SDL_SCANCODE_ESCAPE,
  up: SDL_SCANCODE_UP,
  down: SDL_SCANCODE_DOWN,
  left: SDL_SCANCODE_PAGEDOWN,
  right: SDL_SCANCODE_END,
  turn_left: SDL_SCANCODE_LEFT,
  turn_right: SDL_SCANCODE_RIGHT,
  merge: 'Insert',
  map: 'Tab',
  split1: 'Digit1',
  split2: 'Digit2',
  split3: 'Digit3',
  split4: 'Digit4',
  split5: 'Digit5',
  split6: 'Digit6',
  F1: 'F1',
  F2: 'F2',
  F3: 'F3',
  F4: 'F4',
  F5: 'F5',
  F6: 'F6',
  F7: 'F7',
  F8: 'F8',
  F9: 'F9',
  F10: 'F10',
  F11: 'F11',
  F12: 'F12',
  backspace: 'Backspace',
};

export function generateJEvent(st: JoystickState, button: number, up: boolean): JoyEffect[] {
  const out: JoyEffect[] = [];
  if (!st.cfg.enabled || button < 0 || button >= st.cfg.buttons.length) return out;
  if (!st.used) {
    out.push({ kind: 'start' });
    st.used = true;
  }
  const b = st.modKey ? st.cfg.buttonsMod[button]! : st.cfg.buttons[button]!;
  switch (b) {
    case 'ctrl':
      out.push({ kind: 'ctrl', on: !up });
      break;
    case 'lclick':
      out.push({ kind: 'mouse', button: 0, up });
      break;
    case 'rclick':
      out.push({ kind: 'mouse', button: 2, up });
      break;
    case 'ctrl_lclick':
      out.push({ kind: 'ctrl', on: !up }, { kind: 'mouse', button: 0, up });
      break;
    case 'mod_key':
      st.modKey = !up;
      break;
    default: {
      const scan = BUTTON_SCANCODES[b];
      if (scan && !up) out.push({ kind: 'key', scan });
    }
  }
  return out;
}

export function checkAxisDir(st: JoystickState, which: 1 | 2, valueIn: number): number {
  let value = valueIn;
  const range = 0x8000 - st.cfg.walkDeadzone;
  const step = range >> 4;
  const maxSpeed = range + (step << 2);
  let cooldown = which === 1 ? st.axis1Cooldown : st.axis2Cooldown;
  let r = 0;
  if (value === 0) cooldown = -1;
  else if (cooldown > 0) {
    cooldown -= step;
    if (cooldown < 0) cooldown = 0;
  } else if (value > 0) {
    if (cooldown < 0) value = step;
    cooldown = maxSpeed - value;
    r = 1;
  } else if (value < 0) {
    if (cooldown < 0) value = -step;
    cooldown = maxSpeed + value;
    r = -1;
  }
  if (which === 1) st.axis1Cooldown = cooldown;
  else st.axis2Cooldown = cooldown;
  return r;
}

export function adjustDeadzone(v: number, deadzone: number): number {
  if (v > deadzone) return v - deadzone;
  if (v < -deadzone) return v + deadzone;
  return 0;
}

export function axisDynamic(c: number): number {
  const f = Math.floor(Math.pow(Math.abs(c) * 0.001, 2) * 0.025);
  return c < 0 ? -f : f;
}

export interface JoystickHandleResult {
  move: { x: number; y: number } | null;
  scan: string | null;
}

export function joystickHandle(st: JoystickState, axis: (i: number) => number, ms: { x: number; y: number }): JoystickHandleResult {
  const cfg = st.cfg;
  let a1 = axis(cfg.swapAxis ? 2 : 0);
  let a2 = axis(cfg.swapAxis ? 3 : 1);
  if (Math.abs(a1) - Math.abs(a2) > 0x2000) a2 = 0;
  else if (Math.abs(a2) - Math.abs(a1) > 0x2000) a1 = 0;
  else {
    a1 = 0;
    a2 = 0;
  }
  const axis1 = checkAxisDir(st, 1, adjustDeadzone(a1, cfg.walkDeadzone));
  const axis2 = checkAxisDir(st, 2, adjustDeadzone(a2, cfg.walkDeadzone));
  const axis3 = axisDynamic(adjustDeadzone(axis(cfg.swapAxis ? 0 : 2), cfg.cursorDeadzone));
  const axis4 = axisDynamic(adjustDeadzone(axis(cfg.swapAxis ? 1 : 3), cfg.cursorDeadzone));
  let newx = Math.trunc(ms.x) + axis3;
  let newy = Math.trunc(ms.y) + axis4;
  if (newx < 0) newx = 0;
  if (newx > 639) newx = 639;
  if (newy < 0) newy = 0;
  if (newy > 479) newy = 479;
  const move = axis3 || axis4 ? { x: newx, y: newy } : null;
  let scn: string | null = null;
  if (axis2 === -1) scn = SDL_SCANCODE_UP;
  else if (axis2 === 1) scn = SDL_SCANCODE_DOWN;
  if (axis1 === -1) scn = st.modKey ? SDL_SCANCODE_END : SDL_SCANCODE_LEFT;
  else if (axis1 === 1) scn = st.modKey ? SDL_SCANCODE_PAGEDOWN : SDL_SCANCODE_RIGHT;
  return { move, scan: scn };
}

const STANDARD_TO_SDL: readonly number[] = [0, 1, 2, 3, 9, 10, -1, -1, 4, 6, 7, 8, 11, 12, 13, 14, 5];

export function sdlJoystickButton(mapping: string, index: number): number {
  return mapping === 'standard' ? (STANDARD_TO_SDL[index] ?? -1) : index;
}

export function sdlJoystickAxis(value: number | undefined): number {
  if (value === undefined) return 0;
  return Math.max(-32768, Math.min(32767, Math.round(value * 32767)));
}

export function isJoystickEnabled(cfg: JoystickConfig): boolean {
  if (!cfg.enabled || typeof navigator === 'undefined' || !navigator.getGamepads) return false;
  return navigator.getGamepads().some((g) => g);
}

export function attachJoystick(canvas: HTMLCanvasElement, cfg: JoystickConfig): void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
  const st = createJoystickState(cfg);
  const held = { tl1: false, tl2: false };
  let pressed: boolean[] = [];
  const pad = (): Gamepad | null => navigator.getGamepads().find((g) => g) ?? null;
  const msPoint = (): { x: number; y: number } => {
    const p = mouseCursorState();
    return p.x < 0 || p.y < 0 ? { x: 0, y: 0 } : { x: p.x, y: p.y };
  };
  const mouse = (type: string, button: number, x: number, y: number): void => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);
    const offX = rect.left + (rect.width - canvas.width * scale) / 2;
    const offY = rect.top + (rect.height - canvas.height * scale) / 2;
    const buttons = (held.tl1 ? 1 : 0) | (held.tl2 ? 2 : 0);
    canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: offX + (x + 0.5) * scale, clientY: offY + (y + 0.5) * scale, button, buttons, ctrlKey: getControlKeyState() }));
  };
  const key = (scan: string): void => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: scan }));
  };
  const handle = (): void => {
    const g = pad();
    if (!g) return;
    const r = joystickHandle(st, (i) => sdlJoystickAxis(g.axes[i]), msPoint());
    if (r.move) mouse('mousemove', 0, r.move.x, r.move.y);
    if (r.scan) key(r.scan);
  };
  const apply = (effects: JoyEffect[]): void => {
    for (const e of effects) {
      if (e.kind === 'start') {
        markJoystickUsed();
        window.setInterval(handle, 25);
      } else if (e.kind === 'ctrl') setControlKeyState(e.on);
      else if (e.kind === 'key') key(e.scan);
      else {
        if (e.button === 0) held.tl1 = !e.up;
        else held.tl2 = !e.up;
        const p = msPoint();
        mouse(e.up ? 'mouseup' : 'mousedown', e.button, Math.trunc(p.x), Math.trunc(p.y));
      }
    }
  };
  window.setInterval(() => {
    const g = pad();
    if (!g) return;
    const now = g.buttons.map((b) => b.pressed);
    now.forEach((down, i) => {
      if (down === (pressed[i] ?? false)) return;
      const button = sdlJoystickButton(g.mapping, i);
      if (button >= 0) apply(generateJEvent(st, button, !down));
    });
    pressed = now;
  }, 10);
}
