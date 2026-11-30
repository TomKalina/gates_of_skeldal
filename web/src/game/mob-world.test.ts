import { describe, expect, it } from 'vitest';
import { SD_PLAY_IMPS, SD_PRIM_VIS, SD_TRANSPARENT, type DungeonMap, type MapSector, type MapSide } from '../formats/map-file';
import { Frame, renderScene, VIEW_WIDTH, type MobSprites, type View3dTextures } from '../engine/view3d';
import { calcMobs, enemyFace, loadEnemies, mobAlter, sleepEnemy, MOB_IN_BATTLE, MOB_LIVE, MOB_MOBILE, MOB_PASSABLE, MOB_WALK, MOB_WATCH, type MobWorld } from './mob-world';
import { createMob, legacyMobToMemory, parseMob, type Mob } from './mobs';

const SD_MONST_IMPS = 0x4;
const OPEN = SD_TRANSPARENT;
const WALL = SD_PLAY_IMPS | SD_MONST_IMPS | SD_PRIM_VIS;

function side(flags: number, prim = 0): MapSide {
  return { prim, sec: 0, oblouk: 0, sectorTag: 0, sideTag: 0, flags, primAnim: 0, secAnim: 0, action: 0, lclip: 0 };
}

function sector(stepNext: [number, number, number, number], y: number): MapSector {
  return { floor: 0, ceil: 0, sectorType: 1, stepNext, shaded: false, x: 5, y, layer: 0 };
}

