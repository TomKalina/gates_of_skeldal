import { describe, expect, it } from 'vitest';
import { createKeyboardDevice, getBiosCode, keyboardDevice } from './keyboard-map';

describe('sdl_keycode_map', () => {
  it('gives the BIOS code of the normal, shift and ctrl columns', () => {
    expect(getBiosCode('KeyW', false, false)).toBe(0x1177);
    expect(getBiosCode('KeyW', true, false)).toBe(0x1157);
    expect(getBiosCode('KeyW', true, true)).toBe(0x1117);
    expect(getBiosCode('ArrowLeft', false, true)).toBe(0x7300);
    expect(getBiosCode('Numpad8', false, false)).toBe(0x4838);
    expect(getBiosCode('F11', false, false)).toBe(0x8500);
    expect(getBiosCode('ShiftLeft', false, false)).toBe(0);
    expect(getBiosCode('Quote', false, true)).toBe(0);
  });
});

describe('keyboard device', () => {
  it('maps printable keys through the Czech tables and keeps the scan code', () => {
    const st = createKeyboardDevice();
    expect(keyboardDevice(st, 0x0332, false)).toBe(0x0388);
    expect(keyboardDevice(st, 0x0221, false)).toBe(0x0231);
    expect(keyboardDevice(st, 0x1579, false)).toBe(0x1579);
    expect(keyboardDevice(st, 0x1a5b, false)).toBe(0x1aa3);
    expect(keyboardDevice(st, 0x1e61, true)).toBe(0x1e41);
    expect(keyboardDevice(st, 0x4f31, false)).toBe(0x4f31);
    expect(keyboardDevice(st, 0x3920, false)).toBe(0x3920);
    expect(keyboardDevice(st, 0x1c0d, false)).toBe(0x1c0d);
  });

  it('uses = and + as the carka and hacek dead keys', () => {
    const st = createKeyboardDevice();
    expect(keyboardDevice(st, 0x0d3d, false)).toBeNull();
    expect(keyboardDevice(st, 0x1e61, false)).toBe(0x1ea0);
    expect(keyboardDevice(st, 0x0d2b, false)).toBeNull();
    expect(keyboardDevice(st, 0x2e63, false)).toBe(0x2e87);
    expect(keyboardDevice(st, 0x0d2b, false)).toBeNull();
    expect(keyboardDevice(st, 0x4b00, false)).toBe(0x4b00);
    expect(keyboardDevice(st, 0x1f73, true)).toBe(0x1f9b);
    expect(keyboardDevice(st, 0x4e2b, false)).toBe(0x4e2b);
  });
});
