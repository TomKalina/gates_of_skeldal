import { describe, expect, it } from 'vitest';
import { highlight, zalamovani } from './primitives';
import { monoFont } from './test-font';

describe('zalamovani', () => {
  const font = monoFont(10, 12);

  it('keeps a short line', () => {
    expect(zalamovani(font, 'abc', 100)).toEqual({ lines: ['abc'], xs: 30, ys: 12 });
  });

  it('wraps at the last space before the width is reached', () => {
    const r = zalamovani(font, 'aaa bbb ccc', 50);
    expect(r.lines).toEqual(['aaa', 'bbb', 'ccc']);
    expect(r.xs).toBe(50);
    expect(r.ys).toBe(36);
  });

  it('runs past the limit until a space appears', () => {
    expect(zalamovani(font, 'aaaaaaa bb', 30).lines).toEqual(['aaaaaaa', 'bb']);
  });

  it('splits on newlines and measures the last part', () => {
    const r = zalamovani(font, 'aaaaaa bb\nc', 50);
    expect(r.lines).toEqual(['aaaaaa', 'bb', 'c']);
    expect(r.xs).toBe(10);
  });
});

describe('highlight', () => {
  it('doubles and halves BAR_COLOR', () => {
    const c = (15 << 10) | (13 << 5) | 11;
    expect(highlight(c)).toEqual({ light: (30 << 10) | (26 << 5) | 22, shadow: (7 << 10) | (6 << 5) | 5 });
  });

  it('saturates overflowing channels', () => {
    expect(highlight(31).light).toBe(0x20 | 31);
  });
});