function corridor(length: number): DungeonMap {
  const sectors: MapSector[] = [sector([0, 0, 0, 0], 0)];
  const sides: MapSide[] = [side(0), side(0), side(0), side(0)];
  for (let i = 1; i <= length; i++) {
    sectors.push(sector([i < length ? i + 1 : 0, 0, i > 1 ? i - 1 : 0, 0], 20 - i));
    sides.push(side(i < length ? OPEN : WALL, 1), side(WALL, 1), side(i > 1 ? OPEN : WALL, 1), side(WALL, 1));
  }
  return {
    mapName: 'Test',
    startSector: 1,
    startDirection: 0,
    sectors,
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

function template(fields: Partial<Mob> = {}): Mob {
  return createMob({ name: 'Skret', sector: 0, cisloVzoru: 0, locx: 128, locy: 128, headx: 128, heady: 128, speed: 8, animCounts: [6, 0, 6, 0, 4, 3], mobsName: 'SKRET_', ...fields });
}

function worldWith(map: DungeonMap, mobSector: number, fields: Partial<Mob> = {}, partySector = 0): MobWorld {
  return loadEnemies(map, [{ sector: mobSector, templateNumber: 0, dir: 2 }], [template(fields)], { sector: partySector, direction: 0, members: partySector ? 3 : 0 }, () => 0);
}

describe('legacy ENEMY.DAT records', () => {
  it('re-aligns the packed 376-byte record to the in-memory TMOB', () => {
    const record = new Uint8Array(376);
    record[318] = 9;
    record[342] = 0x34;
    record[343] = 0x12;
    record[346] = 0x80;
    record[364] = 2;
    record[373] = 7;
    const mob = parseMob(legacyMobToMemory(record));
    expect(mob.speed).toBe(9);
    expect(mob.experience).toBe(0x1234);
    expect(mob.vlajky).toBe(0x80);
    expect(mob.palette).toBe(2);
    expect(mob.dostal).toBe(7);
  });
});

describe('load_enemies', () => {
  it('places mobs in the sector map with their direction and home', () => {
    const world = worldWith(corridor(3), 2);
    const mob = world.mobs[0]!;
    expect(world.mobMap[2]).toBe(1);
    expect(mob.vlajky & MOB_LIVE).toBe(MOB_LIVE);
    expect([mob.sector, mob.dir, mob.homePos]).toEqual([2, 2, 2]);
    expect(mob.animCounts).toEqual([6, 6, 6, 6, 4, 3]);
  });

  it('keeps mobile mobs out of the sector map', () => {
    const world = worldWith(corridor(3), 2, { vlajky: MOB_MOBILE });
    expect(world.mobMap[2]).toBe(0);
  });
});

describe('get_enemy_face', () => {
  it('picks front, side and mirrored poses relative to the viewer', () => {
    const mob = template({ dir: 2, animCounter: -1 });
    expect(enemyFace(mob, 0)).toEqual({ pos: 0, face: 0, mirror: false });
    expect(enemyFace(mob, 1)).toEqual({ pos: 1, face: 16, mirror: true });
    expect(enemyFace(mob, 3)).toEqual({ pos: 1, face: 16, mirror: false });
    expect(enemyFace(mob, 2)).toEqual({ pos: 2, face: 32, mirror: false });
  });

  it('advances walking frames from the animation counter', () => {
    expect(enemyFace(template({ dir: 0, heady: 0, animCounter: 7 }), 0).face).toBe(32 + 2);
  });
});

describe('mobs_live', () => {
  it('walks a WALK mob along the corridor into the next sector', () => {
    const world = worldWith(corridor(4), 2, { stayStrategy: MOB_WALK });
    world.mobs[0]!.dir = 0;
    for (let i = 0; i < 20 && world.mobs[0]!.sector === 2; i++) calcMobs(world);
    expect(world.mobs[0]!.sector).toBe(3);
    expect(world.mobMap[2]).toBe(0);
    expect(world.mobMap[3]).toBe(1);
  });

  it('turns to a party it can see and stops next to it', () => {
    const world = worldWith(corridor(4), 3, { stayStrategy: MOB_WALK | MOB_WATCH, dohled: 5, dosah: 1 }, 1);
    for (let i = 0; i < 40; i++) calcMobs(world);
    const mob = world.mobs[0]!;
    expect(mob.sector).toBe(2);
    expect(mob.dir).toBe(2);
    expect(mob.vlajky & MOB_IN_BATTLE).toBe(MOB_IN_BATTLE);
  });

  it('blocks the party from stepping into a sector with a solid mob', () => {
    expect(mobAlter(worldWith(corridor(3), 2), 2)).toBe(false);
    expect(mobAlter(worldWith(corridor(3), 2, { vlajky: MOB_PASSABLE }), 2)).toBe(true);
  });
});

describe('draw_mob', () => {
  function sprites(color: number): MobSprites {
    const palette = new Uint16Array(10 * 256).fill(color);
    const frame = { width: 40, height: 80, pixels: new Uint8Array(40 * 80).fill(2) };
    return { frames: Array.from({ length: 96 }, () => frame), palettes: [palette] };
  }

  const textures: View3dTextures = { main: new Map(), left: new Map(), right: new Map(), archLeft: new Map(), archRight: new Map(), item: new Map(), floor: new Map(), ceil: new Map() };

  it('draws a mob standing one cell ahead in the middle of the view', () => {
    const world = worldWith(corridor(3), 2);
    const frame = new Frame();
    renderScene(frame, { map: world.map, textures, sector: 1, direction: 0, mobs: { mobs: world.mobs, mobMap: world.mobMap, sprites: () => sprites(0x7c00) } });
    const row = Array.from({ length: VIEW_WIDTH }, (_, x) => frame.pixels[290 * VIEW_WIDTH + x]);
    expect(row[320]).toBe(0x7c00);
    expect(row[100]).not.toBe(0x7c00);
  });
});

describe('sleepEnemy', () => {
  it('regenerates live monsters up to their maximum on the hour', () => {
    const vls = new Array<number>(24).fill(0);
    vls[16] = 3;
    vls[4] = 7;
    const world = worldWith(corridor(4), 2, { vlastnosti: vls, lives: 5 });
    const m = world.mobs.find((x) => x.vlajky & MOB_LIVE)!;
    sleepEnemy(world, false);
    expect(m.lives).toBe(5);
    sleepEnemy(world, true);
    expect(m.lives).toBe(7);
  });

  it('snaps a walking monster to its heading', () => {
    const world = worldWith(corridor(4), 2, { stayStrategy: MOB_WALK, headx: 150, heady: 100 });
    const m = world.mobs.find((x) => x.vlajky & MOB_LIVE)!;
    m.headx = 150;
    m.heady = 100;
    sleepEnemy(world, false);
    expect(m.locx).toBe(150);
    expect(m.locy).toBe(100);
  });
});
