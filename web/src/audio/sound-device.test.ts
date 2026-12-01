import { describe, expect, it } from 'vitest';
import type { MusicStream } from './mus';
import { BACK_BUFF_SIZE, MUSIC_TRACK_ID_BASE, SND_BASS, SND_GFX, SND_GVOLUME, SND_MUSIC, SND_SWAP, SND_TREBL, SND_XBASS, SoundDevice } from './sound-device';
import { createMusicLoader, mixToOutputs } from './web-audio';

function constantStream(value: number, frames: number, blocks: number, freq = 44100): MusicStream {
  let left = blocks;
  let back: Uint8Array | null = null;
  return {
    getInfo: () => ({ freq, channels: 2, format: 2 }),
    read() {
      if (back) {
        const b = back;
        back = null;
        return b;
      }
      if (!left) return new Uint8Array(0);
      left--;
      const out = new Int16Array(frames * 2).fill(value);
      return new Uint8Array(out.buffer);
    },
    putBack(data) {
      back = data;
    },
  };
}

function deviceWithMusic(streams: Record<string, () => MusicStream>): SoundDevice {
  const d = new SoundDevice();
  d.musicLoader = { get: (name) => (streams[name] ? streams[name]() : null), fetch: (name) => Promise.resolve(streams[name] ? streams[name]() : null) };
  return d;
}

describe('SoundDevice settings', () => {
  it('maps set_snd_effect values like sound.cpp', () => {
    const d = new SoundDevice();
    expect(d.getSndEffect(SND_GVOLUME)).toBe(256);
    expect(d.getSndEffect(SND_MUSIC)).toBe(64);
    expect(d.getSndEffect(SND_GFX)).toBe(256);
    d.setSndEffect(SND_GVOLUME, 200);
    d.setSndEffect(SND_MUSIC, 100);
    d.setSndEffect(SND_GFX, 128);
    d.setSndEffect(SND_BASS, 50);
    d.setSndEffect(SND_TREBL, 25);
    d.setSndEffect(SND_SWAP, 1);
    expect(d.masterVolume).toBe(Math.fround(200 / 512));
    expect(d.musicVolume).toBe(Math.fround(100 / 128));
    expect(d.soundEffectVolume).toBe(0.5);
    expect(d.bassBoost).toBe(2);
    expect(d.trebleBoost).toBe(1);
    expect(d.getSndEffect(SND_SWAP)).toBe(1);
    expect(d.setSndEffect(SND_XBASS, 3)).toBe(false);
  });
});

describe('SoundDevice effects', () => {
  it('plays a sample with the channel preset, master and effect volume, swapped on request', () => {
    const d = new SoundDevice();
    d.setChannelVolume(3, 32768, 16384);
    d.playSample(3, new Uint8Array([255, 255, 255, 255]), 4, 4, 44100, 1);
    const buf = new Float32Array(4);
    d.mix(buf, 2);
    expect(Array.from(buf)).toEqual([0.9921875 * 0.5, 0.9921875 * 0.25, 0.9921875 * 0.5, 0.9921875 * 0.25].map(Math.fround));
    d.setSndEffect(SND_SWAP, 1);
    d.playSample(3, new Uint8Array([255, 255, 255, 255]), 4, 4, 44100, 1);
    d.mix(buf, 1);
    expect(buf[0]).toBe(Math.fround(0.9921875 * 0.25));
    expect(buf[1]).toBe(Math.fround(0.9921875 * 0.5));
  });

  it('reports channel state and preset volume', () => {
    const d = new SoundDevice();
    expect(d.getChannelState(0)).toBe(false);
    expect(d.getChannelVolume(0)).toEqual([32768, 32768]);
    d.setChannelVolume(0, 1000, 2000);
    expect(d.getChannelVolume(0)).toEqual([1000, 2000]);
    d.playSample(0, new Uint8Array(8), 8, 8, 22050, 2);
    expect(d.getChannelState(0)).toBe(true);
    d.muteChannel(0);
    d.mix(new Float32Array(16), 8);
    expect(d.getChannelState(0)).toBe(false);
  });
});

