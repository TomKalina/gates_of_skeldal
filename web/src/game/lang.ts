export type StringTable = ReadonlyMap<number, string>;

export interface LangSource {
  readonly folder: string | null;
  fetch(path: string): Promise<Uint8Array | null>;
}

function isCntrl(c: string): boolean {
  const code = c.charCodeAt(0);
  return code < 32 || code === 127;
}

export class CsvReader {
  private pos = 0;
  private eofReached = false;
  private begLine = true;

  constructor(
    private readonly text: string,
    private readonly sep = ',',
    private readonly quotes = '"',
  ) {}

  private src(): string | null {
    return this.pos < this.text.length ? this.text[this.pos++]! : null;
  }

  read(): { state: 'next' | 'last' | 'eof'; value: string } {
    let buffer = '';
    if (this.eofReached) return { state: 'eof', value: '' };
    let c = this.src();
    if (this.begLine) {
      while (c !== null && isCntrl(c)) c = this.src();
    }
    if (c === null) return { state: 'eof', value: '' };
    if (c === this.quotes) {
      let loop: boolean;
      do {
        c = this.src();
        while (c !== this.quotes && c !== null) {
          buffer += c;
          c = this.src();
        }
        loop = false;
        if (c === this.quotes) {
          c = this.src();
          if (c === this.quotes) {
            loop = true;
            buffer += this.quotes;
          }
        }
      } while (loop);
      while (c !== null && c !== this.sep && c !== '\n' && c !== '\r') c = this.src();
    } else {
      while (c !== this.sep && c !== null && c !== '\n' && c !== '\r') {
        buffer += c;
        c = this.src();
      }
    }
    if (c === null) this.eofReached = true;
    this.begLine = c !== this.sep;
    return { state: this.begLine ? 'last' : 'next', value: buffer };
  }
}

function strtoll(s: string): number {
  const m = /^\s*([+-]?\d+)/.exec(s);
  return m ? Number(m[1]) : 0;
}

export function parseStringTable(text: string): Map<number, string> | null {
  const reader = new CsvReader(text);
  const columns: (string | null)[] = [];
  let state: 'next' | 'last' | 'eof' = 'next';
  while (state !== 'last') {
    const r = reader.read();
    state = r.state;
    if (state === 'eof') break;
    columns.push(r.value === 'id' || r.value === 'string' ? r.value : null);
  }
  if (!columns.includes('id') || !columns.includes('string')) return null;
  const table = new Map<number, string>();
  let index = 0;
  let str = '';
  for (;;) {
    let idx = 0;
    state = 'next';
    while (state === 'next') {
      const r = reader.read();
      state = r.state;
      if (state === 'eof') break;
      const col = columns[idx];
      if (col === 'id') index = strtoll(r.value) | 0;
      else if (col === 'string') str = r.value;
      ++idx;
    }
    if (state === 'eof' && idx === 0) break;
    for (; idx < columns.length; idx++) {
      if (columns[idx] === 'id') index = 0;
      else if (columns[idx] === 'string') str = '';
    }
    table.set(index, str);
  }
  return table;
}

export function setFileExtension(filename: string, extension: string): string {
  let sep = 0;
  for (let i = 0; i < filename.length; i++) if (filename[i] === '/' || filename[i] === '\\') sep = i;
  const dot = filename.indexOf('.', sep);
  return dot === -1 ? filename + extension : filename.slice(0, dot) + extension;
}

export function fnv1aHash(str: string): number {
  let hash = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i) & 0xff;
    if (c >= 0x61 && c <= 0x7a) c -= 0x20;
    hash = (hash ^ c) >>> 0;
    hash = Math.imul(hash, 0x811c9dc5) >>> 0;
  }
  return hash;
}

export function stringTableFind(table: StringTable | null, id: number, defaultValue: string): string;
export function stringTableFind(table: StringTable | null, id: number, defaultValue?: null): string | null;
export function stringTableFind(table: StringTable | null, id: number, defaultValue: string | null = null): string | null {
  return table?.get(id | 0) ?? defaultValue;
}

export function patchStringList(list: ReadonlyMap<number, string>, table: StringTable): Map<number, string> {
  const out = new Map(list);
  let cnt = 0;
  for (const key of list.keys()) cnt = Math.max(cnt, key + 1);
  for (let i = 0; i < cnt; ++i) {
    const s = table.get(i);
    if (s !== undefined) out.set(i, s);
  }
  return out;
}

function decodeCsv(bytes: Uint8Array): string {
  return new TextDecoder('windows-1250').decode(bytes);
}

export async function langLoad(lang: LangSource, objectName: string): Promise<Map<number, string> | null> {
  if (lang.folder === null) return null;
  const bytes = await lang.fetch(`${lang.folder}/${setFileExtension(objectName, '.csv')}`);
  return bytes ? parseStringTable(decodeCsv(bytes)) : null;
}

export async function langPatchStringTable(list: ReadonlyMap<number, string>, lang: LangSource, objectName: string, prefix: string): Promise<ReadonlyMap<number, string>> {
  if (lang.folder === null) return list;
  const bytes = await lang.fetch(`${lang.folder}/${prefix}${setFileExtension(objectName, '.csv')}`);
  const table = bytes ? parseStringTable(decodeCsv(bytes)) : null;
  return table ? patchStringList(list, table) : list;
}

export async function langReplacePathIfExists(lang: LangSource, file: string): Promise<Uint8Array | null> {
  if (lang.folder === null) return null;
  return lang.fetch(`${lang.folder}/${file}`);
}

export function noLang(): LangSource {
  return { folder: null, fetch: () => Promise.resolve(null) };
}
