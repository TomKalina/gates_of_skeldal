import { describe, expect, it } from 'vitest';
import { SD_PRIM_VIS, SD_TRANSPARENT, SD_TRUESEE, type DungeonMap, type MapSector, type MapSide } from '../formats/map-file';
import { calcItemShiftup, checkAutofade, createMinimap, floorCeilNumber, Frame, paletteShadow, renderScene, showCel, showCel2, VIEW_WIDTH, type HiColorTexture, type ShadedTexture, type View3dTextures } from './view3d';

const BACKGROUND = 0x1234;

function solidTexture(width: number, height: number, index: number, color: number): ShadedTexture {
  const palettes = new Uint16Array(10 * 256);
  for (let set = 0; set < 10; set++) palettes[set * 256 + index] = color;
  return { width, height, pixels: new Uint8Array(width * height).fill(index), palettes };
}

function frameWith(color = BACKGROUND): Frame {
  const frame = new Frame();
  frame.fill(color);
  return frame;
}

function paintedColumns(frame: Frame, color: number): number[] {
  const columns = new Set<number>();
  frame.pixels.forEach((c, i) => {
    if (c === color) columns.add(i % VIEW_WIDTH);
  });
  return [...columns].sort((a, b) => a - b);
}

function countColor(frame: Frame, color: number): number {
  return frame.pixels.reduce((n, c) => n + (c === color ? 1 : 0), 0);
}

describe('show_cel2 colorkey', () => {
  it('draws opaque indices through the depth palette', () => {
    const frame = frameWith();
    showCel2(frame, 0, 0, solidTexture(500, 320, 2, 0x7c00), 0, 0, 1, false);
    expect(countColor(frame, 0x7c00)).toBeGreaterThan(0);
  });

  it('never draws index 0', () => {
    const frame = frameWith();
    showCel2(frame, 0, 0, solidTexture(500, 320, 0, 0x7c00), 0, 0, 1, false);
    expect(countColor(frame, 0x7c00)).toBe(0);
  });

  it('stops the row at index 1', () => {
    const texture = solidTexture(500, 320, 2, 0x7c00);
    for (let y = 0; y < texture.height; y++) texture.pixels[y * texture.width] = 1;
    const frame = frameWith();
    showCel2(frame, 0, 0, texture, 0, 0, 1, false);
    expect(countColor(frame, 0x7c00)).toBe(0);
  });

  it('picks the shaded palette set by depth and sector shading', () => {
    const texture = solidTexture(500, 320, 2, 0);
    texture.palettes[2 * 256 + 2] = 0x0011;
    texture.palettes[(2 + 5) * 256 + 2] = 0x0022;
    const lit = frameWith();
    showCel2(lit, 0, 2, texture, 0, 0, 1, false);
    const dark = frameWith();
    showCel2(dark, 0, 2, texture, 0, 0, 1, true);
    expect(countColor(lit, 0x0011)).toBeGreaterThan(0);
    expect(countColor(dark, 0x0022)).toBeGreaterThan(0);
  });
});

describe('show_cel side walls', () => {
  it('places the near left wall between the screen edge and the far corner', () => {
    const frame = frameWith();
    showCel(frame, 0, 0, solidTexture(74, 320, 2, 0x03e0), 0, 0, 2, false);
    const columns = paintedColumns(frame, 0x03e0);
    expect(columns[0]).toBe(0);
    expect(columns.at(-1)).toBeLessThan(72);
  });

  it('mirrors the right wall onto the other edge', () => {
    const frame = frameWith();
    showCel(frame, 0, 0, solidTexture(74, 320, 2, 0x03e0), 0, 0, 3, false);
    const columns = paintedColumns(frame, 0x03e0);
    expect(columns.at(-1)).toBe(639);
    expect(columns[0]).toBeGreaterThan(639 - 72);
  });

  it('skips side walls the original tables mark unused', () => {
    const frame = frameWith();
    showCel(frame, 3, 0, solidTexture(74, 320, 2, 0x03e0), 0, 0, 3, false);
    expect(countColor(frame, 0x03e0)).toBe(0);
  });
});

function side(flags: number, prim = 0): MapSide {
  return { prim, sec: 0, oblouk: 0, sectorTag: 0, sideTag: 0, flags, primAnim: 0, secAnim: 0, action: 0 };
}

function sector(stepNext: [number, number, number, number], extra: Partial<MapSector> = {}): MapSector {
  return { floor: 0, ceil: 0, sectorType: 1, stepNext, shaded: false, ...extra };
}

