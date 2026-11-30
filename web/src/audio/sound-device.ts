import { FMT_INT16, FMT_STEREO_INT16, FMT_UINT8, SoundMixer, WaveMixer, WaveSource, lengthInSamples } from './mixer';
import type { MusicStream } from './mus';

export const SND_PING = 0;
export const SND_GVOLUME = 1;
export const SND_BASS = 2;
export const SND_TREBL = 3;
export const SND_SWAP = 4;
export const SND_LSWAP = 5;
export const SND_SURROUND = 6;
export const SND_OUTFILTER = 7;
export const SND_GFX = 8;
export const SND_MUSIC = 9;
export const SND_XBASS = 10;

export const BACK_BUFF_SIZE = 0x40000;
export const MUSIC_TRACK_ID_BASE = 0x1000;

export interface MusicLoader {
  get(name: string): MusicStream | null | undefined;
  fetch(name: string): Promise<MusicStream | null>;
}

interface VolumePreset {
  left: number;
  right: number;
}

const f32 = Math.fround;

export class SoundDevice {
  readonly mixer = new SoundMixer();
  masterVolume = 0.5;
  soundEffectVolume = 1;
  musicVolume = 0.5;
  bassBoost = 0;
  trebleBoost = 0;
  baseFreq = 44100;
  swapChannels = false;
  outFilter = false;
  musicLoader: MusicLoader | null = null;
  private readonly presets = new Map<number, VolumePreset>();
  private musicBuffer = new Uint8Array(0);
  private musicSource: WaveSource | null = null;
  private currentMusic: MusicStream | null = null;
  private musicWritePos = 0;
  private trackId = MUSIC_TRACK_ID_BASE;
  private musicRequest = 0;
  private endOfSong: (() => string | null) | null = null;
  private videoSound = false;

  setMixFreq(freq: number): void {
    this.baseFreq = f32(freq);
    this.mixer.setMixFreq(freq);
  }

  mix(out: Float32Array, samples: number): void {
    out.fill(0, 0, samples * 2);
    this.mixer.mixToBuffer(out, samples);
  }

  private preset(channel: number): VolumePreset {
    let vp = this.presets.get(channel);
    if (!vp) {
      vp = { left: 1, right: 1 };
      this.presets.set(channel, vp);
    }
    return vp;
  }

  private makeChannelVolume(left: number, right: number): number[] {
    if (this.swapChannels) [left, right] = [right, left];
    return [f32(f32(left * this.masterVolume) * this.soundEffectVolume), f32(f32(right * this.masterVolume) * this.soundEffectVolume)];
  }

  playSample(channel: number, sample: Uint8Array, size: number, lstart: number, sfreq: number, type: number): void {
    const speed = f32(sfreq / this.baseFreq);
    const step = type === 1 ? 1 : 2;
    const samples = Math.max(0, Math.trunc(size / step));
    const start = lstart < 0 ? samples : Math.trunc(lstart / step);
    const src = new WaveSource(sample, step === 1 ? FMT_UINT8 : FMT_INT16, speed, samples, start);
    const vp = this.preset(channel);
    this.mixer.setTrack(channel, new WaveMixer(src, this.makeChannelVolume(vp.left, vp.right), 1));
  }

  setChannelVolume(channel: number, left: number, right: number): void {
    const vp = this.preset(channel);
    vp.left = f32(left / 32768);
    vp.right = f32(right / 32768);
    this.mixer.visitTrack(channel, (mx) => mx.setChannelVolumesFade(this.makeChannelVolume(vp.left, vp.right), [2e-4, 2e-4]));
  }

  getChannelState(channel: number): boolean {
    return this.mixer.visitTrack(channel, () => undefined);
  }

  getChannelVolume(channel: number): [number, number] {
    const vp = this.preset(channel);
    return [Math.trunc(vp.left * 32768), Math.trunc(vp.right * 32768)];
  }

  muteChannel(channel: number): void {
    this.mixer.visitTrack(channel, (mx) => mx.getSource().stop());
  }

  chanBreakLoop(channel: number): void {
    this.mixer.visitTrack(channel, (mx) => mx.getSource().breakLoop());
  }

  chanBreakExt(channel: number, sizeSample: number): void {
    this.mixer.visitTrack(channel, (mx) => {
      const src = mx.getSource();
      src.breakLoop(lengthInSamples(src.getFormat(), sizeSample));
    });
  }

