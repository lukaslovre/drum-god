# Smarter beat generation (research, not built yet)

Research notes for replacing the independent per-step sampling in
`randomizePattern` with a better generator, and for the future generative view
(density / syncopation / chaos / energy knobs). Steps are 0-based, 16 per bar.

## What is wrong today
- Kick and 808 are sampled independently, so the low end clashes. Biggest audible problem.
- Hat rolls land on any hit. In trap they go just before landmarks (the snare, the next "1").
- Trap Open Hat / Rim / Perc rows use classic role weights and ignore the half-time snare.
- No rules between instruments (kick off the snare step, open hat replaces closed hat, perc in gaps).
- 808 notes are random per hit, so there is no phrase shape.

## Trap rules (140 BPM, half-time, snare on step 8)
- Snare and clap on 8 every bar; optional pickup snare on 15.
- Kick: anchor on 0, sparse, syncopated, never on 8. Tresillo lead-in `x--x--x-` is common.
- 808 plays on the kick hits, mono (each hit cuts the last), simple line: root on 0,
  movement near the bar end. Glides (octave slides) need a future per-step glide flag.
- Hats: steady 8ths/16ths, rolls (2 = 32nds, 3 = triplets, 4 = 64ths) on the last hats before
  a landmark (steps 6-7, 14-15). Dotted 3-3-3-3-4 hat gives a triplet feel.
- Open hat on 6 and/or 14, removing the closed hat there. Perc: 1-3 hits in the gaps.
- Variation between bars = same bar, different ending (fills already do this).

## Design: Grids-style generator
Model: Mutable Instruments Grids. Each step has a *level* from a curated archetype map, plus
fixed per-seed noise scaled by chaos; a step plays when `level > 1 - density`. Moving density
adds/removes hits in a fixed order, so knobs change the beat smoothly.

Level map notation: `X` 1.0, `O` 0.85, `o` 0.6, `+` 0.4, `.` 0.2, `-` 0.

Trap kick archetypes (step 8 always `-`):
```
X------O--O--+-.
X--O--O---O---+-
X-----O---O--O--
X-O-------O---o-
X------O-O----+-
X---------O-O-+-
```
Snare `--------X------.`; clap copies the snare. Hats `X+O+X+O+X+O+X+O+` or `X--O--O--O--O---`.
Roll slots: 7 and 15 high; 6, 14, 3, 11 medium. Open hat `------o-------O-`. Perc `---+--+----O-+--`
masked by kick and snare. 808 = kick hits (drop at most one, one extra after step 8 at high energy);
notes from a per-seed contour fixed per step (step 0 = root), e.g. last notes `[0,0,7] [0,12,10] [0,0,3] [0,7,5]`.
Klasik (boom bap): snare `----X-------X---`, kicks `X-----+---O-----` / `X------O-+O---+-`, hats `X.O.X.O.X.O.X.O.`.

Pipeline `generate(style, tracks, seed, knobs)`: pick archetype(s) by seed (optionally morph two),
fixed noise per role/step, `L = level + syncopation*S[step] + chaos*noise`, anchors locked
(kick 0, snare 8), play if `L > 1 - density`, velocity from the margin (barely-in = ghost),
then cross-role pass: snare -> kick (masked) -> 808 from kick -> hats -> rolls -> open hat -> perc.

Knobs: density = threshold; syncopation = weight to weak positions; chaos = noise scale;
energy = rolls, open hat, perc, 808 extra, accents. "Novi beat" = new seed (best of N by score);
row dice = new sub-seed for that role; store `{seed, knobs}` with the pattern.

## Tests (the agent can't listen)
- Hard rules over 500 seeds per kit: kick and 808 on 0, snare on 8, no kick on 8; 808 only on kick
  steps (+1 extra); notes in SCALE; rolls only in slots, max 3; open hat max 2 and never with a
  closed hat; perc never on kick/snare; 2-6 kicks; Klasik snare on 4 and 12; deterministic.
- Soft score for best-of-N: kick syncopation in a band, close to an archetype, hat density band,
  at least one ornament on 6-7 or 14-15.
- Diversity: >= 25 distinct kick patterns over 200 seeds, no archetype > 35%.
- Knob stability: density sweep gives monotone supersets; a 0.05 knob move changes <= 2 cells per role.

## Plan
1. `src/model/styles.ts` (archetypes), `style` on `KitDef`, `src/model/generate.ts` with the
   cross-role pass; point `randomizePattern` / `randomizeTrack` at it. Biggest audible win.
2. `src/model/score.ts` + tests; "Novi beat" = best of 16 seeds.
3. Knob parameters + stability tests; store seed and knobs (manual edits as an override mask).
4. Later: 808 glides in the engine, multi-bar AAAB variation.

Sources: Reason Studios trap cheat sheet; Native Instruments "How to make a trap beat";
MusicRadar trap tricks and mixed-resolution hats; Mutable Instruments Grids manual and source;
Toussaint, "The Euclidean algorithm generates traditional musical rhythms"; Gillick et al.,
GrooVAE (ICML 2019); Vogl & Knees, NIME 2017; Sioros & Guedes 2014 (syncopation).
