import { describe, expect, it } from 'vitest';
import { afterPending, decodeLock, hasMacroAction, loadLevelParams, loadLevelTargets, MA, MC, loadMacros, musicTextIndexes, runMacros, sendActionParams, soundParams, textIndex, twoParms, type MacroHost } from './macros';

function gen(action: number, flags: number, cancel = false, once = false): number[] {
  const b0 = action | (cancel ? 0x40 : 0) | (once ? 0x80 : 0);
  return [b0, flags & 0xff, (flags >> 8) & 0xff];
}
function u32(v: number): number[] {
  return [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff];
}
function i16(v: number): number[] {
  return [v & 0xff, (v >> 8) & 0xff];
}
function text(action: number, flags: number, idx: number): number[] {
  return [...gen(action, flags), 0, ...u32(idx)];
}
function twop(action: number, flags: number, p1: number, p2: number): number[] {
  return [...gen(action, flags), ...i16(p1), ...i16(p2)];
}
function file(records: [number, number[][]][]): Uint8Array {
  const out: number[] = [];
  for (const [side, items] of records) {
    out.push(...u32(side));
    for (const it of items) out.push(...u32(it.length), ...it);
    out.push(...u32(0));
  }
  out.push(...u32(0));
  return new Uint8Array(out);
}
function host(over: Partial<MacroHost> = {}): MacroHost & { log: number[] } {
  const log: number[] = [];
  return {
    log,
    sideFlags: () => 0,
    monsterInGame: () => false,
    monsterInRoom: () => false,
    haveItem: () => false,
    testFlag: () => false,
    random100: () => 50,
    lastSendAction: 0,
    exec: (a) => {
      log.push(a.action === MA.TEXTG ? textIndex(a) : -a.action);
    },
    ...over,
  };
}

describe('loadMacros', () => {
  it('parses records and fixes padding for two-param actions', () => {
    const t = loadMacros(
      file([
        [9, [text(MA.TEXTG, MC.TOUCHSUC, 1234), twop(MA.IFJMP, MC.TOUCHSUC, -3, 2)]],
        [17, [gen(MA.GEN, MC.EXIT, true, true)]],
      ]),
    );
    expect(t.count).toBe(3);
    const r = t.records.get(9)!;
    expect(textIndex(r[0]!)).toBe(1234);
    expect(r[1]!.action).toBe(MA.IFJMP);
    expect(twoParms(r[1]!)).toEqual({ parm1: -3, parm2: 2 });
    const g = t.records.get(17)![0]!;
    expect(g).toMatchObject({ cancel: true, once: true, flags: MC.EXIT, index: 2 });
  });
});

describe('runMacros', () => {
  it('dispatches only actions matching trigger flags', () => {
    const t = loadMacros(file([[4, [text(MA.TEXTG, MC.TOUCHSUC, 1), text(MA.TEXTG, MC.EXIT, 2)]]]));
    const h = host();
    runMacros(t, new Uint8Array(t.count), 4, MC.EXIT, h);
    expect(h.log).toEqual([2]);
  });

  it('waits for a video before running the rest of the list like ma_play_anim', async () => {
    const t = loadMacros(file([[4, [text(MA.TEXTG, 1, 1), [...gen(MA.PLAYA, 1), ...new Array<number>(20).fill(0)], text(MA.TEXTG, 1, 2)]]]));
    let release!: () => void;
    const video = new Promise<void>((r) => (release = r));
    const resumed: string[] = [];
    const h = host({ resume: (run) => { resumed.push('in'); run(); resumed.push('out'); } });
    h.exec = (a) => (a.action === MA.PLAYA ? (h.log.push(-MA.PLAYA), { wait: video }) : void h.log.push(textIndex(a)));
    runMacros(t, new Uint8Array(t.count), 4, 1, h);
    expect(h.log).toEqual([1, -MA.PLAYA]);
    release();
    await video;
    await Promise.resolve();
    expect(h.log).toEqual([1, -MA.PLAYA, 2]);
    expect(resumed).toEqual(['in', 'out']);
  });

  it('runs the caller continuation after the video and the resumed list', async () => {
    const t = loadMacros(file([[4, [[...gen(MA.PLAYA, 1), ...new Array<number>(20).fill(0)], text(MA.TEXTG, 1, 2)]]]));
    let release!: () => void;
    let video: Promise<void> | null = new Promise<void>((r) => (release = r)).then(() => {
      video = null;
    });
    const h = host();
    const wait = video;
    h.exec = (a) => (a.action === MA.PLAYA ? (h.log.push(-MA.PLAYA), { wait }) : void h.log.push(textIndex(a)));
    runMacros(t, new Uint8Array(t.count), 4, 1, h);
    afterPending(() => video, () => h.log.push(99));
    expect(h.log).toEqual([-MA.PLAYA]);
    release();
    await wait;
    await Promise.resolve();
    await Promise.resolve();
    expect(h.log).toEqual([-MA.PLAYA, 2, 99]);
  });

  it('runs the continuation at once without a video', () => {
    const log: number[] = [];
    afterPending(() => null, () => log.push(1));
    expect(log).toEqual([1]);
  });

  it('respects once and cancel', () => {
    const t = loadMacros(
      file([[4, [[...gen(MA.SOUND, 1, false, true)], gen(MA.GEN, 1, true), text(MA.TEXTG, 1, 7)]]]),
    );
    const st = new Uint8Array(t.count);
    const h = host();
    runMacros(t, st, 4, 1, h);
    runMacros(t, st, 4, 1, h);
    expect(h.log).toEqual([-MA.SOUND]);
  });

  it('IFJMP jumps relative to program counter', () => {
    const t = loadMacros(
      file([[4, [twop(MA.IFJMP, 1, 1, 2), text(MA.TEXTG, 1, 1), text(MA.TEXTG, 1, 2)]]]),
    );
    const h = host({ sideFlags: () => 1 });
    runMacros(t, new Uint8Array(t.count), 4, 1, h);
    expect(h.log).toEqual([2]);
    const h2 = host();
    runMacros(t, new Uint8Array(t.count), 4, 1, h2);
    expect(h2.log).toEqual([1, 2]);
  });

  it('RANDJ caches the random value within one run', () => {
    let calls = 0;
    const t = loadMacros(
      file([[4, [twop(MA.RANDJ, 1, 60, 2), text(MA.TEXTG, 1, 1), twop(MA.RANDJ, 1, 40, 2), text(MA.TEXTG, 1, 2)]]]),
    );
    const h = host({ random100: () => (calls++, 50) });
    runMacros(t, new Uint8Array(t.count), 4, 1, h);
    expect(h.log).toEqual([2]);
    expect(calls).toBe(1);
  });
});

