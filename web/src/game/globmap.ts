import { kamenickyToUnicode } from '../formats/enc-file';
import type { DungeonMap } from '../formats/map-file';

const ODDELOVACE = ';:=,\n\r{}';
const OD_COMMAND = ';';
const OD_CRIT = ':';
const OD_SET = '=';
const OD_COMMA = ',';
const OD_NEWLINE = '\n';
const OD_CR = '\r';
const OD_IN = '{';
const OD_OUT = '}';
const OD_COMMENT = '`';
const EOF = -1;

const SYMBOLMAP = ['A !', 'B &&', 'D BREAK', 'O CURMAP', 'E DRAW', 'G FLG', 'P IFDEF', 'I INDX', 'I INDEX', 'K MAP', 'Q SEKTOR', 'Q SECTOR', 'L TEXT', 'M UNDEF', 'N USEMAP', 'C ||'];

export interface GlobIndex {
  mapname: string;
  text: string | null;
  defined: boolean;
}

export interface GlobMapContext {
  levelFname: string;
  enterSector: number;
  testFlag(flag: number): boolean;
  mapVisited(name: string): boolean;
}

export interface GlobMapResult {
  index: GlobIndex[];
  draws: { file: string; x: number; y: number }[];
  usemap: string | null;
}

export class GlobMapError extends Error {}

export function findSymbol(symbolmap: readonly string[], offset: number, symbol: string): number {
  let startPos = 0;
  let chr = '';
  let k = 0;
  while (startPos < symbolmap.length && k < symbol.length) {
    const ss = symbolmap[startPos]!;
    const sc = ss[offset] ?? '';
    if (sc === symbol[k]) {
      chr = symbol[k]!;
      k++;
      offset++;
      continue;
    }
    if (sc.charCodeAt(0) > symbol.charCodeAt(k)) return -1;
    if (chr && ss[offset - 1] !== chr) return -1;
    startPos++;
  }
  if (k < symbol.length) return -1;
  return startPos;
}

function getSymbol(symb: string): string {
  const i = findSymbol(SYMBOLMAP, 2, symb);
  return i === -1 ? '' : SYMBOLMAP[i]![0]!;
}

class Script {
  private pos = 0;
  odd: number | string = 0;
  linecounter = 0;

  constructor(private readonly data: Uint8Array) {}

  getc(): number {
    if (this.pos >= this.data.length || this.data[this.pos] === 0) return EOF;
    return this.data[this.pos++]!;
  }

  ungetc(): void {
    this.pos--;
  }

  private isSep(c: number): boolean {
    return c === 0 || (c >= 0 && ODDELOVACE.includes(String.fromCharCode(c)));
  }

  ctiOddelovac(): string | number {
    let c: number;
    do {
      c = this.getc();
      if (c === OD_COMMENT.charCodeAt(0)) {
        while (c !== 10 && c !== EOF) c = this.getc();
      }
      if (c === 10) this.linecounter++;
      if ((c > 0 && ODDELOVACE.includes(String.fromCharCode(c))) || c === EOF) return c === EOF ? EOF : String.fromCharCode(c);
    } while (c === 32 || c === 9);
    this.ungetc();
    return 0;
  }

  ctiRetezec(znaku: number, mezera: boolean, upcase: boolean): string {
    let c: number;
    znaku--;
    if (mezera) {
      do c = this.getc();
      while (c === 32 || c === 9);
    } else c = this.getc();
    const out: number[] = [];
    while (!this.isSep(c) && ((c !== 32 && c !== 9) || !mezera) && c !== EOF) {
      if (upcase && c >= 97 && c <= 122) c -= 32;
      if (znaku) {
        out.push(c);
        znaku--;
      }
      c = this.getc();
    }
    if (c !== 32 && c !== 9) this.ungetc();
    return String.fromCharCode(...out);
  }

