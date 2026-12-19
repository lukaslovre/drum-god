/**
 * Build the local sample kits from the downloaded packs (see docs/samples.md).
 * Usage: node scripts/curate-samples.ts
 * Copies the picked one-shots from samples/raw into samples/kits/<kit>/ and writes
 * samples/kits/kits.json (levels, tuning) for src/audio/samples.ts. Everything in samples/
 * stays out of git.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OfflineAudioContext } from "node-web-audio-api";

const RAW = "samples/raw";
const OUT = "samples/kits";
const TRAP = `${RAW}/musicradar-trap-samples/musicradar-trap-samples/Drum_Hits`;
const T808 = `${RAW}/musicradar-808-weight-samples/musicradar-808-weight-samples`;
const HH = `${RAW}/musicradar-90s-hip-hop-samples/90s Hip Hop`;

/** Loudest peak each row is levelled to, close to the synthesized sounds it sits next to. */
const PEAK: Record<string, number> = {
  "808": 0.55,
  bass: 0.55,
  kick: 0.7,
  snare: 0.6,
  clap: 0.5,
  hat: 0.4,
  openhat: 0.35,
  rim: 0.45,
  perc: 0.45,
  shaker: 0.35,
};

interface Pick {
  label: string;
  /** One file, or (multi) a folder + file prefix with one file per note C1..C3. */
  file?: string;
  multi?: { dir: string; prefix: string };
  /** Cut the sound after this many seconds (long tails muddy a busy beat). */
  max?: number;
  /** Measured pitch in Hz (808 one-shots), so notes can be tuned to F. */
  hz?: number;
}

const PICKS: Record<string, Record<string, Pick[]>> = {
  trap: {
    // Only 808s whose pitch holds steady (measured twice, 0.15-0.4 s and 0.4-0.7 s, within 1.5 %):
    // most in the pack glide, and a glide can't be tuned to the beat's key.
    "808": [
      { label: "čisti", file: `${T808}/Type D/808W_OneShot_D-06.wav`, hz: 41.08 },
      { label: "prljavi", file: `${T808}/Type B/808W_OneShot_B-08.wav`, hz: 43.51 },
      { label: "kratki", file: `${T808}/Type A/808W_OneShot_A-07.wav`, hz: 51.76, max: 0.7 },
      { label: "dugi", file: `${T808}/Type C/808W_OneShot_C-07.wav`, hz: 61.55 },
    ],
    kick: [
      { label: "kratki", file: `${TRAP}/Kick_02.wav` },
      { label: "srednji", file: `${TRAP}/Kick_01.wav` },
      { label: "dugi", file: `${TRAP}/Kick_06.wav`, max: 0.9 },
    ],
    snare: [
      { label: "svijetli", file: `${TRAP}/Snare_01.wav` },
      { label: "tamni", file: `${TRAP}/Snare_02.wav` },
      { label: "sa clapom", file: `${TRAP}/Snare_Clap_Layer_02.wav` },
      { label: "dugi", file: `${TRAP}/Snare_07.wav` },
    ],
    clap: [
      { label: "kratki", file: `${TRAP}/Clap_01.wav` },
      { label: "puni", file: `${TRAP}/Clap_03.wav` },
      { label: "široki", file: `${TRAP}/Clap_08.wav` },
    ],
    hat: [
      { label: "tijesni", file: `${TRAP}/ClosedHat_01.wav` },
      { label: "mekši", file: `${TRAP}/ClosedHat_02.wav` },
      { label: "svijetli", file: `${TRAP}/ClosedHat_03.wav` },
    ],
    openhat: [
      { label: "kratki", file: `${TRAP}/OpenHat_03.wav` },
      { label: "dugi", file: `${TRAP}/OpenHat_04.wav` },
      { label: "tamni", file: `${TRAP}/OpenHat_02.wav` },
    ],
    rim: [
      { label: "rimshot", file: `${TRAP}/Rimshot_01.wav`, max: 0.35 },
      { label: "klik", file: `${TRAP}/Perc_02.wav` },
      { label: "perc", file: `${TRAP}/Perc_01.wav` },
    ],
    perc: [
      { label: "tom", file: `${TRAP}/Tom_05.wav` },
      { label: "niski", file: `${TRAP}/Perc_06.wav` },
      { label: "duboki", file: `${TRAP}/Perc_07.wav` },
    ],
  },
  boombap: {
    bass: [
      { label: "topli", multi: { dir: `${HH}/Multis/Old_Faithful_Bass`, prefix: "Old_Faithful_" } },
      { label: "moog", multi: { dir: `${HH}/Multis/Moog_Bass`, prefix: "Moog_Bass_" } },
      { label: "pucketavi", multi: { dir: `${HH}/Multis/Crackle_Bass`, prefix: "Clackle_Bass_" } },
      { label: "dugi", multi: { dir: `${HH}/Multis/Single_Note_Bass`, prefix: "Single_Note_bass_" } },
    ],
    kick: [
      { label: "debeli", file: `${HH}/Drum_Hits/Kick_19.wav` },
      { label: "kratki", file: `${HH}/Drum_Hits/Kick_06.wav` },
      { label: "dugi", file: `${HH}/Drum_Hits/Kick_03.wav` },
      { label: "tvrdi", file: `${HH}/Drum_Hits/Kick_11.wav` },
    ],
    snare: [
      { label: "puni", file: `${HH}/Drum_Hits/Snare_18.wav` },
      { label: "tamni", file: `${HH}/Drum_Hits/Snare_06.wav` },
      { label: "svijetli", file: `${HH}/Drum_Hits/Snare_09.wav` },
      { label: "dugi", file: `${HH}/Drum_Hits/Snare_20.wav` },
    ],
    clap: [
      { label: "srednji", file: `${HH}/Drum_Hits/Clap_01.wav` },
      { label: "kratki", file: `${HH}/Drum_Hits/Clap_05.wav` },
      { label: "dugi", file: `${HH}/Drum_Hits/Clap_06.wav` },
    ],
    hat: [
      { label: "tijesni", file: `${HH}/Drum_Hits/Hat_06.wav` },
      { label: "puni", file: `${HH}/Drum_Hits/Hat_18.wav` },
      { label: "mekši", file: `${HH}/Drum_Hits/Hat_14.wav` },
    ],
    openhat: [
      { label: "kratki", file: `${HH}/Drum_Hits/Hat_23.wav` },
      { label: "dugi", file: `${HH}/Drum_Hits/Hat_22.wav` },
      { label: "srednji", file: `${HH}/Drum_Hits/Hat_04.wav` },
    ],
    rim: [
      { label: "rim", file: `${HH}/Drum_Hits/Rim_02.wav` },
      { label: "svijetli rim", file: `${HH}/Drum_Hits/Rim_03.wav` },
      { label: "perc", file: `${HH}/Drum_Hits/Perc_07.wav` },
    ],
    shaker: [
      { label: "shaker", file: `${HH}/Drum_Hits/Shaker_05.wav` },
      { label: "mekši shaker", file: `${HH}/Drum_Hits/Shaker_03.wav` },
      { label: "tamburin", file: `${HH}/Drum_Hits/Tamb_01.wav` },
    ],
  },
};

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
/** Semitones above F1 for each note C1..C3 the bass multis have. */
const MULTI_NOTES = Array.from({ length: 25 }, (_, i) => ({
  name: `${NOTES[i % 12]}${1 + Math.floor(i / 12)}`,
  semis: i - 5,
}));

