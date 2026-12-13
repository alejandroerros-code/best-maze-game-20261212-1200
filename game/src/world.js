// The rules of Gloamward: one run down eight seeded depths. Wren carries a
// lantern whose oil is always draining; each depth hides keys for the exit
// gate, ember shards worth score, oil flasks, and wardens that hunt by the
// shortest corridor. This file owns state and simulation only — no drawing,
// no DOM — so screenshot scenes and tests can play it headlessly.

import { DEPTHS, FLARE, OIL, PLAYER, SCORE } from './config.js';
import { distanceField, findPath, floorNeighbours, generateMaze, isWall, rankedCells } from './maze.js';
import { makeRng } from './rng.js';

export const SCREEN = {
  TITLE: 'title', PLAY: 'play', PAUSED: 'paused',
  DEPTH_DONE: 'depthDone', GAME_OVER: 'gameOver', VICTORY: 'victory',
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;

/** A fresh run: title screen up, depth 1 generated behind it as a backdrop. */
export function createRun(seed) {
  const state = {
    seed, screen: SCREEN.TITLE, depthIndex: 0,
    score: 0, totalTime: 0, totalSteps: 0, totalShards: 0, depthsCleared: 0,
    hearts: PLAYER.hearts, muted: false, events: [], lastTally: null, cause: null,
    fx: makeRng(`fx:${seed}`), level: null, player: null,
  };
  startDepth(state, 0, { keepHearts: true });
  return state;
}

/** Begin (or restart) a depth: generate its maze and place everything in it. */
export function startDepth(state, depthIndex, options = {}) {
  const spec = DEPTHS[depthIndex];
  const rng = makeRng(`${state.seed}:depth:${depthIndex}`);
  const maze = generateMaze(spec.cols, spec.rows, spec.braid, rng);
  const start = { x: 1, y: 1 };
  const dist = distanceField(maze, start.x, start.y);
  const cells = rankedCells(maze, dist);
  const exit = { x: cells[0].x, y: cells[0].y };
  const taken = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]);
  const claim = (p) => taken.add(`${p.x},${p.y}`);
  const free = (p) => !taken.has(`${p.x},${p.y}`);

  // Keys: far from the start, spread from each other, favouring dead ends so
  // finding one feels like reaching the end of a held breath.
  const keys = [];
  const keyPool = cells.filter((c) => c.d > cells[0].d * 0.35 && free(c));
  for (let i = 0; i < spec.keys; i++) {
    let best = null;
    let bestScore = -Infinity;
    for (const c of keyPool) {
      if (!free(c)) continue;
      const spread = Math.min(
        dist2(c.x, c.y, start.x, start.y),
        dist2(c.x, c.y, exit.x, exit.y),
        ...keys.map((k) => dist2(c.x, c.y, k.x, k.y)),
      );
      const deadEnd = floorNeighbours(maze, c.x, c.y) === 1 ? 26 : 0;
      const score = spread + deadEnd + rng.range(0, 18);
      if (score > bestScore) { bestScore = score; best = c; }
    }
    keys.push({ x: best.x, y: best.y, color: i, taken: false });
    claim(best);
  }

  // Scatter helper: random floor tiles at least `minDist` from the start.
  const scatter = (count, minDist) => {
    const spots = [];
    for (let y = 1; y < maze.h - 1; y++) {
      for (let x = 1; x < maze.w - 1; x++) {
        if (!isWall(maze, x, y) && dist[y * maze.w + x] >= minDist) spots.push({ x, y });
      }
    }
    rng.shuffle(spots);
    const chosen = [];
    for (const spot of spots) {
      if (chosen.length >= count) break;
      if (!free(spot)) continue;
      if (chosen.some((c) => dist2(c.x, c.y, spot.x, spot.y) < 9)) continue;
      chosen.push(spot);
      claim(spot);
    }
    return chosen;
  };

  const shards = scatter(Math.round(spec.cols * spec.rows * 0.34), 5)
    .map((p) => ({ ...p, taken: false, phase: rng.range(0, Math.PI * 2) }));
  const flasks = scatter(3 + Math.floor(depthIndex / 2), 9).map((p) => ({ ...p, taken: false }));
  const hearts = depthIndex === 0 ? [] : scatter(1, 12).map((p) => ({ ...p, taken: false }));

  // Wardens wake far from the entrance, spread across the maze.
  const wardens = [];
  const wardenPool = cells.filter((c) => c.d > cells[0].d * 0.45 && free(c));
  rng.shuffle(wardenPool);
  for (const spot of wardenPool) {
    if (wardens.length >= spec.wardens) break;
    if (wardens.some((w) => dist2(w.x, w.y, spot.x, spot.y) < 64)) continue;
    wardens.push({
      x: spot.x + 0.5, y: spot.y + 0.5, path: [], pathI: 0, repathT: rng.range(0, 0.4),
      mode: 'patrol', target: null, stun: 0, wobble: rng.range(0, Math.PI * 2),
      speed: 2.05 + depthIndex * 0.13,
    });
  }

  state.depthIndex = depthIndex;
  if (!options.keepHearts) state.hearts = Math.min(PLAYER.hearts, state.hearts + 1);
  state.level = {
    spec, maze, start, exit, keys, shards, flasks, hearts, wardens,
    explored: new Uint8Array(maze.w * maze.h),
    chalk: new Set(), particles: [], floaters: [],
    oil: spec.oil, time: 0, steps: 0, shardsGot: 0, keysGot: 0,
    flareT: 0, flareCd: 0, lockedMsgT: 0, oilWarned: 0, shake: 0,
    message: null, messageT: 0, clickPath: [], dustT: 0,
  };
  state.player = {
    x: start.x + 0.5, y: start.y + 0.5, vx: 0, vy: 0, facing: 1, moving: false,
    dashT: 0, dashCd: 0, dashDx: 1, dashDy: 0, invuln: 0, tileX: start.x, tileY: start.y,
    walkPhase: 0,
  };
  markExplored(state, PLAYER.exploreRadius);
  say(state, `Depth ${depthIndex + 1} — ${spec.name}. Find ${spec.keys} key${spec.keys > 1 ? 's' : ''}, then the gate.`);
  return state;
}

