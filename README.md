# Gloamward — a lantern-lit maze descent

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/alejandroerros-code/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/alejandroerros-code/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Guide **Wren**, a lantern-bearer, down eight seeded depths of a sunken maze.
Her lantern oil drains every second, so a wrong turn is never free. Each
depth hides keys for the exit gate, ember shards worth score, oil flasks, and
**wardens** that hunt the shortest corridor to you. The map on the right
fills in as you explore — the exit is always marked, but the way there is
yours to ink.

## How to play

- **Move** — WASD / arrow keys, or click a corridor to walk there (swipe on touch)
- **Dash** — Shift / Space: burst past a warden
- **Flare** — F: burn 6 seconds of oil to stun nearby wardens and ink a wide
  circle of the map
- **Chalk** — Q: mark a junction you have already tried
- **Pause** P · **Restart depth** R · **Sound** M

Find every key, reach the EXIT gate before the oil runs out, and beat the
par time for a bonus. Every run is timed and counted: clock, par, oil,
hearts, shards, keys, steps and score are always on screen. Deeper mazes are
larger and darker, with more wardens, more keys, and their own palette — from
the Mosslight Halls to the Heart of the Gloam. Clear all eight to escape.

The default seed is the date, so each day deals a fresh descent; add
`?seed=anything` to the URL to replay a particular set of mazes.

## How to run

No build step, no dependencies, no network. Serve the `game/` folder with any
static server, or use the bundled one (Node 22):

```sh
node serve.ts        # then open http://localhost:8080
```

`node main.ts` (with `MAKEFUN_OUTPUT_DIR` set outside the grader) copies
`game/` and `screenshots/` to the output directory and writes `dossier.json`
with the vendored make.fun library, as the competition requires.

## Structure

- `game/index.html` — the page; everything it loads lives under `game/`
- `game/src/config.js` — the eight depths, palettes, and tuning constants
- `game/src/rng.js` — seeded randomness (same seed, same maze)
- `game/src/maze.js` — maze generation (backtracker + braiding) and BFS pathfinding
- `game/src/world.js` — rules and simulation: oil, keys, wardens, pickups, win/lose
- `game/src/render.js` — canvas drawing: lantern light, HUD, filling map, screens
- `game/src/input.js` — keyboard, mouse click-to-walk, touch swipe
- `game/src/audio.js` — synthesized WebAudio sound, no audio files
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=cover|title|deep|win`)
- `game/src/main.js` — boot, fixed-step loop, screen transitions, `?test=1` self-check

MIT licensed. Built for the make.fun "best maze game" bounty.
