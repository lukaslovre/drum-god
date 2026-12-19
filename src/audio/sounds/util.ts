/** Shared helpers for sound recipes. Everything works on any BaseAudioContext (live or offline). */

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    const len = Math.floor(ctx.sampleRate * 1.5);
    buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    noiseCache.set(ctx, buf);
  }
  return buf;
}

export function noise(ctx: BaseAudioContext, time: number, duration: number): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.start(time, Math.random() * 0.5);
  src.stop(time + duration + 0.05);
  return src;
}

/** Gain node with an exponential percussive envelope. Returns the node; duration is total length. */
export function envGain(
  ctx: BaseAudioContext,
  time: number,
  peak: number,
  decay: number,
  attack = 0.001,
): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), time + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
  g.gain.setValueAtTime(0, time + attack + decay + 0.001);
  return g;
}

export function filter(
  ctx: BaseAudioContext,
  type: BiquadFilterType,
  frequency: number,
  q = 0.7,
): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

export function osc(
  ctx: BaseAudioContext,
  type: OscillatorType,
  frequency: number,
  time: number,
  duration: number,
): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(frequency, time);
  o.start(time);
  o.stop(time + duration + 0.05);
  return o;
}

const curveCache = new Map<number, Float32Array<ArrayBuffer>>();

/** Soft saturation, amount 0..1. */
export function saturator(ctx: BaseAudioContext, amount: number): WaveShaperNode {
  const key = Math.round(amount * 100);
  let curve = curveCache.get(key);
  if (!curve) {
    const n = 1024;
    curve = new Float32Array(new ArrayBuffer(n * 4));
    const k = 1 + amount * 8;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(k * x) / Math.tanh(k);
    }
    curveCache.set(key, curve);
  }
  const ws = ctx.createWaveShaper();
  ws.curve = curve;
  ws.oversample = "2x";
  return ws;
}

export function chain(...nodes: AudioNode[]): void {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i]!.connect(nodes[i + 1]!);
}

/**
 * Fade a gain to silence from `time`, keeping its current value up to that moment.
 * (cancelScheduledValues alone would cancel the running ramp and jump back up.)
 */
export function fadeOut(g: GainNode, time: number, tau = 0.006): void {
  const p = g.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => void };
  if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(time);
  else p.cancelScheduledValues(time);
  p.setTargetAtTime(0, time, tau);
}