  ctiIntNum(): number | null {
    let c = this.getc();
    while (c === 32 || (c >= 9 && c <= 13)) c = this.getc();
    let sign = 1;
    if (c === 45 || c === 43) {
      if (c === 45) sign = -1;
      c = this.getc();
    }
    if (c < 48 || c > 57) {
      this.ungetc();
      return null;
    }
    let v = 0;
    while (c >= 48 && c <= 57) {
      v = v * 10 + (c - 48);
      c = this.getc();
    }
    this.ungetc();
    return sign * v;
  }
}

export function runGlobMap(data: Uint8Array, ctx: GlobMapContext): GlobMapResult {
  const s = new Script(data);
  const index: GlobIndex[] = Array.from({ length: 256 }, () => ({ mapname: '', text: null, defined: false }));
  const out: GlobMapResult = { index, draws: [], usemap: null };
  let lastIndex = 1;
  const error = (text: string): never => {
    throw new GlobMapError(`Chyba v souboru GLOBMAP.DAT na radce ${s.linecounter}.\r\n${text}`);
  };
  const exError = (znak: string): never => error(`Ocekava se znak '${znak}'`);
  const num = (msg: string): number => s.ctiIntNum() ?? error(msg);

  const testKriterii = (): boolean => {
    let lastOp = false;
    let notOp = false;
    let hodn = false;
    let vysl = false;
    while (s.odd === 0 || s.odd === OD_NEWLINE) {
      let text = s.ctiRetezec(100, true, true);
      if (text.startsWith('!')) {
        notOp = true;
        text = text.slice(1);
      }
      switch (getSymbol(text)) {
        case 'B':
          lastOp = true;
          break;
        case 'A':
          notOp = !notOp;
          break;
        case 'C':
          lastOp = false;
          break;
        case 'Q':
          hodn = num('Očekává se číslo') === ctx.enterSector;
          break;
        case 'O':
          hodn = s.ctiRetezec(100, true, true) === ctx.levelFname;
          break;
        case 'P':
          hodn = index[num('Očekává se číslo')]?.defined ?? false;
          break;
        case 'G': {
          const flag = num('Za FLG musí být číslo!');
          if (flag > 255) error('Číslo vlajky (FLG) musí být v rozsahu 0-255!');
          hodn = ctx.testFlag(flag);
          break;
        }
        default:
          hodn = ctx.mapVisited(`${text}.MAP`);
          break;
      }
      if (notOp) hodn = !hodn;
      notOp = false;
      vysl = lastOp ? vysl && hodn : vysl || hodn;
      s.odd = s.ctiOddelovac();
    }
    return vysl;
  };

  const provedPrikaz = (): boolean => {
    s.odd = s.ctiOddelovac();
    while (s.odd === OD_NEWLINE || s.odd === OD_CR) s.odd = s.ctiOddelovac();
    if (s.odd === OD_IN) return false;
    do {
      while (s.odd === OD_NEWLINE || s.odd === OD_CR || s.odd === OD_COMMAND) s.odd = s.ctiOddelovac();
      if (s.odd !== 0) error('Očekává se jméno definice (příklad: INDX=)');
      const prikaz = s.ctiRetezec(20, true, true);
      const op = getSymbol(prikaz);
      if (op === 'D') return true;
      s.odd = s.ctiOddelovac();
      if (s.odd !== OD_SET) exError(OD_SET);
      switch (op) {
        case 'I': {
          const c = s.ctiIntNum() ?? error('INDX=?');
          if (c < 0 || c > 255) error('INDX=<0,255>');
          lastIndex = c;
          index[c]!.defined = true;
          break;
        }
        case 'L':
          index[lastIndex]!.text = kamenickyToUnicode(Uint8Array.from(s.ctiRetezec(128, false, false), (ch) => ch.charCodeAt(0)));
          break;
        case 'K':
          index[lastIndex]!.mapname = s.ctiRetezec(13, true, true);
          break;
        case 'E': {
          const file = s.ctiRetezec(20, true, true);
          s.odd = s.ctiOddelovac();
          if (s.odd !== OD_COMMA) exError(OD_COMMA);
          const xp = num('Očekává se číslo xp');
          s.odd = s.ctiOddelovac();
          if (s.odd !== OD_COMMA) exError(OD_COMMA);
          const yp = num('Očekává se číslo yp');
          out.draws.push({ file, x: xp, y: yp });
          break;
        }
        case 'M': {
          const c = s.ctiIntNum() ?? error('UNDEF=?');
          if (c < 0 || c > 255) error('UNDEF=<0,255>');
          index[c]!.defined = false;
          break;
        }
        case 'N':
          out.usemap = s.ctiRetezec(20, true, true);
          break;
        default:
          error(prikaz);
      }
      s.odd = s.ctiOddelovac();
      if (s.odd !== OD_COMMAND && s.odd !== OD_NEWLINE && s.odd !== OD_CR && s.odd !== EOF) exError(OD_COMMAND);
    } while (s.odd !== OD_NEWLINE && s.odd !== OD_CR && s.odd !== EOF);
    return false;
  };

  const preskocPrikaz = (): void => {
    let ending = false;
    let uroven = 0;
    for (;;) {
      const last = s.odd;
      s.odd = s.ctiOddelovac();
      switch (s.odd) {
        case 0:
          s.ctiRetezec(1, false, false);
          ending = true;
          break;
        case '\r':
          continue;
        case '\n':
          if (ending && uroven === 0) return;
          break;
        case EOF:
          if (uroven !== 0) exError(OD_OUT);
          return;
        case '{':
          if (last === OD_CRIT || last === OD_NEWLINE) uroven++;
          break;
        case '}':
          if (last === OD_NEWLINE) uroven--;
          if (uroven < 0) exError(OD_IN);
          else if (uroven === 0) return;
          break;
      }
      if (s.odd !== 0) ending = false;
    }
  };

  s.odd = s.ctiOddelovac();
  do {
    const vysledek = s.odd === 0 ? testKriterii() : true;
    if (s.odd === OD_CRIT) {
      let c = false;
      if (vysledek) c = provedPrikaz();
      else preskocPrikaz();
      if (c) break;
    }
    s.odd = s.ctiOddelovac();
  } while (s.odd !== EOF);
  return out;
}

