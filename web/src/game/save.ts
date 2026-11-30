import type { Character } from './party';
import type { SerializedStore } from './map-state';
import { MAX_SLEEP, type GlobalEventDef, type ScriptGlobals } from './map-script';
import type { SavedSpell } from './magic';
import type { SavedDialogInfo } from './dialogs';
import type { ItemDef } from './items';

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
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DungeonSave;
  } catch {
    return null;
  }
}

export function writeSave(save: DungeonSave): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}
