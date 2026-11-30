const f32 = Math.fround;

export const FMT_UINT8 = 0;
export const FMT_INT8 = 1;
export const FMT_UINT16 = 2;
export const FMT_INT16 = 3;
export const FMT_STEREO_INT16 = 4;

export type WaveFormat = typeof FMT_UINT8 | typeof FMT_INT8 | typeof FMT_UINT16 | typeof FMT_INT16 | typeof FMT_STEREO_INT16;

export function lengthInSamples(f: WaveFormat, bytes: number): number {
  if (f === FMT_STEREO_INT16) return Math.floor(bytes / 4);
  if (f === FMT_UINT16 || f === FMT_INT16) return Math.floor(bytes / 2);
  return bytes;
}

export function lengthInBytes(f: WaveFormat, samples: number): number {
  if (f === FMT_STEREO_INT16) return samples * 4;
  if (f === FMT_UINT16 || f === FMT_INT16) return samples * 2;
  return samples;
}

export class WaveSource {
  private position = 0;
  private wrapOffset = 0;
  private stopAt = Number.MAX_VALUE;
  private len: number;
  private loopPos: number;

  constructor(
    private readonly wave: Uint8Array,
    private readonly format: WaveFormat,
    private readonly speed: number,
    lenSamples: number,
    loopPos: number,
  ) {
    this.len = lenSamples;
    this.loopPos = Math.min(loopPos, lenSamples);
  }

  getFormat(): WaveFormat {
    return this.format;
  }

  getPlayTime(): number {
    return this.position;
  }

  getOutputPositionSamples(): number {
    if (this.position === 0) return this.len - 1;
    return Math.round(this.wrapPos(this.position - 1));
  }

  getOutputPositionBytes(): number {
    return lengthInBytes(this.format, this.getOutputPositionSamples());
  }

  breakLoop(finalLen?: number): void {
    this.breakLoopFinishAt(finalLen ?? this.len);
  }

  stop(): void {
    this.wrapOffset = this.position - this.len;
    this.loopPos = this.len;
  }

  stopAfterSamples(pos: number): void {
    this.stopAt = this.position + pos;
  }

  stopAfterBytes(pos: number): void {
    this.stopAfterSamples(lengthInSamples(this.format, pos));
  }

  length(): number {
    return this.len;
  }

  lengthBytes(): number {
    return lengthInBytes(this.format, this.len);
  }

  output(fn: (left: number, right: number) => void, samples: number, speed = 1): boolean {
    const spd = f32(speed * this.speed);
    const stereo = this.format === FMT_STEREO_INT16;
    for (let i = 0; i < samples; i++) {
      if (this.position >= this.stopAt) return i > 0;
      const p = this.wrapPos(this.position - this.wrapOffset);
      const sp = Math.trunc(p);
      const fp = f32(p - sp);
      const s1 = Math.trunc(this.wrapPos(sp));
      const s2 = Math.trunc(this.wrapPos(sp + 1));
      if (s1 === s2) return i > 0;
      if (stereo) fn(this.sampleAt(s1 * 2), this.sampleAt(s2 * 2 + 1));
      else {
        const a = this.sampleAt(s1);
        const b = this.sampleAt(s2);
        fn(f32(a + f32(f32(b - a) * fp)), 0);
      }
      this.position = this.position + spd;
    }
    return samples > 0;
  }

  private sampleAt(index: number): number {
    const w = this.wave;
    switch (this.format) {
      case FMT_UINT8: return f32(f32((w[index] ?? 128) / 128) - 1);
      case FMT_INT8: return f32((((w[index] ?? 0) << 24) >> 24) / 128);
      case FMT_UINT16: return f32(f32(((w[index * 2] ?? 0) | ((w[index * 2 + 1] ?? 128) << 8)) / 32768) - 1);
      default: return f32(((((w[index * 2] ?? 0) | ((w[index * 2 + 1] ?? 0) << 8)) << 16) >> 16) / 32768);
    }
  }

  private wrapPos(position: number): number {
    if (position >= this.len) {
      if (this.loopPos === this.len) position = this.len - 1;
      else position = ((position - this.len) % (this.len - this.loopPos)) + this.loopPos;
    }
    return position;
  }

  private breakLoopFinishAt(position: number): void {
    const adj = this.wrapPos(this.position);
    this.wrapOffset = this.position - adj;
    this.loopPos = this.len = position;
  }
}

export class WaveMixer {
  private volume: number[];
  private targetVolume = [0, 0];
  private volumeChange = [0, 0];
  private volumeFade = false;

  constructor(
    private readonly src: WaveSource,
    volumes: readonly number[] = [0, 0],
    private speed = 1,
  ) {
    this.volume = volumes.map(f32);
  }

