import { describe, expect, it } from 'vitest';
import { typeTextKey, typeTextStart } from './type-text';

const w = (s: string) => s.length * 6;

describe('type_text_v2', () => {
  it('replaces the whole text with the first typed character', () => {
    const t = typeTextStart('Sir Rogen');
    typeTextKey(t, 'B', false, w, 104, 14);
    typeTextKey(t, 'o', false, w, 104, 14);
    expect(t.text).toBe('Bo');
    expect(t.buffer).toBe('Sir Rogen');
  });

  it('inserts after any first key and respects the width and length limits', () => {
    const t = typeTextStart('ab');
    typeTextKey(t, 'ArrowLeft', false, w, 104, 14);
    typeTextKey(t, 'X', false, w, 104, 14);
    expect(t.text).toBe('aXb');
    const full = typeTextStart('');
    for (const c of 'abcdefghijklmnopq') typeTextKey(full, c, false, w, 104, 14);
    expect(full.text).toBe('abcdefghijklmnop'.slice(0, 14));
    const narrow = typeTextStart('');
    for (const c of 'abcdefghijklmnopq') typeTextKey(narrow, c, false, w, 30, 14);
    expect(narrow.text).toBe('abcde');
  });

  it('commits on Enter and discards on Escape, restarting the edit', () => {
    const t = typeTextStart('old');
    typeTextKey(t, 'n', false, w, 104, 14);
    expect(typeTextKey(t, 'Escape', false, w, 104, 14)).toBe('cancel');
    expect(t.text).toBe('old');
    typeTextKey(t, 'n', false, w, 104, 14);
    expect(typeTextKey(t, 'Enter', false, w, 104, 14)).toBe('ok');
    expect(t.buffer).toBe('n');
    expect(t.edit).toBe(false);
  });

  it('edits with backspace, delete, home, end and word jumps', () => {
    const t = typeTextStart('ab cd ef');
    typeTextKey(t, 'Backspace', false, w, 104, 14);
    expect(t.text).toBe('ab cd e');
    typeTextKey(t, 'ArrowLeft', true, w, 104, 14);
    expect(t.pos).toBe(5);
    typeTextKey(t, 'Home', false, w, 104, 14);
    typeTextKey(t, 'Delete', false, w, 104, 14);
    expect(t.text).toBe('b cd e');
    typeTextKey(t, 'ArrowRight', true, w, 104, 14);
    expect(t.pos).toBe(1);
    typeTextKey(t, 'End', false, w, 104, 14);
    expect(t.pos).toBe(6);
  });
});
