import { describe, expect, it } from 'vitest';
import { iniGetBoolean, iniGetValueBoolean } from './ini';

describe('ini booleans', () => {
  it('accepts the words of ini_get_value_boolean in any case', () => {
    expect(['true', 'ON', '1', 'Yes'].map(iniGetValueBoolean)).toEqual([1, 1, 1, 1]);
    expect(['false', 'Off', '0', 'NO'].map(iniGetValueBoolean)).toEqual([0, 0, 0, 0]);
    expect(iniGetValueBoolean('2')).toBe(-1);
  });

  it('falls back to the default for a missing or unknown value', () => {
    expect(iniGetBoolean(null, 0)).toBe(0);
    expect(iniGetBoolean('maybe', 0)).toBe(0);
    expect(iniGetBoolean('on', 0)).toBe(1);
  });
});
