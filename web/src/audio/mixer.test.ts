import { describe, expect, it } from 'vitest';
import { BassTrebleFilter, Biquad, FMT_INT16, FMT_STEREO_INT16, FMT_UINT8, SoundMixer, WaveMixer, WaveSource } from './mixer';

function int16Bytes(values: number[]): Uint8Array {
  const out = new Uint8Array(values.length * 2);
  const dv = new DataView(out.buffer);
  values.forEach((v, i) => dv.setInt16(i * 2, v, true));
  return out;
}

function collect(src: WaveSource, n: number, speed = 1): { values: number[]; playing: boolean } {
  const values: number[] = [];
  const playing = src.output((l) => values.push(l), n, speed);
  return { values, playing };
}

describe('WaveSource', () => {
  it('interpolates uint8 samples linearly and stops at the last sample', () => {
    const src = new WaveSource(new Uint8Array([128, 255, 0]), FMT_UINT8, 0.5, 3, 3);
    const r = collect(src, 8);
    expect(r.values).toEqual([0, Math.fround(0.49609375), Math.fround(0.9921875), Math.fround(0.49609375 - 0.5)]);
    expect(r.playing).toBe(true);
    expect(collect(src, 8).playing).toBe(false);
  });

  it('loops from the loop point until the loop is broken', () => {
    const src = new WaveSource(int16Bytes([0, 8192, 16384, -16384]), FMT_INT16, 1, 4, 2);
    expect(collect(src, 8).values).toEqual([0, 0.25, 0.5, -0.5, 0.5, -0.5, 0.5, -0.5]);
    src.breakLoop();
    const tail = collect(src, 8);
    expect(tail.values).toEqual([0.5]);
    expect(collect(src, 8).playing).toBe(false);
  });

  it('extends a broken loop to a longer sample like chan_break_ext', () => {
    const src = new WaveSource(int16Bytes([0, 8192, 16384, -16384, 4096, 2048]), FMT_INT16, 1, 4, 2);
    collect(src, 5);
    src.breakLoop(6);
    expect(collect(src, 8).values).toEqual([-0.5, 0.125]);
  });

  it('reads stereo frames without interpolation, right from the next frame', () => {
    const src = new WaveSource(int16Bytes([100, 200, 300, 400, 500, 600]), FMT_STEREO_INT16, 0.5, 3, 0);
    const out: [number, number][] = [];
    src.output((l, r) => out.push([l * 32768, r * 32768]), 3);
    expect(out).toEqual([[100, 400], [100, 400], [300, 600]]);
  });

  it('reports the output position used by the music ring buffer', () => {
    const src = new WaveSource(new Uint8Array(16), FMT_STEREO_INT16, 1, 4, 0);
    expect(src.getOutputPositionSamples()).toBe(3);
    src.output(() => undefined, 2);
    expect(src.getOutputPositionSamples()).toBe(1);
    expect(src.getOutputPositionBytes()).toBe(4);
  });
});

describe('WaveMixer', () => {
  it('mixes mono into both channels and fades volume from the next buffer', () => {
    const src = new WaveSource(int16Bytes(new Array<number>(20).fill(16384)), FMT_INT16, 1, 20, 0);
    const mx = new WaveMixer(src, [1, 0.5]);
    mx.setChannelVolumesFade([0, 0.5], [0.25, 0.25]);
    const buf = new Float32Array(4);
    mx.outputMix(buf, 2);
    expect(Array.from(buf)).toEqual([0.5, 0.25, 0.5, 0.25]);
    expect(mx.getChannelVolumes()).toEqual([0.5, 0.5]);
    buf.fill(0);
    mx.outputMix(buf, 2);
    expect(Array.from(buf)).toEqual([0.25, 0.25, 0.25, 0.25]);
  });
});

describe('Biquad and BassTrebleFilter', () => {
  it('passes the signal unchanged at 0 dB', () => {
    const b = new Biquad();
    b.setLowShelf(0, 200, 44100);
    const input = [0.5, -0.25, 0.75, 0, 0.1];
    const out = input.map((v) => b.process(v));
    out.forEach((v, i) => expect(v).toBeCloseTo(input[i]!, 6));
  });

  it('boosts DC by the low shelf gain', () => {
    const f = new BassTrebleFilter(44100, 6, 0);
    let v = 0;
    for (let i = 0; i < 20000; i++) v = f.processSample(0.1);
    expect(v).toBeCloseTo(0.1 * Math.pow(10, 6 / 20), 3);
  });

  it('boosts a Nyquist signal by the high shelf gain', () => {
    const f = new BassTrebleFilter(44100, 0, 6);
    let v = 0;
    for (let i = 0; i < 20000; i++) v = f.processSample(i & 1 ? -0.1 : 0.1);
    expect(Math.abs(v)).toBeCloseTo(0.1 * Math.pow(10, 6 / 20), 2);
  });
});

describe('SoundMixer', () => {
  it('removes finished tracks and soft-clips the sum', () => {
    const mixer = new SoundMixer();
    const a = new WaveSource(int16Bytes([26214, 26214, 26214]), FMT_INT16, 1, 3, 3);
    const b = new WaveSource(int16Bytes([26214, 26214, 26214]), FMT_INT16, 1, 3, 3);
    mixer.setTrack(1, new WaveMixer(a, [1, 1]));
    mixer.setTrack(2, new WaveMixer(b, [1, 1]));
    const buf = new Float32Array(4);
    mixer.mixToBuffer(buf, 2);
    expect(buf[0]).toBe(1);
    expect(buf[2]).toBeLessThanOrEqual(1);
    expect(mixer.trackIds()).toEqual([1, 2]);
    buf.fill(0);
    mixer.mixToBuffer(buf, 2);
    buf.fill(0);
    mixer.mixToBuffer(buf, 2);
    expect(mixer.trackIds()).toEqual([]);
  });
});
