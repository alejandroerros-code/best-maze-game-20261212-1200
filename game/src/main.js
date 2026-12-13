// Boot and the main loop: fixed-step simulation, screen transitions, sound
// for world events, and the ?seed= / ?shot= / ?test=1 hooks used to
// play-test and photograph the game. Default seed is the date, so every
// day deals a fresh set of eight mazes.

import { SoundBank } from './audio.js';
import { STEP, VIEW } from './config.js';
import { Input } from './input.js';
import { distanceField } from './maze.js';
import { draw, screenToTile } from './render.js';
import { applyShot } from './shots.js';
import {
  SCREEN, createRun, nextDepth, retryDepth, setClickTarget, startDepth, update,
} from './world.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const today = new Date();
const dailySeed = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
let state = createRun(params.get('seed') ?? dailySeed);
const sound = new SoundBank();
let shotTime = null;

if (params.has('shot')) {
  applyShot(state, params.get('shot'));
  shotTime = 12.34; // frozen animation clock: the same frame every capture
  draw(ctx, state, shotTime);
}

function startPlay() {
  if (state.screen === SCREEN.TITLE) state.screen = SCREEN.PLAY;
  else if (state.screen === SCREEN.DEPTH_DONE) nextDepth(state);
  else if (state.screen === SCREEN.GAME_OVER) retryDepth(state);
  else if (state.screen === SCREEN.VICTORY) {
    state = createRun(params.get('seed') ?? dailySeed);
    state.screen = SCREEN.PLAY;
  } else if (state.screen === SCREEN.PAUSED) state.screen = SCREEN.PLAY;
}

const input = new Input(canvas, {
  onAnyGesture: () => sound.unlock(),
  onClick: (px, py) => {
    if (state.screen !== SCREEN.PLAY) { startPlay(); return; }
    const tile = screenToTile(px, py);
    if (tile.inView) setClickTarget(state, tile.x, tile.y);
  },
});

function handleMenuKeys() {
  if (input.takeEdge('KeyM')) {
    state.muted = !state.muted;
    sound.setMuted(state.muted);
  }
  if (state.screen === SCREEN.PLAY) {
    if (input.takeEdge('KeyP', 'Escape')) state.screen = SCREEN.PAUSED;
    else if (input.takeEdge('KeyR')) retryDepth(state);
  } else if (state.screen === SCREEN.PAUSED) {
    if (input.takeEdge('KeyP', 'Escape', 'Enter')) state.screen = SCREEN.PLAY;
    else if (input.takeEdge('KeyR')) retryDepth(state);
  } else {
    if (input.takeEdge('Enter', 'Space')) startPlay();
    else if (input.takeEdge('KeyT')) state = createRun(params.get('seed') ?? dailySeed);
  }
}

let last = performance.now();
let accumulator = 0;
let statusT = 0;
function frame(nowMs) {
  requestAnimationFrame(frame);
  if (shotTime !== null) return; // screenshot scene: hold the frame
  const now = nowMs / 1000;
  accumulator += Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  handleMenuKeys();
  let first = true;
  while (accumulator >= STEP) {
    const sampled = input.sample();
    if (!first) { sampled.dash = false; sampled.flare = false; sampled.chalk = false; }
    first = false;
    update(state, sampled, STEP);
    accumulator -= STEP;
  }
  for (const event of state.events) sound.play(event.type);
  state.events.length = 0;
  draw(ctx, state, now);
  statusT -= 1;
  if (statusT <= 0) {
    statusT = 30;
    const level = state.level;
    status.textContent = `Depth ${state.depthIndex + 1}, ${level.spec.name}. `
      + `Keys ${level.keysGot} of ${level.spec.keys}, shards ${level.shardsGot}, `
      + `oil ${Math.ceil(level.oil)} seconds, hearts ${state.hearts}, score ${state.score}.`;
  }
}
requestAnimationFrame(frame);

// Headless self-check (?test=1): every depth of several seeds must be
// solvable (exit and keys reachable), generation must repeat exactly, and
// the autopilot must be able to clear depth 1 through the real rules.
if (params.has('test')) {
  const results = [];
  for (const seed of ['1', '7', '42', 'daily', 'gloam']) {
    const run = createRun(seed);
    for (let depth = 0; depth < 8; depth++) {
      startDepth(run, depth, { keepHearts: true });
      const { maze, exit, keys } = run.level;
      const field = distanceField(maze, 1, 1);
      const ok = field[exit.y * maze.w + exit.x] > 0
        && keys.every((k) => field[k.y * maze.w + k.x] > 0);
      results.push(`${seed}/d${depth + 1}:${ok ? 'solvable' : 'BROKEN'}`);
    }
  }
  const a = createRun('repeat');
  const b = createRun('repeat');
  results.push(`deterministic:${String(a.level.maze.tiles) === String(b.level.maze.tiles)}`);
  const winRun = createRun(params.get('seed') ?? '1');
  applyShot(winRun, 'win');
  results.push(`autopilot-clears-depth1:${winRun.screen === SCREEN.DEPTH_DONE} `
    + `time=${winRun.lastTally?.time.toFixed(1)} steps=${winRun.lastTally?.steps}`);
  const summary = results.join(' ');
  status.textContent = `TEST ${summary}`;
  document.title = `TEST ${results.every((r) => !r.includes('BROKEN') && !r.includes('false')) ? 'PASS' : 'FAIL'}`;
  window.__test = summary;
}
window.__game = () => state;
