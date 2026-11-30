import { describe, expect, it } from 'vitest';
import { TITLE_HEAD, TITLE_KONEC, TITLE_NAME, TitleReader, Titles } from './titles';
import type { BitmapFont } from '../gfx/bitmap-font';
import { BGSWITCHBIT } from '../video/mgif-play';

const enc = (s: string) => new TextEncoder().encode(s);

function solidFont(width: number, height: number): BitmapFont {
  const at = 512;
  const data = new Uint8Array(at + 2 + width * height).fill(2, at + 2);
  data[at] = width;
  data[at + 1] = height;
  for (let c = 1; c < 256; c++) {
    data[c * 2] = at & 255;
    data[c * 2 + 1] = at >> 8;
  }
  return { data };
}

describe('menu.c get_next_title', () => {
  it('reads lines like temp_storage_gets(buffer,80) and ends with *KONEC', () => {
    const long = 'x'.repeat(100);
    const r = new TitleReader(enc(`a\r\n${long}\nb`));
    expect(new TextDecoder().decode(r.next())).toBe('a');
    expect(r.next().length).toBe(79);
    expect(new TextDecoder().decode(r.next())).toBe('x'.repeat(21));
    expect(new TextDecoder().decode(r.next())).toBe('b');
    expect(new TextDecoder().decode(r.next())).toBe('*KONEC');
  });
});

function makeTitles(text: string): Titles {
  return new Titles(new TitleReader(enc(text)), { big: solidFont(8, 12), bold: solidFont(4, 6) }, new Uint16Array(640 * 480).fill(0x1111));
}

describe('menu.c insert_next_line', () => {
  it('runs the star commands and draws the next text line at 360+ztrata', () => {
    const t = makeTitles('*line 20\n*head\nAB\n*name\nC\n');
    expect(t.insertNextLine(0)).toBe(20);
    expect(t.mode).toBe(TITLE_HEAD);
    expect(t.buffer2[360 * 640 + 50]).not.toBe(BGSWITCHBIT);
    expect(t.buffer2[360 * 640 + 49]).toBe(BGSWITCHBIT);
    expect(t.insertNextLine(-5)).toBe(20);
    expect(t.mode).toBe(TITLE_NAME);
    expect(t.buffer2[355 * 640 + 100]).not.toBe(BGSWITCHBIT);
  });

  it('switches to the small font, the speed and the end', () => {
    const t = makeTitles('*SMALL\n*line 1\n*TEXT\n*SPEED 8\nA\n*KONEC\n');
    expect(t.insertNextLine(0)).toBe(6);
    expect(t.speedscroll).toBe(8);
    expect(t.insertNextLine(0)).toBe(-1);
    expect(t.mode).toBe(TITLE_KONEC);
  });
});

describe('menu.c titles scrolling', () => {
  it('scans line extents, scrolls them up and copies text over the picture', () => {
    const t = makeTitles('*line 0\n*head\nA\n');
    t.lcounter = 0;
    t.fill();
    expect(t.lcounter).toBe(12);
    t.scanLines(360, 1);
    expect(Array.from(t.titleLines.subarray(720, 722))).toEqual([50, 58]);
    for (let i = 0; i < 12; i++) t.step(1);
    expect(t.screen[(60 + 359 - 11) * 640 + 50]).not.toBe(0x1111);
    expect(t.screen[(60 + 100) * 640 + 50]).toBe(0x1111);
  });
});
