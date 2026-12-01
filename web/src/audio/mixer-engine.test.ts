import { describe, expect, it } from 'vitest';
import { MixerEngine, type MixerMessage } from './mixer-engine';
import type { MusicStream } from './mus';
import { SoundDevice } from './sound-device';

function stream(frames: number, blocks: number): MusicStream {
  let left = blocks;
  let back: Uint8Array | null = null;
  let n = 0;
  return {
    getInfo: () => ({ freq: 22050, channels: 2, format: 2 }),
    read() {
      if (back) {
        const b = back;
        back = null;
        return b;
      }
      if (!left) return new Uint8Array(0);
      left--;
      const out = new Int16Array(frames * 2);
      for (let i = 0; i < out.length; i++) out[i] = ((n++ * 37) % 2000) - 1000;
      return new Uint8Array(out.buffer);
    },
    putBack(data) {
      back = data;
    },
  };
}

function device(): SoundDevice {
  const d = new SoundDevice();
  d.musicLoader = { get: () => stream(4096, 40), fetch: () => Promise.resolve(stream(4096, 40)) };
  return d;
}

function sample(): Uint8Array {
  const s = new Uint8Array(3000);
  for (let i = 0; i < s.length; i++) s[i] = (i * 13) & 0xff;
  return s;
}

function script(d: SoundDevice, s: Uint8Array): void {
  d.changeMusic('TRACK01.MUS');
  d.playSample(0, s, s.length, -1, 11025, 1);
  d.playSample(1, s, s.length, 100, 22050, 1);
  d.setChannelVolume(1, 16000, 8000);
}

describe('MixerEngine', () => {
  it('mixes the same samples as the in-thread SoundDevice when driven through the link', () => {
    const s = sample();
    const local = device();
    script(local, s);
    const engine = new MixerEngine();
    const remote = device();
    const queue: MixerMessage[] = [];
    remote.attachLink({ post: (m) => queue.push(m) });
    script(remote, s);
    const a = new Float32Array(2048);
    const b = new Float32Array(2048);
    for (let block = 0; block < 6; block++) {
      while (queue.length) engine.receive(queue.shift()!);
      local.mixBackSound();
      local.mix(a, 1024);
      engine.mix(b, 1024);
      remote.receiveReport(engine.report());
      expect(Array.from(b)).toEqual(Array.from(a));
      expect([remote.getChannelState(0), remote.getChannelState(1)]).toEqual([local.getChannelState(0), local.getChannelState(1)]);
    }
  });

  it('keeps a just played channel busy until the engine reports it', () => {
    const remote = device();
    const engine = new MixerEngine();
    const queue: MixerMessage[] = [];
    remote.attachLink({ post: (m) => queue.push(m) });
    remote.receiveReport(engine.report());
    const s = sample();
    remote.playSample(3, s, s.length, -1, 11025, 1);
    remote.receiveReport(engine.report());
    expect(remote.getChannelState(3)).toBe(true);
    while (queue.length) engine.receive(queue.shift()!);
    remote.receiveReport(engine.report());
    expect(remote.getChannelState(3)).toBe(true);
    remote.muteChannel(3);
    while (queue.length) engine.receive(queue.shift()!);
    engine.mix(new Float32Array(2048), 1024);
    remote.receiveReport(engine.report());
    expect(remote.getChannelState(3)).toBe(false);
  });
});
