# Boom bap kit and style (research; built as the "Boom Bap" kit)

Research for replacing the "Klasik" kit with a proper 90s boom bap kit plus a generator
`Style`, the way Trap works. Steps are 0-based, 16 per bar (beats on 0, 4, 8, 12).
Builds on `docs/beat-generation.md`.

## Decisions
1. **Replace Klasik** with a kit named **"Boom Bap"** (id `boombap`). Klasik is a generic
   electro kit with no style; Tom and Zap fit no genre. Saved state with kit `classic` loads as
   `boombap`. Its good sounds (kick, snare, clap, metal hat, cowbell) are reworked into variants.
2. **Identity:** 84-98 BPM (default 90), snare on **4 and 12** (full time, not half-time),
   swung 16ths, quiet ghost snares, kick doubles like `XX`, 8th or 16th hats with clear accents,
   one or two open hats on an "&", dusty low-passed sound. No hat rolls, no 808 slides.
3. **Swing:** style owns ranges as data: Boom Bap swing `0.16-0.5` (MPC 54-62 %), default `0.32`
   (58 %); tempo `84-98`, default 90. Trap: swing `0-0.16`, tempo `130-160`.
   **"Novi beat" changes neither tempo nor swing.** The kit sets the centre on switch (as now).
4. **Groove:** no random timing jitter. Humanize with velocity only, baked into the pattern
   (accent maps + small per-hit variation), so it repeats identically every bar and shows in the grid.
   Dilla-style per-instrument timing ("lean") is a later, optional feature.
5. **Melodic layer: a pitched Bass row** ("filtered sample" bassline), same mechanics as the 808
   (pitched, mono, follows the kick, minor pentatonic `SCALE`), but short, round and plucky,
   jazzy endings (root, b7, 5). Not chords: the bass is the only layer that can't clash and it
   keeps the same row model in both kits.
6. **Kit rows (8):** Bass, Kick, Snare, Clap, Hat, Open Hat, Rim, Shaker.

## 1. Identity (what makes it boom bap)
- **Tempo** 85-95 is the core (NI tutorials 87 and 93, Bonedo 89, MusicRadar Dilla 95,
  classic breaks ~95). Below 84 drags, above 98 turns into old-school electro.
- **Snare** on 2 and 4 = steps 4 and 12, always, loud. This is the "bap". Trap here is half-time
  (snare on 8); that difference alone makes the two genres.
- **Kick** = the "boom": on 0 always, then 1-3 more, mostly on 8th positions (2, 6, 7, 8, 10, 14)
  with an occasional 16th double leading into a hit (`7-8`, `10-11`, `0-1`). Never on the snare.
  Sources are the sampled breaks: Impeach the President `X------XX-----X-`, Funky Drummer
  `X-X---X---X--X--`, Levee `XX-----X--XX----`, Cold Sweat `X-------X-X-----`.
- **Hats:** straight 8ths (most common) or 16ths (Funky Drummer), accented on the beat and
  the "&", soft on "e"/"a". Gaps in the hat line are normal (Impeach `X-X-X-XXX---X-X-`).
- **Open hat:** 1-2 per bar on an "&" or "a": steps 10 (Impeach), 7 and 13 (Funky Drummer), 14.
- **Ghost snares:** quiet (about -10 dB) on 16th off-steps around the backbeat: 7, 9, 11, 15
  (Funky Drummer `....X..X.X.XX..X`). Darker than the main snare. 0-4 per bar.
- **Shaker / tambourine:** shaker 16ths accented on the "&"; tambourine on 4 and 12 layered with
  the snare, or 8ths. Adds the "played" feel.
- **Rimshot / sidestick:** sparse, in gaps, often where a ghost snare could be. Clap is optional,
  layered on the backbeat (sometimes only 12), nudged slightly early in Dilla style.

## 2. Swing and groove
**MPC swing** (Roger Linn): delays every second 16th (our odd steps). Percent = share of the 8th
taken by the first 16th: 50 % straight, 54 % "loosens without sounding like swing", 58 % loose and
natural, 66 % triplet, up to 75 %. Settings on the LM-1/MPC: 50, 54, 58, 60, 62, 66, 70, 75.
Measured on 30 classic breaks the median swing ratio is 1.2:1 (= 54.5 %) (Frane 2017):
the breaks themselves are only lightly swung; producers add 54-62 % on top.

