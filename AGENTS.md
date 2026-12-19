# Drum God

Toy drum machine in the browser. The user is "vibe coding": they only judge the end
product, the codebase is fully the agent's. Talk to the user in Croatian.

## Product decisions (made with the user; don't undo without asking)
- A toy, not a pro tool: instant fun, can't sound bad, undo for everything.
- Explorable over safe: "Novi beat" may surprise. Few hard rules per style, noise does the
  rest, and it picks the beat least like recent ones. Novi beat never changes tempo or swing.
- One melodic layer that can't go wrong: everything pitched (808, bass, live melody) uses the
  same minor pentatonic in F (`SCALE` in `src/model/pattern.ts`).
- A genre is a kit (`src/audio/kits.ts`) plus a generator style (`src/model/styles.ts`).
  Research behind them is in `docs/`.
- Pad gestures follow FL Studio: left click draws (click an active pad cycles its roll), right
  click erases, drag up/down sets velocity (pitched rows: the note).
- All views edit the same `Pattern`; a view is only UI.
- Ideas for later: `docs/ideas.md`.

## Commands
- `npm run dev`: dev server on http://localhost:5199 (`.claude/launch.json`: "drum-god")
- `npm run check`: typecheck, Biome lint/format check, tests. Run after every change.
- `npm run fix`: Biome auto-format and safe fixes.
- `node scripts/curate-samples.ts`: rebuild the local sample kits (`samples/`, gitignored, never
  commit it) from the downloaded packs; see `docs/samples.md`.

## Layout
- `src/model/`: pure logic (patterns, generator, timing), no audio or DOM
- `src/audio/`: Web Audio engine, offline rendering, synthesized sound recipes in `sounds/`
- `src/ui/`: vanilla DOM, no framework; `src/state.ts` holds app state
- `tests/`: Vitest; audio tests render real sound in Node

## Feedback loops
- Audio tests render every sound in Node (`node-web-audio-api`): audible, no clipping, decays
  to silence, responds to velocity. New sounds get these checks automatically. Levels per sound:
  `REPORT=1 npx vitest run tests/report.test.ts --reporter=verbose`.
- Check UI in the built-in browser. Control labels carry their state, so the accessibility tree
  shows the whole beat; keep it that way. `window.drumGod` exposes `{ store, engine }`.

## Design and copy
- Blue molded-plastic toy on a pink table, Fredoka; pads light in the instrument's color.
  New UI stays in that world.
- Desktop only. The device has one design size and is scaled to fit the window.
- Interactions are discoverable on the control itself; no help text bars.
- UI copy is Croatian, short and plain. Instrument names stay English (as in FL Studio).
