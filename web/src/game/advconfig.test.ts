import { describe, expect, it } from 'vitest';
import { advPatchConfig, adventureSaveFolder, configurePathtable, readConfig, type PathsSection } from './advconfig';

describe('advconfig', () => {
  it('maps the adventure keys to the paths section', () => {
    const sec: PathsSection = new Map();
    advPatchConfig(sec, readConfig('CESTA_MAPY maps2\ncesta_grafika gfx  \nDEFAULT_MAP START.MAP\nPATCH_FILE patch.ddl\nPATCH 1\nBROKEN\nUNKNOWN x\n'));
    expect(Object.fromEntries(sec)).toEqual({ maps: 'maps2', graphics: 'gfx', default_map: 'START.MAP', patch_file: 'patch.ddl', patch_mode: '1' });
  });

  it('PATCH other than 1 is ignored', () => {
    const sec: PathsSection = new Map();
    advPatchConfig(sec, ['PATCH 0']);
    expect(sec.size).toBe(0);
  });

  it('configure_pathtable reads the default map, patch file and mode', () => {
    expect(configurePathtable(new Map())).toEqual({ defaultMap: 'LESPRED.MAP', patchFile: null, patchMode: false });
    expect(configurePathtable(new Map([['default_map', 'A_VERY_LONG_MAP_NAME.MAP'], ['patch_mode', '1']]))).toEqual({ defaultMap: 'A_VERY_LONG_MAP_NAM', patchFile: null, patchMode: true });
  });

  it('builds the adventure save folder name', () => {
    expect(adventureSaveFolder('adv/my-quest.adv')).toBe('adv_my_quest_adv');
  });
});
