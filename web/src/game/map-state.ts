import { flagMapOf, type DungeonMap, type MapSector, type MapSide } from '../formats/map-file';
import { automappedOf } from '../engine/view3d';
import type { DelayedAction, MapScript } from './map-script';
import { MOB_START, type Mob } from './mobs';
import { MOB_IN_BATTLE, MOB_LIVE, MOB_MOBILE, type MobWorld } from './mob-world';
import type { Fly } from './fly';

const MC_DISCLOSED = 0x40;

export interface SavedDelayedAction {
  action: number;
  sector: number;
  side: number;
  flags: number;
  nocopy: number;
  delay: number;
}

export interface SavedMapState {
  mapsize: number;
  automap: number[];
  sides: [number, MapSide][];
  sectors: [number, MapSector][];
  mobs: [number, Mob][] | null;
  paths?: [number, number[]][];
  flagMap: number[];
  dActions: SavedDelayedAction[];
  states: number[];
  codelocks: number[];
  items: [number, number[]][];
  notes?: { x: number; y: number; depth: number; text: string }[];
  disclosed?: number[];
  flies?: Fly[];
  niches?: number[][];
}

export interface MapStore {
  maps: Map<string, SavedMapState>;
  leaving: Map<string, number>;
}

export interface Pristine {
  sides: MapSide[];
  sectors: MapSector[];
}

export function createMapStore(): MapStore {
  return { maps: new Map(), leaving: new Map() };
}

export function capturePristine(map: DungeonMap): Pristine {
  return { sides: structuredClone([...map.sides]), sectors: structuredClone([...map.sectors]) };
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function saveDActions(head: DelayedAction | null): SavedDelayedAction[] {
  const out: SavedDelayedAction[] = [];
  for (let d = head; d; d = d.next) out.push({ action: d.action, sector: d.sector, side: d.side, flags: d.flags, nocopy: d.nocopy, delay: d.delay });
  return out;
}

function loadDActions(list: readonly SavedDelayedAction[]): DelayedAction | null {
  let head: DelayedAction | null = null;
  for (let i = list.length - 1; i >= 0; i--) head = { ...list[i]!, next: head };
  return head;
}

export function saveMapState(store: MapStore, fileName: string, script: MapScript, pristine: Pristine, mobs: MobWorld | null): void {
  const map = script.map;
  const automapped = automappedOf(map);
  const automap: number[] = [];
  automapped.forEach((v, i) => {
    if (v) automap.push(i);
  });
  const disclosed: number[] = [];
  map.sectors.forEach((sector, i) => {
    if (automapped[i] || (sector.mapFlags ?? 0) & MC_DISCLOSED) disclosed.push(i);
  });
  const sides: [number, MapSide][] = [];
  map.sides.forEach((side, i) => {
    if (!sameJson(side, pristine.sides[i])) sides.push([i, structuredClone(side)]);
  });
  const sectors: [number, MapSector][] = [];
  map.sectors.forEach((sector, i) => {
    if (!sameJson(sector, pristine.sectors[i])) sectors.push([i, structuredClone(sector)]);
  });
  store.maps.set(fileName, {
    mapsize: map.sectors.length,
    automap,
    sides,
    sectors,
    mobs: mobs ? mobs.mobs.flatMap((m, i): [number, Mob][] => (m.vlajky & MOB_LIVE && !(m.vlajky2 & 1) ? [[i, structuredClone(m)]] : [])) : null,
    paths: mobs ? mobs.paths.flatMap((p, i): [number, number[]][] => (p ? [[i, p.slice(mobs.pathPtr[i] ?? 0)]] : [])) : [],
    flagMap: [...flagMapOf(map)],
    dActions: saveDActions(script.dActions),
    states: [...script.states],
    codelocks: [...script.globals.codelocks],
    items: [...map.placedItems].map(([k, v]) => [k, [...v]]),
    disclosed,
    flies: (mobs?.flies ?? []).map((f) => structuredClone(f)),
    niches: (map.niches ?? []).map((n) => [...n.items]),
  });
}

export function loadMapState(store: MapStore, fileName: string, map: DungeonMap): SavedMapState | null {
  const saved = store.maps.get(fileName);
  if (!saved || saved.mapsize !== map.sectors.length) return null;
  const automapped = automappedOf(map);
  for (const i of saved.automap) if (i < automapped.length) automapped[i] = 1;
  for (const i of saved.disclosed ?? []) {
    const sector = map.sectors[i];
    if (sector) sector.mapFlags = (sector.mapFlags ?? 0) | MC_DISCLOSED;
  }
  for (const [i, side] of saved.sides) {
    const target = map.sides[i];
    if (target) Object.assign(target, side);
  }
  for (const [i, sector] of saved.sectors) {
    const target = map.sectors[i];
    if (target) Object.assign(target, sector);
  }
  const flagMap = flagMapOf(map);
  saved.flagMap.forEach((v, i) => {
    if (i < flagMap.length) flagMap[i] = v;
  });
  map.placedItems.clear();
  for (const [k, v] of saved.items) map.placedItems.set(k, [...v]);
  if (saved.niches && map.niches && saved.niches.length <= map.niches.length) saved.niches.forEach((items, i) => (map.niches![i]!.items = [...items]));
  return saved;
}

export function applyScriptState(saved: SavedMapState, script: MapScript): void {
  script.dActions = loadDActions(saved.dActions);
  if (saved.states.length === script.states.length) script.states.set(saved.states);
  script.globals.codelocks.set(saved.codelocks.slice(0, script.globals.codelocks.length));
}

export function applyMobState(saved: SavedMapState, mw: MobWorld): void {
  mw.flies = (saved.flies ?? []).map((f) => structuredClone(f));
  if (!saved.mobs) return;
  for (const m of mw.mobs) m.vlajky &= ~MOB_LIVE;
  for (const [i, m] of saved.mobs) {
    const target = mw.mobs[i];
    if (target) {
      Object.assign(target, structuredClone(m));
      target.vlajky2 = 0;
    }
  }
  for (const m of mw.mobs) m.vlajky &= ~MOB_IN_BATTLE;
  refreshMobMap(mw);
  mw.paths.fill(null);
  mw.pathPtr.fill(0);
  for (const [i, p] of saved.paths ?? []) {
    if (i < mw.paths.length) mw.paths[i] = [...p];
  }
}

export function refreshMobMap(mw: MobWorld): void {
  mw.mobMap.fill(0);
  mw.mobs.forEach((m, i) => {
    if (m.vlajky & MOB_LIVE && ~m.vlajky & MOB_MOBILE) {
      m.next = mw.mobMap[m.sector] ?? 0;
      mw.mobMap[m.sector] = i + MOB_START;
    }
  });
}

export interface SerializedStore {
  maps: [string, SavedMapState][];
  leaving: [string, number][];
}

export function serializeStore(store: MapStore): SerializedStore {
  return { maps: [...store.maps], leaving: [...store.leaving] };
}

export function deserializeStore(data: SerializedStore | undefined): MapStore {
  return { maps: new Map(data?.maps ?? []), leaving: new Map(data?.leaving ?? []) };
}