  outputMix(buffer: Float32Array, samplesCount: number): boolean {
    const vol = [...this.volume];
    const speed = this.speed;
    let ch = false;
    const fade = (c: number): void => {
      let d = f32((this.targetVolume[c] ?? 0) - (this.volume[c] ?? 0));
      const change = this.volumeChange[c] ?? 0;
      if (d > 0) {
        d = Math.min(d, change);
        ch = true;
      } else if (d < 0) {
        d = Math.max(d, -change);
        ch = true;
      }
      this.volume[c] = f32((this.volume[c] ?? 0) + d);
    };
    const stereo = this.src.getFormat() === FMT_STEREO_INT16;
    const v0 = vol[0] ?? 0;
    const v1 = vol[1] ?? 0;
    let iter = 0;
    const playing = this.src.output((left, right) => {
      if (stereo) {
        if (this.volumeFade) {
          fade(0);
          fade(1);
        }
        buffer[iter] = f32((buffer[iter] ?? 0) + f32(left * v0));
        iter++;
        buffer[iter] = f32((buffer[iter] ?? 0) + f32(right * v1));
        iter++;
      } else {
        if (this.volumeFade) fade(0);
        buffer[iter] = f32(f32(left * v0) + (buffer[iter] ?? 0));
        iter++;
        if (this.volumeFade) fade(1);
        buffer[iter] = f32(f32(left * v1) + (buffer[iter] ?? 0));
        iter++;
      }
    }, samplesCount, speed);
    this.volumeFade = ch;
    return playing;
  }

  setChannelVolumes(volumes: readonly number[]): void {
    this.volume = volumes.map(f32);
  }

  setChannelVolumesFade(volumes: readonly number[], changeSpeed: readonly number[]): void {
    this.volumeFade = true;
    this.targetVolume = volumes.map(f32);
    this.volumeChange = changeSpeed.map(f32);
  }

  setChannelVolume(channel: number, volume: number): void {
    if (channel >= 0 && channel < 2) this.volume[channel] = f32(volume);
  }

  getChannelVolumes(): readonly number[] {
    return this.volume;
  }

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  getSource(): WaveSource {
    return this.src;
  }
}

const PI = f32(3.1415926535);

export class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private z1 = 0;
  private z2 = 0;

  setLowShelf(gainDB: number, cutoff: number, sampleRate: number): void {
    const A = f32(Math.pow(10, f32(gainDB / 40)));
    const omega = f32(f32(f32(2 * PI) * cutoff) / sampleRate);
    const sn = f32(Math.sin(omega));
    const cs = f32(Math.cos(omega));
    const alpha = f32(f32(sn / 2) * f32(Math.sqrt(f32(f32(f32(A + f32(1 / A)) * 0) + 2))));
    const sa = f32(f32(2 * f32(Math.sqrt(A))) * alpha);
    const b0 = f32(A * f32(f32(f32(A + 1) - f32(f32(A - 1) * cs)) + sa));
    const b1 = f32(f32(2 * A) * f32(f32(A - 1) - f32(f32(A + 1) * cs)));
    const b2 = f32(A * f32(f32(f32(A + 1) - f32(f32(A - 1) * cs)) - sa));
    const a0 = f32(f32(f32(A + 1) + f32(f32(A - 1) * cs)) + sa);
    const a1 = f32(-2 * f32(f32(A - 1) + f32(f32(A + 1) * cs)));
    const a2 = f32(f32(f32(A + 1) + f32(f32(A - 1) * cs)) - sa);
    this.setCoefficients(b0, b1, b2, a0, a1, a2);
  }

  setHighShelf(gainDB: number, cutoff: number, sampleRate: number): void {
    const A = f32(Math.pow(10, f32(gainDB / 40)));
    const omega = f32(f32(f32(2 * PI) * cutoff) / sampleRate);
    const sn = f32(Math.sin(omega));
    const cs = f32(Math.cos(omega));
    const alpha = f32(f32(sn / 2) * f32(Math.sqrt(f32(f32(f32(A + f32(1 / A)) * 0) + 2))));
    const sa = f32(f32(2 * f32(Math.sqrt(A))) * alpha);
    const b0 = f32(A * f32(f32(f32(A + 1) + f32(f32(A - 1) * cs)) + sa));
    const b1 = f32(f32(-2 * A) * f32(f32(A - 1) + f32(f32(A + 1) * cs)));
    const b2 = f32(A * f32(f32(f32(A + 1) + f32(f32(A - 1) * cs)) - sa));
    const a0 = f32(f32(f32(A + 1) - f32(f32(A - 1) * cs)) + sa);
    const a1 = f32(2 * f32(f32(A - 1) - f32(f32(A + 1) * cs)));
    const a2 = f32(f32(f32(A + 1) - f32(f32(A - 1) * cs)) - sa);
    this.setCoefficients(b0, b1, b2, a0, a1, a2);
  }

  process(input: number): number {
    const out = f32(f32(this.b0 * input) + this.z1);
    this.z1 = f32(f32(f32(this.b1 * input) - f32(this.a1 * out)) + this.z2);
    this.z2 = f32(f32(this.b2 * input) - f32(this.a2 * out));
    return out;
  }

  reset(): void {
    this.z1 = this.z2 = 0;
  }

  private setCoefficients(b0: number, b1: number, b2: number, a0: number, a1: number, a2: number): void {
    this.b0 = f32(b0 / a0);
    this.b1 = f32(b1 / a0);
    this.b2 = f32(b2 / a0);
    this.a1 = f32(a1 / a0);
    this.a2 = f32(a2 / a0);
    this.z1 = this.z2 = 0;
  }
}

