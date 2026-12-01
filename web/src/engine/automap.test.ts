import { hledejPoznamku, saveTextToMap, type MapNote } from './automap';
import { monoFont } from '../gui/test-font';
import { describe, expect, it } from 'vitest';
import { SD_PLAY_IMPS, SD_TRANSPARENT, type DungeonMap, type MapSector, type MapSide } from '../formats/map-file';
import { AUTOMAP_FORE, AUTOMAP_FORE_LVP, AUTOMAP_LAVA, AUTOMAP_LINE1, AUTOMAP_LINE2, AUTOMAP_VODA, automapLayerExists, drawAutomap, initialAutomapView, sectorFillColor, sideLineColor } from './automap';
import { automappedOf, createMinimap } from './view3d';

const SD_AUTOMAP = 0x1;
const OPEN = SD_TRANSPARENT | SD_AUTOMAP;

function side(flags: number): MapSide {
  return { prim: 0, sec: 0, oblouk: 0, sectorTag: 0, sideTag: 0, flags, primAnim: 0, secAnim: 0, action: 0 };
}

function sector(stepNext: [number, number, number, number], x: number, y: number, extra: Partial<MapSector> = {}): MapSector {
  return { floor: 0, ceil: 0, sectorType: 1, stepNext, shaded: false, x, y, layer: 0, ...extra };
}

function line(): DungeonMap {
  const sides: MapSide[] = [side(0), side(0), side(0), side(0)];
  sides.push(side(OPEN), side(0), side(0), side(0));
  sides.push(side(OPEN | SD_PLAY_IMPS), side(0), side(OPEN), side(0));
  sides.push(side(0), side(0), side(OPEN), side(0));
  return {
    mapName: 'Test',
    startSector: 1,
    startDirection: 0,
    sectors: [sector([0, 0, 0, 0], 0, 0), sector([2, 0, 0, 0], 5, 9), sector([3, 0, 1, 0], 5, 8), sector([0, 0, 2, 0], 5, 7, { layer: 1 })],
    sides,
    mainTextures: [],
    leftTextures: [],
    rightTextures: [],
    ceilTextures: [],
    floorTextures: [],
    archLeftTextures: [],
    archRightTextures: [],
    fadeColor: { r: 0, g: 0, b: 0 },
    placedItems: new Map(),
    mapTransitions: new Map(),
    textTriggers: new Map(),
    touchTextTriggers: new Map(),
  };
}

describe('automap marking', () => {
  it('marks sectors seen through sides that carry SD_AUTOMAP', () => {
    const map = line();
    createMinimap(map, 1, 0, automappedOf(map));
    expect([...automappedOf(map)]).toEqual([0, 1, 1, 1]);
  });

  it('stops marking past a side without SD_AUTOMAP', () => {
    const map = line();
    map.sides[1 * 4]!.flags = SD_TRANSPARENT;
    createMinimap(map, 1, 0, automappedOf(map));
    expect([...automappedOf(map)]).toEqual([0, 1, 0, 0]);
  });

  it('starts from the map file MC_AUTOMAP bits', () => {
    const map = line();
    map.sectors = map.sectors.map((s, i) => (i === 3 ? { ...s, mapFlags: 1 } : s));
    expect([...automappedOf(map)]).toEqual([0, 0, 0, 1]);
  });
});

describe('automap sector look', () => {
  it('colours water, lava and exits like draw_amap_sector', () => {
    expect(sectorFillColor(9)).toBe(AUTOMAP_VODA);
    expect(sectorFillColor(3)).toBe(AUTOMAP_VODA);
    expect(sectorFillColor(4)).toBe(AUTOMAP_LAVA);
    expect(sectorFillColor(19)).toBe(AUTOMAP_FORE_LVP);
    expect(sectorFillColor(1)).toBe(AUTOMAP_FORE);
  });

  it('draws walls, blocked openings and nothing for open passages', () => {
    const map = line();
    expect(sideLineColor(map, 1, 1, AUTOMAP_LINE1, AUTOMAP_LINE2)).toBe(AUTOMAP_LINE1);
    expect(sideLineColor(map, 2, 0, AUTOMAP_LINE1, AUTOMAP_LINE2)).toBe(AUTOMAP_LINE2);
    expect(sideLineColor(map, 1, 0, AUTOMAP_LINE1, AUTOMAP_LINE2)).toBeNull();
  });

  it('hides true seeing walls until the spell runs, and the side behind them', () => {
    const hidden = { ...line(), sides: line().sides.map((q, i) => (i === 8 ? side(OPEN | SD_PLAY_IMPS | 0x40000000) : q)) };
    expect(sideLineColor(hidden, 2, 0, AUTOMAP_LINE1, AUTOMAP_LINE2)).toBeNull();
    expect(sideLineColor(hidden, 2, 0, AUTOMAP_LINE1, AUTOMAP_LINE2, 0, true)).toBe(AUTOMAP_LINE2);
    const behind = { ...line(), sides: line().sides.map((q, i) => (i === 14 ? side(OPEN | 0x40000000) : q)) };
    expect(sideLineColor(behind, 2, 0, AUTOMAP_LINE1, AUTOMAP_LINE2)).toBeNull();
    expect(sideLineColor(behind, 2, 0, AUTOMAP_LINE1, AUTOMAP_LINE2, 0, true)).toBe(AUTOMAP_LINE2);
  });

  it('paints visited cells on the current layer only', () => {
    const map = line();
    automappedOf(map).set([0, 1, 1, 1]);
    const image = { width: 640, height: 480, data: new Uint8ClampedArray(640 * 480 * 4), colorSpace: 'srgb' } as ImageData;
    drawAutomap(image, { map, sector: 1, direction: 0, view: { depth: 0, xr: 0, yr: 0 } });
    const alpha = (x: number, y: number) => image.data[(y * 640 + x) * 4 + 3];
    expect(alpha(324, 201)).toBe(255);
    expect(alpha(324, 193)).toBe(255);
    expect(alpha(324, 185)).toBe(0);
  });
});

describe('automap view', () => {
  it('centres on the visited area within the screen limits', () => {
    const map = line();
    automappedOf(map).set([0, 1, 1, 0]);
    expect(initialAutomapView(map, 1)).toEqual({ depth: 0, xr: -0, yr: 1 });
  });

  it('switches only to layers with visited sectors', () => {
    const map = line();
    automappedOf(map).set([0, 1, 1, 0]);
    expect(automapLayerExists(map, 1)).toBe(false);
    automappedOf(map)[3] = 1;
    expect(automapLayerExists(map, 1)).toBe(true);
  });
});

describe('map notes', () => {
  const font = monoFont(5, 8);
  const origin = { mapXr: 100, mapYr: 50 };

  it('stores notes in map coordinates and finds them again', () => {
    const notes: MapNote[] = [];
    saveTextToMap(notes, 330, 200, 0, 'Hi', origin);
    saveTextToMap(notes, 10, 10, 0, '   ', origin);
    expect(notes).toEqual([{ x: 110, y: 53, depth: 0, text: 'Hi' }]);
    expect(hledejPoznamku(notes, font, 335, 205, 0, origin)).toBe(0);
    expect(hledejPoznamku(notes, font, 335, 205, 1, origin)).toBe(-1);
    expect(hledejPoznamku(notes, font, 400, 205, 0, origin)).toBe(-1);
    expect(hledejPoznamku(notes, font, 335, 15, 0, { mapXr: 100, mapYr: 236 })).toBe(-2);
  });
});
