import { describe, expect, it } from 'vitest';
import { fnv1aHash, langLoad, langPatchStringTable, langReplacePathIfExists, noLang, parseStringTable, patchStringList, setFileExtension, stringTableFind, type LangSource } from './lang';

function source(files: Record<string, string>, folder: string | null = 'lang/en'): LangSource & { requested: string[] } {
  const requested: string[] = [];
  return {
    folder,
    requested,
    fetch: (path) => {
      requested.push(path);
      const f = files[path];
      return Promise.resolve(f === undefined ? null : new TextEncoder().encode(f));
    },
  };
}

describe('parseStringTable', () => {
  it('reads id and string columns with quoted multi-line fields', () => {
    const t = parseStringTable('id,string\n0,"A connected controller\nTo activate"\n2,STRENGTH: %d-%d\n3,"say ""hi"""\n')!;
    expect(t.get(0)).toBe('A connected controller\nTo activate');
    expect(t.get(2)).toBe('STRENGTH: %d-%d');
    expect(t.get(3)).toBe('say "hi"');
  });

  it('maps columns by name and ignores extra ones', () => {
    const t = parseStringTable('id,string,map\n2369937981,White Tower,BILA_VEZ.MAP\n')!;
    expect(t.get(2369937981 | 0)).toBe('White Tower');
    expect(stringTableFind(t, fnv1aHash('BILA_VEZ.MAP'))).toBe('White Tower');
  });

  it('returns null without both columns and keeps leading spaces', () => {
    expect(parseStringTable('id,text\n1,a\n')).toBeNull();
    expect(parseStringTable('id,string\n3319, It is necessary \n')!.get(3319)).toBe(' It is necessary ');
  });

  it('skips control characters at the start of a line and handles CRLF', () => {
    const t = parseStringTable('id,string\r\n1,a\r\n\r\n2,b')!;
    expect([...t]).toEqual([[1, 'a'], [2, 'b']]);
  });

  it('fills a missing string field with an empty string', () => {
    expect(parseStringTable('id,string\n5\n')!.get(5)).toBe('');
  });
});

describe('helpers', () => {
  it('setFileExtension replaces from the first dot after the last separator', () => {
    expect(setFileExtension('LESPRED.MAP', '.csv')).toBe('LESPRED.csv');
    expect(setFileExtension('shops.dat', '.csv')).toBe('shops.csv');
    expect(setFileExtension('intro', '.csv')).toBe('intro.csv');
    expect(setFileExtension('a.b/c', '.csv')).toBe('a.b/c.csv');
  });

  it('fnv1aHash matches the mapnames.csv ids', () => {
    expect(fnv1aHash('BILA_VEZ.MAP')).toBe(2369937981);
    expect(fnv1aHash('caredbar.map')).toBe(1383773621);
  });

  it('patchStringList replaces only indices inside the list', () => {
    const out = patchStringList(new Map([[0, 'a'], [3, 'b']]), new Map([[1, 'x'], [3, 'y'], [9, 'z']]));
    expect([...out].sort((a, b) => a[0] - b[0])).toEqual([[0, 'a'], [1, 'x'], [3, 'y']]);
  });
});

describe('lang loading', () => {
  it('does nothing without a language folder', async () => {
    const list = new Map([[1, 'x']]);
    expect(await langLoad(noLang(), 'items.csv')).toBeNull();
    expect(await langPatchStringTable(list, noLang(), 'ui.csv', '')).toBe(list);
    expect(await langReplacePathIfExists(noLang(), 'book.txt')).toBeNull();
  });

  it('loads and patches from the folder with the prefix', async () => {
    const src = source({ 'lang/en/map_LESPRED.csv': 'id,string\n1,Your adventure began\n', 'lang/en/shops.csv': 'id,string\n6,Innkeeper\n' });
    const out = await langPatchStringTable(new Map([[0, 'TRACK'], [1, 'Tvé dobrodružství']]), src, 'LESPRED.MAP', 'map_');
    expect(out.get(1)).toBe('Your adventure began');
    expect(out.get(0)).toBe('TRACK');
    expect((await langLoad(src, 'shops.dat'))!.get(6)).toBe('Innkeeper');
    expect(src.requested).toEqual(['lang/en/map_LESPRED.csv', 'lang/en/shops.csv']);
  });
});
