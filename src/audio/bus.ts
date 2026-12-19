let clipCurve: Float32Array<ArrayBuffer> | null = null;

/** Linear up to 0.85, then a soft knee that never exceeds 1. Safety net against clipping. */
function softClipCurve(): Float32Array<ArrayBuffer> {
  if (clipCurve) return clipCurve;
  const n = 4096;
  const knee = 0.85;
  clipCurve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 4 - 2; // input range -2..2
    const a = Math.abs(x);
    const y = a <= knee ? a : knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee));
    clipCurve[i] = Math.sign(x) * Math.min(y, 0.99);
  }
  return clipCurve;
}

/** Master chain shared by live playback and offline rendering, so tests hear what the user hears. */
export function createMasterBus(ctx: BaseAudioContext): GainNode {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.knee.value = 8;
  comp.ratio.value = 4;
  comp.attack.value = 0.003;
  comp.release.value = 0.15;
  const master = ctx.createGain();
  master.gain.value = 0.9;
  // WaveShaper maps input -1..1 onto the curve, so scale down by 2 first and the curve covers -2..2.
  const pre = ctx.createGain();
  pre.gain.value = 0.5;
  const clip = ctx.createWaveShaper();
  clip.curve = softClipCurve();
  master.connect(comp);
  comp.connect(pre);
  pre.connect(clip);
  clip.connect(ctx.destination);
  return master;
}
