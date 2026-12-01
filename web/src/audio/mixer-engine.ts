import { lengthInSamples, SoundMixer, WaveMixer, WaveSource, type WaveFormat } from './mixer';

export type MixerCommand =
  | { op: 'freq'; freq: number }
  | { op: 'sample'; id: number; data: Uint8Array }
  | { op: 'play'; ch: number; id: number; format: WaveFormat; speed: number; samples: number; start: number; vol: number[] }
  | { op: 'fade'; ch: number; vol: number[] }
  | { op: 'stop'; ch: number }
  | { op: 'breakLoop'; ch: number; bytes?: number }
  | { op: 'music'; trackId: number; buffsize: number; format: WaveFormat; speed: number; vol: number; writePos: number }
  | { op: 'musicWrite'; offset: number; data: Uint8Array; writePos: number }
  | { op: 'musicFade' }
  | { op: 'musicStop' }
  | { op: 'musicVolume'; trackIds: number[]; v: number }
  | { op: 'bass'; v: number }
  | { op: 'treble'; v: number };

export interface MixerMessage {
  seq: number;
  cmd: MixerCommand;
}

export interface MixerReport {
  seq: number;
  active: number[];
  musicGen: number;
  musicRead: number;
}

export const MIXER_PROCESSOR = 'skeldal-mixer';

const f32 = Math.fround;

export class MixerEngine {
  readonly mixer = new SoundMixer();
  private readonly samples = new Map<number, Uint8Array>();
  private musicBuffer = new Uint8Array(0);
  private musicSource: WaveSource | null = null;
  private musicWritePos = 0;
  private musicGen = 0;
  private seq = 0;

  receive(msg: MixerMessage): void {
    this.seq = msg.seq;
    this.apply(msg.cmd);
  }

  apply(cmd: MixerCommand): void {
    switch (cmd.op) {
      case 'freq':
        this.mixer.setMixFreq(cmd.freq);
        break;
      case 'sample':
        this.samples.set(cmd.id, cmd.data);
        break;
      case 'play': {
        const data = this.samples.get(cmd.id);
        if (!data) break;
        const src = new WaveSource(data, cmd.format, cmd.speed, cmd.samples, cmd.start);
        this.mixer.setTrack(cmd.ch, new WaveMixer(src, cmd.vol, 1));
        break;
      }
      case 'fade':
        this.mixer.visitTrack(cmd.ch, (mx) => mx.setChannelVolumesFade(cmd.vol, [2e-4, 2e-4]));
        break;
      case 'stop':
        this.mixer.visitTrack(cmd.ch, (mx) => mx.getSource().stop());
        break;
      case 'breakLoop':
        this.mixer.visitTrack(cmd.ch, (mx) => {
          const src = mx.getSource();
          if (cmd.bytes === undefined) src.breakLoop();
          else src.breakLoop(lengthInSamples(src.getFormat(), cmd.bytes));
        });
        break;
      case 'music':
        this.stopMusic();
        this.musicBuffer = new Uint8Array(cmd.buffsize);
        this.musicSource = new WaveSource(this.musicBuffer, cmd.format, cmd.speed, Math.floor(cmd.buffsize / 4), 0);
        this.mixer.setTrack(cmd.trackId, new WaveMixer(this.musicSource, [cmd.vol, cmd.vol], 1));
        this.musicWritePos = cmd.writePos;
        this.musicGen++;
        break;
      case 'musicWrite':
        this.musicBuffer.set(cmd.data.subarray(0, Math.max(0, this.musicBuffer.length - cmd.offset)), cmd.offset);
        this.musicWritePos = cmd.writePos;
        break;
      case 'musicFade':
        this.fadeMusic();
        break;
      case 'musicStop':
        this.stopMusic();
        break;
      case 'musicVolume':
        for (const id of cmd.trackIds) {
          this.mixer.visitTrack(id, (m) => {
            m.setChannelVolume(0, cmd.v);
            m.setChannelVolume(1, cmd.v);
          });
        }
        break;
      case 'bass':
        this.mixer.setBass(cmd.v);
        break;
      case 'treble':
        this.mixer.setTreble(cmd.v);
        break;
    }
  }

  private fadeMusic(): void {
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

  mix(out: Float32Array, samples: number): void {
    out.fill(0, 0, samples * 2);
    this.mixer.mixToBuffer(out, samples);
  }

  report(): MixerReport {
    return { seq: this.seq, active: this.mixer.trackIds(), musicGen: this.musicGen, musicRead: this.musicSource ? this.musicSource.getOutputPositionBytes() : -1 };
  }
}
