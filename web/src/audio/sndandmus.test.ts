import { describe, expect, it } from 'vitest';
import type { MacroSound } from '../game/macros';
import { SoundDevice } from './sound-device';
import { calcVolume, CHANNELS, playlistTracks, SND_EFF_MAXVOL, SoundSystem, type SoundMapView } from './sndandmus';

function wav(data: number[], freq = 11025, bits = 8): Uint8Array {
  const buf = new Uint8Array(44 + data.length);
  const dv = new DataView(buf.buffer);
  buf.set([82, 73, 70, 70], 0);
  buf.set([87, 65, 86, 69], 8);
  buf.set([102, 109, 116, 32], 12);
  dv.setInt32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setInt32(24, freq, true);
  dv.setInt32(28, (freq * bits) / 8, true);
  buf.set([100, 97, 116, 97], 36);
  dv.setInt32(40, data.length, true);
  buf.set(data, 44);
  return buf;
}

function corridor(length: number): SoundMapView {
  return {
    sectorCount: () => length + 1,
    stepNext: (sector, dir) => {
      if (sector < 1) return 0;
      if (dir === 1 && sector < length) return sector + 1;
      if (dir === 3 && sector > 1) return sector - 1;
      return 0;
    },
    sideFlags: () => 0x80,
    coord: (sector) => ({ x: sector, y: 0, layer: 0 }),
  };
}

function system(): { s: SoundSystem; d: SoundDevice } {
  const d = new SoundDevice();
  const files: Record<string, Uint8Array> = { 'A.WAV': wav(new Array<number>(100).fill(200)), 'FLETNA.WAV': wav(new Array<number>(0x2000).fill(140)) };
  const s = new SoundSystem(d, (name) => files[name] ?? null);
  s.map = corridor(6);
  return { s, d };
}

function macroSound(over: Partial<MacroSound> = {}): MacroSound {
  return { bit16: 0, volume: 100, soundid: 5, freq: 11025, startLoop: 100, endLoop: 100, offset: 0, filename: 'A.WAV', ...over };
}

function presetOf(d: SoundDevice, ch: number): [number, number] {
  return d.getChannelVolume(ch);
}

describe('calc_volume', () => {
  it('fades by distance with the side bias', () => {
    expect(calcVolume(0, 0, 0)).toBe(SND_EFF_MAXVOL - Math.trunc((8000 * 8 * 1) / 9));
    expect(calcVolume(3, 0, 1)).toBe(SND_EFF_MAXVOL - Math.trunc((8000 * 8 * 3) / 11));
    expect(calcVolume(-3, 0, 1)).toBe(SND_EFF_MAXVOL - Math.trunc((8000 * 8 * 4) / 12));
  });
});

describe('build_dungeon_sound_map and set_channel_volume_from_sector', () => {
  it('measures distance per listener side through transparent sides', () => {
    const { s } = system();
    s.buildDungeonSoundMap(3, 0);
    expect(s.soundMapDistance(3, 0)).toBe(0);
    expect(s.soundMapDistance(5, 1)).toBe(2);
    expect(s.soundMapDistance(1, 3)).toBe(2);
    expect(s.soundMapDistance(5, 3)).toBeNull();
  });

  it('pans a sound on the right side of the listener to the right only', () => {
    const { s, d } = system();
    s.buildDungeonSoundMap(3, 0);
    expect(s.setChannelVolumeFromSector(0, 5, -1, 3, 0, 100)).toBe(true);
    expect(presetOf(d, 0)).toEqual([0, (8192 * 255) >> 8]);
    expect(s.setChannelVolumeFromSector(1, 2, -1, 3, 0, 100)).toBe(true);
    expect(presetOf(d, 1)).toEqual([(32768 * 255) >> 8, 0]);
  });

  it('turns the stereo image with the listener direction', () => {
    const { s, d } = system();
    s.buildDungeonSoundMap(3, 1);
    s.setChannelVolumeFromSector(0, 5, -1, 3, 1, 100);
    const [l, r] = presetOf(d, 0);
    expect(l).toBe(r);
    s.buildDungeonSoundMap(3, 2);
    s.setChannelVolumeFromSector(0, 5, -1, 3, 2, 100);
    expect(presetOf(d, 0)).toEqual([(8192 * 255) >> 8, 0]);
  });

  it('pans a sound in the listener sector by the side it comes from', () => {
    const { s, d } = system();
    s.setChannelVolumeFromSector(0, 3, 1, 3, 0, 100);
    expect(presetOf(d, 0)).toEqual([(8192 * 255) >> 8, (32768 * 255) >> 8]);
    s.setChannelVolumeFromSector(0, 3, 3, 3, 0, 100);
    expect(presetOf(d, 0)).toEqual([(32768 * 255) >> 8, (8192 * 255) >> 8]);
    s.setChannelVolumeFromSector(0, -1, -1, 3, 0, 50);
    expect(presetOf(d, 0)).toEqual([(32768 * 127) >> 8, (32768 * 127) >> 8]);
  });

  it('refuses a sound out of earshot', () => {
    const { s } = system();
    s.buildDungeonSoundMap(1, 2);
    expect(s.setChannelVolumeFromSector(0, 6, -1, 1, 2, 100)).toBe(true);
    const far = system();
    far.s.map = { ...corridor(6), sideFlags: () => 0 };
    far.s.buildDungeonSoundMap(1, 2);
    expect(far.s.setChannelVolumeFromSector(0, 6, -1, 1, 2, 100)).toBe(false);
  });
});

