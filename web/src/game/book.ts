import { drawGlyphs, glyphSize, type BitmapFont, type FontColors } from '../gfx/bitmap-font';
import { unicodeToKamenicky, windows2kamenikChr } from '../formats/enc-file';
import { putIndexed, type IndexedImage } from '../gui/primitives';

export const XMAX = 254;
export const YMAX = 390;
export const XLEFT = 34;
export const YLEFT = 50;
export const XRIGHT = 354;

const ESC = 27;
const END_PAGE = 'e'.charCodeAt(0);
const SPACE = 's'.charCodeAt(0);
const PICTURE = 'p'.charCodeAt(0);
const END_LINE = 'l'.charCodeAt(0);
const EOF = -1;

const ANUM_CENTER = 0;
const ANUM_LEFT = 1;
const ANUM_RIGHT = 2;

export interface BookSource {
  font: BitmapFont;
  pictureSize(name: string): { width: number; height: number } | null;
}

class Reader {
  pos = 0;
  constructor(private readonly data: Uint8Array) {}

  getc(): number {
    if (this.pos >= this.data.length || this.data[this.pos] === 0) return EOF;
    return this.data[this.pos++]!;
  }

  ungetc(): void {
    this.pos--;
  }

  peek(): number {
    return this.pos < this.data.length && this.data[this.pos] !== 0 ? this.data[this.pos]! : EOF;
  }

  scanSet(stop: string): string | null {
    let out = '';
    for (;;) {
      const c = this.peek();
      if (c === EOF || stop.includes(String.fromCharCode(c))) break;
      out += String.fromCharCode(c);
      this.pos++;
    }
    return out.length ? out : null;
  }

  skipSpace(): void {
    for (;;) {
      const c = this.peek();
      if (c === 32 || (c >= 9 && c <= 13)) this.pos++;
      else return;
    }
  }

  scanChar(): number | null {
    const c = this.getc();
    return c === EOF ? null : c;
  }
}

function toCodes(s: string): number[] {
  return Array.from(s, (ch) => ch.charCodeAt(0));
}

export class Book {
  allText: string[] | null = null;
  private center = 0;
  private distend = 0;
  private readBuff = new Uint8Array(256);
  private writeBuff = new Uint8Array(256);
  private buffPos = 0;
  private buffEnd = 0;
  private totalWidth = XMAX;
  private leftSkip = 0;
  private linepos = 0;
  private lastSkip = 1;
  private pictureLen = 0;
  private winconv = false;
  private font!: BitmapFont;
  private source!: BookSource;

  private textWidth(codes: ArrayLike<number>, from = 0, to = codes.length): number {
    let w = 0;
    for (let i = from; i < to && codes[i]; i++) w += glyphSize(this.font, codes[i]!).width;
    return w;
  }

  private textHeight(codes: ArrayLike<number>, from = 0, to = codes.length): number {
    let h = 0;
    for (let i = from; i < to && codes[i]; i++) h = Math.max(h, glyphSize(this.font, codes[i]!).height);
    return h;
  }

  private strAdd(buf: Uint8Array, len?: number): void {
    let end = 0;
    const limit = len ?? buf.length;
    while (end < limit && buf[end]) end++;
    (this.allText ??= []).push(String.fromCharCode(...buf.subarray(0, end)));
  }

  private insertNum(text: Uint8Array, pos: number, num: number): number {
    do {
      let c = num & 0x3f;
      num >>= 6;
      if (num) c |= 0x80;
      c |= 0x40;
      text[pos++] = c;
    } while (num);
    return pos;
  }

  private nextLine(step: number): void {
    this.linepos += step;
    if (this.linepos > YMAX) {
      (this.allText ??= []).push(String.fromCharCode(ESC, END_PAGE));
      this.linepos = 0;
      this.pictureLen = -1;
    }
    this.lastSkip = step;
  }

  private insertEndLineAndSave(p: number, ys: number): number {
    const rb = this.readBuff;
    const wb = this.writeBuff;
    while (rb[this.buffPos] === 32 && this.buffPos < this.buffEnd) this.buffPos++;
    const size = this.buffEnd - this.buffPos;
    if (size) rb.copyWithin(0, this.buffPos, this.buffPos + size);
    wb[p++] = ESC;
    wb[p++] = END_LINE;
    p = this.insertNum(wb, p, ys);
    wb[p++] = 0;
    this.strAdd(wb);
    this.buffPos = size;
    this.buffEnd = this.buffPos;
    if (this.pictureLen > 0) this.pictureLen -= ys;
    if (this.pictureLen <= 0 && this.totalWidth !== XMAX) {
      this.pictureLen = 0;
      this.totalWidth = XMAX;
      this.leftSkip = 0;
    }
    return p;
  }