describe('SoundDevice music', () => {
  it('starts music after half a ring buffer of silence at music volume', () => {
    const d = deviceWithMusic({ A: () => constantStream(16384, 4096, 100) });
    d.changeMusic('A');
    const half = BACK_BUFF_SIZE / 8;
    const buf = new Float32Array(half * 2 + 8);
    d.mix(buf, half + 4);
    expect(buf[0]).toBe(0);
    expect(buf[(half - 1) * 2]).toBe(0);
    expect(buf[(half + 1) * 2]).toBe(Math.fround(0.5 * 0.25));
    expect(buf[(half + 1) * 2 + 1]).toBe(Math.fround(0.5 * 0.25));
  });

  it('fades the buffered music out and plays the next song from the callback', () => {
    const d = deviceWithMusic({ A: () => constantStream(16384, 4096, 100), B: () => constantStream(8192, 4096, 1) });
    d.changeMusic('A');
    const out = new Float32Array(BACK_BUFF_SIZE / 2);
    for (let i = 0; i < 10; i++) {
      d.mixBackSound();
      d.mix(out, 4096);
    }
    expect(out[0]).toBe(0.125);
    d.changeMusic(null);
    const tail: number[] = [];
    for (let i = 0; i < 20; i++) {
      d.mixBackSound();
      d.mix(out, 4096);
      tail.push(out[0]!);
    }
    expect(tail[0]).toBeLessThan(0.125);
    expect(tail[0]).toBeGreaterThan(0);
    for (let i = 1; i < tail.length; i++) expect(tail[i]).toBeLessThanOrEqual(tail[i - 1]!);
    expect(tail[tail.length - 1]).toBe(0);
    d.setEndOfSongCallback(() => 'B');
    d.changeMusic('A');
    expect(d.mixer.trackIds().filter((t) => t >= MUSIC_TRACK_ID_BASE).length).toBeGreaterThan(0);
  });

  it('updates the music track volume when the music or master volume changes', () => {
    const d = deviceWithMusic({ A: () => constantStream(16384, 4096, 100) });
    d.changeMusic('A');
    d.setSndEffect(SND_MUSIC, 128);
    const ids = d.mixer.trackIds();
    let vols: readonly number[] = [];
    d.mixer.visitTrack(ids[0]!, (m) => (vols = m.getChannelVolumes()));
    expect(vols).toEqual([0.5, 0.5]);
  });

  it('loads music asynchronously and drops a request superseded by another change', async () => {
    const loader = createMusicLoader((name) => Promise.resolve(name === 'X.MUS' ? null : null));
    const d = new SoundDevice();
    d.musicLoader = loader;
    d.changeMusic('x.mus');
    await loader.fetch('x.mus');
    expect(loader.missing.has('X.MUS')).toBe(true);
    expect(d.mixer.trackIds()).toEqual([]);
  });
});

describe('mixToOutputs', () => {
  it('deinterleaves the mixed buffer', () => {
    const d = new SoundDevice();
    d.setChannelVolume(0, 32768, 0);
    d.playSample(0, new Uint8Array([255, 255]), 2, 2, 44100, 1);
    const left = new Float32Array(2);
    const right = new Float32Array(2);
    mixToOutputs(d, new Float32Array(4), left, right);
    expect(left[0]).toBe(Math.fround(0.9921875 * 0.5));
    expect(right[0]).toBe(0);
  });
});

describe('SoundDevice video sound', () => {
  it('writes MGIF sound through the amplitude table with per-channel accumulators', () => {
    const d = new SoundDevice();
    d.prepareVideoSound(22050, 1024);
    const xlat = new Int16Array(256);
    xlat[1] = 100;
    xlat[2] = -3;
    const acc = new Int16Array(2);
    const pos = { v: 512 };
    expect(d.loadNextVideoFrame(Uint8Array.of(1, 2, 1, 2), xlat, acc, pos)).toBe(true);
    expect(Array.from(acc)).toEqual([200, -6]);
    expect(pos.v).toBe(520);
  });

  it('refuses a chunk that does not fit before the read position', () => {
    const d = new SoundDevice();
    d.prepareVideoSound(22050, 1024);
    const pos = { v: 512 };
    expect(d.loadNextVideoFrame(new Uint8Array(300), new Int16Array(256), new Int16Array(2), pos)).toBe(false);
    expect(pos.v).toBe(512);
  });

  it('keeps mix_back_sound away from the video track until DoneVideoSound', () => {
    const d = new SoundDevice();
    d.prepareVideoSound(22050, 1024);
    d.mixBackSound();
    expect(d.mixer.trackIds()).toContain(MUSIC_TRACK_ID_BASE);
    d.doneVideoSound();
    d.mixBackSound();
    expect(d.loadNextVideoFrame(Uint8Array.of(1), new Int16Array(256), new Int16Array(2), { v: 512 })).toBe(true);
  });
});

describe('music prefetch', () => {
  it('keeps prefetched tracks beyond the small cache and starts them without a fetch', async () => {
    const fetched: string[] = [];
    const loader = createMusicLoader((name) => {
      fetched.push(name);
      return Promise.resolve(null);
    }, 1);
    await loader.prefetch('map', ['a.mus', 'B.MUS']);
    await loader.fetch('C.MUS');
    await loader.fetch('D.MUS');
    expect(loader.get('A.MUS')).toBeNull();
    expect(loader.get('b.mus')).toBeNull();
    expect(loader.get('C.MUS')).toBeUndefined();
    expect(fetched).toEqual(['A.MUS', 'B.MUS', 'C.MUS', 'D.MUS']);
    await loader.prefetch('map', []);
    expect(loader.get('A.MUS')).toBeUndefined();
  });
});
