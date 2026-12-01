import { describe, expect, it } from 'vitest';
import { messageButtonAt, messageKey, openMessageWin } from './message-box';
import { monoFont } from './test-font';

describe('openMessageWin', () => {
  const font = monoFont(8, 10);
  const box = openMessageWin(font, ['Quit?', 'Yes', 'No'], 'an', 0, 1);

  it('centres the window like open_message_win', () => {
    expect(box.xs).toBe(170);
    expect(box.ys).toBe(80);
    expect(box.x).toBe(320 - (160 >> 1));
    expect(box.y).toBe(180 - (70 >> 1));
  });

  it('places the label and the bottom-aligned buttons', () => {
    expect(box.lines).toEqual([{ text: 'Quit?', x: box.x + 10, y: box.y + 10 }]);
    expect(box.buttons.map((b) => [b.id, b.x - box.x, b.y - box.y, b.xs, b.ys])).toEqual([
      [0, 20, 40, 60, 20],
      [1, 90, 40, 60, 20],
    ]);
  });

  it('maps clicks and keys to button ids', () => {
    expect(messageButtonAt(box, box.x + 30, box.y + 50)).toBe(0);
    expect(messageButtonAt(box, box.x + 15, box.y + 50)).toBeNull();
    expect(messageKey(box, 'n')).toBe(1);
    expect(messageKey(box, 'Enter')).toBe(0);
    expect(messageKey(box, 'Escape')).toBe(1);
    expect(messageKey(box, 'x')).toBeNull();
  });
});