const S_LAVA = 4;
const S_VODA = 9;
const S_DIRA = 11;
const S_TELEPORT = 12;
const S_LEAVE = 19;
const S_USERTELEPORT = 50;
const S_USERTELEPORT_END = 58;
export const SD_PLAY_IMPS = 0x1;
export const SD_SECRET = 0x20000000;

function isTeleport(t: number): boolean {
  return t === S_TELEPORT || (t >= S_USERTELEPORT && t <= S_USERTELEPORT_END);
}

export function findLeavePlace(map: DungeonMap, sector: number, automapped: ArrayLike<number>, blocked: (sector: number) => boolean): number {
  if (map.sectors[sector]?.sectorType === S_LEAVE) return sector;
  let found = 0;
  const valid = (d: number): boolean => {
    if (found) return false;
    if (blocked(d)) return false;
    const c = map.sectors[d]?.sectorType ?? 0;
    if (!automapped[d]) return false;
    if (c === S_DIRA || isTeleport(c) || c === S_LAVA || c === S_VODA) return false;
    if (c === S_LEAVE && !found) found = d;
    return true;
  };
  const seen = new Set<number>([sector]);
  const queue = [sector];
  for (let cur = 0; cur < queue.length; cur++) {
    const ss = queue[cur]!;
    for (let i = 0; i < 4; i++) {
      if ((map.sides[ss * 4 + i]?.flags ?? 0) & (SD_PLAY_IMPS | SD_SECRET)) continue;
      const d = map.sectors[ss]?.stepNext[i] ?? 0;
      if (!seen.has(d) && valid(d)) {
        seen.add(d);
        queue.push(d);
      }
    }
  }
  return found;
}
