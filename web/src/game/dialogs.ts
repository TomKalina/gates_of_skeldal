import { kamenickyToUnicode } from "../formats/enc-file";

export const P_STRING = 1;
export const P_SHORT = 2;
export const P_VAR = 3;

export const OPER_EQ = 32;
export const OPER_LOW = 33;
export const OPER_LOWEQ = 34;
export const OPER_BIG = 35;
export const OPER_BIGEQ = 36;
export const OPER_NOEQ = 37;

export interface Paragraph {
  num: number;
  alt: number;
  visited: boolean;
  first: boolean;
  position: number;
}

export interface DialogData {
  paragraphs: Paragraph[];
  code: Uint8Array;
  codeOffset?: number;
  strtable?: ReadonlyMap<number, string> | null;
}

export function parseDialogData(buf: Uint8Array, strtable: ReadonlyMap<number, string> | null = null): DialogData {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const count = dv.getInt32(0, true);
  const paragraphs: Paragraph[] = [];
  for (let i = 0; i < count; i++) {
    const off = 8 + i * 8;
    const bits = dv.getUint32(off, true);
    paragraphs.push({
      num: bits & 0x7fff,
      alt: (bits >>> 15) & 0x7fff,
      visited: ((bits >>> 30) & 1) === 1,
      first: ((bits >>> 31) & 1) === 1,
      position: dv.getInt32(off + 4, true),
    });
  }
  return { paragraphs, code: buf.subarray(8 + count * 8), codeOffset: 8 + count * 8, strtable };
}

export function findParagraph(data: DialogData, num: number, localPgf = 0): Paragraph {
  const target = num + localPgf;
  const found = data.paragraphs.find((p) => p.num === target);
  if (!found) throw new Error(`Paragraph ${target} doesn't exists!`);
  return found;
}

export function findPgNum(data: DialogData, pc: number, localPgf = 0): number {
  let lastnum = -1;
  for (const p of data.paragraphs) {
    if (p.position > pc) break;
    lastnum = p.num;
  }
  return lastnum - localPgf;
}

export function gotoParagraph(data: DialogData, prgf: number, localPgf = 0): { pc: number; lastPgf: number } {
  for (;;) {
    const z = findParagraph(data, prgf, localPgf);
    if (z.visited) z.first = true;
    if (z.alt === z.num || !z.visited) {
      z.visited = true;
      return { pc: z.position, lastPgf: prgf };
    }
    prgf = z.alt - localPgf;
  }
}

export function readShort(code: Uint8Array, pc: number): number {
  const v = (code[pc] ?? 0) + 256 * (code[pc + 1] ?? 0);
  return (v << 16) >> 16;
}

export function getShort(code: Uint8Array, pc: number, variables: ArrayLike<number>): { value: number; pc: number } {
  const t = code[pc];
  if (t === P_SHORT) return { value: readShort(code, pc + 1), pc: pc + 3 };
  if (t === P_VAR) return { value: variables[readShort(code, pc + 1)] ?? 0, pc: pc + 3 };
  throw new Error("Expected number");
}

export function operBalance(val1: number, val2: number, oper: number): boolean {
  switch (oper) {
    case OPER_EQ: return val1 === val2;
    case OPER_BIG: return val1 > val2;
    case OPER_LOW: return val1 < val2;
    case OPER_BIGEQ: return val1 >= val2;
    case OPER_LOWEQ: return val1 <= val2;
    case OPER_NOEQ: return val1 !== val2;
    default: throw new Error("Invalid comparison operator");
  }
}

export function testFlag(map: Uint8Array, flag: number): boolean {
  return ((map[flag >> 3] ?? 0) & (1 << (flag & 7))) !== 0;
}

export function changeFlag(map: Uint8Array, flag: number, mode: 0 | 1 | 2): void {
  const i = flag >> 3;
  const bit = 1 << (flag & 7);
  const cur = map[i] ?? 0;
  map[i] = mode === 0 ? cur & ~bit : mode === 1 ? cur | bit : cur ^ bit;
}

export const SAVE_POSTS = 20;
export const MAX_VOLEB = 10;
export const TEXT_X = 17;
export const TEXT_Y = 270;
export const TEXT_XS = 606;
export const TEXT_YS = 94;
export const TEXT_STEP = 11;
export const PIC_X = 17;
export const PIC_Y = 34;
export const DESC_X = 382;
export const DESC_Y = 34;
export const DESC_XS = 225;

