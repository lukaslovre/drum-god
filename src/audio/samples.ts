import { KITS } from "./kits";
import { ALL_SOUNDS, SOUNDS } from "./sounds/index";
import { ROOT_808 } from "./sounds/trap";
import type { SoundDef, VoiceHandle } from "./sounds/types";
import { fadeOut } from "./sounds/util";

/**
 * Recorded one-shots, on top of the synthesized sounds (docs/samples.md).
 * They live in samples/kits/ on the user's machine only (gitignored), described by
 * samples/kits/kits.json, which `scripts/curate-samples.ts` writes. Without that folder
 * the app is as before: synthesized sounds only.
 * Samples go first in each row, so a kit picked from the menu starts with them.
 */

export interface SampleEntry {
  label: string;
  /** One file (path inside samples/kits/). */
  file?: string;
  /** Or one file per note: semitones above F1 -> file. */
  notes?: Record<string, string>;
  /** Level so the row sits where its synthesized sounds do. */
  gain: number;
  /** Cut after this many seconds. */
  max?: number;
  /** Pitch of a one-shot 808, so notes can be tuned to F. */
  hz?: number;
}

export type SampleManifest = Record<string, Record<string, SampleEntry[]>>;

/** All files a manifest needs. */
export function manifestFiles(m: SampleManifest): string[] {
  return Object.values(m).flatMap((rows) =>
    Object.values(rows).flatMap((es) =>
      es.flatMap((e) => (e.file ? [e.file] : Object.values(e.notes ?? {}))),
    ),
  );
}

function makeSample(
  id: string,
  base: SoundDef,
  e: SampleEntry,
  buffers: Map<string, AudioBuffer>,
): SoundDef | null {
  const one = e.file ? buffers.get(e.file) : undefined;
  const multi = Object.entries(e.notes ?? {})
    .map(([semis, file]) => ({ semis: Number(semis), buf: buffers.get(file) }))
    .filter((n): n is { semis: number; buf: AudioBuffer } => Boolean(n.buf));
  if (!one && multi.length === 0) return null;

  /** Buffer and playback rate for a note (semitones above the row's F). */
  const voice = (pitch: number): { buf: AudioBuffer; rate: number } => {
    if (multi.length) {
      // Closest recorded note, nudged the rest of the way.
      const near = multi.reduce((a, b) => (Math.abs(b.semis - pitch) < Math.abs(a.semis - pitch) ? b : a));
      return { buf: near.buf, rate: 2 ** ((pitch - near.semis) / 12) };
    }
    const rate = base.pitched && e.hz ? (ROOT_808 * 2 ** (pitch / 12)) / e.hz : 1;
    return { buf: one!, rate };
  };
  const first = voice(0);
  const length = Math.min(first.buf.duration / first.rate, e.max ?? Number.POSITIVE_INFINITY);

  return {
    ...base,
    id,
    length,
    // Multis are recorded from F1 up; the synthesized bass sits an octave higher.
    ...(multi.length ? { octave: 1 } : {}),
    play(ctx, out, t, vel, pitch) {
      const { buf, rate } = voice(base.pitched ? pitch : 0);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = e.gain * vel;
      src.connect(g);
      g.connect(out);
      src.start(t);
      if (e.max) {
        g.gain.setValueAtTime(e.gain * vel, t + e.max - 0.03);
        g.gain.linearRampToValueAtTime(0, t + e.max);
        src.stop(t + e.max + 0.01);
      }
      const handle: VoiceHandle = {
        stop(time) {
          fadeOut(g, time);
          src.stop(time + 0.05);
        },
      };
      return base.choke ? handle : undefined;
    },
  };
}

/**
 * Add the samples of a manifest to the kits: each becomes a sound (registered in SOUNDS)
 * that copies its row's role, name, colour, choke and pitch from the row's default sound.
 * Synthesized variants stay in the row, after the samples, marked "(sint.)".
 */
export function registerSamples(m: SampleManifest, buffers: Map<string, AudioBuffer>): number {
  let added = 0;
  for (const kit of KITS) {
    const rows = m[kit.id];
    if (!rows) continue;
    kit.rows.forEach((row, i) => {
      const slot = kit.slots[i]!;
      const base = SOUNDS[kit.ids[i]!]!;
      const sampled = (rows[row] ?? [])
        .map((e, n) => {
          const sound = makeSample(`${kit.id}.${row}.s${n + 1}`, base, e, buffers);
          return sound ? { label: e.label, sound, sample: true } : null;
        })
        .filter((v) => v !== null);
      if (sampled.length === 0) return;
      for (const v of sampled) {
        SOUNDS[v.sound.id] = v.sound;
        ALL_SOUNDS.push(v.sound);
      }
      const synth = slot.map((v) => ({ ...v, label: `${v.label} (sint.)` }));
      slot.splice(0, slot.length, ...sampled, ...synth);
      added += sampled.length;
    });
  }
  return added;
}

/** Browser: load samples/kits/ if it is there. Resolves either way. */
export async function loadSamples(base = "/samples/kits/"): Promise<number> {
  try {
    const res = await fetch(`${base}kits.json`);
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) return 0;
    const m = (await res.json()) as SampleManifest;
    const decoder = new OfflineAudioContext(2, 1, 44100);
    const buffers = new Map<string, AudioBuffer>();
    await Promise.all(
      manifestFiles(m).map(async (file) => {
        try {
          const data = await (await fetch(base + file)).arrayBuffer();
          buffers.set(file, await decoder.decodeAudioData(data));
        } catch {
          // A missing or broken file: that variant is left out.
        }
      }),
    );
    return registerSamples(m, buffers);
  } catch {
    return 0;
  }
}
