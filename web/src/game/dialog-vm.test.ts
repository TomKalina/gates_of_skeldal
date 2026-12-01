import { describe, expect, it } from 'vitest';
import {
  callDialog,
  caseClick,
  createDialog,
  darkScreenRegen,
  dialogCont,
  dialogKey,
  exitDialog,
  loadDialogInfo,
  parseDialogData,
  resumeAskWho,
  saveDialogInfo,
  transferText,
  type DialogFighter,
  type DialogHost,
} from './dialogs';

const N = (v: number) => [2, v & 0xff, (v >> 8) & 0xff];
const S = (s: string) => [1, ...[...s].map((c) => c.charCodeAt(0)), 0];

function build(paras: { num: number; alt?: number; code: number[] }[]) {
  const code: number[] = [];
  const table = paras.map((p) => {
    const position = code.length;
    code.push(...p.code);
    return { num: p.num, alt: p.alt ?? p.num, position };
  });
  const buf = new Uint8Array(8 + table.length * 8 + code.length);
  const dv = new DataView(buf.buffer);
  dv.setInt32(0, table.length, true);
  table.forEach((p, i) => {
    dv.setUint32(8 + i * 8, ((p.num & 0x7fff) | ((p.alt & 0x7fff) << 15)) >>> 0, true);
    dv.setInt32(12 + i * 8, p.position, true);
  });
  buf.set(code, 8 + table.length * 8);
  return parseDialogData(buf);
}

function fighter(name: string, female: boolean, vls: Partial<Record<number, number>> = {}, portraitIndex = 0): DialogFighter {
  const vlastnosti = new Array<number>(24).fill(10);
  for (const [k, v] of Object.entries(vls)) vlastnosti[Number(k)] = v!;
  return { character: { name, female, portraitIndex }, vlastnosti, stareVls: [...vlastnosti], bonusZbrani: new Array<number>(8).fill(0), weaponExpy: new Array<number>(8).fill(0), lives: 10, mana: 10, kondice: 10, jidlo: 0, voda: 0, sektor: 5 };
}

type TestHost = DialogHost & { log: string[]; money_: number };

function host(fighters: DialogFighter[], extra: Partial<DialogHost> = {}): TestHost {
  const h: TestHost = {
    log: [] as string[],
    money_: 100,
    wrap: (t: string) => [t],
    texty: (n: number) => `T${n}`,
    levelText: (n: number) => `L${n}`,
    rnd: () => 0,
    withParty: <T>(fn: (f: DialogFighter[]) => T) => fn(fighters),
    recalc: (f: DialogFighter) => {
      f.vlastnosti = [...f.stareVls];
    },
    maxHlad: () => 50,
    maxZizen: () => 60,
    weaponSkill: (n: number) => n * 20,
    money: () => h.money_,
    setMoney: (v: number) => {
      h.money_ = v;
    },
    runes: new Uint8Array(5),
    hasItem: (i: number) => i === 7,
    createItem: (i: number) => h.log.push(`create ${i}`),
    destroyItem: (i: number) => h.log.push(`destroy ${i}`),
    addToBook: (n: number) => h.log.push(`book ${n}`),
    startBattle: () => h.log.push('battle'),
    delayAction: (s: number, d: number) => h.log.push(`delay ${s} ${d}`),
    teleportGroup: (s: number, d: number) => h.log.push(`tele ${s} ${d}`),
    picture: () => undefined,
    runAnim: () => undefined,
    story: () => undefined,
    join: () => false,
    drop: () => false,
    isall: () => true,
    setEnableGlmap: (v: number) => h.log.push(`glmap ${v}`),
    viewSector: () => 5,
    castSpell: (s: number, c: number) => h.log.push(`cast ${s} ${c}`),
    spellSound: () => undefined,
    ...extra,
  };
  return h;
}