describe('macro payload readers', () => {
  it('decodes SENDA, SOUND and LOADL payloads', () => {
    const name = [...'x.map'].map((c) => c.charCodeAt(0));
    const wav = [...'A.WAV'].map((c) => c.charCodeAt(0));
    const t = loadMacros(
      file([
        [
          4,
          [
            [...gen(MA.SENDA, 1), 0x1e, ...i16(233), ...i16(1), ...i16(1), 3],
            [...gen(MA.SOUND, 1), 5, 100, 17, ...i16(11025), ...u32(1), ...u32(2), ...u32(3), ...wav, 0, 0, 0, 0, 0, 0, 0],
            [...gen(MA.LOADL, 2), ...i16(53), 1, ...name, 0],
          ],
        ],
      ]),
    );
    const [s, snd, l] = t.records.get(4)!;
    expect(sendActionParams(s!)).toEqual({ changeBits: 0x1e, sector: 233, side: 1, action: 1, delay: 3 });
    expect(soundParams(snd!)).toEqual({ bit16: 5, volume: 100, soundid: 17, freq: 11025, startLoop: 1, endLoop: 2, offset: 3, filename: 'A.WAV' });
    expect(loadLevelParams(l!)).toEqual({ startPos: 53, dir: 1, name: 'x.map' });
  });
});

describe('decodeLock', () => {
  it('matches the code against the tail of the typed keys', () => {
    const mem = new Uint8Array(8);
    const code = [0x31, 0x32, 0x33, 0, 0, 0, 0, 0];
    expect(decodeLock(mem, 0x31, code)).toBe(true);
    expect(decodeLock(mem, 0x32, code)).toBe(true);
    expect(decodeLock(mem, 0x33, code)).toBe(false);
    expect(decodeLock(mem, 0x33, code)).toBe(true);
  });

  it('an empty code always cancels', () => {
    expect(decodeLock(new Uint8Array(8), 0x31, [0, 0, 0, 0, 0, 0, 0, 0])).toBe(true);
  });
});

describe('runMacros IFACT', () => {
  it('compares against the last send action captured when the run started', () => {
    const t = loadMacros(file([[4, [twop(MA.IFACT, 1, 4, 2), text(MA.TEXTG, 1, 1), text(MA.TEXTG, 1, 2)]]]));
    const h = host({ lastSendAction: 3 });
    runMacros(t, new Uint8Array(t.count), 4, 1, h);
    expect(h.log).toEqual([2]);
  });
});

describe('music prefetch helpers', () => {
  it('lists the level texts MA_MUSIC can request and finds MA_ENDGM', () => {
    const t = loadMacros(
      file([
        [9, [text(MA.MUSIC, MC.TOUCHSUC, 12), text(MA.TEXTG, MC.TOUCHSUC, 5)]],
        [17, [text(MA.MUSIC, MC.EXIT, 12), text(MA.MUSIC, MC.EXIT, 14), gen(MA.ENDGM, MC.EXIT)]],
      ]),
    );
    expect(musicTextIndexes(t)).toEqual([12, 14]);
    expect(hasMacroAction(t, MA.ENDGM)).toBe(true);
    expect(hasMacroAction(t, MA.PLAYA)).toBe(false);
  });
});

describe('loadLevelTargets', () => {
  it('lists every map an MA_LOADL of the table can enter, once', () => {
    const loadl = (flags: number, name: string) => [...gen(MA.LOADL, flags), ...i16(5), 1, ...[...name.padEnd(13, '\0')].map((c) => c.charCodeAt(0))];
    const t = loadMacros(file([[9, [loadl(MC.EXIT, 'lespred.map'), text(MA.TEXTG, MC.EXIT, 3)]], [12, [loadl(MC.PASSSUC, 'LESPRED.MAP'), loadl(MC.EXIT, 'HRAD.MAP')]]]));
    expect(loadLevelTargets(t)).toEqual(['LESPRED.MAP', 'HRAD.MAP']);
    expect(loadLevelTargets(loadMacros(file([])))).toEqual([]);
  });
});
