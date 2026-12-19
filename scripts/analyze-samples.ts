/**
 * Measure WAV one-shots so samples can be picked and levelled without listening.
 * Usage: node scripts/analyze-samples.ts <file or folder>... [--pitch]
 * Prints one JSON line per file: peak, rms, start/end of the sound, brightness and,
 * with --pitch, the fundamental (for 808s and basses).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { OfflineAudioContext } from "node-web-audio-api";

const args = process.argv.slice(2);
const withPitch = args.includes("--pitch");
const files = args
  .filter((a) => !a.startsWith("--"))
  .flatMap((p) => (statSync(p).isDirectory() ? readdirSync(p).map((f) => join(p, f)) : [p]))
  .filter((f) => f.toLowerCase().endsWith(".wav"))
  .sort();

const ctx = new OfflineAudioContext(1, 1, 44100);

function mono(buf: AudioBuffer): Float32Array {
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) out[i]! += d[i]! / buf.numberOfChannels;
  }
  return out;
}

/** Fundamental by autocorrelation over a window, 25-400 Hz. */
function pitch(d: Float32Array, sr: number, from: number, len: number): number {
  const minLag = Math.floor(sr / 400);
  const maxLag = Math.floor(sr / 25);
  let best = 0;
  let bestLag = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = from; i < from + len && i + lag < d.length; i++) s += d[i]! * d[i + lag]!;
    if (s > best) {
      best = s;
      bestLag = lag;
    }
  }
  return bestLag ? sr / bestLag : 0;
}

for (const file of files) {
  const raw = readFileSync(file);
  const buf = await ctx.decodeAudioData(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const d = mono(buf);
  const sr = buf.sampleRate;
  let peak = 0;
  for (const v of d) peak = Math.max(peak, Math.abs(v));
  const startAt = d.findIndex((v) => Math.abs(v) > peak * 0.05);
  // End: last sample above -50 dB of the peak.
  let end = d.length - 1;
  while (end > startAt && Math.abs(d[end]!) < peak * 0.003) end--;
  const win = Math.min(Math.floor(sr * 0.15), d.length - startAt);
  let sum = 0;
  let zc = 0;
  for (let i = startAt; i < startAt + win; i++) {
    sum += d[i]! * d[i]!;
    if (i > startAt && d[i - 1]! < 0 !== d[i]! < 0) zc++;
  }
  const out: Record<string, unknown> = {
    file,
    sr,
    ch: buf.numberOfChannels,
    peak: +peak.toFixed(3),
    rms: +Math.sqrt(sum / Math.max(1, win)).toFixed(3),
    start: +(startAt / sr).toFixed(4),
    length: +((end - startAt) / sr).toFixed(3),
    zcr: Math.round((zc / Math.max(1, win)) * sr),
  };
  if (withPitch) out.hz = +pitch(d, sr, startAt + Math.floor(sr * 0.06), Math.floor(sr * 0.2)).toFixed(1);
  console.log(JSON.stringify(out));
}
