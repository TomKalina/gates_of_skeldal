import { MIXER_PROCESSOR, type MixerMessage, type MixerReport } from './mixer-engine';
import { MusStream, type MusicStream } from './mus';
import type { MixerLink, MusicLoader, SoundDevice } from './sound-device';
import mixerWorkletUrl from './worklet/mixer-worklet.ts?worker&url';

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

export function workletLink(port: MessagePort): MixerLink {
  let queue: MixerMessage[] = [];
  return {
    post(msg) {
      if (!queue.length) {
        queueMicrotask(() => {
          const batch = queue;
          queue = [];
          port.postMessage(batch);
        });
      }
      queue.push(msg);
    },
  };
}

async function attachWorklet(device: SoundDevice, ctx: AudioContext): Promise<boolean> {
  try {
    await ctx.audioWorklet.addModule(mixerWorkletUrl);
    const node = new AudioWorkletNode(ctx, MIXER_PROCESSOR, { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    node.port.onmessage = (e: MessageEvent<MixerReport>) => device.receiveReport(e.data);
    device.attachLink(workletLink(node.port));
    node.connect(ctx.destination);
    return true;
  } catch {
    return false;
  }
}

function attachScriptProcessor(device: SoundDevice, ctx: AudioContext): void {
  const node = ctx.createScriptProcessor(MIX_SAMPLES, 0, 2);
  const mixBuffer = new Float32Array(MIX_SAMPLES * 2);
  node.onaudioprocess = (e) => mixToOutputs(device, mixBuffer, e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1));
  node.connect(ctx.destination);
}

export function attachWebAudio(device: SoundDevice, target: Window = window): WebAudioHandle {
  let ctx: AudioContext | null = null;
  let output = false;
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
    const c = ctx;
    device.setMixFreq(c.sampleRate);
    if (typeof AudioWorkletNode !== 'undefined' && c.audioWorklet) {
      void attachWorklet(device, c).then((ok) => {
        if (!ok) attachScriptProcessor(device, c);
        output = true;
      });
    } else {
      attachScriptProcessor(device, c);
      output = true;
    }
    if (c.state === 'suspended') void c.resume();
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
    if (output && ctx?.state === 'running') return;
    let samples = Math.min(Math.round((elapsed * device.baseFreq) / 1000), MIX_SAMPLES * 8);
    while (samples > 0) {
      const n = Math.min(samples, MIX_SAMPLES);
      mixToOutputs(device, idleBuffer, idleLeft.subarray(0, n), idleRight.subarray(0, n));
      samples -= n;
    }
  }, IDLE_PUMP_MS);
  return { context: () => ctx };
}

export function createMusicLoader(fetchBytes: (name: string) => Promise<Uint8Array | null>, keep = 3): MusicLoader & { missing: Set<string>; prefetch(group: string, names: readonly string[]): Promise<void> } {
  const cache = new Map<string, Uint8Array | null>();
  const pinned = new Map<string, Map<string, Uint8Array | null>>();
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
  const load = (key: string): Promise<Uint8Array | null> => {
    for (const group of pinned.values()) if (group.has(key)) return Promise.resolve(group.get(key) ?? null);
    if (cache.has(key)) return Promise.resolve(cache.get(key) ?? null);
    let p = pending.get(key);
    if (!p) {
      p = fetchBytes(key).catch(() => null).then((bytes) => {
        pending.delete(key);
        remember(key, bytes);
        return bytes;
      });
      pending.set(key, p);
    }
    return p;
  };
  return {
    missing,
    get(name) {
      const key = name.toUpperCase();
      for (const group of pinned.values()) if (group.has(key)) return open(group.get(key) ?? null);
      if (!cache.has(key)) return undefined;
      return open(cache.get(key) ?? null);
    },
    fetch(name) {
      return load(name.toUpperCase()).then(open);
    },
    async prefetch(groupName, names) {
      const group = new Map<string, Uint8Array | null>();
      pinned.set(groupName, group);
      await Promise.all(names.map(async (name) => {
        const key = name.toUpperCase();
        const bytes = await load(key);
        if (pinned.get(groupName) === group) group.set(key, bytes);
      }));
    },
  };
}
