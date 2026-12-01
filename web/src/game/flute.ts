export const S_FLT_SMER = 15;
export const MAGLOB_ONFLUTE1 = 42;
export const MAGLOB_ONFLUTE8 = 49;
export const TM_FLETNA_DELAY = 100;
export const FLUTE_SOUNDS = ['SEVER.WAV', 'VYCHOD.WAV', 'JIH.WAV', 'ZAPAD.WAV', 'RANDOM1.WAV', 'RANDOM2.WAV', 'RANDOM3.WAV', 'RANDOM4.WAV'];

const SMERY = ['CHLJLH', 'BDEDGE', 'LHJGHE', 'CIGILI'];
const GLOB_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H', 'C'];
const MIN_NOTES = 6;

export interface FluteState {
  str: number[];
  pos: number;
  glob: string;
}

export function createFlute(): FluteState {
  return { str: new Array<number>(13).fill(0), pos: 0, glob: '' };
}

export function fletnaPridejNotu(f: FluteState, note: number): void {
  note = (note + 65) & 0xff;
  f.str[f.pos] = note;
  if (f.pos === f.str.length - 1) {
    for (let i = 0; i < f.pos - 1; i++) f.str[i] = f.str[i + 1]!;
  } else f.pos++;
}

export function fletnaCanAddTimer(f: FluteState): boolean {
  return f.pos >= MIN_NOTES;
}

export function fletnaGlobAddNote(f: FluteState, note: number): void {
  if (f.glob.length < 250) f.glob += GLOB_NOTES[note] ?? '';
}

export function libcRand(seed: number): () => number {
  let ctx = seed >>> 0;
  return () => {
    if (ctx === 0) ctx = 123459876;
    const hi = Math.trunc(ctx / 127773);
    const lo = ctx % 127773;
    let x = 16807 * lo - 2836 * hi;
    if (x < 0) x += 0x7fffffff;
    ctx = x;
    return x % 0x80000000;
  };
}

export function playRandomSound(sector: number, dir: number, pos: number): number {
  const rand = libcRand(sector + dir);
  let v = 0;
  while (pos--) {
    do v = rand() % 8;
    while (v === dir);
  }
  return v;
}

export function checkFletna(f: FluteState, sector: number, dir: number, sectorType: number): number | null {
  if (!f.pos) return null;
  const s = SMERY[dir] ?? '';
  let v: number;
  if (s.length === f.pos) {
    const same = f.str.slice(0, f.pos).every((c, i) => c === s.charCodeAt(i));
    v = same && sectorType === dir + S_FLT_SMER ? dir : playRandomSound(sector, dir, f.pos);
  } else v = playRandomSound(sector, dir, f.pos);
  f.pos = 0;
  return v;
}

const isAlpha = (c: string): boolean => /^[A-Za-z]$/.test(c);

export function compareMelody(m1: string, m2: string): number {
  let i = 0;
  let j = 0;
  while (i < m1.length && j < m2.length) {
    const a = m1[i]!;
    const b = m2[j]!;
    if (!isAlpha(a) && a !== '#') i++;
    else if (!isAlpha(b) && b !== '#') j++;
    else if (a.toUpperCase() !== b.toUpperCase()) break;
    else {
      i++;
      j++;
    }
  }
  const c1 = i < m1.length ? m1.charCodeAt(i) : 0;
  const c2 = j < m2.length ? m2.charCodeAt(j) : 0;
  if (c1 > c2) return 1;
  if (c1 < c2) return -1;
  return 0;
}

export interface FluteEventDef {
  sector: number;
  side: number;
  param: number;
}

export function checkGlobalFletna(f: FluteState, events: readonly (FluteEventDef | undefined)[], levelText: (index: number) => string): number | null {
  if (f.glob.endsWith(' ')) f.glob = f.glob.slice(0, -1);
  let other = -1;
  for (let i = MAGLOB_ONFLUTE1; i <= MAGLOB_ONFLUTE8; i++) {
    const ev = events[i];
    if (!ev) continue;
    if (ev.param !== 0) {
      if (compareMelody(levelText(ev.param), f.glob) === 0) {
        f.glob = '';
        return i;
      }
    } else if (ev.sector || ev.side) other = i;
  }
  f.glob = '';
  return other !== -1 ? other : null;
}