describe('do_dialog', () => {
  it('echoes, offers choices and jumps to the chosen paragraph', () => {
    const data = build([
      { num: 1, code: [...N(148), ...S('Hello'), ...N(142), ...N(2), ...S('Go'), ...N(142), ...N(3), ...S('Stay'), ...N(144), ...N(255)] },
      { num: 2, code: [...N(148), ...S('Went'), ...N(255)] },
      { num: 3, code: [...N(148), ...S('Stayed'), ...N(255)] },
    ]);
    const d = createDialog(data, new Uint8Array(32));
    const h = host([fighter('A', false)]);
    expect(callDialog(d, h, 1, -1)).toEqual({ kind: 'select' });
    expect(d.history).toEqual(['EHello', '0Go', '1Stay']);
    expect(caseClick(d, 22, false)).toBe('redraw');
    expect(d.vybVolba).toBe(1);
    expect(dialogCont(d, h)).toEqual({ kind: 'exit' });
    expect(d.history).toEqual(['EHello', 'MStay', 'E ', 'EStayed']);
    expect(d.hisLine).toBe(3);
  });

  it('scrolls the history and moves the selection with the keys', () => {
    const d = createDialog(build([{ num: 1, code: [...N(255)] }]), new Uint8Array(32));
    d.history = ['Ea', 'Eb', '0x', '1y'];
    d.hisLine = 1;
    d.lastHisLine = 1;
    d.pocetVoleb = 2;
    dialogKey(d, 'up');
    expect(d.hisLine).toBe(0);
    dialogKey(d, 'down');
    expect(d.hisLine).toBe(1);
    dialogKey(d, 'down');
    expect(d.vybVolba).toBe(1);
    dialogKey(d, 'up');
    expect(d.vybVolba).toBe(0);
  });

  it('substitutes names, genders and saved slots', () => {
    const d = createDialog(build([{ num: 1, code: [...N(255)] }]), new Uint8Array(32));
    d.snNams[0] = 'Eva';
    d.snRods[0] = 1;
    d.snNams[2] = 'Adam';
    d.snRods[2] = 0;
    expect(transferText(d, 'Rekl[,a] %n %%')).toBe('Rekla Eva %');
    expect(transferText(d, '%2l%n sel[,a] %a')).toBe("Adam sel '");
    expect(d.snNams[0]).toBe('Adam');
  });

  it('keeps the marker byte of a continued string', () => {
    const data = build([{ num: 1, code: [...N(148), 1, 65, 0, 1, 66, 0, ...N(255)] }]);
    const d = createDialog(data, new Uint8Array(32));
    callDialog(d, host([]), 1, -1);
    expect(d.history).toEqual(['EA\u0001B']);
  });

  it('picks the strongest member when nobody passes the threshold', () => {
    const f = [fighter('A', false, { 1: 5 }), fighter('B', true, { 1: 9 }), fighter('C', false, { 1: 7 })];
    const data = build([{ num: 1, code: [...N(134), ...N(99), ...N(0), ...N(148), ...S('%n'), ...N(255)] }]);
    const d = createDialog(data, new Uint8Array(32));
    callDialog(d, host(f), 1, -1);
    expect(d.history).toEqual(['EB']);
    expect(d.snNums[0]).toBe(1);
    expect(d.iff).toBe(1);
  });

  it('runs flags, gold, variables and relative jumps', () => {
    const flags = new Uint8Array(32);
    const data = build([
      {
        num: 1,
        code: [
          ...N(518), ...N(9),
          ...N(163), ...N(9),
          ...N(156), ...N(30),
          ...N(192), ...N(2), ...N(40),
          ...N(193), ...N(2), ...N(2),
          ...N(194), ...N(2), ...N(32), ...N(42),
          ...N(170), ...N(6),
          ...N(155), ...N(1000),
          ...N(186), ...N(1),
          ...N(199), ...N(3),
        ],
      },
      { num: 5, code: [...N(152), ...N(7), ...N(255)] },
    ]);
    const d = createDialog(data, flags);
    d.variables[3] = 5;
    const h = host([]);
    expect(callDialog(d, h, 1, -1)).toEqual({ kind: 'exit' });
    expect(flags[1]).toBe(2);
    expect(h.money_).toBe(70);
    expect(d.variables[2]).toBe(42);
    expect(d.iff).toBe(1);
    expect(h.log).toEqual(['glmap 1']);
  });

  it('asks who and stores the chosen member', () => {
    const f = [fighter('A', false), fighter('Bea', true)];
    const data = build([{ num: 1, code: [...N(175), ...S('Who?'), ...N(0), ...N(148), ...S('%n'), ...N(255)] }]);
    const d = createDialog(data, new Uint8Array(32));
    const h = host(f);
    expect(callDialog(d, h, 1, -1)).toEqual({ kind: 'askWho', p1: 0 });
    expect(resumeAskWho(d, h, 0, 1)).toEqual({ kind: 'exit' });
    expect(d.history).toEqual(['EWho?', 'EBea']);
    expect(d.iff).toBe(0);
  });

  it('trains attributes up to the limit', () => {
    const f = [fighter('A', false, { 0: 18 })];
    const data = build([{ num: 1, code: [...N(201), ...N(0), ...N(181), ...N(0), ...N(5), ...N(20), ...N(181), ...N(101), ...N(3), ...N(2), ...N(255)] }]);
    const d = createDialog(data, new Uint8Array(32));
    callDialog(d, host(f), 1, -1);
    expect(f[0]!.stareVls[0]).toBe(20);
    expect(f[0]!.vlastnosti[0]).toBe(20);
    expect(f[0]!.bonusZbrani[1]).toBe(2);
    expect(f[0]!.weaponExpy[1]).toBe(40);
    expect(d.iff).toBe(1);
  });

  it('only refills lives that overflow on the dark screen', () => {
    const f = fighter('A', false, { 4: 20, 16: 3, 6: 10, 17: 1, 5: 10, 18: 20 });
    f.lives = 5;
    f.mana = 2;
    f.kondice = 1;
    darkScreenRegen([f], 2);
    expect(f.lives).toBe(5);
    expect(f.mana).toBe(2);
    expect(f.kondice).toBe(10);
  });

  it('copies flags into the mob and returns the starting shop', () => {
    const flags = new Uint8Array(32);
    const data = build([{ num: 1, code: [...N(168), ...N(6), ...N(518), ...N(9), ...N(255)] }]);
    const d = createDialog(data, flags);
    const mob = { dialogFlags: 0x4, stayStrategy: 0x10 };
    callDialog(d, host([]), 1, 0, mob);
    expect(flags[0]).toBe(0x4);
    expect(exitDialog(d, mob)).toBe(6);
    expect(mob).toEqual({ dialogFlags: 0x5, stayStrategy: 0x12 });
    expect(d.startingShop).toBe(-1);
  });

  it('packs visited and first bits for the save', () => {
    const data = build([{ num: 1, code: [...N(255)] }, { num: 2, code: [] }, { num: 3, code: [] }, { num: 4, code: [] }, { num: 5, code: [] }]);
    data.paragraphs[1]!.visited = true;
    data.paragraphs[4]!.first = true;
    const saved = saveDialogInfo(data);
    expect(saved).toEqual({ count: 5, bits: [4, 2] });
    const copy = build([{ num: 1, code: [...N(255)] }, { num: 2, code: [] }, { num: 3, code: [] }, { num: 4, code: [] }, { num: 5, code: [] }]);
    loadDialogInfo(copy, saved);
    expect(copy.paragraphs.map((p) => [p.visited, p.first])).toEqual([[false, false], [true, false], [false, false], [false, false], [false, true]]);
    loadDialogInfo(copy, { count: 2, bits: [0xff] });
    expect(copy.paragraphs[0]!.visited).toBe(false);
  });
});

describe('dialogs.csv string table', () => {
  it('looks strings up by their file offset, continuations by the marker offset', async () => {
    const { dialogGetString } = await import('./dialogs');
    const raw = build([{ num: 0, code: [...S('Ahoj'), ...S(' svete')] }]);
    const head = 8 + 8;
    const translated = parseDialogData(new Uint8Array([...new Uint8Array(raw.code.buffer, 0, head), ...raw.code]), new Map([[head + 1, 'Hello'], [head + 7, ' world']]));
    const d = createDialog(translated, new Uint8Array(32));
    expect(dialogGetString(d, host([]))).toBe('Hello\u0001 svete');
    const d2 = createDialog(parseDialogData(new Uint8Array([...new Uint8Array(raw.code.buffer, 0, head), ...raw.code]), new Map([[head + 6, ' world']])), new Uint8Array(32));
    expect(dialogGetString(d2, host([]))).toBe('Ahoj world');
  });
});