**Our engine** (`src/model/timing.ts` `swingOffset`, used by `clock.ts` and `render.ts`): odd steps
are delayed by `swing * 0.5 * stepDuration`, so
`MPC % = 50 + 25 * swing`, `swing = (MPC % - 50) / 25`:

| MPC | 50 | 54 | 58 | 60 | 62 | 66 | 75 |
|---|---|---|---|---|---|---|---|
| swing | 0 | 0.16 | 0.32 | 0.40 | 0.48 | 0.64 | 1.0 |

This is exactly MPC 16th swing, applied to every track. Klasik's current `0.15` = 53.75 %.
MPC also has 8th swing (delays steps 2, 6, 10, 14); not needed now.

**Dilla "drunk" timing** is not random: hats swung, kick straight, snare slightly early, the same
offset every bar (Hein; Pudding). Linn himself found random timing "never" helped; Davies et al.
2013 found microtiming deviations lowered groove ratings except simple swing. So: no jitter.
Velocity variation is what makes a drum machine sound played (Linn).

**Should "Novi beat" change swing or tempo? No.**
- The generator's job is the pattern. If tempo/feel change on every press you can't tell whether
  you like the new beat or the new feel, and comparing beats (the whole point of the button) breaks.
- Tempo/swing are knobs the user sets; making them jump under the user's hand feels like a bug.
- Every pattern from the style already sounds right anywhere in the range, so nothing is gained.
- The ranges are still worth storing in the style: kit switch uses the default; the Tempo and
  Swing knobs can show the style's range as a "sweet zone" arc (going outside stays allowed);
  the future generative view can have a "feel" knob that moves swing inside the range.

## 3. Kit
Rows and variants (first = default). Labels are Croatian, names English.

| Row (name, role) | Variants | Recipe |
|---|---|---|
| Bass (`bass`, pitched, choke `bass`) | filtrirani, kontrabas, sub | see below |
| Kick (`kick`) | debeli, tvrdi, prašnjavi | sine 150→55 Hz in 50 ms; decay 0.35 / 0.22 / 0.3; beater noise BP 1.5 kHz 15 ms; saturator 0.5 / 0.8 / 0.6; LP 5 kHz / 8 kHz / 2.8 kHz + crush; peaking +3 dB at 60 Hz, -4 dB at 160 Hz. Base: Klasik kick |
| Snare (`snare`) | debeli, oštri, prašnjavi | triangles 190 + 330 Hz (Klasik) 0.1 s; noise HP 1.4 kHz + peak 3 kHz, decay 0.2; "debeli" adds a room tail (noise LP 3 kHz, decay 0.35, -14 dB); "oštri" tone 230, peak 5 kHz, decay 0.14; "prašnjavi" LP 4.5 kHz + crush |
| Clap (`clap`) | klasik, snap | Klasik clap as is; snap = trap clap "snap" settings |
| Hat (`hat`, choke `hat`) | prašnjavi, metalni, šuškavi | noise HP 6 kHz + LP 11 kHz, decay 0.045; Klasik metal hat with BP 8 kHz; noise HP 5 kHz decay 0.07 |
| Open Hat (`openhat`, choke `hat`) | otvoreni, polu, metalni | noise HP 5 kHz + LP 10 kHz decay 0.3; same decay 0.16 (half-open); Klasik open hat |
| Rim (`perc`) | sidestick, rim, cowbell | triangle 900 Hz 40 ms + noise BP 2 kHz Q2 20 ms + sine 400 Hz body; trap rim; Klasik cowbell |
| Shaker (`shaker`) | shaker, tamburin | noise BP 7 kHz Q1.5, 10 ms linear attack, decay 0.07; tamburin = noise HP 7 kHz + 3 bursts (0, 12, 25 ms) decay 0.18 |

**Velocity → brightness** on every sound: `cutoff * (0.5 + 0.5 * vel)`, so ghost notes are darker,
like real drums and like the MPC's velocity filter. Important for the ghost snares.

