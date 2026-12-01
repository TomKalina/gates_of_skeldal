import { describe, expect, it } from 'vitest';
import { bottDispText, bottTimerTick, MSG_DELAY } from './status-line';
import { patchStringTable } from './texty';

describe('bott text timer', () => {
  it('clears the text after MSG_DELAY ticks and restarts on a new text', () => {
    const t = { text: '', counter: 0 };
    bottDispText(t, 'a');
    expect(bottTimerTick(t, MSG_DELAY - 1)).toBe(false);
    bottDispText(t, 'b');
    expect(bottTimerTick(t, MSG_DELAY - 1)).toBe(false);
    expect(bottTimerTick(t, 1)).toBe(true);
    expect(t.text).toBe('');
  });

  it('shows the placeholder for a missing text', () => {
    const t = { text: '', counter: 0 };
    bottDispText(t, undefined);
    expect(t.text).toBe('Chybi popisek!!');
  });
});

describe('patchStringTable', () => {
  it('applies the skeldal.c string table patches', () => {
    const out = patchStringTable(new Map([[98, 'Uložit'], [144, 'x']]));
    expect(out.get(98)).toBe('Uložit');
    expect(out.get(99)).toBe('CRT Filter (>720p)');
    expect(out.get(144)).toBe('Zrychlit souboje');
  });
});