const POCET_POSTAV = 6;
const DIALOG_VLS_SMAGIE = 1;
const DIALOG_VLS_SILA = 0;
const DIALOG_VLS_OBRAT = 3;
const DIALOG_VLS_MAXHIT = 4;
const DIALOG_VLS_KONDIC = 5;
const DIALOG_VLS_MAXMANA = 6;
const DIALOG_VLS_HPREG = 16;
const DIALOG_VLS_MPREG = 17;
const DIALOG_VLS_VPREG = 18;
const DIALOG_HODINA = 360;

export interface DialogFighter {
  character: { name: string; female: boolean; portraitIndex: number };
  vlastnosti: number[];
  stareVls: number[];
  bonusZbrani: number[];
  weaponExpy: number[];
  lives: number;
  mana: number;
  kondice: number;
  jidlo: number;
  voda: number;
  sektor: number;
}

export interface DialogHost {
  wrap(text: string, width: number): string[];
  texty(index: number): string;
  levelText(index: number): string;
  rnd(max: number): number;
  withParty<T>(fn: (fighters: DialogFighter[]) => T): T;
  recalc(f: DialogFighter): void;
  maxHlad(f: DialogFighter): number;
  maxZizen(f: DialogFighter): number;
  weaponSkill(level: number): number;
  money(): number;
  setMoney(value: number): void;
  runes: Uint8Array;
  hasItem(item: number): boolean;
  createItem(item: number): void;
  destroyItem(item: number): void;
  addToBook(odst: number): void;
  startBattle(): void;
  delayAction(sector: number, dir: number): void;
  teleportGroup(sector: number, dir: number): void;
  picture(name: string | null): void;
  runAnim(name: string, speed: number, rep: number): void;
  story(text: string): void;
  join(index: number): boolean;
  drop(index: number): boolean;
  isall(): boolean;
  setEnableGlmap(value: number): void;
  viewSector(): number;
  castSpell(spell: number, cil: number): void;
  spellSound(name: string): void;
  error?(text: string): void;
}

export interface Dialog {
  data: DialogData;
  flags: Uint8Array;
  pc: number;
  iff: number;
  localPgf: number;
  lastPgf: number;
  variables: Int16Array;
  snNums: Uint8Array;
  snNams: string[];
  snRods: Uint8Array;
  history: string[];
  hisLine: number;
  endTextLine: number;
  lastHisLine: number;
  pocetVoleb: number;
  vybVolba: number;
  volN: Int16Array;
  saveJump: number;
  haltFlag: boolean;
  startingShop: number;
  codePage: number;
  descript: string[] | null;
  picture: string | null;
  backPicEnable: boolean;
  deadPlayers: boolean;
  mob: number;
}

export type DialogStop =
  | { kind: 'select' }
  | { kind: 'exit' }
  | { kind: 'askWho'; p1: number }
  | { kind: 'dark'; time: number; gtime: number }
  | { kind: 'sleep'; hours: number };

export function createDialog(data: DialogData, flags: Uint8Array): Dialog {
  return {
    data,
    flags,
    pc: 0,
    iff: 0,
    localPgf: 0,
    lastPgf: 0,
    variables: new Int16Array(20),
    snNums: new Uint8Array(SAVE_POSTS),
    snNams: new Array<string>(SAVE_POSTS).fill(''),
    snRods: new Uint8Array(SAVE_POSTS),
    history: [],
    hisLine: 0,
    endTextLine: 0,
    lastHisLine: 0,
    pocetVoleb: 0,
    vybVolba: 0,
    volN: new Int16Array(MAX_VOLEB + 2),
    saveJump: 0,
    haltFlag: false,
    startingShop: -1,
    codePage: 1,
    descript: null,
    picture: null,
    backPicEnable: false,
    deadPlayers: false,
    mob: -1,
  };
}

function dlgError(d: Dialog, host: DialogHost, text: string): void {
  host.error?.(`${text} paragraph ${d.lastPgf + d.localPgf}\r\nLocal_pgf=${d.localPgf} / DIALOG : ${Math.trunc(d.localPgf / 128)} / SENTENCE : ${d.lastPgf}\r\n`);
}

function dlgFindParagraph(d: Dialog, host: DialogHost, num: number): Paragraph {
  num += d.localPgf;
  const found = d.data.paragraphs.find((p) => p.num === num);
  if (found) return found;
  dlgError(d, host, `Paragraph ${num} doesn't exists! Called from`);
  return d.data.paragraphs[0]!;
}