**"Dusty sampled" character** (one helper, e.g. `dust(ctx, { cutoff, drive, bits })` in `util.ts`):
- saturator (warmth, rounds transients) → low-pass (SP-1200's 26.04 kHz rate means nothing
  above ~13 kHz; dustier variants 3-6 kHz, like low-passed record samples).
- Bit reduction: `WaveShaperNode` with a stepped curve (4096 points, `round(x*L)/L`, 6-8 bits)
  mixed in parallel at ~25 %. Real 12-bit is nearly inaudible; the SP-1200 grit is mostly
  aliasing from the low sample rate plus its SSM2044 filter.
- Sample-rate reduction has no Web Audio node. Later, with "sound packs": render each sound once
  into an `AudioBuffer` in JS (sync), sample-and-hold every N samples, play the buffer.
- Vinyl crackle is not a row: later a kit-level "bed" (noise HP 1 kHz at about -36 dB + sparse
  random clicks) that plays while the transport runs.

**Bass recipes** (root F1 43.65 Hz as the 808, so borrowing between kits stays in key):
- filtrirani: saw + sine, LP 900→350 Hz over 80 ms, Q 1, decay 0.6, saturator 0.3
  (the "low-passed record" bass of Tribe/Pete Rock/Beatminerz).
- kontrabas: triangle + sine, thump noise BP 200 Hz 20 ms, LP 600 Hz, decay 0.45.
- sub: `make808` with decay 0.5, punch 1.3, drive 0.2.

## 4. Generator style
Proposal in the `styles.ts` shape, plus new optional fields (marked `NEW`):

```ts
export const BOOM_BAP: Style = {
  kickAnchor: [0],
  snareAnchor: [4, 12],
  maps: {
    kick: [
      "X------OO-----o-", // Impeach the President
      "X-o---o---O--o--", // Funky Drummer
      "Xo-----O--Oo----", // When the Levee Breaks
      "X-------O-O-----", // Cold Sweat
      "X---------O--o--", // Mardi Gras
      "X-+---O---O-----",
      "X------O-+O---+-",
      "X--o------O--.-+",
      "X-----+---O-----",
    ],
    // Non-anchor snare hits are ghosts (see `ghost`).
    snare: ["----X-------X---", "----X------.X--.", "----X--+-+-+X--+", "-.--X--+----X-+-"],
    clap: ["----X-------X---", "------------X---", "----X-------X--+"],
    hat: ["X-O-X-O-X-O-X-O-", "X.O.X.O+X.O.X.O+", "XoOoXoOoXoOoXoOo", "X-O-O-OOO---O-O-", "X-O-X-OoX-O-X-Oo"],
    openhat: ["----------o-----", "--------------o-", "-------o-----o--", "------+-------O-"],
    perc: ["---+------+--+--", "-------o------o-", "--+---+---+---+-", "---o-------o---+"],
    shaker: ["o+O+o+O+o+O+o+O+", "--O---O---O---O-", "----X-------X---", "X-O-X-O-X-O-X-O-"], // NEW group
  },
  rollSlots: { 15: 0.3, 7: 0.15 },
  rolls: { max: 1, sizes: [2] }, // NEW: one rare drummer's double, never trap rolls
  playChance: { clap: 0.35, openhat: 0.5, perc: 0.45, shaker: 0.45 },
  bassEndings: [
    [0, 10, 7], [0, 7, 5], [0, 3, 5], [0, 0, 10],
    [0, 12, 10], [0, 5, 3], [0, 0, 7], [10, 7, 5],
  ],
  ghost: { velocity: 0.3, max: 4 }, // NEW: snare hits off the anchors
  accents: { // NEW: velocity shape, vel *= 0.55 + 0.45 * level
    hat: "X.O.X.O.X.O.X.O.",
    shaker: "-.O.-.O.-.O.-.O.",
    kick: "X-O-O-O-O-O-O-O-",
  },
  tempo: [84, 98], // NEW, data only (kit default 90)
  swing: [0.16, 0.5], // NEW, data only (kit default 0.32)
};
```