  private insertLeftSkip(p: number, skip: number): number {
    skip += this.leftSkip;
    if (skip) {
      this.writeBuff[p++] = ESC;
      this.writeBuff[p++] = SPACE;
      p = this.insertNum(this.writeBuff, p, skip);
    }
    return p;
  }

  private saveLineOboustrane(): void {
    const rb = this.readBuff;
    const wb = this.writeBuff;
    let xs = 0;
    let mez = 0;
    let ys = 0;
    for (let i = 0; i < this.buffPos; i++) {
      if (rb[i] === 32) mez++;
      else {
        xs += glyphSize(this.font, rb[i]!).width;
        ys = Math.max(ys, glyphSize(this.font, rb[i]!).height);
      }
    }
    const ss = this.totalWidth - xs;
    if (!ys) ys = this.lastSkip;
    this.nextLine(ys);
    let p = this.insertLeftSkip(0, 0);
    let mm = 0;
    let mc = 0;
    for (let i = 0; i < this.buffPos; i++) {
      if (rb[i] === 32) {
        wb[p++] = ESC;
        wb[p++] = SPACE;
        mc++;
        const sp = Math.trunc((ss * mc) / mez);
        p = this.insertNum(wb, p, sp - mm);
        mm = sp;
      } else wb[p++] = rb[i]!;
    }
    this.insertEndLineAndSave(p, ys);
  }

  private saveLineCenter(): void {
    const rb = this.readBuff;
    let xs = 0;
    let ys = 0;
    for (let i = 0; i < this.buffPos; i++) {
      xs += glyphSize(this.font, rb[i]!).width;
      ys = Math.max(ys, glyphSize(this.font, rb[i]!).height);
    }
    if (!ys) ys = this.lastSkip;
    this.nextLine(ys);
    const ss = this.totalWidth - xs;
    let p = this.insertLeftSkip(0, Math.trunc(ss / 2));
    this.writeBuff.set(rb.subarray(0, this.buffPos), p);
    p += this.buffPos;
    this.writeBuff[p] = 0;
    this.insertEndLineAndSave(p, ys);
  }

  private saveLineLeft(): void {
    let p = this.insertLeftSkip(0, 0);
    const z = p;
    if (this.buffPos) this.writeBuff.set(this.readBuff.subarray(0, this.buffPos), p);
    p += this.buffPos;
    this.writeBuff[p] = 0;
    let ys = this.textHeight(this.writeBuff, z);
    if (!ys) ys = this.lastSkip;
    this.nextLine(ys);
    this.insertEndLineAndSave(p, ys);
  }

  private saveBuffer(): void {
    while (this.buffEnd > this.buffPos && this.readBuff[this.buffEnd] === 32) this.buffEnd--;
    if (this.center) this.saveLineCenter();
    else if (this.buffPos === this.buffEnd || !this.distend) this.saveLineLeft();
    else this.saveLineOboustrane();
  }

  private breakLine(): void {
    this.buffPos = this.buffEnd;
    this.saveBuffer();
  }

  private readSet(txt: Reader): { c: number; varName: string; set: string } {
    const matched = txt.scanSet('=');
    let varName = matched ?? '';
    if (matched !== null) txt.scanChar();
    let c: number;
    do c = txt.getc();
    while (c < 33 && c !== EOF);
    let set = '';
    let e = 0;
    if (c === 34 || c === 39) {
      set = txt.scanSet(String.fromCharCode(c)) ?? '';
      txt.scanChar();
      e = txt.scanChar() ?? 0;
    } else {
      txt.ungetc();
      set = txt.scanSet('> ') ?? '';
      e = txt.scanChar() ?? 0;
    }
    c = e;
    while (c < 33 && c !== EOF) c = txt.getc();
    if (c !== 62) txt.ungetc();
    varName = varName.replace(/[\0- ]+$/, '');
    return { c: c & 255, varName: varName.toUpperCase(), set: set.toUpperCase() };
  }

