import { OfflineAudioContext } from "node-web-audio-api";
import { createDefaultPattern } from "../src/model/presets";

export const SR = 44100;

export function offline(seconds: number): BaseAudioContext {
  return new OfflineAudioContext(1, Math.ceil(seconds * SR), SR) as unknown as BaseAudioContext;
}

export async function render(ctx: BaseAudioContext): Promise<Float32Array> {
  const buf = await (ctx as unknown as OfflineAudioContext).startRendering();
  return buf.getChannelData(0);
}

export interface Stats {
  peak: number;
  rms: number;
  nan: boolean;
  /** Zero crossings per second: rough "brightness" (kick low, hat high). */
  zcr: number;
}

export function stats(d: Float32Array, from = 0, to = d.length): Stats {
  let peak = 0,
    sum = 0,
    nan = false,
    zc = 0;
  for (let i = from; i < to; i++) {
    const v = d[i]!;
    if (Number.isNaN(v)) nan = true;
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
    if (i > from && d[i - 1]! < 0 !== v < 0) zc++;
  }
  const n = Math.max(1, to - from);
  return { peak, rms: Math.sqrt(sum / n), nan, zcr: (zc / n) * SR };
}

export { createDefaultPattern };
