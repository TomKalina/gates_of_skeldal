import { describe, expect, it } from 'vitest';
import { findLeavePlace, findSymbol, runGlobMap } from './globmap';
import type { DungeonMap, MapSector, MapSide } from '../formats/map-file';

function bytes(s: string): Uint8Array {
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

const SCRIPT = [
  '`comment line',
  ':DRAW=ROVMAP00.PCX,0,0;',
  ' USEMAP=ROVMAPGL.PCX',
  '',
  ':INDX=1; TEXT=Les p\xa9ed horami; MAP=LESPRED.MAP;',
  ' DRAW=ROVMAP01.PCX,182,130',
  'SKRETI:  INDX=2;MAP=SKRETI.MAP;DRAW=ROVMAP02.PCX,87,90;TEXT=Sk\xa9et\xa1',
  'FLG 5 && !PLANE: INDX=3;MAP=PLANE.MAP',
  'CURMAP LESPRED.MAP:{',
  ' INDX=4;MAP=X.MAP',
  '}',
  'IFDEF 2:UNDEF=1',
  '',
].join('\r\n');

describe('runGlobMap', () => {
  const ctx = (visited: string[], flags: number[] = [], level = 'LESPRED.MAP') => ({ levelFname: level, enterSector: 0, testFlag: (f: number) => flags.includes(f), mapVisited: (n: string) => visited.includes(n) });

  it('draws the base map and the unconditional entries', () => {
    const r = runGlobMap(bytes(SCRIPT), ctx([]));
    expect(r.usemap).toBe('ROVMAPGL.PCX');
    expect(r.draws).toEqual([
      { file: 'ROVMAP00.PCX', x: 0, y: 0 },
      { file: 'ROVMAP01.PCX', x: 182, y: 130 },
    ]);
    expect(r.index[1]).toEqual({ mapname: 'LESPRED.MAP', text: 'Les před horami', defined: true });
    expect(r.index[2]!.defined).toBe(false);
  });

  it('evaluates visited maps, flags, negation and IFDEF', () => {
    const r = runGlobMap(bytes(SCRIPT), ctx(['SKRETI.MAP'], [5]));
    expect(r.index[2]).toMatchObject({ mapname: 'SKRETI.MAP', text: 'Skřetí', defined: true });
    expect(r.index[3]!.defined).toBe(true);
    expect(r.index[1]!.defined).toBe(false);
    expect(r.draws.map((d) => d.file)).toContain('ROVMAP02.PCX');
  });

  it('skips a block whose criteria fail', () => {
    const r = runGlobMap(bytes(SCRIPT), ctx([], [], 'SKRETI.MAP'));
    expect(r.index[4]!.defined).toBe(false);
  });

  it('matches symbols by prefix like find_symbol', () => {
    const map = ['A !', 'B &&', 'D BREAK', 'I INDX', 'Q SEKTOR', 'Q SECTOR', 'L TEXT'];
    expect(findSymbol(map, 2, 'INDX')).toBe(3);
    expect(findSymbol(map, 2, 'SEKTOR')).toBe(4);
    expect(findSymbol(map, 2, 'SECTOR')).toBe(-1);
    expect(findSymbol(map, 2, 'SKRETI')).toBe(-1);
  });
});

describe('findLeavePlace', () => {
  function side(flags = 0): MapSide {
    return { prim: 0, sec: 0, oblouk: 0, sectorTag: 0, sideTag: 0, flags, primAnim: 0, secAnim: 0, action: 0, lclip: 0 };
  }
  function sector(type: number, next: [number, number, number, number]): MapSector {
    return { floor: 0, ceil: 0, sectorType: type, stepNext: next, shaded: false, x: 0, y: 0, layer: 0 };
  }
  const map = {
    sectors: [sector(0, [0, 0, 0, 0]), sector(1, [2, 0, 0, 0]), sector(1, [3, 0, 1, 0]), sector(19, [0, 0, 2, 0])],
    sides: Array.from({ length: 16 }, () => side()),
  } as unknown as DungeonMap;

  it('walks visited sectors to the nearest leave sector', () => {
    expect(findLeavePlace(map, 1, [0, 1, 1, 1], () => false)).toBe(3);
    expect(findLeavePlace(map, 3, [0, 1, 1, 1], () => false)).toBe(3);
    expect(findLeavePlace(map, 1, [0, 1, 0, 1], () => false)).toBe(0);
    expect(findLeavePlace(map, 1, [0, 1, 1, 1], (s) => s === 2)).toBe(0);
  });
});
