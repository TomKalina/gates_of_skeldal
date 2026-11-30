import { describe, expect, it } from 'vitest';
import { checkFletna, checkGlobalFletna, compareMelody, createFlute, fletnaCanAddTimer, fletnaGlobAddNote, fletnaPridejNotu, libcRand, playRandomSound, S_FLT_SMER } from './flute';

function play(notes: number[]): ReturnType<typeof createFlute> {
  const f = createFlute();
  for (const n of notes) fletnaPridejNotu(f, n);
  return f;
}

describe('flute melodies', () => {
  it('matches the macOS libc rand used by play_random_sound', () => {
    const r = libcRand(5);
    expect([r(), r(), r(), r()]).toEqual([84035, 1412376245, 1670799424, 629750996]);
    const z = libcRand(0);
    expect(z()).toBe(520932930);
  });

  it('plays the direction sample for the right melody on a flute sector', () => {
    const north = play([2, 7, 11, 9, 11, 7]);
    expect(fletnaCanAddTimer(north)).toBe(true);
    expect(checkFletna(north, 40, 0, S_FLT_SMER)).toBe(0);
    expect(north.pos).toBe(0);
    const east = play([1, 3, 4, 3, 6, 4]);
    expect(checkFletna(east, 40, 1, S_FLT_SMER + 1)).toBe(1);
  });

  it('plays a deterministic wrong sample otherwise', () => {
    const wrongSector = play([2, 7, 11, 9, 11, 7]);
    expect(checkFletna(wrongSector, 40, 0, 0)).toBe(playRandomSound(40, 0, 6));
    const v = playRandomSound(40, 2, 3);
    expect(v).not.toBe(2);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(8);
    expect(checkFletna(createFlute(), 40, 0, 0)).toBeNull();
  });

  it('keeps the last twelve notes like the 13-byte buffer', () => {
    const f = play(Array.from({ length: 14 }, (_, i) => i % 12));
    expect(f.pos).toBe(12);
    expect(fletnaCanAddTimer(play([1, 2, 3, 4, 5]))).toBe(false);
  });

  it('compares melodies ignoring separators and case', () => {
    expect(compareMelody('C D# e', 'CD#E')).toBe(0);
    expect(compareMelody('C D', 'CE')).toBe(-1);
    expect(compareMelody('CDE', 'CD')).toBe(1);
  });

  it('fires the matching global flute event or the catch-all one', () => {
    const f = createFlute();
    [0, 2, 4].forEach((n) => fletnaGlobAddNote(f, n));
    const events = [];
    events[43] = { sector: 5, side: 0, param: 7 };
    events[44] = { sector: 3, side: 1, param: 0 };
    expect(checkGlobalFletna(f, events, (i) => (i === 7 ? 'C D E' : ''))).toBe(43);
    expect(f.glob).toBe('');
    fletnaGlobAddNote(f, 1);
    expect(checkGlobalFletna(f, events, () => 'C D E')).toBe(44);
    expect(checkGlobalFletna(f, [], () => '')).toBeNull();
  });
});
