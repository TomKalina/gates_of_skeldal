import type { Character } from './party';
import type { SerializedStore } from './map-state';
import { MAX_SLEEP, type GlobalEventDef, type ScriptGlobals } from './map-script';
import type { SavedSpell } from './magic';
import type { SavedDialogInfo } from './dialogs';
import type { ItemDef } from './items';
import type { GameSettings } from './setup-screen';

// A single implicit localStorage slot — there's no save-slot picker UI,
// and no inventory/combat state exists yet to persist beyond position and
// the party's chargen-rolled stats.
const SAVE_KEY = 'skeldal:dungeon-save';

export interface DungeonSave {
  mapName: string;
  sector: number;
  direction: number;
  party: readonly Character[];
  curGroup?: number;
  fileName?: string;
  settings?: SavedSettings;
  script?: {
    flags: number[];
    store: SerializedStore;
    gameTime?: number;
    sleepTicks?: number;
    money?: number;
    runes?: number[];
    events?: GlobalEventDef[];
    spells?: SavedSpell[];
    showLives?: boolean;
    book?: string[] | null;
    enableGlmap?: boolean;
    dialog?: SavedDialogInfo;
    shops?: number[];
    items?: ItemDef[];
    destroyed?: number[];
    picked?: number[] | null;
    story?: string;
    playTime?: number;
  };
}

export function restoreGlobals(target: { globals: ScriptGlobals; savedEvents?: GlobalEventDef[]; savedSpells?: SavedSpell[] }, script: DungeonSave['script']): void {
  const g = target.globals;
  g.gameTime = script?.gameTime ?? 0;
  g.sleepTicks = script?.sleepTicks ?? MAX_SLEEP;
  g.money = script?.money ?? 0;
  g.enableGlmap = script?.enableGlmap ?? false;
  g.destroyed = [...(script?.destroyed ?? [])];
  g.runes.fill(0);
  g.runes.set((script?.runes ?? []).slice(0, g.runes.length));
  if (script?.events) target.savedEvents = script.events.map((e) => ({ ...e }));
  target.savedSpells = (script?.spells ?? []).map((s) => ({ ...s, spell: { ...s.spell }, vls: [...s.vls] }));
}

export function readSave(): DungeonSave | null {
  const raw = saveStorage().getItem(SAVE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DungeonSave;
  } catch {
    return null;
  }
}

export function writeSave(save: DungeonSave): void {
  saveStorage().setItem(SAVE_KEY, JSON.stringify(save));
}

export const SAVE_NAME_SIZE = 32;
export const AUTOSAVE_SUFFIX = '-autosave';
const GM_GAMESPEED_MASK = 0x1f;
let FILE_PREFIX = 'skeldal:';

export type SavedSettings = Omit<GameSettings, 'gvolume'>;

export interface SaveStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveFile {
  name: string;
  save: DungeonSave;
}

export interface SaveListEntry {
  file: string;
  autosave: boolean;
}

let storage: SaveStorage | null = null;
let currentCampaign = 0;

export function saveStorage(): SaveStorage {
  return storage ?? localStorage;
}

export function setSaveFolder(folder: string): void {
  FILE_PREFIX = `skeldal:${folder}/`;
}

export function setSaveStorage(s: SaveStorage | null): void {
  storage = s;
}

export function memoryStorage(): SaveStorage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

export function getCurrentCampaign(): number {
  return currentCampaign;
}

export function setCurrentCampaign(c: number): void {
  currentCampaign = c >>> 0;
}

function hex8(n: number): string {
  return (n >>> 0).toString(16).padStart(8, '0');
}

export function getSaveGameSlotId(nowMs = Date.now()): number {
  return Math.floor(nowMs / 1000) - 1700000000;
}

export function saveFileName(campaign: number, slotId: number, autosave: boolean): string {
  return `sav.${hex8(campaign)}.${hex8(slotId)}${autosave ? AUTOSAVE_SUFFIX : ''}`;
}

export function parseSaveFileName(file: string): { campaign: number; slotId: number } | null {
  const m = /^sav\.([0-9a-f]+)\.([0-9a-f]+)/i.exec(file);
  if (!m) return null;
  return { campaign: parseInt(m[1]!, 16) >>> 0, slotId: parseInt(m[2]!, 16) >>> 0 };
}

function saveFiles(): string[] {
  const s = saveStorage();
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k?.startsWith(FILE_PREFIX + 'sav.')) out.push(k.slice(FILE_PREFIX.length));
  }
  return out;
}

function thirdBack(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? name : name.slice(dot + 1);
}

