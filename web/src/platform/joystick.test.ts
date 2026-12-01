import { afterEach, describe, expect, it, vi } from 'vitest';
import { adjustDeadzone, axisDynamic, buttonFromString, checkAxisDir, createJoystickState, generateJEvent, isJoystickEnabled, joystickConfig, joystickHandle, sdlJoystickAxis, sdlJoystickButton } from './joystick';

const none = () => null;

describe('init_joystick', () => {
  it('builds the default button map with F12 winning mod+button14', () => {
    const cfg = joystickConfig(none);
    expect(cfg.enabled).toBe(true);
    expect(cfg.walkDeadzone).toBe(0x4000);
    expect(cfg.cursorDeadzone).toBe(0x800);
    expect(cfg.buttons.slice(0, 15)).toEqual(['lclick', 'rclick', 'enter', 'space', 'F2', 'F1', 'F3', 'disabled', 'ctrl_lclick', 'backspace', 'mod_key', 'map', 'merge', 'right', 'left']);
    expect(cfg.buttonsMod[14]).toBe('F12');
    expect(cfg.buttonsMod[10]).toBe('mod_key');
  });

  it('reads the controller section and copies mod_key to the mod map', () => {
    const ini: Record<string, string> = { enabled: 'off', swap_sticks: 'on', walk_deadzone: '1000', button7: 'mod_key', 'mod+button0': 'escape', button1: 'nonsense' };
    const cfg = joystickConfig((k) => ini[k] ?? null);
    expect(cfg.enabled).toBe(false);
    expect(cfg.swapAxis).toBe(true);
    expect(cfg.walkDeadzone).toBe(1000);
    expect(cfg.buttons[7]).toBe('mod_key');
    expect(cfg.buttonsMod[7]).toBe('mod_key');
    expect(cfg.buttonsMod[0]).toBe('escape');
    expect(cfg.buttons[1]).toBe('disabled');
    expect(buttonFromString('ctrl+lclick')).toBe('ctrl_lclick');
    expect(buttonFromString('merge_group')).toBe('merge');
  });
});

describe('generate_j_event', () => {
  it('starts the stick timer on the first button and maps buttons to keys and clicks', () => {
    const st = createJoystickState(joystickConfig(none));
    expect(generateJEvent(st, 0, false)).toEqual([{ kind: 'start' }, { kind: 'mouse', button: 0, up: false }]);
    expect(generateJEvent(st, 0, true)).toEqual([{ kind: 'mouse', button: 0, up: true }]);
    expect(generateJEvent(st, 2, false)).toEqual([{ kind: 'key', scan: 'Enter' }]);
    expect(generateJEvent(st, 2, true)).toEqual([]);
    expect(generateJEvent(st, 14, false)).toEqual([{ kind: 'key', scan: 'PageDown' }]);
    expect(generateJEvent(st, 8, false)).toEqual([{ kind: 'ctrl', on: true }, { kind: 'mouse', button: 0, up: false }]);
    expect(generateJEvent(st, 40, false)).toEqual([]);
  });

  it('uses the mod map while the mod button is held', () => {
    const st = createJoystickState(joystickConfig(none));
    generateJEvent(st, 10, false);
    expect(st.modKey).toBe(true);
    expect(generateJEvent(st, 5, false)).toEqual([{ kind: 'key', scan: 'Escape' }]);
    expect(generateJEvent(st, 0, false)).toEqual([{ kind: 'key', scan: 'F10' }]);
    generateJEvent(st, 10, true);
    expect(generateJEvent(st, 5, false)).toEqual([{ kind: 'key', scan: 'F1' }]);
  });

  it('ignores buttons when the controller is disabled', () => {
    const st = createJoystickState(joystickConfig((k) => (k === 'enabled' ? '0' : null)));
    expect(generateJEvent(st, 0, false)).toEqual([]);
    expect(st.used).toBe(false);
  });
});

describe('joystick_handle', () => {
  it('applies the dead zones and the cursor speed curve', () => {
    expect(adjustDeadzone(0x5000, 0x4000)).toBe(0x1000);
    expect(adjustDeadzone(-0x5000, 0x4000)).toBe(-0x1000);
    expect(adjustDeadzone(0x3000, 0x4000)).toBe(0);
    expect(axisDynamic(32000)).toBe(25);
    expect(axisDynamic(-32000)).toBe(-25);
    expect(axisDynamic(5000)).toBe(0);
  });

  it('repeats a held walk direction after the cooldown', () => {
    const st = createJoystickState(joystickConfig(none));
    expect(checkAxisDir(st, 1, 0x3000)).toBe(1);
    expect(st.axis1Cooldown).toBe(0x4000 + 0x1000 - 0x400);
    let n = 0;
    while (checkAxisDir(st, 1, 0x3000) === 0) n++;
    expect(n).toBe(19);
    expect(checkAxisDir(st, 1, 0)).toBe(0);
    expect(st.axis1Cooldown).toBe(-1);
  });

  it('walks with the left stick and moves the cursor with the right one', () => {
    const st = createJoystickState(joystickConfig(none));
    const axes = [0, -32767, 32000, 0];
    const r = joystickHandle(st, (i) => axes[i] ?? 0, { x: 630, y: 10 });
    expect(r.scan).toBe('ArrowUp');
    expect(r.move).toEqual({ x: 639, y: 10 });
    st.modKey = true;
    st.axis1Cooldown = -1;
    const side = joystickHandle(st, (i) => [-32767, 0, 0, 0][i] ?? 0, { x: 0, y: 0 });
    expect(side.scan).toBe('End');
    expect(side.move).toBeNull();
    const diag = joystickHandle(createJoystickState(joystickConfig(none)), (i) => [30000, 30000, 0, 0][i] ?? 0, { x: 0, y: 0 });
    expect(diag.scan).toBeNull();
  });

  it('maps the standard gamepad layout to the SDL button order', () => {
    expect(sdlJoystickButton('standard', 0)).toBe(0);
    expect(sdlJoystickButton('standard', 4)).toBe(9);
    expect(sdlJoystickButton('standard', 5)).toBe(10);
    expect(sdlJoystickButton('standard', 8)).toBe(4);
    expect(sdlJoystickButton('standard', 9)).toBe(6);
    expect(sdlJoystickButton('standard', 16)).toBe(5);
    expect(sdlJoystickButton('standard', 15)).toBe(14);
    expect(sdlJoystickButton('standard', 6)).toBe(-1);
    expect(sdlJoystickButton('', 6)).toBe(6);
    expect(sdlJoystickAxis(-1)).toBe(-32767);
    expect(sdlJoystickAxis(0.5)).toBe(16384);
  });
});

describe('is_joystick_enabled', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('needs an exposed controller and the enabled mapping', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [null] });
    expect(isJoystickEnabled(joystickConfig(none))).toBe(false);
    vi.stubGlobal('navigator', { getGamepads: () => [null, {}] });
    expect(isJoystickEnabled(joystickConfig(none))).toBe(true);
    expect(isJoystickEnabled(joystickConfig((k) => (k === 'enabled' ? '0' : null)))).toBe(false);
  });
});