export function say(state, text, seconds = 4.5) {
  state.level.message = text;
  state.level.messageT = seconds;
}

function emit(state, type, x, y, text) {
  state.events.push({ type, x, y, text });
}

/** Write every tile within `radius` of Wren onto the map. */
export function markExplored(state, radius) {
  const { maze, explored } = state.level;
  const p = state.player;
  const r = Math.ceil(radius);
  for (let y = Math.floor(p.y) - r; y <= Math.floor(p.y) + r; y++) {
    for (let x = Math.floor(p.x) - r; x <= Math.floor(p.x) + r; x++) {
      if (x < 0 || y < 0 || x >= maze.w || y >= maze.h) continue;
      if (dist2(x + 0.5, y + 0.5, p.x, p.y) <= radius * radius) explored[y * maze.w + x] = 1;
    }
  }
}

export function exploredFraction(state) {
  const { explored } = state.level;
  let seen = 0;
  for (const v of explored) seen += v;
  return seen / explored.length;
}

/** Mouse control: walk the shortest corridor to a clicked tile. */
export function setClickTarget(state, tx, ty) {
  const { maze } = state.level;
  if (isWall(maze, tx, ty)) return false;
  const path = findPath(maze, Math.floor(state.player.x), Math.floor(state.player.y), tx, ty);
  if (!path) return false;
  state.level.clickPath = path;
  emit(state, 'click', tx + 0.5, ty + 0.5);
  return true;
}

function collides(maze, x, y, radius) {
  const x0 = Math.floor(x - radius);
  const x1 = Math.floor(x + radius);
  const y0 = Math.floor(y - radius);
  const y1 = Math.floor(y + radius);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isWall(maze, tx, ty)) continue;
      const nearX = clamp(x, tx, tx + 1);
      const nearY = clamp(y, ty, ty + 1);
      if (dist2(x, y, nearX, nearY) < radius * radius) return true;
    }
  }
  return false;
}

function moveActor(state, actor, dx, dy, radius) {
  const { maze } = state.level;
  if (!collides(maze, actor.x + dx, actor.y, radius)) actor.x += dx;
  if (!collides(maze, actor.x, actor.y + dy, radius)) actor.y += dy;
}

function burst(state, x, y, color, count, speed = 2.2, life = 0.7, size = 3) {
  for (let i = 0; i < count; i++) {
    const a = state.fx.range(0, Math.PI * 2);
    const s = state.fx.range(speed * 0.3, speed);
    state.level.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.6,
      life: state.fx.range(life * 0.5, life), maxLife: life, color, size: state.fx.range(size * 0.5, size),
    });
  }
}