const ctx = new OfflineAudioContext(1, 1, 44100);

async function decode(file: string): Promise<AudioBuffer> {
  const raw = readFileSync(file);
  return ctx.decodeAudioData(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

function peakOf(buf: AudioBuffer): number {
  let p = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) p = Math.max(p, Math.abs(v));
  return p;
}

const manifest: Record<string, Record<string, unknown[]>> = {};
for (const [kit, rows] of Object.entries(PICKS)) {
  manifest[kit] = {};
  for (const [row, picks] of Object.entries(rows)) {
    const entries: unknown[] = [];
    for (const [i, p] of picks.entries()) {
      const dir = join(OUT, kit);
      mkdirSync(dir, { recursive: true });
      const target = PEAK[row] ?? 0.5;
      if (p.multi) {
        const notes: Record<string, string> = {};
        let loudest = 0;
        for (const n of MULTI_NOTES) {
          const src = join(p.multi.dir, `${p.multi.prefix}${n.name}.wav`);
          const name = `${row}-${i + 1}-${n.name.replace("#", "s")}.wav`;
          try {
            loudest = Math.max(loudest, peakOf(await decode(src)));
            copyFileSync(src, join(dir, name));
            notes[n.semis] = `${kit}/${name}`;
          } catch {
            // That note is missing from the pack: a neighbour gets re-pitched instead.
          }
        }
        entries.push({ label: p.label, notes, gain: +(target / loudest).toFixed(3) });
      } else if (p.file) {
        const buf = await decode(p.file);
        const name = `${row}-${i + 1}.wav`;
        copyFileSync(p.file, join(dir, name));
        const e: Record<string, unknown> = {
          label: p.label,
          file: `${kit}/${name}`,
          gain: +(target / peakOf(buf)).toFixed(3),
        };
        if (p.max) e.max = p.max;
        if (p.hz) e.hz = p.hz;
        entries.push(e);
      }
    }
    manifest[kit]![row] = entries;
  }
}
writeFileSync(join(OUT, "kits.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest.trap?.["808"]));
