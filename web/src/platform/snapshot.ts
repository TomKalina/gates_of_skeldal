import type { Direction } from '../game/dungeon';

export interface SnapshotRequest {
  name: string;
  mapName: string;
  sector: number | null;
  direction: Direction;
  automap: boolean;
  runes?: boolean;
  screen?: string;
}

export const SNAPSHOT_SCREENS = ['setup', 'book', 'book2', 'globmap', 'globbtn', 'sleep', 'notes', 'quit', 'text', 'longtext', 'minimap', 'dialog', 'shop', 'split', 'stoned', 'dead', 'save', 'load', 'flute', 'truesee', 'blind', 'inv', 'invstoned', 'invinvis', 'haggle', 'asksave', 'asksavec'];

const SCREEN_TICKS: Record<string, number> = { text: 2, longtext: 2, minimap: 2, split: 2, stoned: 2, truesee: 2, blind: 2 };

export function snapshotTicks(screen: string | undefined): number {
  return screen ? SCREEN_TICKS[screen] ?? 0 : 0;
}

export const SPECIAL_SNAPSHOTS = ['MENU', 'INTRO', 'TITLES', 'CHARGEN'];

export function parseSnapshotParam(value: string | null): SnapshotRequest | null {
  if (!value) return null;
  const [name, mapName, sector, direction, mode] = value.split(':');
  if (name && /^[\w-]+$/.test(name) && mapName && SPECIAL_SNAPSHOTS.includes(mapName)) return { name, mapName, sector: sector ? Number(sector) || 0 : 0, direction: direction === '1' ? 1 : 0, automap: false };
  if (!name || !/^[\w-]+$/.test(name) || !mapName || !/^[\w-]+\.MAP$/i.test(mapName)) return null;
  const sectorNumber = sector ? Number(sector) : null;
  if (sectorNumber !== null && !Number.isInteger(sectorNumber)) return null;
  const dir = direction ? Number(direction) : 0;
  if (![0, 1, 2, 3].includes(dir)) return null;
  if (mode !== undefined && mode !== 'map' && mode !== 'runes' && !SNAPSHOT_SCREENS.includes(mode)) return null;
  return { name, mapName: mapName.toUpperCase(), sector: sectorNumber, direction: dir as Direction, automap: mode === 'map', ...(mode === 'runes' ? { runes: true } : {}), ...(mode && SNAPSHOT_SCREENS.includes(mode) ? { screen: mode } : {}) };
}

function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 100));
}

export async function uploadSnapshot(canvas: HTMLCanvasElement, name: string): Promise<void> {
  await settle();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  await fetch(`/dev-snapshot/${name}.png`, { method: 'POST', body: blob });
  document.title = `snapshot:${name}`;
}
