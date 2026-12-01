import { describe, expect, it } from 'vitest';
import { Book, layoutBook, XLEFT, XRIGHT, YLEFT, YMAX } from './book';
import { monoFont } from '../gui/test-font';

const font = monoFont(6, 10);
const source = { font, pictureSize: (n: string) => (n === 'PIC.PCX' ? { width: 40, height: 30 } : null) };

function bytes(s: string): Uint8Array {
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

function book(text: string, odst = 1): Book {
  const b = new Book();
  b.addText(source, bytes(text), odst);
  return b;
}

function visible(line: string): string {
  const esc = String.fromCharCode(27);
  return line.replace(new RegExp(`${esc}[sl][\\x40-\\xff]*?[\\x40-\\x7f]`, 'g'), '').replaceAll(`${esc}e`, '|');
}

describe('Book parser', () => {
  it('finds the section, breaks lines on <BR> and ends the page', () => {
    const b = book('[1]\r\nignored<P>\r\n[]\r\n[2]\r\nHello <BR>world<P>end\r\n[]', 2);
    expect(b.allText!.map(visible)).toEqual(['Hello ', 'world', '', '|']);
    const c = book('[1]\r\nHello <BR>world<P>end<BR>\r\n[]');
    expect(c.allText!.map(visible)).toEqual(['Hello ', 'world', '', 'end', '|']);
    expect(c.countPages()).toBe(1);
  });

  it('wraps a line once it is wider than XMAX', () => {
    const word = 'abcdefghij ';
    const c = book(`[7]${word.repeat(6)}<BR>[]`, 7);
    const lines = c.allText!.map(visible).filter((l) => l && l !== '|');
    expect(lines[0]).toBe('abcdefghij abcdefghij abcdefghij');
    expect(lines.length).toBe(2);
  });

  it('honours & escapes and converts Windows-1250 sections', () => {
    const c = book('[1w]&<b&> \xe8<BR>[]');
    expect(c.allText!.map(visible)[0]).toBe('<b> \x87');
  });

  it('centres text between <CENTER> tags', () => {
    const c = book('[1]<CENTER>ab<BR></CENTER>[]');
    expect(c.allText![0]!.startsWith('\x1bs')).toBe(true);
  });

  it('records a left-aligned picture and narrows the text', () => {
    const c = book('[1]<IMG SRC=pic.pcx ALIGN=LEFT>text[]');
    expect(c.allText![0]).toContain('\x1bpPIC.PCX:');
  });

  it('round trips through save and load', () => {
    const c = book('[1]a<P>b[]');
    const d = new Book();
    d.load(c.save());
    expect(d.allText).toEqual(c.allText);
  });
});

describe('layoutBook', () => {
  it('lays out two pages with their page numbers', () => {
    const c = book('[1]left<BR>[]');
    const page = layoutBook(c.allText, 1, font, () => 0, ['%d strana', 'strana %d'])!;
    expect(page.texts[0]).toMatchObject({ codes: ['l'.charCodeAt(0)], x: XLEFT, y: YLEFT });
    const numbers = page.texts.filter((t) => t.y === YLEFT + YMAX);
    expect(numbers[0]!.x).toBe(XLEFT);
    expect(numbers[1]!.x).toBe(XRIGHT + 254 - 8 * 6);
    expect(layoutBook(c.allText, 5, font, () => 0, ['', ''])).toBeNull();
  });
});
