# Drum God

Toy drum machine in the browser. The user is "vibe coding": they only see the
end product, the codebase is fully the agent's. Talk to the user in Croatian.

Product direction (decided with the user):
- Toy, not a pro tool: instant fun, can't sound bad, random beats, undo.
- Drums first, plus later ONE melodic layer (bass/chords) that can't go wrong.
- Input style is still an experiment: grid exists; circle and "energy/density"
  generator views are planned so the user can compare. All views edit the same
  `Pattern`, so a view is just UI.
- The user listens to trap/rap: Trap is the default kit (808 with notes, hat rolls,
  half-time snare). Second kit: Boom Bap (swung 16ths, backbeat on 2 and 4, ghost snares,
  bassline instead of 808; `docs/boom-bap.md`). Kits live in `src/audio/kits.ts`; sounds are
  synthesized recipes in `src/audio/sounds/`. Later: sound packs mixing recipes and sample files.
- Each kit row offers sound variants (`slots` in `kits.ts`), plus same-kind sounds from
  other kits; clicking a row's name sticker (Grid and Krug) opens them (`src/ui/sound-menu.ts`).
- Pad gestures follow FL Studio: left click draws (click an active pad = cycle roll),
  right click erases, drag up/down = velocity (808: note).
- Fills (`src/model/fill.ts`): every N bars the last beat plays a generated variation;
  the "Fill" button above the grid sets N, dots show the bar count.
- Views: "Grid" and "Krug" (circle, Euclidean hits/length/rotate per row) tabs above the grid.
- "Novi beat" (`src/model/generate.ts`) is style-driven: few hard rules (kick on 1, snare on its
  anchors, bass follows the kick), level maps per role in `src/model/styles.ts`, noise scaled by
  chaos, and it picks the candidate most unlike recent beats. 1/3 of beats ignore the maps ("wild").
  The user wants explorable over safe. A new genre = a kit plus a `Style`. Novi beat never changes
  tempo or swing (decided with the user). Background: `docs/beat-generation.md`.
- Live melody (`src/ui/keys.ts`): the A and Z letter rows play the minor pentatonic in the 808's
  key (no wrong notes), physical key positions labelled with the user's layout. "Na ritam" snaps
  notes to the nearest 16th (`StepClock.snap`). Melody sounds are per kit (`leads` in kits.ts,
  recipes in `sounds/lead.ts`), picked from the sticker on the strip.
- Next: record the live melody into a loop (1-2 bars), then one-key chords; generative knobs view
  (density/chaos/syncopation/energy are `Knobs` in generate.ts).

## Commands
- `npm run dev` – dev server on http://localhost:5199 (`.claude/launch.json`: "drum-god")
- `npm run check` – typecheck + Biome lint/format check + tests. Run after every change.
- `npm run fix` – Biome auto-format and safe fixes.

## Layout
- `src/model/` – pure rhythm logic (patterns, random/mutate, timing), no audio or DOM
- `src/audio/` – Web Audio: playback engine, offline rendering, sound recipes in `sounds/`
- `src/ui/` – vanilla DOM views, no framework; `src/state.ts` holds app state
- `tests/` – Vitest; audio tests render real sound in Node

## Feedback loops
- Tests render real audio in Node via `node-web-audio-api` (OfflineAudioContext):
  every sound must be audible, not clip, decay to silence, respond to velocity.
  New sounds get these checks automatically. Per-sound levels:
  `REPORT=1 npx vitest run tests/report.test.ts --reporter=verbose`.
- Check UI in the built-in browser. Pad, mute and knob labels carry their state, so the
  accessibility tree shows the whole beat; keep it that way. `window.drumGod` exposes `{ store, engine }`.

## Design and copy
- Look: blue molded-plastic toy on a pink table, Fredoka, pads are plastic keys
  that light in the instrument's color. Keep new UI in that world.
- Desktop only: no mobile layout work.
- Interactions should be discoverable on the control itself; no help text bars.
- UI copy is Croatian, short, plain. Instrument names stay English (as in FL Studio).
