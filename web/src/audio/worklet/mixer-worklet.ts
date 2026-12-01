import { MIXER_PROCESSOR, MixerEngine, type MixerMessage } from '../mixer-engine';

declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor & { process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean }): void;

const MIX_SAMPLES = 1024;

class MixerProcessor extends AudioWorkletProcessor {
  private readonly engine = new MixerEngine();
  private readonly buffer = new Float32Array(MIX_SAMPLES * 2);
  private pos = MIX_SAMPLES;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<MixerMessage[]>) => {
      for (const msg of e.data) this.engine.receive(msg);
    };
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const left = outputs[0]?.[0];
    const right = outputs[0]?.[1];
    if (!left) return true;
    for (let i = 0; i < left.length; i++) {
      if (this.pos >= MIX_SAMPLES) {
        this.engine.mix(this.buffer, MIX_SAMPLES);
        this.pos = 0;
        this.port.postMessage(this.engine.report());
      }
      left[i] = this.buffer[this.pos * 2] ?? 0;
      if (right) right[i] = this.buffer[this.pos * 2 + 1] ?? 0;
      this.pos++;
    }
    return true;
  }
}

registerProcessor(MIXER_PROCESSOR, MixerProcessor);
