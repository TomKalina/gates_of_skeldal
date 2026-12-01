import { describe, expect, it } from 'vitest';
import { SD_PLAY_IMPS, SD_TRANSPARENT, type DungeonMap, type MapSector, type MapSide } from '../formats/map-file';
import { buildFlyMap, calcFly, FLY_BURNT, FLY_DESTROY, throwFly, tracePath, type FlyContext } from './fly';
import type { ItemDef } from './items';
import { loadEnemies, MOB_IN_BATTLE } from './mob-world';
import { createMob } from './mobs';

const THING = 0x8;

function side(flags: number): MapSide {
  return { prim: 0, sec: 0, oblouk: 0, sectorTag: 0, sideTag: 0, flags, primAnim: 0, secAnim: 0, action: 0, lclip: 0 };
}

function corridor(): DungeonMap {
  const sectors: MapSector[] = [{ floor: 0, ceil: 0, sectorType: 0, stepNext: [0, 0, 0, 0], shaded: false }];
  const sides: MapSide[] = [side(0), side(0), side(0), side(0)];
  for (let i = 1; i <= 4; i++) {
    sectors.push({ floor: 0, ceil: 0, sectorType: 1, stepNext: [i < 4 ? i + 1 : 0, 0, i > 1 ? i - 1 : 0, 0], shaded: false });
    sides.push(side(i < 4 ? SD_TRANSPARENT : SD_PLAY_IMPS | THING), side(SD_PLAY_IMPS | THING), side(i > 1 ? SD_TRANSPARENT : SD_PLAY_IMPS | THING), side(SD_PLAY_IMPS | THING));
  }
  return { mapName: 'T', startSector: 1, startDirection: 0, sectors, sides, mainTextures: [], leftTextures: [], rightTextures: [], ceilTextures: [], floorTextures: [], archLeftTextures: [], archRightTextures: [], fadeColor: { r: 0, g: 0, b: 0 }, placedItems: new Map(), mapTransitions: new Map(), textTriggers: new Map(), touchTextTriggers: new Map() };
}

const dagger = { hmotnost: 20, druh: 2, umisteni: 8, flags: 0, zmeny: Object.assign(new Array<number>(24).fill(0), { 9: 10, 10: 10 }), vLetu: new Array<number>(16).fill(0) } as unknown as ItemDef;
const stone = { ...dagger, druh: 0 };

function context(withMob: boolean): FlyContext {
  const map = corridor();
  const mob = createMob({ name: 'M', sector: 0, cisloVzoru: 0, locx: 128, locy: 128, headx: 128, heady: 128, lives: 30, vlastnosti: Object.assign(new Array<number>(24).fill(0), { 4: 30 }) });
  const world = loadEnemies(map, withMob ? [{ sector: 3, templateNumber: 0, dir: 2 }] : [], [mob], { sector: 1, direction: 0, members: 0 }, () => 0);
  return { world, items: [dagger, stone], fighters: () => [] };
}

describe('throw_fly', () => {
  it('launches from the party with speed from the item weight', () => {
    const ctx = context(false);
    const fly = throwFly(ctx, [1], 400, 100, false, 1);
    expect(fly).toMatchObject({ sector: 1, smer: 0, ypos: 32, zpos: 93, speed: 51, xpos: 52, velocity: -3 });
  });

  it('marks items with ITF_DESTROY (0x1) to destroy themselves', () => {
    const ctx = context(false);
    ctx.items = [{ ...dagger, flags: 0x1 }, { ...dagger, flags: 0x10 }];
    expect(throwFly(ctx, [1], 400, 100, false, 1).flags & FLY_DESTROY).toBe(FLY_DESTROY);
    expect(throwFly(ctx, [2], 400, 100, false, 1).flags & FLY_DESTROY).toBe(0);
  });
});

describe('calc_fly', () => {
  it('drops a thrown item on the floor when it lands', () => {
    const ctx = context(false);
    throwFly(ctx, [2], 300, 100, false, 1);
    for (let i = 0; i < 40; i++) calcFly(ctx);
    const fly = ctx.world.flies![0]!;
    expect(fly.flags & FLY_BURNT).toBe(FLY_BURNT);
    expect([...ctx.world.map.placedItems.values()].flat()).toContain(2);
  });

  it('hits a monster in its path and keeps the weapon in its inventory', () => {
    const ctx = context(true);
    const fly = throwFly(ctx, [1], 320, 100, true, 1);
    fly.hitBonus = 20;
    for (let i = 0; i < 40; i++) {
      calcFly(ctx);
      buildFlyMap(ctx);
    }
    const mob = ctx.world.mobs[0]!;
    expect(mob.lives).toBeLessThan(30);
    expect(mob.vlajky & MOB_IN_BATTLE).toBe(MOB_IN_BATTLE);
    expect(mob.inv).toContain(1);
  });
});

describe('trace_path', () => {
  it('finds the monster lane or reports no target', () => {
    expect(tracePath(context(true).world, 1, 0)).toBe(0);
    expect(tracePath(context(false).world, 1, 0)).toBe(-255);
  });
});