describe('play_effekt and recalc_volumes', () => {
  it('keeps an out-of-earshot looping track and starts it when the party comes near', () => {
    const { s, d } = system();
    s.map = { ...corridor(6), sideFlags: (sector, dir) => (sector === 3 && dir === 1 ? 0 : 0x80) };
    s.view = () => ({ sector: 1, dir: 1 });
    s.recalcVolumes(1, 1);
    const p = macroSound({ startLoop: 10, endLoop: 100 });
    s.playEffekt(1, 0, 5, 0, 5, 3, p);
    expect(s.testPlaying(5)).toBe(false);
    expect(s.tracks[5]!.data).toBe(p);
    s.view = () => ({ sector: 4, dir: 1 });
    s.recalcVolumes(4, 1);
    expect(s.testPlaying(5)).toBe(true);
    expect(d.getChannelState(s.trackState[5]!)).toBe(true);
  });

  it('plays random stereo for bit 8 sounds using rnd', () => {
    const { s, d } = system();
    const rolls = [80, 1234];
    s.rnd = (max) => (rolls.shift() ?? 0) % max;
    s.playEffekt(0, 0, 0, 0, -1, -1, macroSound({ bit16: 8, volume: 50 }));
    expect(presetOf(d, 0)).toEqual([1234, 16000]);
  });

  it('mutes positional channels but keeps global ones unless all', () => {
    const { s, d } = system();
    s.recalcVolumes(3, 0);
    s.playEffekt(0, 0, 0, 0, -1, -1, macroSound({ soundid: 7 }));
    s.playSampleAtSector('A.WAV', 3, 3, 0, false);
    const global = s.trackState[7]!;
    s.muteAllTracks(false);
    expect(s.chanState[global]).toBe(7);
    expect(s.chanState.filter((c) => c === 0).length).toBe(0);
    s.muteAllTracks(true);
    expect(s.chanState[global]).toBe(-1);
    d.mix(new Float32Array(64), 32);
    expect(d.mixer.trackIds()).toEqual([]);
  });
});

describe('play_sample_at_sector and play_sample_at_channel', () => {
  it('keeps one channel per track and frees it with stop_track_free', () => {
    const { s } = system();
    s.recalcVolumes(3, 0);
    s.playSampleAtSector('A.WAV', 3, 4, 300, true);
    const chan = s.trackState[300]!;
    expect(chan).toBeGreaterThanOrEqual(0);
    s.playSampleAtSector('A.WAV', 3, 5, 300, true);
    expect(s.trackState[300]).toBe(chan);
    expect(s.playings[chan]!.sector).toBe(5);
    s.stopTrackFree(300);
    expect(s.trackState[300]).toBe(-1);
    expect(s.chanState[chan]).toBe(0);
  });

  it('ignores a sample on another layer', () => {
    const { s } = system();
    s.map = { ...corridor(6), coord: (sector) => ({ x: sector, y: 0, layer: sector === 6 ? 1 : 0 }) };
    s.recalcVolumes(3, 0);
    s.playSampleAtSector('A.WAV', 3, 6, 0, false);
    expect(Array.from(s.chanState).every((c) => c === -1)).toBe(true);
  });

  it('plays UI samples on the reserved channels at full volume', () => {
    const { s, d } = system();
    s.playSampleAtChannel('A.WAV', 1, 100);
    expect(d.getChannelState(CHANNELS + 1)).toBe(true);
    expect(presetOf(d, CHANNELS + 1)).toEqual([32000, 32000]);
  });

  it('plays the flute note on rotating channels and lets the tail finish', () => {
    const { s, d } = system();
    s.startPlayFlute(12);
    expect(d.getChannelState(30)).toBe(true);
    s.stopPlayFlute();
    s.startPlayFlute(0);
    expect(d.getChannelState(31)).toBe(true);
  });
});

describe('playlists', () => {
  it('plays FORWARD lists in order and wraps', () => {
    const { s } = system();
    s.createPlaylist('FORWARD TRACK06.MUS TRACK07.MUS');
    expect([s.getNextMusicFromPlaylist(), s.getNextMusicFromPlaylist(), s.getNextMusicFromPlaylist()]).toEqual(['TRACK06.MUS', 'TRACK07.MUS', 'TRACK06.MUS']);
  });

  it('starts FIRST lists with the first track then goes random', () => {
    const { s } = system();
    s.rnd = (max) => max - 1;
    s.createPlaylist('first a.mus b.mus c.mus');
    expect(s.getNextMusicFromPlaylist()).toBe('a.mus');
    const rest = [s.getNextMusicFromPlaylist(), s.getNextMusicFromPlaylist(), s.getNextMusicFromPlaylist()];
    expect(rest.slice(0, 3).sort()).toEqual(['a.mus', 'b.mus', 'c.mus']);
  });

  it('defaults to RANDOM without a mode word and skips missing files', () => {
    const { s } = system();
    s.rnd = () => 1;
    s.createPlaylist('track01.mus track02.mus');
    expect(s.playListMode).toBe(1);
    expect(s.getNextMusicFromPlaylist()).toBe('track02.mus');
    s.musicExists = () => false;
    expect(s.getNextMusicFromPlaylist()).toBeNull();
    s.createPlaylist('');
    expect(s.getNextMusicFromPlaylist()).toBeNull();
  });
});

describe('playlistTracks', () => {
  it('returns the file names of a playlist without its mode word', () => {
    expect(playlistTracks('RANDOM TRACK01.MUS TRACK02.MUS')).toEqual(['TRACK01.MUS', 'TRACK02.MUS']);
    expect(playlistTracks('  first TRACK05.MUS')).toEqual(['TRACK05.MUS']);
    expect(playlistTracks('TRACK07.MUS')).toEqual(['TRACK07.MUS']);
    expect(playlistTracks(null)).toEqual([]);
  });
});
