# Drum God

Toy drum machine in the browser. The user is "vibe coding": they only see the
end product, the codebase is fully the agent's. Talk to the user in Croatian.

Product direction (decided with the user):
- Toy, not a pro tool: instant fun, can't sound bad, random/mutate, undo.
- Drums first, plus later ONE melodic layer (bass/chords) that can't go wrong.
- Input style is still an experiment: grid exists; circle and "energy/density"
  generator views are planned so the user can compare. All views edit the same
  `Pattern`, so a view is just UI.
- Sounds: synthesized recipes now (`src/audio/sounds/kit.ts`); later sound packs
  that can mix recipes and sample files (user will ask "I want X sounds").

## Commands
- `npm run dev` – Vite dev server on http://localhost:5199 (`.claude/launch.json`: "drum-god")
- `npm run check` – typecheck + all tests. Run after every change.
- `REPORT=1 npx vitest run tests/report.test.ts --reporter=verbose` – peak/rms/brightness per sound

## Layout
- `src/model/` – pure logic: pattern editing, random/mutate (role weights), timing, seeded RNG, presets
- `src/audio/clock.ts` – lookahead step clock (pure, tested with fake time)
- `src/audio/engine.ts` – live playback; `render.ts` – offline scheduling (tests, future WAV export)
- `src/audio/bus.ts` – master chain (compressor + soft clip) shared by live and offline
- `src/audio/sounds/` – sound recipes; any `BaseAudioContext`, so tests render them in Node
- `src/state.ts` – store, undo/redo, localStorage
- `src/ui/` – vanilla DOM, no framework

## Feedback loops
- Tests render real audio in Node via `node-web-audio-api` (OfflineAudioContext):
  every sound must be audible, not clip, decay to silence, respond to velocity.
  When adding a sound, these checks apply automatically (they iterate `KIT`).
- Check UI in the built-in browser; `window.drumGod` exposes `{ store, engine }`.
