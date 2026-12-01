import { describe, expect, it } from 'vitest';
import type { DungeonMap, MapSector, MapSide } from '../formats/map-file';
import { createMapScript, delayAction, type MapScriptHost } from './map-script';
import { applyMobState, applyScriptState, capturePristine, createMapStore, deserializeStore, loadMapState, refreshMobMap, saveMapState, serializeStore } from './map-state';
import { MOB_LIVE, type MobWorld } from './mob-world';
import type { Mob } from './mobs';

function map(): DungeonMap {
  const sectors: MapSector[] = [0, 1, 2].map(() => ({ floor: 1, ceil: 1, sectorType: 1, stepNext: [0, 0, 0, 0], shaded: false }));
  const sides: MapSide[] = Array.from({ length: 12 }, () => ({ prim: 0, sec: 0, oblouk: 0, sectorTag: 0, sideTag: 0, flags: 0, primAnim: 0, secAnim: 0, action: 0 }));
  return {
    mapName: 'T',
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
    placedItems: new Map([[5, [3]]]),
    mapTransitions: new Map(),
    textTriggers: new Map(),
    touchTextTriggers: new Map(),
  };
}

const host = {} as MapScriptHost;

describe('map state', () => {
  it('saves only changed sides and sectors and restores them onto a fresh map', () => {
    const store = createMapStore();
    const m = map();
    const pristine = capturePristine(m);
    const s = createMapScript(m, { records: new Map(), count: 2 }, host);
    m.sides[6]!.flags = 0x800;
    m.sectors[2]!.sectorType = 12;
    m.placedItems.delete(5);
    m.automapped = new Uint8Array([0, 1, 0]);
    s.states[1] = 1;
    s.globals.codelocks[3] = 0x31;
    delayAction(s, 4, 2, 1, 0, 0, 3);
    saveMapState(store, 'T.MAP', s, pristine, null);
    const saved = store.maps.get('T.MAP')!;
    expect(saved.sides.map(([i]) => i)).toEqual([6]);
    expect(saved.sectors.map(([i]) => i)).toEqual([2]);

    const reloaded = deserializeStore(JSON.parse(JSON.stringify(serializeStore(store))) as ReturnType<typeof serializeStore>);
    const fresh = map();
    const state = loadMapState(reloaded, 'T.MAP', fresh)!;
    expect(fresh.sides[6]!.flags).toBe(0x800);
    expect(fresh.sectors[2]!.sectorType).toBe(12);
    expect(fresh.placedItems.size).toBe(0);
    expect([...fresh.automapped!]).toEqual([0, 1, 0]);
    const s2 = createMapScript(fresh, { records: new Map(), count: 2 }, host);
    applyScriptState(state, s2);
    expect([...s2.states]).toEqual([0, 1]);
    expect(s2.globals.codelocks[3]).toBe(0x31);
    expect(s2.dActions).toMatchObject({ action: 4, sector: 2, side: 1, delay: 3, next: null });
  });

  it('keeps the rest of each enemy path and drops unsaved summons', () => {
    const store = createMapStore();
    const m = map();
    const pristine = capturePristine(m);
    const s = createMapScript(m, { records: new Map(), count: 2 }, host);
    const mobs = [
      { vlajky: MOB_LIVE, vlajky2: 0, sector: 1, next: 0 },
      { vlajky: MOB_LIVE, vlajky2: 1, sector: 2, next: 0 },
    ] as unknown as Mob[];
    const mw = { mobs, mobMap: new Uint8Array(3), paths: [[5, 6, 7], null], pathPtr: [1, 0] } as unknown as MobWorld;
    saveMapState(store, 'T.MAP', s, pristine, mw);
    const saved = store.maps.get('T.MAP')!;
    expect(saved.mobs!.map(([i]) => i)).toEqual([0]);
    expect(saved.paths).toEqual([[0, [6, 7]]]);
    const target = { mobs: mobs.map((x) => ({ ...x })), mobMap: new Uint8Array(3), paths: [null, null], pathPtr: [0, 0] } as unknown as MobWorld;
    applyMobState(saved, target);
    expect(target.paths[0]).toEqual([6, 7]);
    expect(target.mobs[1]!.vlajky & MOB_LIVE).toBe(0);
  });

  it('refreshMobMap links live mobs per sector', () => {
    const mobs = [
      { vlajky: MOB_LIVE, sector: 2, next: 0 },
      { vlajky: MOB_LIVE, sector: 2, next: 0 },
      { vlajky: 0, sector: 1, next: 0 },
    ] as unknown as Mob[];
    const mw = { mobs, mobMap: new Uint8Array(3) } as unknown as MobWorld;
    refreshMobMap(mw);
    expect([...mw.mobMap]).toEqual([0, 0, 2]);
    expect(mobs[1]!.next).toBe(1);
  });

  it('saves disclosed sectors with the automap bits, flies and niche items', () => {
    const store = createMapStore();
    const m = map();
    m.niches = [{ sector: 1, dir: 2, xpos: 0, ypos: 0, xs: 10, ys: 10, items: [68] }];
    const pristine = capturePristine(m);
    const s = createMapScript(m, { records: new Map(), count: 2 }, host);
    m.automapped = new Uint8Array([0, 1, 0]);
    (m.sectors[2] as { mapFlags?: number }).mapFlags = 0x40;
    m.niches[0]!.items = [68, 12];
    const fly = { sector: 1, smer: 0, xpos: 1, ypos: 0, zpos: 0, items: [4], counter: 0, animPos: 0, flags: 0, owner: 1, speed: 3, velocity: 0, hitBonus: 0, damage: 0, lives: 0 };
    const mw = { mobs: [], mobMap: new Uint8Array(3), paths: [], pathPtr: [], flies: [fly] } as unknown as MobWorld;
    saveMapState(store, 'T.MAP', s, pristine, mw);
    const restoredStore = deserializeStore(JSON.parse(JSON.stringify(serializeStore(store))) as ReturnType<typeof serializeStore>);
    const fresh = map();
    fresh.niches = [{ sector: 1, dir: 2, xpos: 0, ypos: 0, xs: 10, ys: 10, items: [68] }];
    const saved = loadMapState(restoredStore, 'T.MAP', fresh)!;
    expect(saved.disclosed).toEqual([1, 2]);
    expect(fresh.sectors[1]!.mapFlags! & 0x40).toBe(0x40);
    expect(fresh.sectors[2]!.mapFlags! & 0x40).toBe(0x40);
    expect(fresh.niches[0]!.items).toEqual([68, 12]);
    const target = { mobs: [], mobMap: new Uint8Array(3), paths: [], pathPtr: [] } as unknown as MobWorld;
    applyMobState(saved, target);
    expect(target.flies).toEqual([fly]);
    expect(target.flies![0]).not.toBe(fly);
  });
});
