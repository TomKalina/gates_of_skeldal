import { describe, expect, it } from 'vitest';
import { monoFont } from '../gui/test-font';
import {
  askSaveButtonAt,
  askSaveCursorOwner,
  askSaveKey,
  askSaveMouseDown,
  askSaveMouseUp,
  askSaveResult,
  brightSlot,
  inputLineKey,
  openAskSave,
  openSaveLoad,
  saveLoadHoldTick,
  saveLoadKey,
  saveLoadMouseDown,
  saveLoadMouseMove,
  SAVELOAD_ERROR,
  SAVELOAD_LOAD,
  SAVELOAD_MENU,
  SAVELOAD_SAVE,
  selectSlot,
  storyListCount,
  updownScroll,
  wrapStory,
  type SaveSlot,
} from './saveload-screen';

const font = monoFont(6, 9);
const slots = (n: number): SaveSlot[] => Array.from({ length: n }, (_, i) => ({ file: `f${i}`, name: `S${i}`, autosave: i === 0 }));
const noStory = () => null;

describe('save/load screen', () => {
  it('puts the empty slot first in save mode and clears autosave marks', () => {
    const s = openSaveLoad(SAVELOAD_SAVE, slots(2), 'Prazdna pozice');
    expect(s.force).toBe(true);
    expect(s.slots.map((x) => x.file)).toEqual([null, 'f0', 'f1']);
    expect(s.slots.some((x) => x.autosave)).toBe(false);
    expect(openSaveLoad(SAVELOAD_LOAD, slots(2), '').slots[0]!.autosave).toBe(true);
  });

  it('splits story lines like read_story and keeps 20 lines below the start', () => {
    expect(wrapStory(font, null)).toBeNull();
    expect(wrapStory(font, 'a\r\nb\n\nc')).toEqual(['a', 'b']);
    const long = wrapStory(font, 'xxxx '.repeat(10) + '\n')!;
    expect(long.length).toBe(2);
    const story = Array.from({ length: 30 }, (_, i) => `L${i}`);
    expect(storyListCount(story)).toBe(9);
    expect(storyListCount(null)).toBe(0);
  });

  it('selects slots, scrolls the list and reads the story on change', () => {
    const s = openSaveLoad(SAVELOAD_LOAD, slots(15), '');
    const read: (string | null)[] = [];
    const reader = (f: string | null) => {
      read.push(f);
      return Array.from({ length: 25 }, (_, i) => `l${i}`).join('\n') + '\n';
    };
    selectSlot(s, 12, font, reader);
    expect(s.topLine).toBe(3);
    expect(read).toEqual(['f12']);
    expect(s.storyPos).toBe(4);
    selectSlot(s, 12, font, reader);
    expect(read).toHaveLength(1);
    selectSlot(s, 1, font, reader);
    expect(s.topLine).toBe(1);
    expect(brightSlot(s, 34, font, reader)).toBe(2);
    expect(updownScroll(s, 1)).toBe(true);
    expect(s.storyPos).toBe(4);
    updownScroll(s, -10);
    expect(s.storyPos).toBe(0);
  });

  it('maps clicks per click map', () => {
    const load = openSaveLoad(SAVELOAD_LOAD, slots(3), '');
    expect(saveLoadMouseDown(load, 450, 17 + 18 + 33, 0, font, noStory)).toEqual({ kind: 'load', pos: 1 });
    expect(saveLoadMouseDown(load, 450, 17 + 18 + 33 * 5, 0, font, noStory)).toEqual({ kind: 'redraw' });
    expect(saveLoadMouseDown(load, 160, 5, 0, font, noStory)).toEqual({ kind: 'switch', save: true });
    expect(saveLoadMouseDown(load, 220, 5, 0, font, noStory)).toEqual({ kind: 'none' });
    expect(saveLoadMouseDown(load, 450, 100, 2, font, noStory)).toEqual({ kind: 'close' });
    expect(saveLoadMouseDown(load, 100, 400, 0, font, noStory)).toEqual({ kind: 'inventory', x: 100, y: 400 });
    const save = openSaveLoad(SAVELOAD_SAVE, slots(1), '');
    expect(saveLoadMouseDown(save, 100, 17 + 18 + 33 * 6, 0, font, noStory)).toEqual({ kind: 'save', pos: 6 });
    expect(saveLoadMouseDown(save, 220, 5, 0, font, noStory)).toEqual({ kind: 'switch', save: false });
    const err = openSaveLoad(SAVELOAD_ERROR, slots(1), '');
    expect(saveLoadMouseDown(err, 50, 5, 0, font, noStory)).toEqual({ kind: 'back' });
    expect(saveLoadMouseDown(err, 450, 100, 2, font, noStory)).toEqual({ kind: 'none' });
    expect(saveLoadKey(err, 0x011b, font, noStory)).toEqual({ kind: 'none' });
    const menu = openSaveLoad(SAVELOAD_MENU, slots(1), '');
    expect(saveLoadMouseDown(menu, 10, 10, 2, font, noStory)).toEqual({ kind: 'back' });
    expect(saveLoadMouseDown(menu, 160, 5, 0, font, noStory)).toEqual({ kind: 'none' });
  });

  it('highlights on mouse move and repeats the scroll arrows while held', () => {
    const s = openSaveLoad(SAVELOAD_LOAD, slots(3), '');
    expect(saveLoadMouseMove(s, 450, 17 + 18 + 40, font, noStory)).toBe(true);
    expect(s.lastSelect).toBe(1);
    s.story = Array.from({ length: 40 }, () => 'x');
    s.storyPos = 19;
    expect(saveLoadMouseDown(s, 100, 40, 0, font, noStory)).toEqual({ kind: 'redraw' });
    expect(s.storyPos).toBe(18);
    expect(saveLoadHoldTick(s)).toBe(true);
    expect(s.storyPos).toBe(17);
    saveLoadMouseMove(s, 100, 200, font, noStory);
    expect(saveLoadHoldTick(s)).toBe(false);
    expect(s.hold).toBeNull();
  });

  it('handles the saveload_keyboard keys', () => {
    const s = openSaveLoad(SAVELOAD_LOAD, slots(3), '');
    expect(saveLoadKey(s, 0x1c0d, font, noStory)).toEqual({ kind: 'none' });
    saveLoadKey(s, 0x5000, font, noStory);
    saveLoadKey(s, 0x5000, font, noStory);
    expect(s.lastSelect).toBe(1);
    expect(saveLoadKey(s, 0x1c0d, font, noStory)).toEqual({ kind: 'load', pos: 1 });
    expect(saveLoadKey(s, 0x3d00, font, noStory)).toEqual({ kind: 'close' });
    expect(saveLoadKey(s, 0x3c00, font, noStory)).toEqual({ kind: 'switch', save: true });
    expect(saveLoadKey(s, 0x011b, font, noStory)).toEqual({ kind: 'close' });
    const save = openSaveLoad(SAVELOAD_SAVE, slots(1), '');
    expect(saveLoadKey(save, 0x3c00, font, noStory)).toEqual({ kind: 'close' });
    saveLoadKey(save, 0x5000, font, noStory);
    expect(saveLoadKey(save, 0x1c0d, font, noStory)).toEqual({ kind: 'save', pos: 0 });
    const keys = openSaveLoad(SAVELOAD_LOAD, slots(3), '');
    saveLoadKey(keys, 0x1f73, font, noStory);
    saveLoadKey(keys, 0x5032, font, noStory);
    expect(keys.lastSelect).toBe(1);
    saveLoadKey(keys, 0x1177, font, noStory);
    expect(keys.lastSelect).toBe(0);
  });

  it('edits the name like input_line', () => {
    const d = openAskSave('Les 01:02', 100, true);
    expect(d.cursorOn).toBe(false);
    inputLineKey(d, 'A', font, 270);
    expect(d.text).toBe('A');
    expect(d.cursorOn).toBe(true);
    inputLineKey(d, 'b', font, 270);
    inputLineKey(d, 'ArrowLeft', font, 270);
    inputLineKey(d, 'Backspace', font, 270);
    expect(d.text).toBe('b');
    expect(d.cursor).toBe(0);
    inputLineKey(d, 'End', font, 270);
    for (let i = 0; i < 60; i++) inputLineKey(d, 'x', font, 270);
    expect(d.start).toBeGreaterThan(0);
    const short = openAskSave('', 3, false);
    for (const k of 'abc') inputLineKey(short, k, font, 270);
    expect(short.text).toBe('ab');
    expect(askSaveKey(d, { key: 'Enter' }, font)).toBe('ok');
    expect(askSaveKey(d, { key: 'Escape' }, font)).toBe('cancel');
    expect(askSaveButtonAt(d, 200, 200)).toBe(40);
    expect(askSaveButtonAt(short, 200, 200)).toBeNull();
    expect([askSaveResult(30), askSaveResult(20), askSaveResult(40)]).toEqual([1, 0, 2]);
  });

  it('moves the focus like the GUI library of ask_save_dialog', () => {
    const d = openAskSave('Les', 100, false);
    askSaveKey(d, { key: 'Unidentified', code: 'Tab' }, font);
    expect(d.focus).toBe(30);
    expect(d.cursorOn).toBe(false);
    expect(askSaveCursorOwner(d)).not.toBe(d);
    askSaveKey(d, { key: 'x', code: 'KeyX' }, font);
    expect(d.text).toBe('Les');
    askSaveKey(d, { key: 'Tab', code: 'Tab' }, font);
    expect(d.focus).toBe(10);
    expect(d.clear).toBe(true);
    askSaveKey(d, { key: 'Tab', code: 'Tab' }, font);
    expect(d.focus).toBe(20);
    expect(askSaveKey(d, { key: 'Enter', code: 'Enter' }, font)).toBe('ok');
  });

  it('gives the focus to the pressed object and finishes on the release over the pressed button', () => {
    const d = openAskSave('Les', 100, true);
    inputLineKey(d, 'End', font, 270);
    askSaveMouseDown(d, 10, 5, 0, font);
    expect(d.focus).toBe(10);
    expect(d.cursor).toBe(0);
    expect(d.clear).toBe(true);
    askSaveMouseDown(d, 330, 195, 0, font);
    expect(d.focus).toBe(30);
    expect(d.pressed).toBe(30);
    expect(askSaveMouseUp(d, 10, 5, 0)).toBeNull();
    expect(d.pressed).toBe(30);
    expect(askSaveMouseUp(d, 330, 195, 0)).toBe(1);
    askSaveMouseDown(d, 200, 195, 2, font);
    expect(d.focus).toBe(40);
    expect(d.pressed).toBeNull();
    expect(askSaveMouseUp(d, 0, 0, 2)).toBe(0);
    askSaveMouseDown(d, 181, 165, 0, font);
    expect(d.focus).toBe(10);
    askSaveMouseDown(d, 450, 165, 0, font);
    expect(d.cursor).toBe(3);
  });
});