  private insertPicture(filename: string, align: number, line: number, lsize: number): void {
    const psiz = this.source.pictureSize(filename) ?? { width: 0, height: 0 };
    const wb = this.writeBuff;
    let x = 0;
    let y = 0;
    let c = 0;
    if (align === ANUM_CENTER) {
      x = Math.trunc((XMAX - psiz.width) / 2);
      y = this.linepos;
      this.linepos += psiz.height;
      wb[c++] = ESC;
      wb[c++] = END_LINE;
      c = this.insertNum(wb, c, psiz.height + this.lastSkip);
    } else if (align === ANUM_LEFT) {
      x = 0;
      y = this.linepos;
      this.leftSkip = psiz.width + 5;
      this.totalWidth = XMAX - this.leftSkip;
    } else if (align === ANUM_RIGHT) {
      x = XMAX - psiz.width;
      this.totalWidth = x - 5;
      this.leftSkip = 0;
      y = this.linepos;
    }
    if (!lsize) lsize = psiz.height - line;
    this.pictureLen = lsize;
    wb[c++] = ESC;
    wb[c++] = PICTURE;
    for (const ch of toCodes(filename)) wb[c++] = ch;
    wb[c++] = 58;
    c = this.insertNum(wb, c, x);
    c = this.insertNum(wb, c, y);
    c = this.insertNum(wb, c, line);
    c = this.insertNum(wb, c, lsize);
    wb[c++] = 0;
    this.strAdd(wb);
  }

  private readTag(txt: Reader): boolean {
    let varName = txt.scanSet('> ');
    let c = 0;
    let i: number;
    if (varName === null) {
      varName = '';
      i = 0;
    } else {
      txt.skipSpace();
      const ch = txt.scanChar();
      c = ch ?? 0;
      i = ch === null ? EOF : 2;
    }
    while (c < 33 && i !== EOF) {
      i = txt.getc();
      c = i & 255;
    }
    if (c !== 62) txt.ungetc();
    varName = varName.toUpperCase();
    if (varName === 'P') {
      this.breakLine();
      this.breakLine();
      return true;
    }
    if (varName === 'BR') {
      this.breakLine();
      return true;
    }
    if (varName === 'IMG') {
      let picName = ' ';
      let alig = 0;
      let line = 0;
      let lsize = 0;
      while (c !== 62) {
        const r = this.readSet(txt);
        c = r.c;
        if (r.varName === 'SRC') picName = r.set.slice(0, 49);
        else if (r.varName === 'ALIGN') {
          if (r.set === 'LEFT') alig = 1;
          else if (r.set === 'RIGHT') alig = 2;
          else if (r.set === 'CENTER') alig = 0;
        } else if (r.varName === 'LINE') line = parseInt(r.set, 10) || 0;
        else if (r.varName === 'LSIZE') lsize = parseInt(r.set, 10) || 0;
        if (txt.peek() === EOF && c !== 62) break;
      }
      if (picName !== '') this.insertPicture(picName, alig, line, lsize);
      return false;
    }
    if (varName === 'CENTER') this.center++;
    else if (varName === '/CENTER') {
      if (this.center > 0) this.center--;
    } else if (varName === 'DISTEND') this.distend++;
    else if (varName === '/DISTEND') {
      if (this.distend > 0) this.distend--;
    }
    return false;
  }

  private skipSection(txt: Reader): boolean {
    let c = txt.getc();
    let end = true;
    while (c !== 93 && c !== EOF) {
      c = txt.getc();
      end = false;
    }
    if (c === EOF) end = true;
    return end;
  }

  private readText(txt: Reader): void {
    let xs = 0;
    let wsp = true;
    this.buffPos = 0;
    this.buffEnd = 0;
    for (;;) {
      let i = txt.getc();
      if (i === EOF) break;
      if (i < 32) i = 32;
      if (i === 60) {
        if (this.readTag(txt)) {
          xs = 0;
          wsp = true;
        }
        continue;
      }
      if (i === 91) {
        if (this.skipSection(txt)) break;
        continue;
      }
      if (i === 32) {
        if (wsp) continue;
        this.buffPos = this.buffEnd;
        wsp = true;
      } else wsp = false;
      if (i === 38) i = txt.getc() & 255;
      if (this.winconv) i = windows2kamenikChr(i);
      xs += glyphSize(this.font, i).width;
      this.readBuff[this.buffEnd++] = i;
      if (xs > this.totalWidth && !wsp) {
        this.saveBuffer();
        this.readBuff[this.buffEnd] = 0;
        xs = this.textWidth(this.readBuff);
      }
    }
  }

  private seekSection(txt: Reader, sectNumber: number): boolean {
    let c = 0;
    this.winconv = false;
    for (;;) {
      while (c !== 91 && c !== EOF) c = txt.getc();
      if (c === EOF) return false;
      let i = -2;
      c = txt.getc();
      if (c >= 48 && c <= 57) {
        i = 0;
        while (c >= 48 && c <= 57) {
          i = i * 10 + (c - 48);
          c = txt.getc();
        }
      }
      if (i === sectNumber) {
        while (c !== 93 && c !== EOF) {
          if (c === 87 || c === 119) this.winconv = true;
          if (c === 75 || c === 107) this.winconv = false;
          c = txt.getc();
        }
        return true;
      }
      c = 0;
    }
  }

