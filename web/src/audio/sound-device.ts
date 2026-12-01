import { FMT_INT16, FMT_STEREO_INT16, FMT_UINT8, SoundMixer, WaveMixer, WaveSource, lengthInSamples } from './mixer';
import type { MixerCommand, MixerMessage, MixerReport } from './mixer-engine';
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
  prefetch?(group: string, names: readonly string[]): Promise<void>;
}

export interface MixerLink {
  post(msg: MixerMessage): void;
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
  private link: MixerLink | null = null;
  private seq = 0;
  private remoteActive = new Set<number>();
  private readonly pendingPlays = new Map<number, number>();
  private remoteRead = -1;
  private remoteGen = 0;
  private musicGen = 0;
  private sampleIds = new WeakMap<Uint8Array, number>();
  private nextSampleId = 1;
  private musicTrack: { trackId: number; buffsize: number; speed: number } | null = null;

  attachLink(link: MixerLink): void {
    this.link = link;
    this.seq = 0;
    this.remoteActive = new Set();
    this.pendingPlays.clear();
    this.remoteRead = -1;
    this.remoteGen = 0;
    this.musicGen = 0;
    this.sampleIds = new WeakMap();
    this.send({ op: 'freq', freq: this.baseFreq });
    this.send({ op: 'bass', v: this.bassBoost });
    this.send({ op: 'treble', v: this.trebleBoost });
    const t = this.musicTrack;
    if (this.musicSource && t) {
      this.send({ op: 'music', trackId: t.trackId, buffsize: t.buffsize, format: FMT_STEREO_INT16, speed: t.speed, vol: this.musicVolume * this.masterVolume, writePos: this.musicWritePos });
      this.musicGen++;
      this.send({ op: 'musicWrite', offset: 0, data: this.musicBuffer.slice(), writePos: this.musicWritePos });
    }
  }

  receiveReport(r: MixerReport): void {
    this.remoteActive = new Set(r.active);
    for (const [ch, seq] of this.pendingPlays) if (seq <= r.seq) this.pendingPlays.delete(ch);
    this.remoteRead = r.musicRead;
    this.remoteGen = r.musicGen;
    this.mixBackSound();
  }

  private send(cmd: MixerCommand): number {
    this.seq++;
    this.link?.post({ seq: this.seq, cmd });
    return this.seq;
  }

  private musicReadPos(src: WaveSource): number {
    if (this.link && this.remoteGen === this.musicGen) return this.remoteRead;
    return src.getOutputPositionBytes();
  }

  private sendMusicWrite(offset: number, length: number): void {
    if (!this.link || length <= 0) return;
    this.send({ op: 'musicWrite', offset, data: this.musicBuffer.slice(offset, offset + length), writePos: this.musicWritePos });
  }

  setMixFreq(freq: number): void {
    this.baseFreq = f32(freq);
    this.mixer.setMixFreq(freq);
    if (this.link) this.send({ op: 'freq', freq: this.baseFreq });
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
    const vp = this.preset(channel);
    if (this.link) {
      let id = this.sampleIds.get(sample);
      if (id === undefined) {
        id = this.nextSampleId++;
        this.sampleIds.set(sample, id);
        this.send({ op: 'sample', id, data: sample.slice() });
      }
      this.pendingPlays.set(channel, this.send({ op: 'play', ch: channel, id, format: step === 1 ? FMT_UINT8 : FMT_INT16, speed, samples, start, vol: this.makeChannelVolume(vp.left, vp.right) }));
      return;
    }
    const src = new WaveSource(sample, step === 1 ? FMT_UINT8 : FMT_INT16, speed, samples, start);
    this.mixer.setTrack(channel, new WaveMixer(src, this.makeChannelVolume(vp.left, vp.right), 1));
  }

  setChannelVolume(channel: number, left: number, right: number): void {
    const vp = this.preset(channel);
    vp.left = f32(left / 32768);
    vp.right = f32(right / 32768);
    if (this.link) {
      this.send({ op: 'fade', ch: channel, vol: this.makeChannelVolume(vp.left, vp.right) });
      return;
    }
    this.mixer.visitTrack(channel, (mx) => mx.setChannelVolumesFade(this.makeChannelVolume(vp.left, vp.right), [2e-4, 2e-4]));
  }

  getChannelState(channel: number): boolean {
    if (this.link) return this.remoteActive.has(channel) || this.pendingPlays.has(channel);
    return this.mixer.visitTrack(channel, () => undefined);
  }

  getChannelVolume(channel: number): [number, number] {
    const vp = this.preset(channel);
    return [Math.trunc(vp.left * 32768), Math.trunc(vp.right * 32768)];
  }

  muteChannel(channel: number): void {
    if (this.link) {
      this.send({ op: 'stop', ch: channel });
      return;
    }
    this.mixer.visitTrack(channel, (mx) => mx.getSource().stop());
  }

  chanBreakLoop(channel: number): void {
    if (this.link) {
      this.send({ op: 'breakLoop', ch: channel });
      return;
    }
    this.mixer.visitTrack(channel, (mx) => mx.getSource().breakLoop());
  }

  chanBreakExt(channel: number, sizeSample: number): void {
    if (this.link) {
      this.send({ op: 'breakLoop', ch: channel, bytes: sizeSample });
      return;
    }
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
    const rdpos = this.musicReadPos(src);
    if (rdpos < 0) return 0;
    const l = src.lengthBytes();
    const space = rdpos < this.musicWritePos ? l - this.musicWritePos : rdpos - this.musicWritePos;
    if (space === 0) return 0;
    const size = Math.min(space, data.length);
    this.musicBuffer.set(data.subarray(0, size), this.musicWritePos);
    const offset = this.musicWritePos;
    this.musicWritePos += size;
    if (this.musicWritePos >= l) this.musicWritePos = 0;
    this.sendMusicWrite(offset, size);
    return size;
  }

  fadeMusic(): void {
    const src = this.musicSource;
    if (!src) return;
    if (this.link) {
      this.send({ op: 'musicFade' });
      return;
    }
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
    if (src && this.link) this.send({ op: 'musicStop' });
    else if (src) {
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
    this.musicTrack = { trackId: this.trackId, buffsize, speed: relSpeed };
    if (this.link) {
      this.send({ op: 'music', trackId: this.trackId, buffsize, format: FMT_STEREO_INT16, speed: relSpeed, vol: v, writePos: buffsize / 2 });
      this.musicGen++;
    } else this.mixer.setTrack(this.trackId, new WaveMixer(this.musicSource, [v, v], 1));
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
    const rdpos = this.musicReadPos(src);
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
    const first = Math.min(data.length * 2, l - wrpos);
    this.sendMusicWrite(wrpos, first);
    this.sendMusicWrite(0, data.length * 2 - first);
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
    if (this.link) {
      this.send({ op: 'musicVolume', trackIds: [MUSIC_TRACK_ID_BASE, MUSIC_TRACK_ID_BASE + 1], v });
      return;
    }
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
      case SND_BASS: this.bassBoost = f32(data / 25); this.mixer.setBass(this.bassBoost); if (this.link) this.send({ op: 'bass', v: this.bassBoost }); break;
      case SND_TREBL: this.trebleBoost = f32(data / 25); this.mixer.setTreble(this.trebleBoost); if (this.link) this.send({ op: 'treble', v: this.trebleBoost }); break;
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