export function dialogGotoParagraph(d: Dialog, host: DialogHost, prgf: number): void {
  for (;;) {
    const z = dlgFindParagraph(d, host, prgf);
    if (z.visited) z.first = true;
    if (z.alt === z.num || !z.visited) {
      d.pc = z.position;
      d.lastPgf = prgf;
      z.visited = true;
      return;
    }
    prgf = z.alt - d.localPgf;
  }
}

function decodeDialogText(d: Dialog, bytes: Uint8Array): string {
  if (d.codePage === 2) return new TextDecoder('windows-1250').decode(bytes);
  return kamenickyToUnicode(bytes);
}

function isDigit(c: string | undefined): boolean {
  return c !== undefined && c >= '0' && c <= '9';
}

function loadName(d: Dialog, pos: number): void {
  d.snNums[0] = d.snNums[pos] ?? 0;
  d.snNams[0] = (d.snNams[pos] ?? '').slice(0, 31);
  d.snRods[0] = d.snRods[pos] ?? 0;
}

function saveName(d: Dialog, pos: number): void {
  d.snNums[pos] = d.snNums[0]!;
  d.snNams[pos] = d.snNams[0]!.slice(0, 31);
  d.snRods[pos] = d.snRods[0]!;
}

export function transferText(d: Dialog, source: string): string {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const ch = source[i]!;
    if (ch === '%') {
      i++;
      switch (source[i]) {
        case '[':
          out += '[';
          break;
        case ']':
          out += ']';
          break;
        case 'a':
          out += "'";
          break;
        case 'p':
        case '%':
          out += '%';
          break;
        case 'n':
          out += d.snNams[0];
          break;
        default: {
          let num = 0;
          while (isDigit(source[i])) num = 10 * num + source.charCodeAt(i++) - 48;
          if (source[i] === 'l') loadName(d, num);
          break;
        }
      }
      i++;
    } else if (ch === '[') {
      i++;
      let num = d.snRods[0]!;
      while (num > 0) {
        const k = source.indexOf(',', i);
        if (k < 0) throw new Error(`${source}\r\nChybny rod nebo maly pocet tvaru od jednoho slova`);
        i = k + 1;
        num--;
      }
      while (i < source.length && source[i] !== ',' && source[i] !== ']') out += source[i++];
      if (source[i] !== ']') {
        const k = source.indexOf(']', i);
        if (k < 0) throw new Error(`${source}\r\nOcekava se ]`);
        i = k;
      }
      i++;
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}

export function dialogGetString(d: Dialog, host: DialogHost): string {
  const code = d.data.code;
  if (code[d.pc] === P_STRING) {
    d.pc++;
    const base = d.data.codeOffset ?? 0;
    let end = code.indexOf(0, d.pc);
    let s = transferText(d, d.data.strtable?.get(base + d.pc) ?? decodeDialogText(d, code.subarray(d.pc, end)));
    d.pc = end + 1;
    while (code[d.pc] === P_STRING) {
      end = code.indexOf(0, d.pc + 1);
      s += transferText(d, d.data.strtable?.get(base + d.pc) ?? decodeDialogText(d, code.subarray(d.pc, end)));
      d.pc = end + 1;
    }
    return s;
  }
  if (code[d.pc] === P_SHORT) {
    const i = readShort(code, d.pc + 1);
    d.pc += 3;
    return transferText(d, i <= 0 ? host.texty(Math.abs(i)) : host.levelText(i));
  }
  throw new Error('Ocekava se retezec nebo index do tabulky retezcu');
}

export function dialogGetShort(d: Dialog): number {
  const r = getShort(d.data.code, d.pc, d.variables);
  d.pc = r.pc;
  return (r.value << 16) >> 16;
}

function wrapLines(host: DialogHost, text: string, width: number): string[] {
  const out: string[] = [];
  for (const line of host.wrap(text, width)) {
    if (!line) break;
    out.push(line);
  }
  return out;
}

function addDesc(d: Dialog, host: DialogHost, c: string): void {
  d.descript = wrapLines(host, c, DESC_XS);
}

function showEmote(d: Dialog, host: DialogHost, c: string): void {
  for (const line of wrapLines(host, c, TEXT_XS)) {
    d.history.push(`M${line}`);
    d.endTextLine = d.history.length;
  }
}

function echo(d: Dialog, host: DialogHost, c: string): void {
  for (const line of wrapLines(host, c, TEXT_XS)) {
    d.history.push(`E${line}`);
    d.endTextLine = d.history.length;
  }
}

function addCase(d: Dialog, host: DialogHost, num: number, text: string): void {
  d.volN[Math.min(d.pocetVoleb, d.volN.length - 1)] = num;
  if (d.pocetVoleb > MAX_VOLEB) {
    dlgError(d, host, 'POZOR! Je priliz mnoho voleb');
    d.pocetVoleb = MAX_VOLEB;
  }
  for (const line of wrapLines(host, text, TEXT_XS)) d.history.push(String.fromCharCode(d.pocetVoleb + 48) + line);
  d.pocetVoleb++;
}

export function removeAllCases(d: Dialog): void {
  d.pocetVoleb = 0;
  const kept: string[] = d.history.slice(0, d.endTextLine);
  for (let i = d.endTextLine; i < d.history.length; i++) {
    const line = d.history[i]!;
    if (line.charCodeAt(0) - 48 !== d.vybVolba) continue;
    kept.push(`M${line.slice(1)}`);
  }
  d.history = kept;
  d.vybVolba = 0;
}

function nahodne(d: Dialog, host: DialogHost, vls: number, omz: number, check: number): void {
  host.withParty((f) => {
    const chk = new Uint8Array(POCET_POSTAV);
    if (!check) for (let i = 0; i < SAVE_POSTS; i++) if (d.snNums[i]! < POCET_POSTAV) chk[d.snNums[i]!]! |= 1;
    for (let i = 0; i < POCET_POSTAV; i++) if (!f[i] || f[i]!.sektor !== host.viewSector() || !f[i]!.lives) chk[i]! |= 2;
    let m = 0;
    let l = -1;
    for (let i = 0; i < POCET_POSTAV; i++) {
      const v = f[i]?.vlastnosti[vls] ?? 0;
      if (v >= omz && chk[i] === 0) {
        if (l >= 0) chk[l]! |= 4;
        l = -2;
        d.iff = 0;
      } else if (l !== -2 && chk[i] === 0 && v >= m) {
        if (l >= 0) chk[l]! |= 4;
        l = i;
        d.iff = 1;
        m = v;
      } else chk[i]! |= 4;
    }
    m = 0;
    for (let i = 0; i < POCET_POSTAV; i++) if (!chk[i]) m++;
    if (m === 0 && !check) {
      for (let i = 0; i < POCET_POSTAV; i++) chk[i]! &= ~1;
      for (let i = 0; i < POCET_POSTAV; i++) if (!chk[i]) m++;
      d.iff = 1;
      if (m === 0) return;
    }
    l = host.rnd(m) + 1;
    let i = 0;
    for (i = 0; l > 0 && i < POCET_POSTAV; i++) if (!chk[i]) l--;
    if (l > 0) return;
    i--;
    const p = f[i]!;
    d.snNums[0] = i;
    d.snNams[0] = p.character.name;
    d.snRods[0] = p.character.female ? 1 : 0;
  });
}

function pcXicht(d: Dialog, host: DialogHost, xichtid: number): void {
  host.withParty((f) => {
    for (let i = 0; i < POCET_POSTAV; i++) {
      const p = f[i];
      if (p && p.character.portraitIndex === xichtid) {
        d.snNums[0] = i;
        d.snNams[0] = p.character.name;
        d.snRods[0] = p.character.female ? 1 : 0;
        d.iff = 1;
        return;
      }
    }
    d.iff = 0;
  });
}

function qFlag(d: Dialog, flag: number): void {
  d.iff = (d.flags[flag >> 3] ?? 0) & (1 << (flag & 7));
}

function setFlagD(d: Dialog, flag: number): void {
  qFlag(d, flag);
  d.flags[flag >> 3] = (d.flags[flag >> 3] ?? 0) | (1 << (flag & 7));
}

function resetFlagD(d: Dialog, flag: number): void {
  qFlag(d, flag);
  d.flags[flag >> 3] = (d.flags[flag >> 3] ?? 0) & ~(1 << (flag & 7));
}

function dlgOperBalance(d: Dialog, host: DialogHost, val1: number, val2: number, oper: number): boolean {
  switch (oper) {
    case OPER_EQ: return val1 === val2;
    case OPER_BIG: return val1 > val2;
    case OPER_LOW: return val1 < val2;
    case OPER_BIGEQ: return val1 >= val2;
    case OPER_LOWEQ: return val1 <= val2;
    case OPER_NOEQ: return val1 !== val2;
    default:
      dlgError(d, host, 'Chybny operator porovnavani');
      return false;
  }
}

export function pract(d: Dialog, host: DialogHost, h: number, vls: number, how: number, max: number): void {
  d.iff = 0;
  host.withParty((f) => {
    const p = f[h];
    if (!p) return;
    if (vls >= 100) {
      vls -= 100;
      if ((p.bonusZbrani[vls] ?? 0) >= max) d.iff = 1;
      else {
        p.bonusZbrani[vls] = (p.bonusZbrani[vls] ?? 0) + how;
        if (p.bonusZbrani[vls]! > max) {
          p.bonusZbrani[vls] = max;
          d.iff = 1;
        }
        p.weaponExpy[vls] = host.weaponSkill(p.bonusZbrani[vls]!);
      }
    } else if ((p.vlastnosti[vls] ?? 0) >= max) d.iff = 1;
    else {
      p.stareVls[vls] = (p.stareVls[vls] ?? 0) + how;
      host.recalc(p);
      if ((p.vlastnosti[vls] ?? 0) > max) {
        p.stareVls[vls] = p.stareVls[vls]! - (p.vlastnosti[vls]! - max);
        p.vlastnosti[vls] = max;
        d.iff = 1;
      }
    }
  });
}

export function practTo(d: Dialog, host: DialogHost, h: number, vls: number, how: number): void {
  d.iff = 0;
  host.withParty((f) => {
    const p = f[h];
    if (!p) return;
    if (vls >= 100) {
      vls -= 100;
      if ((p.bonusZbrani[vls] ?? 0) < how) {
        p.bonusZbrani[vls] = how;
        p.weaponExpy[vls] = host.weaponSkill(how);
      } else d.iff = 1;
    } else {
      if ((p.vlastnosti[vls] ?? 0) < how) p.stareVls[vls] = (p.stareVls[vls] ?? 0) + how - (p.vlastnosti[vls] ?? 0);
      else d.iff = 1;
      host.recalc(p);
    }
  });
}

function testVls(d: Dialog, host: DialogHost, h: number, vls: number, oper: number, num: number): boolean {
  const val = host.withParty((f) => {
    const p = f[h];
    if (!p) return 0;
    return vls >= 100 ? (p.bonusZbrani[vls - 100] ?? 0) : (p.stareVls[vls] ?? 0);
  });
  return dlgOperBalance(d, host, val, num, oper);
}

export function darkScreenRegen(fighters: readonly DialogFighter[], gtime: number): void {
  for (const h of fighters) {
    if (!h.lives || h.sektor < 0) continue;
    let z = h.vlastnosti[DIALOG_VLS_HPREG]! * gtime + h.lives;
    if (z > h.vlastnosti[DIALOG_VLS_MAXHIT]!) {
      z = h.vlastnosti[DIALOG_VLS_MAXHIT]!;
      h.lives = z;
    }
    z = h.vlastnosti[DIALOG_VLS_MPREG]! * gtime + h.mana;
    if (z > h.vlastnosti[DIALOG_VLS_MAXMANA]!) {
      z = h.vlastnosti[DIALOG_VLS_MAXMANA]!;
      h.mana = z;
    }
    z = h.vlastnosti[DIALOG_VLS_VPREG]! * gtime + h.kondice;
    if (z > h.vlastnosti[DIALOG_VLS_KONDIC]!) {
      z = h.vlastnosti[DIALOG_VLS_KONDIC]!;
      h.kondice = z;
    }
  }
}

export function darkScreenTime(gtime: number): number {
  return gtime * DIALOG_HODINA;
}

function najistPostavy(host: DialogHost, cena: number): number {
  return host.withParty((f) => {
    let s = 0;
    for (const h of f) if (h.sektor === host.viewSector() && h.lives) s += cena;
    if (s > host.money()) return 1;
    host.setMoney(host.money() - s);
    for (const h of f) {
      if (h.sektor !== host.viewSector() || !h.lives) continue;
      h.jidlo = host.maxHlad(h);
      h.voda = host.maxZizen(h);
    }
    return 0;
  });
}

export function callDialog(d: Dialog, host: DialogHost, entr: number, mob: number, mobFlags?: { dialogFlags: number; stayStrategy: number }): DialogStop {
  d.mob = mob;
  if (mob > -1 && mobFlags) {
    d.flags[0] = mobFlags.dialogFlags & 0xff;
    d.flags[1] = mobFlags.stayStrategy & 0xff;
  }
  d.localPgf = 0;
  d.history = [];
  d.hisLine = 0;
  d.snNums.fill(0xff);
  dialogGotoParagraph(d, host, entr);
  return doDialog(d, host);
}

export function exitDialog(d: Dialog, mobFlags?: { dialogFlags: number; stayStrategy: number }): number {
  d.flags[0] = (d.flags[0] ?? 0) | 0x1;
  if (d.mob > -1 && mobFlags) {
    mobFlags.dialogFlags = d.flags[0]!;
    mobFlags.stayStrategy = d.flags[1]!;
  }
  d.descript = null;
  removeAllCases(d);
  d.history = [];
  d.picture = null;
  const shop = d.startingShop;
  d.startingShop = -1;
  return shop;
}

export function dialogSelect(d: Dialog, halt: boolean): DialogStop {
  d.lastHisLine = d.hisLine;
  d.haltFlag = halt && d.pocetVoleb > 0;
  return { kind: 'select' };
}

export function dialogCont(d: Dialog, host: DialogHost): DialogStop {
  d.saveJump = d.volN[d.vybVolba] ?? 0;
  removeAllCases(d);
  echo(d, host, ' ');
  d.hisLine = d.history.length;
  if (d.haltFlag) dialogGotoParagraph(d, host, d.saveJump);
  return doDialog(d, host);
}

export function resumeAskWho(d: Dialog, host: DialogHost, p1: number, selected: number): DialogStop {
  d.deadPlayers = false;
  if (selected === -1) {
    if (p1) dialogGotoParagraph(d, host, p1);
    else d.iff = 1;
  } else {
    host.withParty((f) => {
      const p = f[selected];
      d.snNams[0] = p?.character.name ?? '';
      d.snRods[0] = p?.character.female ? 1 : 0;
    });
    d.snNums[0] = selected;
    d.iff = 0;
  }
  return doDialog(d, host);
}

export function dialogKey(d: Dialog, key: 'up' | 'down'): void {
  if (key === 'up') {
    if (d.vybVolba === 0) d.hisLine -= d.hisLine > 0 ? 1 : 0;
    else d.vybVolba--;
  } else if (d.hisLine < d.lastHisLine) d.hisLine++;
  else if (d.vybVolba + 1 < d.pocetVoleb) d.vybVolba++;
}

export function caseClick(d: Dialog, yr: number, press: boolean): 'redraw' | 'cont' | null {
  if (d.pocetVoleb > 1) {
    const id = Math.trunc(yr / TEXT_STEP) + d.hisLine;
    if (id >= d.history.length) return null;
    const c = d.history[id]!.charAt(0);
    if (c === 'E' || c === 'M') return null;
    const volba = c.charCodeAt(0) - 48;
    let result: 'redraw' | 'cont' | null = null;
    if (volba !== d.vybVolba) {
      d.vybVolba = volba;
      result = 'redraw';
    }
    if (press) result = 'cont';
    return result;
  }
  return press ? 'cont' : null;
}

export function doDialog(d: Dialog, host: DialogHost): DialogStop {
  for (;;) {
    const i = dialogGetShort(d);
    let p1: number;
    let p2: number;
    let p3: number;
    let c: string;
    switch (i) {
      case 128: addDesc(d, host, dialogGetString(d, host)); break;
      case 129: showEmote(d, host, dialogGetString(d, host)); break;
      case 130: saveName(d, dialogGetShort(d)); break;
      case 131: d.iff = d.iff ? 0 : 1; break;
      case 132: loadName(d, dialogGetShort(d)); break;
      case 133: nahodne(d, host, 0, 0, dialogGetShort(d)); break;
      case 134: p1 = dialogGetShort(d); p2 = dialogGetShort(d); nahodne(d, host, DIALOG_VLS_SMAGIE, p1, p2); break;
      case 135: p1 = dialogGetShort(d); p2 = dialogGetShort(d); nahodne(d, host, DIALOG_VLS_SILA, p1, p2); break;
      case 136: p1 = dialogGetShort(d); p2 = dialogGetShort(d); nahodne(d, host, DIALOG_VLS_OBRAT, p1, p2); break;
      case 137: c = dialogGetString(d, host); p1 = dialogGetShort(d); d.snNams[0] = c.slice(0, 31); d.snRods[0] = p1 & 0xff; break;
      case 138: d.iff = dialogGetShort(d) & 0xff; break;
      case 139: dialogGotoParagraph(d, host, dialogGetShort(d)); break;
      case 140: p1 = dialogGetShort(d); if (d.iff) dialogGotoParagraph(d, host, p1); break;
      case 141: p1 = dialogGetShort(d); if (!d.iff) dialogGotoParagraph(d, host, p1); break;
      case 142: p1 = dialogGetShort(d); addCase(d, host, p1, dialogGetString(d, host)); break;
      case 143: p1 = dialogGetShort(d); p2 = dialogGetShort(d); c = dialogGetString(d, host); if (d.iff === p1) addCase(d, host, p2, c); break;
      case 144: return dialogSelect(d, true);
      case 145: d.iff = dlgFindParagraph(d, host, dialogGetShort(d)).visited ? 1 : 0; break;
      case 146: p1 = dialogGetShort(d); c = dialogGetString(d, host); d.iff = dlgFindParagraph(d, host, p1).visited ? 1 : 0; if (d.iff === 0) addCase(d, host, p1, c); break;
      case 147: c = dialogGetString(d, host); d.picture = c === 'SCREEN' ? null : c; d.backPicEnable = c === 'SCREEN'; host.picture(d.picture); break;
      case 148: echo(d, host, dialogGetString(d, host)); break;
      case 149: host.addToBook(dialogGetShort(d)); break;
      case 150: {
        const z = dlgFindParagraph(d, host, dialogGetShort(d));
        z.visited = false;
        z.first = false;
        break;
      }
      case 151: d.iff = host.rnd(100) <= (dialogGetShort(d) >>> 0) ? 1 : 0; break;
      case 152: d.iff = host.hasItem(dialogGetShort(d)) ? 1 : 0; break;
      case 153: host.createItem(dialogGetShort(d)); break;
      case 154: host.destroyItem(dialogGetShort(d)); break;
      case 155: host.setMoney(host.money() + dialogGetShort(d)); break;
      case 156: p1 = dialogGetShort(d); if (p1 > host.money()) d.iff = 1; else host.setMoney(host.money() - p1); break;
      case 157: host.startBattle(); break;
      case 158: p1 = dialogGetShort(d); p2 = dialogGetShort(d); host.delayAction(p1, p2); break;
      case 160: p1 = dialogGetShort(d); p2 = dialogGetShort(d); host.teleportGroup(p1, p2); break;
      case 161: c = dialogGetString(d, host); p1 = dialogGetShort(d); p2 = dialogGetShort(d); host.runAnim(c, p1, p2); break;
      case 162: host.story(dialogGetString(d, host)); break;
      case 163: qFlag(d, dialogGetShort(d)); break;
      case 164: return dialogSelect(d, false);
      case 165: dialogGotoParagraph(d, host, d.saveJump); break;
      case 166: d.iff = dlgFindParagraph(d, host, dialogGetShort(d)).first ? 0 : 1; break;
      case 167: d.localPgf = dialogGetShort(d); break;
      case 168: d.startingShop = dialogGetShort(d); break;
      case 169: p1 = dialogGetShort(d); if (!d.iff) d.pc += p1; break;
      case 170: p1 = dialogGetShort(d); if (d.iff) d.pc += p1; break;
      case 171: p1 = dialogGetShort(d); d.pc += p1; break;
      case 172: d.codePage = dialogGetShort(d) & 0xff; break;
      case 173: break;
      case 174: d.iff = host.join(dialogGetShort(d)) ? 1 : 0; break;
      case 189: d.deadPlayers = true; break;
      case 175: echo(d, host, dialogGetString(d, host)); p1 = dialogGetShort(d); return { kind: 'askWho', p1 };
      case 176: p1 = dialogGetShort(d); p2 = dialogGetShort(d); practTo(d, host, d.snNums[0]!, p1, p2); break;
      case 177: p1 = dialogGetShort(d); p2 = dialogGetShort(d); p3 = dialogGetShort(d); d.iff = testVls(d, host, d.snNums[0]!, p1, p2, p3) ? 1 : 0; break;
      case 178: p1 = dialogGetShort(d); host.runes[Math.trunc(p1 / 10)] = (host.runes[Math.trunc(p1 / 10)] ?? 0) | (1 << (p1 % 10)); break;
      case 179: p1 = dialogGetShort(d); d.iff = ((host.runes[Math.trunc(p1 / 10)] ?? 0) & (1 << (p1 % 10))) !== 0 ? 1 : 0; break;
      case 180: p1 = dialogGetShort(d); d.iff = host.money() >= p1 ? 1 : 0; break;
      case 181: p1 = dialogGetShort(d); p2 = dialogGetShort(d); p3 = dialogGetShort(d); pract(d, host, d.snNums[0]!, p1, p2, p3); break;
      case 182: p1 = dialogGetShort(d); p2 = dialogGetShort(d); return { kind: 'dark', time: p1, gtime: p2 };
      case 183: return { kind: 'sleep', hours: dialogGetShort(d) };
      case 184: p1 = dialogGetShort(d); d.iff = najistPostavy(host, p1); break;
      case 185: d.iff = host.isall() ? 1 : 0; break;
      case 186: host.setEnableGlmap(dialogGetShort(d)); break;
      case 187: p1 = dialogGetShort(d); p2 = dialogGetShort(d); d.iff = dlgOperBalance(d, host, host.viewSector(), p2, p1) ? 1 : 0; break;
      case 188: p1 = dialogGetShort(d); host.castSpell(p1, 1 + d.snNums[0]!); break;
      case 190: host.spellSound(dialogGetString(d, host)); break;
      case 191: p1 = dialogGetShort(d); p2 = dialogGetShort(d); d.iff = dlgOperBalance(d, host, d.pocetVoleb, p2, p1) ? 1 : 0; break;
      case 192: p1 = dialogGetShort(d); p2 = dialogGetShort(d); d.variables[p1] = p2; break;
      case 193: p1 = dialogGetShort(d); p2 = dialogGetShort(d); d.variables[p1] = (d.variables[p1] ?? 0) + p2; break;
      case 194: p1 = dialogGetShort(d); p2 = dialogGetShort(d); p3 = dialogGetShort(d); d.iff = dlgOperBalance(d, host, d.variables[p1] ?? 0, p3, p2) ? 1 : 0; break;
      case 195: p2 = findPgNum(d.data, d.pc, d.localPgf); p1 = dialogGetShort(d); d.variables[p1] = p2; break;
      case 196: p1 = dialogGetShort(d); d.variables[p1] = d.iff; break;
      case 197: p1 = dialogGetShort(d); addCase(d, host, d.variables[p1] ?? 0, dialogGetString(d, host)); break;
      case 198: p1 = dialogGetShort(d); p2 = dialogGetShort(d); c = dialogGetString(d, host); if (d.iff === p1) addCase(d, host, d.variables[p2] ?? 0, c); break;
      case 199: dialogGotoParagraph(d, host, d.variables[dialogGetShort(d)] ?? 0); break;
      case 200: d.iff = host.drop(d.snNums[0]!) ? 1 : 0; break;
      case 201: pcXicht(d, host, dialogGetShort(d)); break;
      case 518: setFlagD(d, dialogGetShort(d)); break;
      case 519: resetFlagD(d, dialogGetShort(d)); break;
      case 255: return { kind: 'exit' };
      default:
        dlgError(d, host, `Neznama instrukce: ${i}`);
        break;
    }
  }
}

export interface SavedDialogInfo {
  count: number;
  bits: number[];
}

export function saveDialogInfo(data: DialogData): SavedDialogInfo {
  const count = data.paragraphs.length;
  const bits = new Array<number>((count + 3) >> 2).fill(0);
  data.paragraphs.forEach((q, i) => {
    const j = (i & 3) << 1;
    bits[i >> 2] = bits[i >> 2]! | ((q.visited ? 1 : 0) << j) | ((q.first ? 1 : 0) << (j + 1));
  });
  return { count, bits };
}

export function loadDialogInfo(data: DialogData, saved: SavedDialogInfo | undefined): void {
  if (!saved || saved.count !== data.paragraphs.length) return;
  data.paragraphs.forEach((q, i) => {
    const j = (i & 3) << 1;
    const c = saved.bits[i >> 2] ?? 0;
    q.visited = ((c >> j) & 1) === 1;
    q.first = ((c >> (j + 1)) & 1) === 1;
  });
}