function corridor(nearWall: MapSide): DungeonMap {
  const solid = side(SD_PRIM_VIS, 1);
  return {
    mapName: 'Test',
    startSector: 1,
    startDirection: 0,
    sectors: [sector([0, 0, 0, 0]), sector([2, 0, 0, 0]), sector([0, 0, 1, 0])],
    sides: [side(0), side(0), side(0), side(0), nearWall, side(0), side(0), side(0), solid, side(0), side(SD_TRANSPARENT), side(0)],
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

function textures(main: Map<number, ShadedTexture>): View3dTextures {
  return { main, left: new Map(), right: new Map(), archLeft: new Map(), archRight: new Map(), item: new Map(), floor: new Map(), ceil: new Map() };
}

describe('render_scene', () => {
  const far = solidTexture(500, 320, 2, 0x001f);
  const near = solidTexture(500, 320, 2, 0x7c00);
  const center = 200 * VIEW_WIDTH + 320;

  it('draws the far wall seen through an open side', () => {
    const frame = new Frame();
    renderScene(frame, { map: corridor(side(SD_TRANSPARENT)), textures: textures(new Map([[1, far]])), sector: 1, direction: 0 });
    expect(frame.pixels[center]).toBe(0x001f);
  });

  it('paints nearer cells over farther ones', () => {
    const frame = new Frame();
    renderScene(frame, { map: corridor(side(SD_TRANSPARENT | SD_PRIM_VIS, 2)), textures: textures(new Map([[1, far], [2, near]])), sector: 1, direction: 0 });
    expect(frame.pixels[center]).toBe(0x7c00);
  });

  it('fills the background with the map fade color', () => {
    const frame = new Frame();
    const map = { ...corridor(side(0)), fadeColor: { r: 255, g: 0, b: 0 } };
    renderScene(frame, { map, textures: textures(new Map()), sector: 1, direction: 0 });
    expect(frame.pixels[0]).toBe(0x7c00);
  });

  it('draws SD_TRUESEE walls only under true seeing, blended with what is behind', () => {
    const hidden = corridor(side(SD_TRANSPARENT | SD_TRUESEE, 2));
    const plain = new Frame();
    renderScene(plain, { map: hidden, textures: textures(new Map([[1, far], [2, near]])), sector: 1, direction: 0 });
    expect(plain.pixels[center]).toBe(0x001f);
    const seeing = new Frame();
    renderScene(seeing, { map: hidden, textures: textures(new Map([[1, far], [2, near]])), sector: 1, direction: 0, trueSeeing: true });
    expect(seeing.pixels[center]).toBe(((0x001f & 0x7bde) + (0x7c00 & 0x7bde)) >> 1);
  });

  it('blends every wall with ghost walls', () => {
    const frame = new Frame();
    renderScene(frame, { map: corridor(side(SD_TRANSPARENT | SD_PRIM_VIS, 2)), textures: textures(new Map([[1, far], [2, near]])), sector: 1, direction: 0, ghostWalls: true });
    expect(frame.pixels[center]).not.toBe(0x7c00);
  });

  it('builds the minimap through transparent sides only', () => {
    const minimap = createMinimap(corridor(side(SD_TRANSPARENT)), 1, 0);
    expect(minimap.map((row) => row[4])).toEqual([1, 2, 0, 0, 0, 0]);
    expect(createMinimap(corridor(side(0)), 1, 0).map((row) => row[4])).toEqual([1, 0, 0, 0, 0, 0]);
  });
});

describe('fc_num', () => {
  const map = (flags: number): DungeonMap => ({ ...corridor(side(0)), sectors: [sector([0, 0, 0, 0]), sector([0, 0, 0, 0], { floor: 4, ceil: 6, flags, x: 3, y: 4 })] });

  it('alternates checkerboard floors by viewer position and facing', () => {
    expect(floorCeilNumber(map(1), 1, 0, 1, true, 0)).toBe(5);
    expect(floorCeilNumber(map(1), 1, 1, 1, true, 0)).toBe(4);
  });

  it('selects per-direction ceilings from the high nibble', () => {
    expect(floorCeilNumber(map(4 << 4), 1, 3, 1, false, 0)).toBe(9);
  });

  it('cycles animated variants with the counter', () => {
    expect(floorCeilNumber(map(0x8 | 2), 1, 0, 1, true, 4)).toBe(5);
  });
});

describe('palette_shadow', () => {
  it('fades toward the map color by depth and to black for shaded sectors', () => {
    const palette = new Uint8Array(768);
    palette.set([248, 248, 248], 3);
    const shades = paletteShadow(palette, { r: 0, g: 0, b: 0 });
    expect(shades[256 * 0 + 1]).toBe(0x7fff);
    expect(shades[256 * 4 + 1]! & 31).toBe(Math.trunc((248 * 2) / 14) >> 3);
    expect(shades[256 * 9 + 1]! & 31).toBe(Math.trunc(248 / 5) >> 3);
  });
});

describe('calcItemShiftup', () => {
  it('counts the fully transparent rows at the bottom like calc_item_shiftup', () => {
    const t = solidTexture(3, 5, 1, 0x7fff);
    t.pixels.fill(0, 9);
    expect(calcItemShiftup(t)).toBe(2);
    t.pixels[14] = 1;
    expect(calcItemShiftup(t)).toBe(0);
    expect(calcItemShiftup({ ...t, pixels: new Uint8Array(15) })).toBe(5);
  });
});

describe('check_autofade', () => {
  function plane(): HiColorTexture {
    return { width: 2, height: 3, pixels: new Uint16Array(6).fill((31 << 10) | (31 << 5) | 31) };
  }

  it('fades the floor rows toward the back color cubically, the far row fully', () => {
    const t = checkAutofade(plane(), false, false, 1, 0)!;
    expect(t.pixels[0]).toBe(0);
    expect(t.pixels[2]).toBe((27 << 10) | (27 << 5) | 27);
    expect(t.pixels[4]).toBe(0x7fff);
  });

  it('fades a texture only once and leaves maps without map_autofadefc alone', () => {
    const t = plane();
    checkAutofade(t, true, true, 1, 0x7fff);
    const once = Uint16Array.from(t.pixels);
    checkAutofade(t, true, false, 1, 0);
    expect(t.pixels).toEqual(once);
    expect(checkAutofade(plane(), false, false, 0, 0)!.pixels[0]).toBe(0x7fff);
  });
});
