import { beforeEach, describe, expect, it } from 'vitest';
import {
  AUTOSAVE_SUFFIX,
  compareStringsThirdBack,
  defaultGameName,
  doAutosaveCleanup,
  getAllSavegames,
  getCurrentCampaign,
  getSaveGameSlotId,
  getSavegameName,
  loadGameFile,
  loadSettingsInto,
  memoryStorage,
  migrateLegacySave,
  parseSaveFileName,
  readSaveFile,
  saveFileName,
  saveGameFile,
  saveSettingsOf,
  setCurrentCampaign,
  setSaveStorage,
  writeSave,
  type DungeonSave,
} from './save';
import { defaultSettings } from './setup-screen';

const SAVE: DungeonSave = { mapName: 'Les', sector: 5, direction: 1, party: [] };

describe('save slots', () => {
  beforeEach(() => {
    setSaveStorage(memoryStorage());
    setCurrentCampaign(0);
  });

  it('names files like save_game and parses them back', () => {
    expect(saveFileName(0x65000000, 0x1234, false)).toBe('sav.65000000.00001234');
    expect(saveFileName(1, 2, true)).toBe('sav.00000001.00000002' + AUTOSAVE_SUFFIX);
    expect(parseSaveFileName('sav.65000000.00001234-autosave')).toEqual({ campaign: 0x65000000, slotId: 0x1234 });
    expect(getSaveGameSlotId(1700000100 * 1000 + 999)).toBe(100);
  });

  it('starts a campaign on the first save and lists newest first, autosave after its twin', () => {
    const now = 1700000000 * 1000;
    expect(saveGameFile(10, 'A', false, SAVE, now).file).toBe('sav.6553f100.0000000a');
    expect(getCurrentCampaign()).toBe(0x6553f100);
    saveGameFile(12, 'B', false, SAVE, now);
    saveGameFile(12, 'auto', true, SAVE, now);
    saveGameFile(11, 'C', false, SAVE, now);
    setCurrentCampaign(7);
    saveGameFile(30, 'Other', false, SAVE, now);
    const files = getAllSavegames(0x6553f100, false).map((e) => e.file);
    expect(files).toEqual(['sav.6553f100.0000000c-autosave', 'sav.6553f100.0000000c', 'sav.6553f100.0000000b', 'sav.6553f100.0000000a']);
    expect(getAllSavegames(0x6553f100, true).some((e) => e.autosave)).toBe(false);
    expect(getAllSavegames(0, false)[0]!.file).toBe('sav.00000007.0000001e');
    expect(compareStringsThirdBack('sav.1.00000002', 'sav.1.00000001')).toBe(-1);
  });

  it('truncates names to SAVE_NAME_SIZE-1 and loads switch the campaign', () => {
    const { file } = saveGameFile(3, 'x'.repeat(40), false, SAVE, 1700000000000);
    expect(getSavegameName(file, 'empty')).toBe('x'.repeat(31));
    expect(getSavegameName(null, 'empty')).toBe('empty');
    setCurrentCampaign(0);
    expect(loadGameFile(file)?.sector).toBe(5);
    expect(getCurrentCampaign()).toBe(0x6553f100);
  });

  it('do_autosave removes the campaign autosaves unless someone lies dead here', () => {
    setCurrentCampaign(1);
    saveGameFile(1, 'a', true, SAVE);
    saveGameFile(2, 'b', false, SAVE);
    setCurrentCampaign(2);
    saveGameFile(3, 'c', true, SAVE);
    setCurrentCampaign(1);
    doAutosaveCleanup(true);
    expect(getAllSavegames(1, false)).toHaveLength(2);
    doAutosaveCleanup(false);
    expect(getAllSavegames(1, false).map((e) => e.file)).toEqual(['sav.00000001.00000002']);
    expect(getAllSavegames(2, false)).toHaveLength(1);
  });

  it('formats DEFAULT_GAME_NAME with play time after the first minute', () => {
    expect(defaultGameName('Les', 59)).toBe('Les');
    expect(defaultGameName('Les', 3600 + 125)).toBe('Les 01:02');
  });

  it('migrates the old single slot into a named save', () => {
    writeSave(SAVE);
    migrateLegacySave(1700000500 * 1000);
    const list = getAllSavegames(0, false);
    expect(list).toHaveLength(1);
    expect(readSaveFile(list[0]!.file)?.name).toBe('Les');
    migrateLegacySave();
    expect(getAllSavegames(0, false)).toHaveLength(1);
  });

  it('stores the S_SAVE settings clamped to a byte', () => {
    const s = { ...defaultSettings(), gfx: 256, autosave: false, fastBattle: true };
    const saved = saveSettingsOf(s);
    expect(saved.gfx).toBe(255);
    expect('gvolume' in saved).toBe(false);
    const target = defaultSettings();
    loadSettingsInto(target, saved);
    expect(target.gfx).toBe(255);
    expect(target.autosave).toBe(false);
    expect(target.fastBattle).toBe(true);
    expect(target.gvolume).toBe(256);
  });
});