function floater(state, x, y, text, color) {
  state.level.floaters.push({ x, y, text, color, life: 1.4 });
}

/** Advance particles, floaters and timers that run on every screen. */
export function updateFx(state, dt) {
  const level = state.level;
  for (const p of level.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 2.4 * dt;
    p.vy = p.vy * (1 - 2.4 * dt) - 0.8 * dt;
  }
  level.particles = level.particles.filter((p) => p.life > 0);
  for (const f of level.floaters) { f.life -= dt; f.y -= 0.55 * dt; }
  level.floaters = level.floaters.filter((f) => f.life > 0);
  level.shake = Math.max(0, level.shake - dt * 2.6);
  if (level.messageT > 0) level.messageT -= dt;
}

/** One fixed simulation step. input: { dx, dy, dash, flare, chalk } (edges pre-latched). */
export function update(state, input, dt) {
  if (state.screen !== SCREEN.PLAY) { updateFx(state, dt); return; }
  const level = state.level;
  const player = state.player;
  const spec = level.spec;
  level.time += dt;
  state.totalTime += dt;
  level.oil -= OIL.drainPerSecond * dt;
  level.flareT = Math.max(0, level.flareT - dt);
  level.flareCd = Math.max(0, level.flareCd - dt);
  level.lockedMsgT = Math.max(0, level.lockedMsgT - dt);
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.invuln = Math.max(0, player.invuln - dt);

  if (level.oil <= 30 && level.oilWarned === 0) { level.oilWarned = 1; say(state, 'The lantern gutters — find an oil flask!'); emit(state, 'warn'); }
  if (level.oil <= 12 && level.oilWarned === 1) { level.oilWarned = 2; say(state, 'Almost dark. Hurry!'); emit(state, 'warn'); }
  if (level.oil <= 0) {
    level.oil = 0;
    state.cause = 'dark';
    state.screen = SCREEN.GAME_OVER;
    emit(state, 'gameOver');
    return;
  }

  // --- movement: keys win, otherwise follow a clicked path ---
  let dx = input.dx;
  let dy = input.dy;
  if (dx !== 0 || dy !== 0) level.clickPath = [];
  else if (level.clickPath.length > 0) {
    const next = level.clickPath[0];
    const wx = next.x + 0.5 - player.x;
    const wy = next.y + 0.5 - player.y;
    if (Math.hypot(wx, wy) < 0.09) level.clickPath.shift();
    else { dx = wx; dy = wy; }
  }
  const len = Math.hypot(dx, dy);
  player.moving = len > 0.01;
  if (player.moving) {
    dx /= len; dy /= len;
    if (dx !== 0) player.facing = dx > 0 ? 1 : -1;
    player.walkPhase += dt * 11;
  }
  if (input.dash && player.dashCd <= 0 && player.moving) {
    player.dashT = PLAYER.dashTime;
    player.dashCd = PLAYER.dashCooldown;
    player.dashDx = dx;
    player.dashDy = dy;
    emit(state, 'dash', player.x, player.y);
    burst(state, player.x, player.y, spec.palette.glow, 10, 1.6, 0.45, 2.5);
  }
  let speed = PLAYER.speed;
  let moveX = dx;
  let moveY = dy;
  if (player.dashT > 0) {
    player.dashT -= dt;
    speed = PLAYER.dashSpeed;
    moveX = player.dashDx;
    moveY = player.dashDy;
    player.moving = true;
  }
  const beforeX = player.x;
  const beforeY = player.y;
  moveActor(state, player, moveX * speed * dt, moveY * speed * dt, PLAYER.radius);
  player.vx = (player.x - beforeX) / dt;
  player.vy = (player.y - beforeY) / dt;
  const tileX = Math.floor(player.x);
  const tileY = Math.floor(player.y);
  if (tileX !== player.tileX || tileY !== player.tileY) {
    player.tileX = tileX;
    player.tileY = tileY;
    level.steps += 1;
    state.totalSteps += 1;
  }
  markExplored(state, PLAYER.exploreRadius);

  // --- tools that change the route ---
  if (input.flare && level.flareCd <= 0 && level.oil > FLARE.cost + 2) {
    level.oil -= FLARE.cost;
    level.flareT = FLARE.time;
    level.flareCd = FLARE.cooldown;
    markExplored(state, FLARE.radius);
    for (const w of level.wardens) {
      if (dist2(w.x, w.y, player.x, player.y) <= FLARE.radius ** 2) w.stun = Math.max(w.stun, FLARE.stun);
    }
    burst(state, player.x, player.y, '#ffe9b8', 42, 5.5, 0.8, 3);
    emit(state, 'flare', player.x, player.y);
    say(state, 'Flare! The wardens reel back, and the map drinks the light.', 2.6);
  }
  if (input.chalk) {
    const key = `${tileX},${tileY}`;
    if (!level.chalk.has(key) && level.chalk.size < 90) {
      level.chalk.add(key);
      emit(state, 'chalk', player.x, player.y);
      burst(state, player.x, player.y + 0.3, '#e8f4ff', 6, 0.9, 0.5, 2);
    }
  }

  // --- pickups ---
  const near = (p, r = 0.58) => dist2(p.x + 0.5, p.y + 0.5, player.x, player.y) < r * r;
  for (const shard of level.shards) {
    if (shard.taken || !near(shard)) continue;
    shard.taken = true;
    level.shardsGot += 1;
    state.totalShards += 1;
    state.score += SCORE.shard;
    burst(state, shard.x + 0.5, shard.y + 0.5, spec.palette.accent, 12, 2.4, 0.6, 2.6);
    floater(state, shard.x + 0.5, shard.y, `+${SCORE.shard}`, spec.palette.accent);
    emit(state, 'shard', shard.x + 0.5, shard.y + 0.5);
  }
  for (const key of level.keys) {
    if (key.taken || !near(key, 0.66)) continue;
    key.taken = true;
    level.keysGot += 1;
    state.score += SCORE.key;
    burst(state, key.x + 0.5, key.y + 0.5, '#ffd166', 26, 3.2, 0.9, 3.2);
    floater(state, key.x + 0.5, key.y, 'KEY!', '#ffd166');
    emit(state, 'key', key.x + 0.5, key.y + 0.5);
    say(state, level.keysGot >= spec.keys
      ? 'Every key is yours — the exit gate stands open. Go!'
      : `A key! ${spec.keys - level.keysGot} more for the gate.`);
  }
  for (const flask of level.flasks) {
    if (flask.taken || !near(flask)) continue;
    flask.taken = true;
    level.oil += OIL.flaskSeconds;
    state.score += SCORE.flask;
    burst(state, flask.x + 0.5, flask.y + 0.5, '#ffb454', 16, 2.2, 0.7, 3);
    floater(state, flask.x + 0.5, flask.y, `+${OIL.flaskSeconds}s oil`, '#ffb454');
    emit(state, 'flask', flask.x + 0.5, flask.y + 0.5);
  }
  for (const heart of level.hearts) {
    if (heart.taken || !near(heart)) continue;
    heart.taken = true;
    state.hearts = Math.min(PLAYER.hearts, state.hearts + 1);
    state.score += SCORE.heart;
    burst(state, heart.x + 0.5, heart.y + 0.5, '#ff6f91', 18, 2.4, 0.8, 3);
    floater(state, heart.x + 0.5, heart.y, '+1 heart', '#ff6f91');
    emit(state, 'heart', heart.x + 0.5, heart.y + 0.5);
  }

  updateWardens(state, dt);
  if (state.screen !== SCREEN.PLAY) return; // a warden ended the run

  // --- the exit gate ---
  const exitDist = Math.hypot(level.exit.x + 0.5 - player.x, level.exit.y + 0.5 - player.y);
  if (exitDist < 0.62) {
    if (level.keysGot >= spec.keys) {
      const parBonus = Math.max(0, Math.round((spec.par - level.time) * SCORE.parBonusPerSecond));
      const oilBonus = Math.round(level.oil) * 2;
      const gained = SCORE.depth + parBonus + oilBonus;
      state.score += gained;
      state.depthsCleared += 1;
      state.lastTally = {
        depth: state.depthIndex + 1, name: spec.name, time: level.time, par: spec.par,
        steps: level.steps, shards: level.shardsGot, shardsTotal: level.shards.length,
        parBonus, oilBonus, gained, score: state.score,
      };
      burst(state, player.x, player.y, '#ffe9b8', 70, 4.5, 1.2, 3.6);
      emit(state, 'depthDone', player.x, player.y);
      state.screen = state.depthIndex >= DEPTHS.length - 1 ? SCREEN.VICTORY : SCREEN.DEPTH_DONE;
      return;
    }
    if (level.lockedMsgT <= 0) {
      level.lockedMsgT = 2.4;
      say(state, `The gate is locked. It wants ${spec.keys - level.keysGot} more key${spec.keys - level.keysGot > 1 ? 's' : ''} — follow the gold marks on your map.`);
      emit(state, 'locked', level.exit.x + 0.5, level.exit.y + 0.5);
    }
  }

  // Drifting dust in the lantern light.
  level.dustT -= dt;
  if (level.dustT <= 0) {
    level.dustT = 0.14;
    const a = state.fx.range(0, Math.PI * 2);
    const r = state.fx.range(0.4, 3.6);
    level.particles.push({
      x: player.x + Math.cos(a) * r, y: player.y + Math.sin(a) * r,
      vx: state.fx.range(-0.12, 0.12), vy: state.fx.range(-0.2, -0.05),
      life: state.fx.range(1.2, 2.4), maxLife: 2.4, color: spec.palette.glow, size: 1.4,
    });
  }
  updateFx(state, dt);
}

