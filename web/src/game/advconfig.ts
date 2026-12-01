export type PathsSection = Map<string, string>;

const PATH_KEYS: readonly (readonly [string, string])[] = [
  ['CESTA_GRAFIKA', 'graphics'],
  ['CESTA_ZVUKY', 'sounds'],
  ['CESTA_FONTY', 'fonts'],
  ['CESTA_MAPY', 'maps'],
  ['CESTA_MUSIC', 'music_adv'],
  ['CESTA_BGRAFIKA', 'gui'],
  ['CESTA_ITEMY', 'items'],
  ['CESTA_ENEMY', 'enemy'],
  ['CESTA_VIDEO', 'video'],
  ['CESTA_DIALOGY', 'dialogs'],
];

export function readConfig(text: string): string[] {
  const rows: string[] = [];
  for (const line of text.split('\n')) {
    for (let i = 0; i === 0 || i < line.length; i += 255) rows.push(line.slice(i, i + 255));
  }
  if (rows.length > 0 && rows[rows.length - 1] === '') rows.pop();
  return rows;
}

function processRow(sec: PathsSection, row: string): void {
  const buff = row.replace(/\s+$/, '');
  if (!buff) return;
  const sep = buff.indexOf(' ');
  if (sep === -1) return;
  const key = buff.slice(0, sep).toUpperCase();
  const value = buff.slice(sep + 1);
  const path = PATH_KEYS.find(([k]) => k === key);
  if (path) sec.set(path[1], value);
  else if (key === 'DEFAULT_MAP') sec.set('default_map', value);
  else if (key === 'PATCH_FILE') sec.set('patch_file', value);
  else if (key === 'PATCH' && value === '1') sec.set('patch_mode', '1');
}

export function advPatchConfig(sec: PathsSection, lst: readonly string[]): void {
  for (const row of lst) processRow(sec, row);
}

export interface PathTable {
  defaultMap: string;
  patchFile: string | null;
  patchMode: boolean;
}

export const DEFAULT_MAP = 'LESPRED.MAP';

function iniBoolean(value: string | undefined): boolean {
  if (value === undefined) return false;
  const v = value.toLowerCase();
  if (v === 'true' || v === '1' || v === 'on' || v === 'yes') return true;
  return false;
}

export function configurePathtable(sec: PathsSection): PathTable {
  const defmap = sec.get('default_map');
  return {
    defaultMap: defmap !== undefined ? defmap.slice(0, 19) : DEFAULT_MAP,
    patchFile: sec.get('patch_file') ?? null,
    patchMode: iniBoolean(sec.get('patch_mode')),
  };
}

export function adventureSaveFolder(adventurePath: string): string {
  return adventurePath.replace(/[^A-Za-z0-9]/g, '_');
}
