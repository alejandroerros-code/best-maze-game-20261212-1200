// Screenshot scenes (?shot=cover|title|deep|win). Each one plays the real
// rules forward with an autopilot that pathfinds to the nearest key, then the
// gate — collecting shards, dropping chalk, flaring at wardens on the way —
// so every frame is a moment a player could actually reach, and the same
// seed always gives the same frame.

import { STEP } from './config.js';
import { distanceField, findPath } from './maze.js';
import { SCREEN, startDepth, update } from './world.js';

const IDLE = { dx: 0, dy: 0, dash: false, flare: false, chalk: false };

/** One autopilot decision: steer along the shortest corridor to the goal. */
function autopilotInput(state, memory) {
  const level = state.level;
  const player = state.player;
  const tile = { x: Math.floor(player.x), y: Math.floor(player.y) };
  const field = distanceField(level.maze, tile.x, tile.y);
  const distTo = (p) => field[p.y * level.maze.w + p.x];

  // Goal: nearest key still hidden, else the exit gate; grab a shard or
  // flask only when it is nearly on the way.
  let goal = null;
  let best = Infinity;
  for (const key of level.keys) {
    if (key.taken) continue;
    const d = distTo(key);
    if (d !== -1 && d < best) { best = d; goal = key; }
  }
  if (!goal) goal = level.exit;
  if (level.oil < 45) {
    for (const flask of level.flasks) {
      if (!flask.taken && distTo(flask) !== -1 && distTo(flask) < 14) goal = flask;
    }
  }

  const path = findPath(level.maze, tile.x, tile.y, goal.x, goal.y) ?? [];
  let dx = 0;
  let dy = 0;
  if (path.length > 0) {
    const next = path[Math.min(1, path.length - 1)];
    dx = next.x + 0.5 - player.x;
    dy = next.y + 0.5 - player.y;
  }

  // Flare when a warden closes in; dash down long straight corridors;
  // chalk every junction-ish stretch so the map shows a travelled route.
  const wardenNear = level.wardens.some(
    (w) => w.stun <= 0 && Math.hypot(w.x - player.x, w.y - player.y) < 2.6,
  );
  memory.sinceChalk += STEP;
  const chalk = memory.sinceChalk > 7;
  if (chalk) memory.sinceChalk = 0;
  const straight = path.length > 6
    && path.slice(0, 6).every((t) => t.x === path[0].x || t.y === path[0].y);
  return {
    dx, dy,
    dash: straight && player.dashCd <= 0,
    flare: wardenNear && level.flareCd <= 0,
    chalk,
  };
}

function simulate(state, seconds, memory, stopWhen = null) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (state.screen !== SCREEN.PLAY) break;
    update(state, autopilotInput(state, memory), STEP);
    state.events.length = 0;
    if (stopWhen && stopWhen(state)) break;
  }
}

/** Put `state` into the named screenshot scene. Returns a short description. */
export function applyShot(state, name) {
  const memory = { sinceChalk: 3 };
  if (name === 'title') {
    state.screen = SCREEN.PLAY;
    update(state, { ...IDLE, flare: true }, STEP); // one honest flare of light
    for (let i = 0; i < 30; i++) update(state, IDLE, STEP);
    state.events.length = 0;
    state.screen = SCREEN.TITLE;
    state.level.messageT = 0;
    return 'title over the first depth, lantern flared';
  }
  if (name === 'cover') {
    startDepth(state, 2, { keepHearts: true }); // The Cistern: 2 keys, 2 wardens
    state.screen = SCREEN.PLAY;
    simulate(state, 40, memory, (s) => s.level.keysGot >= 1 && s.level.time > 26);
    update(state, { ...IDLE, flare: state.level.flareCd <= 0 }, STEP);
    simulate(state, 0.35, memory);
    return 'mid-run in The Cistern, one key held, flare lit';
  }
  if (name === 'deep') {
    startDepth(state, 5, { keepHearts: true }); // Gloam Market: 3 keys, 3 wardens
    state.screen = SCREEN.PLAY;
    simulate(state, 62, memory, (s) => s.level.keysGot >= 2 && s.level.time > 44);
    update(state, { ...IDLE, flare: state.level.flareCd <= 0 }, STEP);
    simulate(state, 0.3, memory);
    return 'deep in the Gloam Market, map well inked';
  }
  if (name === 'win') {
    state.screen = SCREEN.PLAY;
    simulate(state, 300, memory, (s) => s.screen !== SCREEN.PLAY);
    for (let i = 0; i < 45; i++) update(state, IDLE, STEP); // let the tally settle
    state.events.length = 0;
    return 'depth 1 cleared by the autopilot, tally up';
  }
  return 'no scene';
}