function updateWardens(state, dt) {
  const level = state.level;
  const player = state.player;
  const playerTile = { x: Math.floor(player.x), y: Math.floor(player.y) };
  const field = distanceField(level.maze, playerTile.x, playerTile.y);
  for (const w of level.wardens) {
    w.wobble += dt * 3.2;
    if (w.stun > 0) { w.stun -= dt; continue; }
    w.repathT -= dt;
    const wTile = { x: Math.floor(w.x), y: Math.floor(w.y) };
    const chaseDist = field[wTile.y * level.maze.w + wTile.x];
    const chasing = chaseDist !== -1 && chaseDist <= 7;
    if (chasing && w.mode !== 'chase') emit(state, 'wardenAlert', w.x, w.y);
    w.mode = chasing ? 'chase' : 'patrol';
    if (w.repathT <= 0 || w.pathI >= w.path.length) {
      w.repathT = chasing ? 0.32 : 0.8;
      let goal = playerTile;
      if (!chasing) {
        if (!w.target || (wTile.x === w.target.x && wTile.y === w.target.y)) {
          const cells = [];
          for (let cy = 0; cy < level.maze.rows; cy++) {
            for (let cx = 0; cx < level.maze.cols; cx++) cells.push({ x: cx * 2 + 1, y: cy * 2 + 1 });
          }
          w.target = state.fx.pick(cells);
        }
        goal = w.target;
      }
      w.path = findPath(level.maze, wTile.x, wTile.y, goal.x, goal.y) ?? [];
      w.pathI = 0;
    }
    const speed = w.speed * (chasing ? 1.22 : 0.72);
    let budget = speed * dt;
    while (budget > 0 && w.pathI < w.path.length) {
      const next = w.path[w.pathI];
      const tx = next.x + 0.5;
      const ty = next.y + 0.5;
      const d = Math.hypot(tx - w.x, ty - w.y);
      if (d <= budget) { w.x = tx; w.y = ty; w.pathI += 1; budget -= d; }
      else { w.x += ((tx - w.x) / d) * budget; w.y += ((ty - w.y) / d) * budget; budget = 0; }
    }
    if (player.invuln <= 0 && dist2(w.x, w.y, player.x, player.y) < 0.52 ** 2) {
      state.hearts -= 1;
      player.invuln = PLAYER.hurtInvulnerable;
      level.shake = 1;
      const a = Math.atan2(player.y - w.y, player.x - w.x);
      moveActor(state, player, Math.cos(a) * 1.1, Math.sin(a) * 1.1, PLAYER.radius);
      burst(state, player.x, player.y, '#ff5d73', 24, 3.4, 0.8, 3.2);
      floater(state, player.x, player.y - 0.6, '-1 heart', '#ff5d73');
      emit(state, 'hurt', player.x, player.y);
      w.stun = 1.1; // the warden recoils from the lantern after a strike
      if (state.hearts <= 0) {
        state.cause = 'wardens';
        state.screen = SCREEN.GAME_OVER;
        emit(state, 'gameOver');
        return;
      }
      say(state, 'A warden strikes! Dash (Shift) or flare (F) to shake them off.', 3);
    }
  }
}

/** After the tally: down to the next depth, hearts topped up by one. */
export function nextDepth(state) {
  startDepth(state, state.depthIndex + 1);
  state.screen = SCREEN.PLAY;
}

/** Restart the current depth after a fall, keeping score from earlier depths. */
export function retryDepth(state) {
  state.hearts = PLAYER.hearts;
  startDepth(state, state.depthIndex, { keepHearts: true });
  state.screen = SCREEN.PLAY;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