  setEndOfSongCallback(cb: (() => string | null) | null): void {
    this.endOfSong = cb;
  }

  private copyToMusicBuffer(data: Uint8Array): number {
    const src = this.musicSource;
    if (!src) return 0;
    const rdpos = src.getOutputPositionBytes();
    if (rdpos < 0) return 0;
    const l = src.lengthBytes();
    const space = rdpos < this.musicWritePos ? l - this.musicWritePos : rdpos - this.musicWritePos;
    if (space === 0) return 0;
    const size = Math.min(space, data.length);
    this.musicBuffer.set(data.subarray(0, size), this.musicWritePos);
    this.musicWritePos += size;
    if (this.musicWritePos >= l) this.musicWritePos = 0;
    return size;
  }

  fadeMusic(): void {
    const src = this.musicSource;
    if (!src) return;
    let rdpos = src.getOutputPositionSamples();
    const dv = new DataView(this.musicBuffer.buffer, this.musicBuffer.byteOffset, this.musicBuffer.byteLength);
    const wrsamples = Math.floor(this.musicWritePos / 4);
    const l = src.length();
    const size = f32((rdpos < wrsamples ? 0 : l) + wrsamples - rdpos);
    if (!l) return;
    for (let i = 0; i < size; i++) {
      const fact = f32(f32(size - i) / size);
      dv.setInt16(rdpos * 4, Math.trunc(f32(dv.getInt16(rdpos * 4, true) * fact)), true);
      dv.setInt16(rdpos * 4 + 2, Math.trunc(f32(dv.getInt16(rdpos * 4 + 2, true) * fact)), true);
      rdpos++;
      if (rdpos >= l) rdpos = 0;
    }
  }

  private stopMusic(): void {
    const src = this.musicSource;
    if (src) {
      const l = src.lengthBytes();
      const rdpos = src.getOutputPositionBytes();
      const size = (rdpos < this.musicWritePos ? 0 : l) + this.musicWritePos - rdpos;
      src.stopAfterBytes(size);
    }
    this.musicSource = null;
  }

  createNewMusicTrack(freq: number, buffsize: number): void {
    this.stopMusic();
    const relSpeed = freq / this.baseFreq;
    this.musicBuffer = new Uint8Array(buffsize);
    this.musicSource = new WaveSource(this.musicBuffer, FMT_STEREO_INT16, relSpeed, Math.floor(buffsize / 4), 0);
    const v = this.musicVolume * this.masterVolume;
    this.mixer.setTrack(this.trackId, new WaveMixer(this.musicSource, [v, v], 1));
    this.trackId ^= 1;
    this.musicWritePos = buffsize / 2;
  }

  private loadMusicEx(name: string | null): MusicStream | null {
    if (!name || !this.musicLoader) return null;
    const accept = (stream: MusicStream | null): MusicStream | null => {
      if (!stream) return null;
      const nfo = stream.getInfo();
      return nfo.channels === 2 && nfo.format === 2 ? stream : null;
    };
    const cached = this.musicLoader.get(name);
    if (cached !== undefined) return accept(cached);
    const request = this.musicRequest;
    void this.musicLoader.fetch(name).then((stream) => {
      if (request !== this.musicRequest || this.currentMusic) return;
      this.currentMusic = accept(stream);
      this.startCurrentMusic();
    });
    return null;
  }

  private startCurrentMusic(): void {
    if (!this.currentMusic) return;
    const nfo = this.currentMusic.getInfo();
    this.createNewMusicTrack(nfo.freq, BACK_BUFF_SIZE);
    this.mixBackSound();
  }

  private handleEndOfSong(): void {
    this.currentMusic = null;
    if (this.endOfSong) {
      this.musicRequest++;
      this.currentMusic = this.loadMusicEx(this.endOfSong());
      this.startCurrentMusic();
    }
  }

  prepareVideoSound(mixfreq: number, buffsize: number): void {
    this.createNewMusicTrack(mixfreq, buffsize);
    this.videoSound = true;
  }

