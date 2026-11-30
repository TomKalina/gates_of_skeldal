import { MusStream, type MusicStream } from './mus';
import type { MusicLoader, SoundDevice } from './sound-device';

export const MIX_FREQ = 44100;
export const MIX_SAMPLES = 1024;
export const IDLE_PUMP_MS = 20;

export interface WebAudioHandle {
  context(): AudioContext | null;
}

export function mixToOutputs(device: SoundDevice, mixBuffer: Float32Array, left: Float32Array, right: Float32Array): void {
  const samples = left.length;
  device.mixBackSound();
  device.mix(mixBuffer, samples);
  for (let i = 0; i < samples; i++) {
    left[i] = mixBuffer[i * 2] ?? 0;
    right[i] = mixBuffer[i * 2 + 1] ?? 0;
  }
}

export function attachWebAudio(device: SoundDevice, target: Window = window): WebAudioHandle {
  let ctx: AudioContext | null = null;
  const start = (): void => {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return;
    }
    try {
      ctx = new AudioContext({ sampleRate: MIX_FREQ });
    } catch {
      ctx = new AudioContext();
    }
    device.setMixFreq(ctx.sampleRate);
    const node = ctx.createScriptProcessor(MIX_SAMPLES, 0, 2);
    const mixBuffer = new Float32Array(MIX_SAMPLES * 2);
    node.onaudioprocess = (e) => mixToOutputs(device, mixBuffer, e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1));
    node.connect(ctx.destination);
    if (ctx.state === 'suspended') void ctx.resume();
  };
  for (const type of ['pointerdown', 'keydown', 'touchstart'] as const) target.addEventListener(type, start, { capture: true });
  const idleLeft = new Float32Array(MIX_SAMPLES);
  const idleRight = new Float32Array(MIX_SAMPLES);
  const idleBuffer = new Float32Array(MIX_SAMPLES * 2);
  let last = performance.now();
  target.setInterval(() => {
    const now = performance.now();
    const elapsed = now - last;
    last = now;
    if (ctx?.state === 'running') return;
    let samples = Math.min(Math.round((elapsed * device.baseFreq) / 1000), MIX_SAMPLES * 8);
    while (samples > 0) {
      const n = Math.min(samples, MIX_SAMPLES);
      mixToOutputs(device, idleBuffer, idleLeft.subarray(0, n), idleRight.subarray(0, n));
      samples -= n;
    }
  }, IDLE_PUMP_MS);
  return { context: () => ctx };
}

export function createMusicLoader(fetchBytes: (name: string) => Promise<Uint8Array | null>, keep = 3): MusicLoader & { missing: Set<string> } {
  const cache = new Map<string, Uint8Array | null>();
  const pending = new Map<string, Promise<Uint8Array | null>>();
  const missing = new Set<string>();
  const open = (bytes: Uint8Array | null): MusicStream | null => {
    if (!bytes) return null;
    try {
      return new MusStream(bytes);
    } catch {
      return null;
    }
  };
  const remember = (key: string, bytes: Uint8Array | null): void => {
    cache.delete(key);
    cache.set(key, bytes);
    if (!bytes) missing.add(key);
    while (cache.size > keep) cache.delete(cache.keys().next().value!);
  };
  return {
    missing,
    get(name) {
      const key = name.toUpperCase();
      if (!cache.has(key)) return undefined;
      return open(cache.get(key) ?? null);
    },
    fetch(name) {
      const key = name.toUpperCase();
      let p = pending.get(key);
      if (!p) {
        p = fetchBytes(key).catch(() => null).then((bytes) => {
          pending.delete(key);
          remember(key, bytes);
          return bytes;
        });
        pending.set(key, p);
      }
      return p.then(open);
    },
  };
}
