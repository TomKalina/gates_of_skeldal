import { describe, expect, it } from 'vitest';
import { haggleButtonAt, inputLineCursorTick, haggleKey, keeperHoverAt, keeperSlotAt, openHaggle } from './shop-screen';

describe('shop screen', () => {
  it('maps keeper clicks and hover to the eight slots', () => {
    expect(keeperSlotAt(30, 226)).toBe(0);
    expect(keeperSlotAt(30 + 54 * 3 + 1, 226 + 61)).toBe(7);
    expect(keeperSlotAt(29, 300)).toBeNull();
    expect(keeperSlotAt(30 + 54 * 4, 226)).toBe(4);
    expect(keeperHoverAt(30, 226)).toBeNull();
    expect(keeperHoverAt(31, 227)).toBe(0);
    expect(keeperHoverAt(31, 226 + 120)).toBeNull();
  });

  it('blinks the input line cursor every CURSOR_SPEED+1 timer ticks and shows it after a key', () => {
    const h = openHaggle(10);
    expect(h.cursorOn).toBe(false);
    haggleKey(h, { key: '5' });
    expect(h.cursorOn).toBe(true);
    let flips = 0;
    for (let t = 0; t < 12; t++) if (inputLineCursorTick(h, 1)) flips++;
    expect(flips).toBe(2);
  });

  it('edits the haggle input like input_line', () => {
    const h = openHaggle(120);
    h.text = '55';
    h.cursor = 2;
    expect(haggleKey(h, { key: '1' })).toBeNull();
    expect(h.text).toBe('1');
    for (const k of ['2', '3', '4', '5', '6', '7', '8']) haggleKey(h, { key: k });
    expect(h.text).toBe('1234567');
    haggleKey(h, { key: 'ArrowLeft' });
    haggleKey(h, { key: 'Backspace' });
    expect(h.text).toBe('123457');
    expect(h.cursor).toBe(5);
    expect(haggleKey(h, { key: 'Enter' })).toBe('ok');
    expect(haggleKey(h, { key: 'Escape' })).toBe('cancel');
  });

  it('finds the haggle buttons', () => {
    expect(haggleButtonAt(300, 200)).toBe(30);
    expect(haggleButtonAt(400, 200)).toBe(20);
    expect(haggleButtonAt(200, 200)).toBeNull();
  });
});