export function compareStringsThirdBack(a: string, b: string): number {
  const ba = thirdBack(a);
  const bb = thirdBack(b);
  return ba < bb ? 1 : ba > bb ? -1 : 0;
}

export function getAllSavegames(kampan: number, skipAutosave: boolean): SaveListEntry[] {
  const prefix = `sav.${hex8(kampan)}.`;
  const out: SaveListEntry[] = [];
  for (const name of saveFiles()) {
    if (kampan && !name.startsWith(prefix)) continue;
    const autosave = name.includes(AUTOSAVE_SUFFIX);
    if (autosave && skipAutosave) continue;
    out.push({ file: name, autosave });
  }
  out.sort((a, b) => compareStringsThirdBack(a.file, b.file));
  return out;
}

export function anySave(): boolean {
  migrateLegacySave();
  return saveFiles().length > 0;
}

export function readSaveFile(file: string): SaveFile | null {
  const raw = saveStorage().getItem(FILE_PREFIX + file);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SaveFile;
  } catch {
    return null;
  }
}

export function getSavegameName(file: string | null, empty: string): string {
  if (file === null) return empty;
  return readSaveFile(file)?.name ?? empty;
}

export function strcopyName(name: string): string {
  return [...name].slice(0, SAVE_NAME_SIZE - 1).join('');
}

export function writeSaveFile(file: string, name: string, save: DungeonSave): boolean {
  try {
    saveStorage().setItem(FILE_PREFIX + file, JSON.stringify({ name: strcopyName(name), save } satisfies SaveFile));
    return true;
  } catch {
    return false;
  }
}

export function removeSaveFile(file: string): void {
  saveStorage().removeItem(FILE_PREFIX + file);
}

export function saveGameFile(gameTime: number, gameName: string, isAutosave: boolean, save: DungeonSave, nowMs = Date.now()): { file: string; ok: boolean } {
  if (currentCampaign === 0) currentCampaign = Math.floor(nowMs / 1000) >>> 0;
  const file = saveFileName(currentCampaign, gameTime, isAutosave);
  return { file, ok: writeSaveFile(file, gameName, save) };
}

export function loadGameFile(file: string): DungeonSave | null {
  const parsed = parseSaveFileName(file);
  if (parsed) currentCampaign = parsed.campaign;
  return readSaveFile(file)?.save ?? null;
}

export function doAutosaveCleanup(anyDead: boolean): void {
  if (anyDead) return;
  const prefix = `sav.${hex8(currentCampaign)}.`;
  for (const name of saveFiles()) if (name.startsWith(prefix) && name.includes(AUTOSAVE_SUFFIX)) removeSaveFile(name);
}

export function defaultGameName(mapName: string, gameTimeSec: number): string {
  if (gameTimeSec < 60) return mapName;
  const hh = String(Math.trunc(gameTimeSec / 3600)).padStart(2, '0');
  const mm = String(Math.trunc(gameTimeSec / 60) % 60).padStart(2, '0');
  return `${mapName} ${hh}:${mm}`;
}

export function migrateLegacySave(nowMs = Date.now()): void {
  const s = saveStorage();
  const raw = s.getItem(SAVE_KEY);
  if (!raw) return;
  let save: DungeonSave;
  try {
    save = JSON.parse(raw) as DungeonSave;
  } catch {
    return;
  }
  const campaign = Math.floor(nowMs / 1000) >>> 0;
  if (writeSaveFile(saveFileName(campaign, getSaveGameSlotId(nowMs), false), save.mapName, save)) s.removeItem(SAVE_KEY);
}

export function saveSettingsOf(s: GameSettings): SavedSettings {
  return {
    swap: s.swap,
    outFilter: s.outFilter,
    zoomSpeed: s.zoomSpeed,
    turnSpeed: s.turnSpeed,
    showNames: s.showNames,
    enableSort: s.enableSort,
    autoattack: s.autoattack,
    autosave: s.autosave,
    fastBattle: s.fastBattle,
    music: Math.min(s.music, 255),
    gfx: Math.min(s.gfx, 255),
    trebl: Math.min(s.trebl, 255),
    bass: Math.min(s.bass, 255),
    timerspeed: s.timerspeed <= GM_GAMESPEED_MASK ? s.timerspeed : 0,
  };
}

export function loadSettingsInto(target: GameSettings, saved: SavedSettings | undefined): void {
  if (!saved) return;
  const { timerspeed, ...rest } = saved;
  Object.assign(target, rest);
  if (timerspeed) target.timerspeed = timerspeed;
}