Required generator changes (keep TRAP working unchanged; all fields optional):
1. **Ghost snares:** in the `snare` case, non-anchor hits get `ghost.velocity` (0.3) and are capped
   with `limit(..., anchors + ghost.max)`. Today they come out at 0.45-1 and sound like extra backbeats.
2. **Rolls off by default:** `hatRolls` adds `chaos * 0.08` even on steps with no slot, so an
   empty `rollSlots` still rolls. Use `chance = 0` when there is no slot, honour `rolls.max` and
   `rolls.sizes`.
3. **Accent maps:** multiply velocities by the group's accent map after `place`, plus small
   per-hit variation (±0.06, seeded), so 8th hats are not flat.
4. **New roles/groups:** `bass` (pitched, group `bass`, reuses `bassFrom`; add to `pitchedRole`,
   `fill.ts` `isLow`, `ROLE_WEIGHTS`) and `shaker` (group `shaker`: time-keeper, no kick/snare mask,
   no `limit`, `DENSITY_SCALE` ~1.0, after hat in `ORDER`). In `kits.ts` `category()` map "Bass" and
   "808" to one kind so the rows can borrow each other's sounds; "Shaker" and "Rim" stay perc.
5. **Two snare anchors** already work in `place` and the kick mask. `bassFrom` uses
   `snareAnchor[0]` for "extra 808 after the snare"; use the last anchor (12) instead.
6. **Swing-aware rolls** (`hits.ts`): roll sub-hits use the straight step length, but a swung odd
   step is only `(1 - swing/2)` long, so with swing the last sub-hit lands after the next step.
   Scale roll offsets by the swung step length.
7. **Style tempo/swing ranges** as data; kit `bpm`/`swing` stay the defaults. No change to "Novi beat".
8. Tests (as for trap): snare on 4 and 12 every beat, kick on 0 and never on 4/12, ghosts
   ≤ 4 and ≤ 0.35 velocity, ≤ 1 roll of size 2, bass only on kick steps (+1), determinism.

Later, optional: per-group "lean" (snare 10-20 ms early, kick straight, hats own swing amount)
for a Dilla mode; kit-level vinyl bed; baked lo-fi buffers.

## Sources
- Roger Linn interview, Attack Magazine: https://www.attackmagazine.com/features/interview/roger-linn-swing-groove-magic-mpc-timing/ (and page 2)
- Frane, "Swing Rhythm in Classic Drum Breaks From Hip-Hop's Breakbeat Canon", Music Perception 34(3), 2017: https://www.sciencegate.app/document/10.1525/mp.2017.34.3.291
- Davies, Madison, Silva, Gouyon, "The effect of microtiming deviations on the perception of groove in short rhythms", 2013: https://repositorio.inesctec.pt/items/38083482-243e-4090-bfa6-735d148ee1ff
- Ethan Hein, "Dilla Time": https://ethanhein.substack.com/p/dilla-time ; The Pudding, groove: https://pudding.cool/2023/06/groove/
- Classic break transcriptions (from Hein's pattern collection): https://gist.github.com/hzulla/bbc3773c1161912843f4
- Native Instruments, "What is boom bap": https://www.native-instruments.com/blogs/blog/what-is-boom-bap
- Attack Magazine, "90s boom bap hip hop" beat dissected: https://www.attackmagazine.com/technique/beat-dissected/90s-boom-bap-hip-hop/
- MusicRadar, old-school hip-hop beat and J Dilla-style beat: https://www.musicradar.com/how-to/how-to-program-an-old-school-hip-hop-beat-in-your-daw , https://musicradar.com/how-to/program-j-dilla-hip-hop-beat
- Bonedo, Production Tutorial Boom Bap Beats #1: https://www.bonedo.de/artikel/production-tutorial-boom-bap-beats-1
- E-mu SP-1200 (12-bit, 26.04 kHz, SSM2044): https://www.wikipedia.org/wiki/SP-1200 ; https://blog.landr.com/sp-1200
- Low-pass bass technique ("The Low End Theory"): https://kenyonreview.org/2015/06/the-low-pass-theory-part-1/