  addText(source: BookSource, decoded: Uint8Array, odst: number): void {
    this.source = source;
    this.font = source.font;
    this.allText ??= [];
    const fl = new Reader(decoded);
    if (!this.seekSection(fl, odst)) return;
    this.readText(fl);
    this.nextLine(1000);
  }

  countPages(): number {
    if (!this.allText) return 0;
    return this.allText.filter(isPageEnd).length;
  }

  save(): string[] | null {
    return this.allText ? [...this.allText] : null;
  }

  load(lines: readonly string[] | null | undefined): void {
    this.allText = lines ? [...lines] : null;
  }
}

function isPageEnd(c: string): boolean {
  return c.charCodeAt(0) === ESC && c.charCodeAt(1) === END_PAGE;
}

function readNum(text: string, pos: number): { num: number; pos: number } {
  let num = 0;
  let shift = 0;
  let c: number;
  do {
    c = text.charCodeAt(pos++);
    num |= (c & 0x3f) << shift;
    shift += 6;
  } while (c & 0x80);
  return { num, pos };
}

export interface BookPage {
  texts: { codes: number[]; x: number; y: number }[];
  pictures: { name: string; x: number; y: number; line: number; lsize: number }[];
}

export function layoutBook(allText: readonly string[] | null, page: number, font: BitmapFont, pictureHeight: (name: string) => number, pageTexts: readonly [string, string]): BookPage | null {
  const out: BookPage = { texts: [], pictures: [] };
  const pg = page;
  if (!allText) return null;
  let relpos = XLEFT;
  const zz = allText.length;
  let i = 0;
  if (--page) {
    for (i = 0; i < zz && page; i++) if (isPageEnd(allText[i]!)) page--;
  }
  if (page) return null;
  let y = 0;
  for (let ps = 0; ps < 2; ps++) {
    let px = relpos;
    let py = YLEFT + y;
    for (;;) {
      if (i > zz) break;
      const c = allText[i];
      if (c === undefined) break;
      if (isPageEnd(c)) break;
      let k = 0;
      while (k < c.length && c.charCodeAt(k)) {
        if (c.charCodeAt(k) === ESC) {
          k++;
          const op = c.charCodeAt(k++);
          if (op === SPACE) {
            const r = readNum(c, k);
            px += r.num;
            k = r.pos;
          } else if (op === END_LINE) {
            const r = readNum(c, k);
            y += r.num;
            px = relpos;
            py = YLEFT + y;
            k = r.pos;
          } else if (op === PICTURE) {
            const colon = c.indexOf(':', k);
            const name = c.slice(k, colon);
            k = colon + 1;
            const nx = readNum(c, k);
            const ny = readNum(c, nx.pos);
            const ln = readNum(c, ny.pos);
            const sl = readNum(c, ln.pos);
            k = sl.pos;
            if (pictureHeight(name) + ny.num <= YMAX) out.pictures.push({ name, x: nx.num + relpos, y: ny.num + YLEFT, line: ln.num, lsize: sl.num });
          }
        } else {
          const code = c.charCodeAt(k++);
          out.texts.push({ codes: [code], x: px, y: py });
          px += glyphSize(font, code).width;
        }
      }
      i++;
    }
    i++;
    y = 0;
    relpos = XRIGHT;
    if (ps === 0) out.texts.push({ codes: toKamenickyCodes(pageTexts[0].replace('%d', String(pg))), x: XLEFT, y: YLEFT + YMAX });
    else {
      const s = toKamenickyCodes(pageTexts[1].replace('%d', String(pg + 1)));
      let w = 0;
      for (const code of s) w += glyphSize(font, code).width;
      out.texts.push({ codes: s, x: XRIGHT + XMAX - w, y: YLEFT + YMAX });
    }
  }
  return out;
}

function toKamenickyCodes(s: string): number[] {
  return [...unicodeToKamenicky(s)];
}

export function drawBookPage(ctx: CanvasRenderingContext2D, page: BookPage, font: BitmapFont, colors: FontColors, pictures: (name: string) => IndexedImage | undefined): void {
  for (const p of page.pictures) {
    const img = pictures(p.name);
    if (img) putIndexed(ctx, img, p.x, p.y, p.line, img.width, p.lsize);
  }
  const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const t of page.texts) drawGlyphs(image, font, Uint8Array.from(t.codes), t.x, t.y, colors);
  ctx.putImageData(image, 0, 0);
}
