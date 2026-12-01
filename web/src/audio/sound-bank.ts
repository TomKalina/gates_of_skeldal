import { decodeWav } from './wav';
import { pcm16ToAudioBuffer } from './playback';

export class SoundBank {
  private ctx: AudioContext | null = null;
  private readonly cache = new Map<string, AudioBuffer | null>();
  volumeScale = 1;

  constructor(private readonly load: (name: string) => Uint8Array | null) {}

  private readonly tracks = new Map<number, AudioBufferSourceNode>();

  playTrack(track: number, name: string, volume: number, loop: boolean): void {
    if (this.tracks.has(track)) return;
    const src = this.play(name, volume, loop);
    if (!src) return;
    this.tracks.set(track, src);
    src.onended = () => {
      if (this.tracks.get(track) === src) this.tracks.delete(track);
    };
  }

  stopTrack(track: number): void {
    const src = this.tracks.get(track);
    if (!src) return;
    src.loop = false;
    this.tracks.delete(track);
  }

  play(name: string, volume = 1, loop = false): AudioBufferSourceNode | undefined {
    volume *= this.volumeScale;
    if (volume <= 0 || typeof AudioContext === 'undefined') return undefined;
    this.ctx ??= new AudioContext();
    const ctx = this.ctx;
    const key = name.toUpperCase();
    let buffer = this.cache.get(key);
    if (buffer === undefined) {
      const raw = this.load(key);
      buffer = null;
      if (raw) {
        try {
          const wav = decodeWav(raw);
          buffer = pcm16ToAudioBuffer(ctx, toPcm16(wav.data, wav.format.bps / Math.max(1, wav.format.freq * wav.format.chans)), wav.format.chans, wav.format.freq);
        } catch {
          buffer = null;
        }
      }
      this.cache.set(key, buffer);
    }
    if (!buffer) return undefined;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(1, volume);
    src.connect(gain).connect(ctx.destination);
    src.start();
    return src;
  }
}

export function parseSoundTable(data: Uint8Array): string[] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let count = view.getInt32(0, true);
  const names: string[] = [];
  let pos = 4;
  while (count-- > 0 && pos < data.length) {
    let end = pos;
    while (end < data.length && data[end] !== 0) end++;
    names.push(new TextDecoder('latin1').decode(data.subarray(pos, end)));
    pos = end + 1;
  }
  return names;
}

export function createSoundTable(table: string[], entries: readonly string[]): void {
  entries.forEach((name, i) => {
    if (name) table[i] = name;
  });
}

function toPcm16(data: Uint8Array, bytesPerSample: number): Int16Array {
  if (bytesPerSample >= 2) return new Int16Array(data.buffer.slice(data.byteOffset, data.byteOffset + (data.byteLength & ~1)));
  const out = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = ((data[i] ?? 128) - 128) << 8;
  return out;
}
