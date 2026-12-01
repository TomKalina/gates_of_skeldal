import { describe, expect, it } from 'vitest';
import { typeTextKey, typeTextStart } from './type-text';

const w = (s: string) => s.length * 6;

describe('type_text_v2', () => {
  it('replaces the whole text with the first typed character', () => {
    const t = typeTextStart('Sir Rogen');
    typeTextKey(t, 0x42, w, 104, 14);
    typeTextKey(t, 0x6f, w, 104, 14);
    expect(t.text).toBe('Bo');
    expect(t.buffer).toBe('Sir Rogen');
  });

  it('inserts after any first key and respects the width and length limits', () => {
    const t = typeTextStart('ab');
    typeTextKey(t, 0x4b00, w, 104, 14);
    typeTextKey(t, 0x58, w, 104, 14);
    expect(t.text).toBe('aXb');
    const full = typeTextStart('');
    for (const c of 'abcdefghijklmnopq') typeTextKey(full, c.charCodeAt(0), w, 104, 14);
    expect(full.text).toBe('abcdefghijklmnop'.slice(0, 14));
    const narrow = typeTextStart('');
    for (const c of 'abcdefghijklmnopq') typeTextKey(narrow, c.charCodeAt(0), w, 30, 14);
    expect(narrow.text).toBe('abcde');
  });

  it('commits on Enter and discards on Escape, restarting the edit', () => {
    const t = typeTextStart('old');
    typeTextKey(t, 0x6e, w, 104, 14);
    expect(typeTextKey(t, 0x011b, w, 104, 14)).toBe('cancel');
    expect(t.text).toBe('old');
    typeTextKey(t, 0x6e, w, 104, 14);
    expect(typeTextKey(t, 0x1c0d, w, 104, 14)).toBe('ok');
    expect(t.buffer).toBe('n');
    expect(t.edit).toBe(false);
  });

  it('edits with backspace, delete, home, end and word jumps', () => {
    const t = typeTextStart('ab cd ef');
    typeTextKey(t, 0x0e08, w, 104, 14);
    expect(t.text).toBe('ab cd e');
    typeTextKey(t, 0x7300, w, 104, 14);
    expect(t.pos).toBe(5);
    typeTextKey(t, 0x4700, w, 104, 14);
    typeTextKey(t, 0x5300, w, 104, 14);
    expect(t.text).toBe('b cd e');
    typeTextKey(t, 0x7400, w, 104, 14);
    expect(t.pos).toBe(1);
    typeTextKey(t, 0x4f00, w, 104, 14);
    expect(t.pos).toBe(6);
  });
});