export class BassTrebleFilter {
  private readonly bassCutoff = 200;
  private readonly trebleCutoff = 2000;
  private readonly lowShelf = new Biquad();
  private readonly highShelf = new Biquad();

  constructor(
    private sampleRate = 44100,
    private bassDB = 0,
    private trebleDB = 0,
  ) {
    this.lowShelf.setLowShelf(bassDB, this.bassCutoff, sampleRate);
    this.highShelf.setHighShelf(trebleDB, this.trebleCutoff, sampleRate);
  }

  setBass(bassDB: number): void {
    this.bassDB = bassDB;
    this.lowShelf.setLowShelf(bassDB, this.bassCutoff, this.sampleRate);
  }

  setTreble(trebleDB: number): void {
    this.trebleDB = trebleDB;
    this.highShelf.setHighShelf(trebleDB, this.trebleCutoff, this.sampleRate);
  }

  setSampleFreq(freq: number): void {
    this.sampleRate = freq;
    this.lowShelf.setLowShelf(this.bassDB, this.bassCutoff, freq);
    this.highShelf.setHighShelf(this.trebleDB, this.trebleCutoff, freq);
  }

  processBuffer(buffer: Float32Array, numSamples: number, channels: number, channelId: number): void {
    for (let i = 0; i < numSamples; i++) {
      const at = i * channels + channelId;
      buffer[at] = this.highShelf.process(this.lowShelf.process(buffer[at] ?? 0));
    }
  }

  processSample(sample: number): number {
    return this.highShelf.process(this.lowShelf.process(sample));
  }
}

interface Track {
  trackID: number;
  wave: WaveMixer;
}

export class SoundMixer {
  private readonly tracks: Track[] = [];
  private readonly filters = [new BassTrebleFilter(), new BassTrebleFilter()];
  private clipFactor = 1;
  calls = 0;

  mixToBuffer(buffer: Float32Array, samplesLen: number): void {
    for (let i = 0; i < this.tracks.length; i++) {
      const t = this.tracks[i]!;
      const playing = t.wave.outputMix(buffer, samplesLen);
      if (!playing) {
        const b = this.tracks[this.tracks.length - 1]!;
        if (b !== t) {
          this.tracks[i] = b;
          this.tracks[this.tracks.length - 1] = t;
        }
        this.tracks.pop();
        i--;
      }
    }
    this.filters.forEach((flt, idx) => flt.processBuffer(buffer, samplesLen, 2, idx));
    for (let i = 0; i < samplesLen * 2; i++) {
      let f = f32((buffer[i] ?? 0) * this.clipFactor);
      if (f > 1) {
        this.clipFactor = f32(this.clipFactor * f32(this.clipFactor / f));
        f = 1;
      } else if (f < -1) {
        this.clipFactor = f32(this.clipFactor * f32(-this.clipFactor / f));
        f = -1;
      }
      buffer[i] = f;
    }
    this.calls++;
    if (this.clipFactor < 1) this.clipFactor = f32(this.clipFactor * f32(1.001));
  }

  setMixFreq(freq: number): void {
    for (const flt of this.filters) flt.setSampleFreq(freq);
  }

  setBass(val: number): void {
    for (const flt of this.filters) flt.setBass(val);
  }

  setTreble(val: number): void {
    for (const flt of this.filters) flt.setTreble(val);
  }

  visitTrack(trackID: number, fn: (wave: WaveMixer) => void): boolean {
    const t = this.tracks.find((x) => x.trackID === trackID);
    if (!t) return false;
    fn(t.wave);
    return true;
  }

  setTrack(trackID: number, wave: WaveMixer): void {
    const t = this.tracks.find((x) => x.trackID === trackID);
    if (t) t.wave = wave;
    else this.tracks.push({ trackID, wave });
  }

  trackIds(): number[] {
    return this.tracks.map((t) => t.trackID);
  }
}
