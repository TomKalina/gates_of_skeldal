import { describe, expect, it } from 'vitest';
import { parseSnapshotParam, snapshotTicks } from './snapshot';

describe('parseSnapshotParam', () => {
  it('reads name, map, sector and direction', () => {
    expect(parseSnapshotParam('hut:lespred.map:120:2')).toEqual({ name: 'hut', mapName: 'LESPRED.MAP', sector: 120, direction: 2, automap: false });
  });

  it('falls back to the map start when no sector is given', () => {
    expect(parseSnapshotParam('start:LESPRED.MAP')).toEqual({ name: 'start', mapName: 'LESPRED.MAP', sector: null, direction: 0, automap: false });
    expect(parseSnapshotParam('m:LESPRED.MAP:18:3:map')?.automap).toBe(true);
    expect(parseSnapshotParam('r:LESPRED.MAP:18:0:runes')?.runes).toBe(true);
    expect(parseSnapshotParam('q:LESPRED.MAP:18:0:quit')?.screen).toBe('quit');
  });

  it('parses the screens outside the game with the sector as their parameter', () => {
    expect(parseSnapshotParam('menu:MENU:17')).toEqual({ name: 'menu', mapName: 'MENU', sector: 17, direction: 0, automap: false });
    expect(parseSnapshotParam('e:TITLES:100:1')?.direction).toBe(1);
    expect(parseSnapshotParam('c:CHARGEN')?.sector).toBe(0);
    expect(parseSnapshotParam('../x:MENU:1')).toBeNull();
  });

  it('rejects unsafe names, non-map files and bad numbers', () => {
    expect(parseSnapshotParam(null)).toBeNull();
    expect(parseSnapshotParam('../x:LESPRED.MAP')).toBeNull();
    expect(parseSnapshotParam('a:ITEMS.DAT')).toBeNull();
    expect(parseSnapshotParam('a:LESPRED.MAP:1.5')).toBeNull();
    expect(parseSnapshotParam('a:LESPRED.MAP:1:4')).toBeNull();
    expect(parseSnapshotParam('a:LESPRED.MAP:1:2:x')).toBeNull();
  });
});

describe('snapshotTicks', () => {
  it('runs the scene ticks the native hook runs after opening a screen', () => {
    expect(snapshotTicks(undefined)).toBe(0);
    expect(snapshotTicks('book')).toBe(0);
    expect(snapshotTicks('text')).toBe(2);
    expect(snapshotTicks('stoned')).toBe(2);
  });
});