  loadNextVideoFrame(data: Uint8Array, xlat: Int16Array, accnums: Int16Array, writepos: { v: number }): boolean {
    const src = this.musicSource;
    if (!src) return true;
    const rdpos = src.getOutputPositionBytes();
    const wrpos = writepos.v;
    const l = src.lengthBytes();
    const space = (rdpos < wrpos ? l : 0) + rdpos - wrpos;
    if (space < data.length * 2) return false;
    const wave = new Int16Array(this.musicBuffer.buffer, this.musicBuffer.byteOffset, this.musicBuffer.byteLength >> 1);
    const w = wrpos >> 1;
    const ls = l >> 1;
    for (let i = 0; i < data.length; i++) {
      const acc = i & 1;
      const v = (xlat[data[i]!]! + accnums[acc]!) << 16 >> 16;
      wave[(w + i) % ls] = v;
      accnums[acc] = v;
    }
    this.musicWritePos = writepos.v = (wrpos + data.length * 2) % l;
    return true;
  }

  doneVideoSound(): void {
    this.videoSound = false;
  }

  mixBackSound(): number {
    if (this.videoSound) return 1;
    for (let guard = 0; guard < 64; guard++) {
      const music = this.currentMusic;
      if (!music) {
        this.stopMusic();
        return 1;
      }
      let data = music.read();
      while (data.length) {
        const sz = this.copyToMusicBuffer(data);
        if (sz === 0) {
          music.putBack(data);
          break;
        }
        data = data.subarray(sz);
        if (!data.length) data = music.read();
      }
      if (data.length) return 1;
      this.handleEndOfSong();
    }
    return 1;
  }

  changeMusic(name: string | null): void {
    if (this.musicSource) {
      this.fadeMusic();
      this.stopMusic();
    }
    this.musicRequest++;
    this.currentMusic = this.loadMusicEx(name);
    this.startCurrentMusic();
  }

  private updateMusicVolume(): void {
    const v = this.musicVolume * this.masterVolume;
    for (let i = 0; i < 2; i++) {
      this.mixer.visitTrack(MUSIC_TRACK_ID_BASE + i, (m) => {
        m.setChannelVolume(0, v);
        m.setChannelVolume(1, v);
      });
    }
  }

  setSndEffect(funct: number, data: number): boolean {
    switch (funct) {
      case SND_PING: break;
      case SND_GFX: this.soundEffectVolume = f32(data / 256); break;
      case SND_MUSIC: this.musicVolume = f32(data / 128); this.updateMusicVolume(); break;
      case SND_GVOLUME: this.masterVolume = f32(data / 512); this.updateMusicVolume(); break;
      case SND_SWAP: this.swapChannels = !!data; break;
      case SND_BASS: this.bassBoost = f32(data / 25); this.mixer.setBass(this.bassBoost); break;
      case SND_TREBL: this.trebleBoost = f32(data / 25); this.mixer.setTreble(this.trebleBoost); break;
      case SND_OUTFILTER: this.outFilter = !!data; break;
      default: return false;
    }
    return true;
  }

  checkSndEffect(funct: number): boolean {
    return funct === SND_PING || funct === SND_GFX || funct === SND_MUSIC || funct === SND_GVOLUME || funct === SND_BASS || funct === SND_TREBL || funct === SND_OUTFILTER;
  }

  getSndEffect(funct: number): number {
    switch (funct) {
      case SND_PING: return 1;
      case SND_GFX: return Math.trunc(this.soundEffectVolume * 256);
      case SND_MUSIC: return Math.trunc(this.musicVolume * 128);
      case SND_GVOLUME: return Math.trunc(this.masterVolume * 512);
      case SND_BASS: return Math.trunc(this.bassBoost * 25);
      case SND_TREBL: return Math.trunc(this.trebleBoost * 25);
      case SND_SWAP: return this.swapChannels ? 1 : 0;
      case SND_OUTFILTER: return this.outFilter ? 1 : 0;
      default: return 0;
    }
  }
}

export interface SoundSettings {
  gvolume: number;
  music: number;
  gfx: number;
  trebl: number;
  bass: number;
  swap: boolean;
}

export function applySoundSettings(device: SoundDevice, s: SoundSettings): void {
  const values: [number, number][] = [[SND_GVOLUME, s.gvolume], [SND_MUSIC, s.music], [SND_GFX, s.gfx], [SND_TREBL, s.trebl], [SND_BASS, s.bass], [SND_SWAP, s.swap ? 1 : 0]];
  for (const [funct, value] of values) if (device.getSndEffect(funct) !== value) device.setSndEffect(funct, value);
}
