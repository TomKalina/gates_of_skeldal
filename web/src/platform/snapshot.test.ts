import { describe, expect, it } from 'vitest';
import { parseSnapshotParam } from './snapshot';

describe('parseSnapshotParam', () => {
  it('reads name, map, sector and direction', () => {
    expect(parseSnapshotParam('hut:lespred.map:120:2')).toEqual({ name: 'hut', mapName: 'LESPRED.MAP', sector: 120, direction: 2 });
  });

  it('falls back to the map start when no sector is given', () => {
    expect(parseSnapshotParam('start:LESPRED.MAP')).toEqual({ name: 'start', mapName: 'LESPRED.MAP', sector: null, direction: 0 });
  });

  it('rejects unsafe names, non-map files and bad numbers', () => {
    expect(parseSnapshotParam(null)).toBeNull();
    expect(parseSnapshotParam('../x:LESPRED.MAP')).toBeNull();
    expect(parseSnapshotParam('a:ITEMS.DAT')).toBeNull();
    expect(parseSnapshotParam('a:LESPRED.MAP:1.5')).toBeNull();
    expect(parseSnapshotParam('a:LESPRED.MAP:1:4')).toBeNull();
  });
});
