import { MGIF_COPY, MGIF_DELTA, MGIF_LZW, MGIF_PAL, parseMgif, type MgifFile } from './mgif';

export const ANIM_WIDTH = 320;
export const ANIM_HEIGHT = 180;
export const BGSWITCHBIT = 0x8000;
const LZW_MAX_CODES = 16384;
const LZW_BUFFER = 64000;
const CLEAR_CODE = 256;
const END_CODE = 257;
const FREE_CODE = 258;
const INIT_BITSIZE = 9;

interface Dic {
  group: Int16Array;
  chr: Int16Array;
  first: Int16Array;
}

function inputCode(source: Uint8Array, bitpos: { v: number }, bitsize: number, mask: number): number {
  const at = bitpos.v >> 3;
  const eax = ((source[at] ?? 0) | ((source[at + 1] ?? 0) << 8) | ((source[at + 2] ?? 0) << 16) | ((source[at + 3] ?? 0) << 24)) >>> 0;
  const r = (eax >>> (bitpos.v & 7)) & mask;
  bitpos.v += bitsize;
  return r;
}

export function lzwDecode(source: Uint8Array, target: Uint8Array): void {
  const dic: Dic = { group: new Int16Array(LZW_MAX_CODES), chr: new Int16Array(LZW_MAX_CODES), first: new Int16Array(LZW_MAX_CODES) };
  for (let i = 0; i < CLEAR_CODE; i++) {
    dic.group[i] = i;
    dic.chr[i] = -1;
  }
  const bitpos = { v: 0 };
  let t = 0;
  let oldValue = 0;
  let nextgroup = FREE_CODE;
  let bitsize = INIT_BITSIZE;
  let mask = 0;
  const expand = (code: number): number => {
    if (code < 256) {
      const al = (code + oldValue) & 0xff;
      target[t++] = al;
      oldValue = al;
      return code;
    }
    let e = code;
    const first = dic.first[e]!;
    t += first;
    let esi = t;
    let group: number;
    do {
      target[esi] = dic.chr[e]! & 0xff;
      esi--;
      group = dic.group[e]!;
      e = group;
    } while (group >= 256);
    const bl = group & 0xff;
    let al = (bl + oldValue) & 0xff;
    target[esi] = al;
    t++;
    let ecx = first;
    do {
      esi++;
      al = (al + (target[esi] ?? 0)) & 0xff;
      target[esi] = al;
      ecx--;
    } while (ecx > 0);
    oldValue = al;
    return bl;
  };
  const addCode = (group: number, chr: number): void => {
    dic.group[nextgroup] = group;
    dic.chr[nextgroup] = chr;
    dic.first[nextgroup] = dic.first[group]! + 1;
    nextgroup++;
    if (nextgroup === mask) {
      mask = (mask << 1) + 1;
      bitsize++;
    }
  };
  for (;;) {
    oldValue = 0;
    nextgroup = FREE_CODE;
    bitsize = INIT_BITSIZE;
    mask = (1 << bitsize) - 1;
    let code = inputCode(source, bitpos, bitsize, mask);
    let oldFirst = expand(code);
    let old = code;
    let cleared = false;
    while ((code = inputCode(source, bitpos, bitsize, mask)) !== END_CODE) {
      if (code === CLEAR_CODE) {
        cleared = true;
        break;
      }
      if (code < nextgroup) {
        oldFirst = expand(code);
        addCode(old, oldFirst);
        old = code;
      } else {
        addCode(old, oldFirst);
        oldFirst = expand(code);
        old = code;
      }
      if (bitpos.v >> 3 > source.length + 4) return;
    }
    if (!cleared) return;
  }
}

export function showFull(target: Uint16Array, buff: Uint8Array, paleta: Uint16Array): void {
  for (let i = 0; i < ANIM_WIDTH * ANIM_HEIGHT; i++) target[i] = paleta[buff[i] ?? 0]!;
}

export function showDelta(target: Uint16Array, buff: Uint8Array, paleta: Uint16Array): void {
  let cl = ANIM_HEIGHT;
  const a = buff[0] ?? 0;
  const b = buff[1] ?? 0;
  const c = buff[2] ?? 0;
  const offset = (a | (b << 8) | (c << 16) | (c << 24)) >>> 0;
  let edx = 4;
  let data = 4 + offset;
  let lineBeg = 0;
  let edi = 0;
  while (cl > 0) {
    let ch = buff[edx++] ?? 0;
    if ((ch & 0xc0) !== 0xc0) {
      edi += ch << 1;
      ch = buff[edx++] ?? 0;
      while (ch) {
        target[edi++] = paleta[buff[data++] ?? 0]!;
        target[edi++] = paleta[buff[data++] ?? 0]!;
        --ch;
      }
    } else {
      ch &= 0x3f;
      if (ch === 0) {
        lineBeg += ANIM_WIDTH;
        --cl;
      } else {
        ++ch;
        cl -= ch;
        lineBeg += ANIM_WIDTH * ch;
      }
      edi = lineBeg;
    }
  }
}

export interface MgifPlayer {
  file: MgifFile;
  curFrame: number;
  paleta: Uint16Array;
  buffer: Uint16Array;
  lzw: Uint8Array;
}

export function openMgif(data: Uint8Array): MgifPlayer | null {
  const file = parseMgif(data);
  if (!file) return null;
  const buffer = new Uint16Array(ANIM_WIDTH * ANIM_HEIGHT).fill(BGSWITCHBIT);
  return { file, curFrame: 0, paleta: new Uint16Array(256), buffer, lzw: new Uint8Array(LZW_BUFFER + 1024) };
}

function showProc(p: MgifPlayer, act: number, data: Uint8Array): void {
  switch (act) {
    case MGIF_LZW:
    case MGIF_COPY:
      showFull(p.buffer, data, p.paleta);
      break;
    case MGIF_DELTA:
      showDelta(p.buffer, data, p.paleta);
      break;
    case MGIF_PAL:
      for (let i = 0; i < 256; i++) p.paleta[i] = (data[i * 2] ?? 0) | ((data[i * 2 + 1] ?? 0) << 8);
      p.paleta[0] = p.paleta[0]! | BGSWITCHBIT;
      break;
  }
}

export function mgifPlay(p: MgifPlayer): boolean {
  const chunks = p.file.frames[p.curFrame] ?? [];
  let scrSav: Uint8Array | null = null;
  let scrAct = -1;
  for (const chunk of chunks) {
    if (chunk.type === MGIF_LZW || chunk.type === MGIF_DELTA) {
      lzwDecode(chunk.data, p.lzw);
      scrSav = p.lzw;
      scrAct = chunk.type;
    } else if (chunk.type === MGIF_COPY) {
      scrSav = chunk.data;
      scrAct = chunk.type;
    } else showProc(p, chunk.type, chunk.data);
  }
  if (scrAct !== -1 && scrSav) showProc(p, scrAct, scrSav);
  p.curFrame++;
  return p.curFrame !== p.file.header.frames;
}

export function klicovaniAnm(target: Uint16Array, pitch: number, source: Uint16Array, mirror: boolean): void {
  let s = 0;
  for (let l = 0; l < ANIM_HEIGHT; l++) {
    const row = l * 2 * pitch;
    for (let c = 0; c < ANIM_WIDTH; c++) {
      const p = source[s++]!;
      if (p & BGSWITCHBIT) continue;
      const x = mirror ? 640 - 2 - c * 2 : c * 2;
      target[row + x] = p;
      target[row + x + 1] = p;
      target[row + pitch + x] = p;
      target[row + pitch + x + 1] = p;
    }
  }
}
