// Drawing Gloamward: a lantern-lit maze on the left, a map that fills in as
// you explore on the right, and a HUD that always shows the run being timed
// and counted (clock, par, oil, hearts, shards, keys, steps, score).
// Everything is canvas shapes — no images, no fonts to load.

import { FLARE, HUD_H, KEY_COLORS, PANEL_W, PLAYER, TILE, VIEW } from './config.js';
import { isWall } from './maze.js';
import { SCREEN, exploredFraction, formatTime } from './world.js';

const VIEW_W = VIEW.width - PANEL_W;
const VIEW_H = VIEW.height - HUD_H;
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
let camera = { x: 0, y: 0 };

/** Convert a canvas pixel to the maze tile under it (for click-to-walk). */
export function screenToTile(px, py) {
  return {
    x: Math.floor((px + camera.x) / TILE),
    y: Math.floor((py - HUD_H + camera.y) / TILE),
    inView: px >= 0 && px < VIEW_W && py >= HUD_H && py < VIEW.height,
  };
}

const hash2 = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, { size = 16, color = '#e8ecf4', weight = 600, align = 'left', font = FONT, spacing = 0 } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(str, x, y);
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

export function draw(ctx, state, now) {
  ctx.fillStyle = '#0a0d14';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawMaze(ctx, state, now);
  drawHud(ctx, state, now);
  drawPanel(ctx, state, now);
  if (state.level.messageT > 0 && state.screen === SCREEN.PLAY) drawToast(ctx, state);
  if (state.screen === SCREEN.TITLE) drawTitle(ctx, state, now);
  else if (state.screen === SCREEN.PAUSED) drawPause(ctx, state);
  else if (state.screen === SCREEN.DEPTH_DONE) drawTally(ctx, state, now, false);
  else if (state.screen === SCREEN.VICTORY) drawTally(ctx, state, now, true);
  else if (state.screen === SCREEN.GAME_OVER) drawGameOver(ctx, state, now);
}

function drawMaze(ctx, state, now) {
  const level = state.level;
  const { maze, spec } = level;
  const pal = spec.palette;
  const player = state.player;
  const mazePxW = maze.w * TILE;
  const mazePxH = maze.h * TILE;
  const shakeX = level.shake > 0 ? (hash2(now * 60 | 0, 7) - 0.5) * 14 * level.shake : 0;
  const shakeY = level.shake > 0 ? (hash2(3, now * 60 | 0) - 0.5) * 14 * level.shake : 0;
  camera = {
    x: Math.max(0, Math.min(mazePxW - VIEW_W, player.x * TILE - VIEW_W / 2)) + shakeX,
    y: Math.max(0, Math.min(mazePxH - VIEW_H, player.y * TILE - VIEW_H / 2)) + shakeY,
  };
  if (mazePxW < VIEW_W) camera.x = (mazePxW - VIEW_W) / 2;
  if (mazePxH < VIEW_H) camera.y = (mazePxH - VIEW_H) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, HUD_H, VIEW_W, VIEW_H);
  ctx.clip();
  ctx.translate(-camera.x, HUD_H - camera.y);

  const x0 = Math.max(0, Math.floor(camera.x / TILE) - 1);
  const x1 = Math.min(maze.w - 1, Math.ceil((camera.x + VIEW_W) / TILE) + 1);
  const y0 = Math.max(0, Math.floor(camera.y / TILE) - 1);
  const y1 = Math.min(maze.h - 1, Math.ceil((camera.y + VIEW_H) / TILE) + 1);
  const lightR = PLAYER.lightRadius + (level.flareT > 0 ? (FLARE.radius - PLAYER.lightRadius) * Math.min(1, level.flareT / FLARE.time + 0.35) : 0)
    + Math.sin(now * 7.3) * 0.07 + Math.sin(now * 13.1) * 0.04; // lantern flicker

  // Floors first, then walls so wall tops can overlap the tile above.
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (isWall(maze, x, y)) continue;
      ctx.fillStyle = (x + y) % 2 === 0 ? pal.floor : pal.floorAlt;
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      const h = hash2(x, y);
      if (h > 0.82) { // worn flagstone crack
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x * TILE + 8 + h * 10, y * TILE + 10);
        ctx.lineTo(x * TILE + TILE / 2, y * TILE + TILE / 2 + (h - 0.9) * 40);
        ctx.lineTo(x * TILE + TILE - 9, y * TILE + TILE - 12);
        ctx.stroke();
      } else if (h < 0.1) { // scattered grit
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.beginPath();
        ctx.arc(x * TILE + 10 + h * 200, y * TILE + 12 + h * 160, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Chalk marks the player dropped.
  for (const key of level.chalk) {
    const [cx, cy] = key.split(',').map(Number);
    if (cx < x0 || cx > x1 || cy < y0 || cy > y1) continue;
    ctx.strokeStyle = 'rgba(232,244,255,0.85)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const px = cx * TILE + TILE / 2;
    const py = cy * TILE + TILE / 2;
    ctx.beginPath();
    ctx.moveTo(px - 8, py - 8); ctx.lineTo(px + 8, py + 8);
    ctx.moveTo(px + 8, py - 8); ctx.lineTo(px - 8, py + 8);
    ctx.stroke();
  }
  drawClickPath(ctx, state, now);
  drawExit(ctx, state, now);
  for (const shard of level.shards) if (!shard.taken) drawShard(ctx, shard, pal, now);
  for (const flask of level.flasks) if (!flask.taken) drawFlask(ctx, flask, now);
  for (const heart of level.hearts) if (!heart.taken) drawHeartPickup(ctx, heart, now);
  for (const key of level.keys) if (!key.taken) drawKey(ctx, key, now);

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!isWall(maze, x, y)) continue;
      const px = x * TILE;
      const py = y * TILE;
      const exposed = !isWall(maze, x, y + 1); // south face visible
      ctx.fillStyle = pal.wall;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = pal.wallTop;
      ctx.fillRect(px + 2, py + 2, TILE - 4, exposed ? TILE - 13 : TILE - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, 3);
      if (exposed) {
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.fillRect(px, py + TILE - 11, TILE, 11);
        ctx.fillStyle = pal.accent;
        ctx.globalAlpha = 0.5;
        ctx.fillRect(px + 2, py + TILE - 13, TILE - 4, 2);
        ctx.globalAlpha = 1;
      }
      const h = hash2(x * 3, y * 5);
      if (h > 0.86) { // a mossy / ember-flecked brick
        ctx.fillStyle = pal.accent;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(px + 10 + h * 22, py + 12 + h * 14, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  for (const warden of level.wardens) drawWarden(ctx, warden, now);
  drawPlayer(ctx, state, now);

  // Particles and floating score text, additive over the gloom.
  ctx.globalCompositeOperation = 'lighter';
  for (const p of level.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.9;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x * TILE, p.y * TILE, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  for (const f of level.floaters) {
    ctx.globalAlpha = Math.min(1, f.life);
    text(ctx, f.text, f.x * TILE, f.y * TILE, { size: 17, color: f.color, weight: 800, align: 'center' });
  }
  ctx.globalAlpha = 1;

  // Darkness: bright inside the lantern, dim where the map is known, black beyond.
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y);
      const explored = level.explored[y * maze.w + x] === 1;
      let alpha;
      if (d <= lightR * 0.55) alpha = 0;
      else if (d <= lightR) alpha = ((d - lightR * 0.55) / (lightR * 0.45)) * 0.52;
      else alpha = explored ? 0.68 : 0.94;
      if (alpha <= 0.01) continue;
      ctx.fillStyle = `rgba(5,7,14,${alpha.toFixed(3)})`;
      ctx.fillRect(x * TILE - 0.5, y * TILE - 0.5, TILE + 1, TILE + 1);
    }
  }
  // Warm lantern glow.
  const glow = ctx.createRadialGradient(player.x * TILE, player.y * TILE, 10, player.x * TILE, player.y * TILE, lightR * TILE);
  glow.addColorStop(0, 'rgba(255,190,100,0.20)');
  glow.addColorStop(0.55, 'rgba(255,160,70,0.08)');
  glow.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow;
  ctx.fillRect(camera.x, camera.y, VIEW_W, VIEW_H);
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

function drawClickPath(ctx, state, now) {
  const path = state.level.clickPath;
  if (path.length === 0) return;
  ctx.fillStyle = 'rgba(255,217,160,0.75)';
  path.forEach((tile, i) => {
    const r = 3 + Math.sin(now * 6 - i * 0.7) * 1.1;
    ctx.beginPath();
    ctx.arc(tile.x * TILE + TILE / 2, tile.y * TILE + TILE / 2, Math.max(1.6, r), 0, Math.PI * 2);
    ctx.fill();
  });
  const end = path[path.length - 1];
  ctx.strokeStyle = 'rgba(255,217,160,0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(end.x * TILE + TILE / 2, end.y * TILE + TILE / 2, 11 + Math.sin(now * 6) * 2, 0, Math.PI * 2);
  ctx.stroke();
}

function drawExit(ctx, state, now) {
  const level = state.level;
  const open = level.keysGot >= level.spec.keys;
  const cx = level.exit.x * TILE + TILE / 2;
  const cy = level.exit.y * TILE + TILE / 2;
  // Beacon: a column of light so the way out is findable across the dark.
  const beam = ctx.createLinearGradient(cx, cy - TILE * 3.4, cx, cy);
  beam.addColorStop(0, 'rgba(255,209,102,0)');
  beam.addColorStop(1, open ? 'rgba(140,255,190,0.34)' : 'rgba(255,209,102,0.30)');
  ctx.fillStyle = beam;
  ctx.fillRect(cx - 13, cy - TILE * 3.4, 26, TILE * 3.4);
  const pulse = 1 + Math.sin(now * 3.4) * 0.06;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pulse, pulse);
  // Stone arch with a glowing door.
  ctx.fillStyle = '#4a4038';
  roundRect(ctx, -19, -21, 38, 42, 16);
  ctx.fill();
  const doorGrad = ctx.createLinearGradient(0, -18, 0, 20);
  if (open) { doorGrad.addColorStop(0, '#b8ffd9'); doorGrad.addColorStop(1, '#2fae72'); }
  else { doorGrad.addColorStop(0, '#8a6a3b'); doorGrad.addColorStop(1, '#5c4426'); }
  ctx.fillStyle = doorGrad;
  roundRect(ctx, -14, -17, 28, 37, 12);
  ctx.fill();
  ctx.strokeStyle = open ? '#eafff2' : '#ffd166';
  ctx.lineWidth = 2.2;
  roundRect(ctx, -14, -17, 28, 37, 12);
  ctx.stroke();
  if (open) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 2, 5 + i * 4.4, now * 2 + i, now * 2 + i + 4.2);
      ctx.stroke();
    }
  } else {
    // One keyhole per key the gate still wants.
    const needed = level.spec.keys;
    for (let i = 0; i < needed; i++) {
      const kx = (i - (needed - 1) / 2) * 11;
      ctx.fillStyle = i < level.keysGot ? KEY_COLORS[i] : 'rgba(20,14,8,0.9)';
      ctx.beginPath();
      ctx.arc(kx, -2, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(kx - 1.6, -2, 3.2, 7);
    }
  }
  ctx.restore();
  text(ctx, open ? 'EXIT — OPEN' : 'EXIT GATE', cx, cy - TILE * 0.78, {
    size: 13, color: open ? '#9dffc9' : '#ffd166', weight: 800, align: 'center', spacing: 1,
  });
}

function drawShard(ctx, shard, pal, now) {
  const cx = shard.x * TILE + TILE / 2;
  const cy = shard.y * TILE + TILE / 2 + Math.sin(now * 3 + shard.phase) * 3;
  const spin = Math.abs(Math.cos(now * 2.6 + shard.phase)) * 0.75 + 0.25;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(spin, 1);
  ctx.shadowColor = pal.accent;
  ctx.shadowBlur = 12;
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6.5, 0); ctx.lineTo(0, 10); ctx.lineTo(-6.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(3.4, 0); ctx.lineTo(0, 4); ctx.lineTo(-3.4, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawKey(ctx, key, now) {
  const cx = key.x * TILE + TILE / 2;
  const cy = key.y * TILE + TILE / 2 + Math.sin(now * 2.8 + key.color * 2) * 3.4;
  const color = KEY_COLORS[key.color];
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.55 + Math.sin(now * 4) * 0.25;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 16 + Math.sin(now * 4) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.6 + Math.sin(now * 2.2) * 0.12);
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.arc(-7, 0, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, 0); ctx.lineTo(15, 0);
  ctx.moveTo(10, 0); ctx.lineTo(10, 7);
  ctx.moveTo(15, 0); ctx.lineTo(15, 9);
  ctx.stroke();
  ctx.restore();
}

function drawFlask(ctx, flask, now) {
  const cx = flask.x * TILE + TILE / 2;
  const cy = flask.y * TILE + TILE / 2 + Math.sin(now * 2.4 + flask.x) * 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.shadowColor = '#ffb454';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#7a4a21';
  roundRect(ctx, -7, -4, 14, 15, 5);
  ctx.fill();
  ctx.fillStyle = '#ffb454';
  roundRect(ctx, -5, 1, 10, 8, 3);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#d9c9a8';
  ctx.fillRect(-3, -10, 6, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(-4.4, -2, 2.6, 9);
  ctx.restore();
}

function drawHeartPickup(ctx, heart, now) {
  const cx = heart.x * TILE + TILE / 2;
  const cy = heart.y * TILE + TILE / 2 + Math.sin(now * 3.2) * 2.6;
  drawHeartShape(ctx, cx, cy, 11 + Math.sin(now * 5) * 1.2, '#ff6f91', true);
}

function drawHeartShape(ctx, cx, cy, s, color, glow = false) {
  ctx.save();
  ctx.translate(cx, cy);
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 12; }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.85);
  ctx.bezierCurveTo(-s * 1.25, -s * 0.1, -s * 0.62, -s * 1.05, 0, -s * 0.42);
  ctx.bezierCurveTo(s * 0.62, -s * 1.05, s * 1.25, -s * 0.1, 0, s * 0.85);
  ctx.fill();
  ctx.restore();
}

function drawWarden(ctx, warden, now) {
  const cx = warden.x * TILE;
  const cy = warden.y * TILE + Math.sin(warden.wobble) * 2.4;
  const chasing = warden.mode === 'chase' && warden.stun <= 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 17, 13, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tattered cloak.
  const cloak = ctx.createLinearGradient(0, -20, 0, 18);
  cloak.addColorStop(0, chasing ? '#4a2436' : '#33283f');
  cloak.addColorStop(1, '#171020');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -21);
  ctx.quadraticCurveTo(14, -16, 13, 4);
  for (let i = 0; i <= 4; i++) {
    const x = 13 - i * 6.5;
    ctx.lineTo(x, 17 + Math.sin(now * 6 + i * 1.7 + warden.wobble) * 3);
    if (i < 4) ctx.lineTo(x - 3.2, 11);
  }
  ctx.quadraticCurveTo(-14, -16, 0, -21);
  ctx.fill();
  ctx.strokeStyle = chasing ? 'rgba(255,93,115,0.65)' : 'rgba(160,140,200,0.4)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Hood shadow and eyes.
  ctx.fillStyle = '#0b0714';
  ctx.beginPath();
  ctx.ellipse(0, -11, 8.6, 9.4, 0, 0, Math.PI * 2);
  ctx.fill();
  const eye = warden.stun > 0 ? '#8a93a8' : chasing ? '#ff4455' : '#ffb454';
  ctx.shadowColor = eye;
  ctx.shadowBlur = 9;
  ctx.fillStyle = eye;
  if (warden.stun > 0) {
    ctx.strokeStyle = eye;
    ctx.lineWidth = 2;
    for (const sx of [-4, 4]) {
      ctx.beginPath();
      ctx.moveTo(sx - 2.6, -13.6); ctx.lineTo(sx + 2.6, -8.4);
      ctx.moveTo(sx + 2.6, -13.6); ctx.lineTo(sx - 2.6, -8.4);
      ctx.stroke();
    }
  } else {
    for (const sx of [-4, 4]) {
      ctx.beginPath();
      ctx.arc(sx, -11, chasing ? 2.5 : 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.shadowBlur = 0;
  if (chasing) text(ctx, '!', 0, -32, { size: 19, color: '#ff5d73', weight: 900, align: 'center' });
  ctx.restore();
}

function drawPlayer(ctx, state, now) {
  const player = state.player;
  if (player.invuln > 0 && Math.floor(now * 14) % 2 === 0 && state.screen === SCREEN.PLAY) ctx.globalAlpha = 0.35;
  const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * 3 : Math.sin(now * 2.2) * 0.8;
  const cx = player.x * TILE;
  const cy = player.y * TILE - bob;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 18 + bob, 12, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(player.facing, 1);
  // Cloak.
  const cloak = ctx.createLinearGradient(0, -18, 0, 18);
  cloak.addColorStop(0, '#1f7a72');
  cloak.addColorStop(1, '#0f3f3d');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -19);
  ctx.quadraticCurveTo(13, -14, 11.5, 8);
  ctx.quadraticCurveTo(11, 17, 5, 17.5);
  ctx.lineTo(-6, 17.5);
  ctx.quadraticCurveTo(-12, 16, -11.5, 6);
  ctx.quadraticCurveTo(-13, -14, 0, -19);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,240,220,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Scarf.
  ctx.fillStyle = '#ffb454';
  const flutter = Math.sin(player.walkPhase * 0.9) * (player.moving ? 3.4 : 1);
  ctx.beginPath();
  ctx.moveTo(-3, -6);
  ctx.quadraticCurveTo(-15, -4 + flutter, -18, 3 + flutter);
  ctx.quadraticCurveTo(-10, 4, -4, 1);
  ctx.closePath();
  ctx.fill();
  // Face in the hood.
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath();
  ctx.ellipse(2.5, -11, 6.8, 7.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#173a38';
  ctx.beginPath();
  ctx.ellipse(1.5, -15.5, 7.6, 5.2, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#24303e';
  for (const ex of [0.5, 5.5]) {
    ctx.beginPath();
    ctx.arc(ex, -10.6, 1.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#a86a4a';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(3, -6.4, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  // Arm + lantern, held ahead.
  const swing = player.moving ? Math.sin(player.walkPhase) * 2.4 : Math.sin(now * 2.2) * 1.2;
  ctx.strokeStyle = '#14665e';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(6, -2);
  ctx.lineTo(14, 3 + swing);
  ctx.stroke();
  ctx.translate(16.5, 5 + swing);
  ctx.shadowColor = '#ffbe64';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#3a2c1c';
  roundRect(ctx, -5.5, -7, 11, 14, 3);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  roundRect(ctx, -3.6, -4.6, 7.2, 9.4, 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff6dd';
  ctx.beginPath();
  ctx.ellipse(0, 0.4, 2.1, 3.4 + Math.sin(now * 11) * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2c1c';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, -8.6, 3.6, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawHud(ctx, state, now) {
  const level = state.level;
  const spec = level.spec;
  ctx.fillStyle = '#10141f';
  ctx.fillRect(0, 0, VIEW.width, HUD_H);
  ctx.fillStyle = spec.palette.accent;
  ctx.fillRect(0, HUD_H - 2, VIEW.width, 2);

  let x = 18;
  text(ctx, `DEPTH ${state.depthIndex + 1}/8`, x, 20, { size: 12, color: spec.palette.accent, weight: 800, spacing: 1.6 });
  text(ctx, spec.name, x, 44, { size: 19, weight: 800, font: SERIF });
  x = 252;
  const stat = (label, value, color = '#e8ecf4', valueSize = 21) => {
    text(ctx, label, x, 18, { size: 11, color: '#8a93a8', weight: 800, spacing: 1.4 });
    text(ctx, value, x, 43, { size: valueSize, color, weight: 800 });
  };
  stat('TIME', formatTime(level.time));
  text(ctx, `par ${formatTime(spec.par)}`, x + 64, 43, { size: 13, color: level.time <= spec.par ? '#9dffc9' : '#8a93a8', weight: 700 });
  x = 408;
  text(ctx, 'LANTERN OIL', x, 18, { size: 11, color: '#8a93a8', weight: 800, spacing: 1.4 });
  const oilFrac = Math.max(0, Math.min(1, level.oil / spec.oil));
  ctx.fillStyle = '#232a3a';
  roundRect(ctx, x, 33, 128, 15, 7);
  ctx.fill();
  const low = level.oil < 30;
  ctx.fillStyle = low && Math.floor(now * 3) % 2 === 0 ? '#ff5d73' : '#ffb454';
  if (oilFrac > 0.01) { roundRect(ctx, x + 2, 35, 124 * oilFrac, 11, 5); ctx.fill(); }
  text(ctx, `${Math.ceil(level.oil)}s`, x + 136, 41, { size: 16, color: low ? '#ff8fa0' : '#ffd9a0', weight: 800 });
  x = 606;
  text(ctx, 'HEARTS', x, 18, { size: 11, color: '#8a93a8', weight: 800, spacing: 1.4 });
  for (let i = 0; i < 3; i++) {
    drawHeartShape(ctx, x + 13 + i * 30, 41, 10, i < state.hearts ? '#ff6f91' : '#333c4e');
  }
  x = 716;
  stat('SHARDS', `${level.shardsGot}/${level.shards.length}`, spec.palette.accent);
  x = 812;
  text(ctx, 'KEYS', x, 18, { size: 11, color: '#8a93a8', weight: 800, spacing: 1.4 });
  for (let i = 0; i < spec.keys; i++) {
    ctx.save();
    ctx.translate(x + 11 + i * 27, 41);
    ctx.globalAlpha = i < level.keysGot ? 1 : 0.3;
    ctx.strokeStyle = KEY_COLORS[i];
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(-4, 0, 4.6, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(11, 0); ctx.moveTo(11, 0); ctx.lineTo(11, 5.5); ctx.stroke();
    ctx.restore();
  }
  x = 916;
  stat('STEPS', String(level.steps));
  x = 1036;
  stat('SCORE', String(state.score), '#ffd166');
  text(ctx, state.muted ? 'M: sound off' : 'M: sound on', VIEW.width - 18, 20, { size: 12, color: '#8a93a8', weight: 700, align: 'right' });
  text(ctx, 'P pause · R restart', VIEW.width - 18, 44, { size: 12, color: '#8a93a8', weight: 700, align: 'right' });
}

function drawPanel(ctx, state, now) {
  const level = state.level;
  const { maze, spec } = level;
  const pal = spec.palette;
  const px = VIEW_W;
  ctx.fillStyle = '#0d1119';
  ctx.fillRect(px, HUD_H, PANEL_W, VIEW_H);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(px, HUD_H, 1.5, VIEW_H);

  const innerX = px + 18;
  const innerW = PANEL_W - 36;
  let y = HUD_H + 26;
  text(ctx, 'MAP', innerX, y, { size: 15, weight: 900, spacing: 2.4 });
  text(ctx, 'fills as you explore', innerX + 52, y + 1, { size: 13, color: '#8a93a8', weight: 600 });
  text(ctx, `${Math.round(exploredFraction(state) * 100)}%`, px + PANEL_W - 18, y, { size: 15, color: pal.accent, weight: 900, align: 'right' });
  y += 16;

  // The minimap itself, fitted to the rail.
  const mapH = 252;
  const cell = Math.min(innerW / maze.w, mapH / maze.h);
  const mapW = cell * maze.w;
  const mapX = innerX + (innerW - mapW) / 2;
  const mapY = y;
  ctx.fillStyle = '#070a11';
  roundRect(ctx, mapX - 6, mapY - 6, mapW + 12, cell * maze.h + 12, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, mapX - 6, mapY - 6, mapW + 12, cell * maze.h + 12, 10);
  ctx.stroke();
  for (let ty = 0; ty < maze.h; ty++) {
    for (let tx = 0; tx < maze.w; tx++) {
      const explored = level.explored[ty * maze.w + tx] === 1;
      if (!explored) continue;
      ctx.fillStyle = isWall(maze, tx, ty) ? pal.wallTop : '#2b3448';
      ctx.fillRect(mapX + tx * cell, mapY + ty * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  const dot = (tx, ty, color, r = 4) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(mapX + (tx + 0.5) * cell, mapY + (ty + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of level.chalk) {
    const [cx, cy] = key.split(',').map(Number);
    dot(cx, cy, 'rgba(232,244,255,0.8)', 2.4);
  }
  for (const key of level.keys) {
    if (!key.taken && level.explored[key.y * maze.w + key.x]) dot(key.x, key.y, KEY_COLORS[key.color], 4.6);
  }
  for (const warden of level.wardens) {
    const wx = Math.floor(warden.x);
    const wy = Math.floor(warden.y);
    if (level.explored[wy * maze.w + wx]) dot(wx, wy, '#ff5d73', 4);
  }
  // The exit is always marked — the way out is worth finding, not guessing.
  const open = level.keysGot >= spec.keys;
  const ex = mapX + (level.exit.x + 0.5) * cell;
  const ey = mapY + (level.exit.y + 0.5) * cell;
  ctx.strokeStyle = open ? '#9dffc9' : '#ffd166';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(ex, ey, 8 + Math.sin(now * 4) * 1.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = open ? '#9dffc9' : '#ffd166';
  ctx.fillRect(ex - 3.4, ey - 4.6, 6.8, 9.2);
  text(ctx, 'EXIT', ex, ey - 17, { size: 10.5, color: open ? '#9dffc9' : '#ffd166', weight: 900, align: 'center', spacing: 1 });
  // Wren.
  const pxx = mapX + state.player.x * cell;
  const pyy = mapY + state.player.y * cell;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(pxx, pyy, 7 + Math.sin(now * 5) * 1.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(pxx, pyy, 4, 0, Math.PI * 2);
  ctx.fill();
  y = mapY + cell * maze.h + 30;

  // Objective.
  ctx.fillStyle = '#141a28';
  roundRect(ctx, innerX, y - 14, innerW, 52, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  roundRect(ctx, innerX, y - 14, innerW, 52, 10);
  ctx.stroke();
  text(ctx, 'OBJECTIVE', innerX + 14, y + 1, { size: 11, color: '#8a93a8', weight: 900, spacing: 1.8 });
  text(ctx, open ? 'Gate open — reach the EXIT!' : `Find ${spec.keys - level.keysGot} more key${spec.keys - level.keysGot > 1 ? 's' : ''} → EXIT gate`,
    innerX + 14, y + 24, { size: 15.5, color: open ? '#9dffc9' : '#e8ecf4', weight: 800 });
  y += 66;

  // Legend.
  const legend = [
    ['#ffffff', 'You (Wren)'],
    ['#ffd166', 'Exit gate / key'],
    ['#ff5d73', 'Warden — do not touch'],
    [pal.accent, 'Ember shard (+25)'],
    ['#ffb454', 'Oil flask (+28s)'],
  ];
  for (const [color, label] of legend) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(innerX + 7, y, 5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, label, innerX + 22, y + 1, { size: 14, color: '#c6cede', weight: 600 });
    y += 25;
  }
  y += 8;
  // Tool cooldowns.
  const tool = (label, frac, readyText) => {
    text(ctx, label, innerX, y, { size: 13.5, color: '#c6cede', weight: 700 });
    ctx.fillStyle = '#232a3a';
    roundRect(ctx, innerX + 118, y - 6, 92, 11, 5);
    ctx.fill();
    ctx.fillStyle = frac >= 1 ? pal.accent : '#5a6a8a';
    if (frac > 0.02) { roundRect(ctx, innerX + 120, y - 4, 88 * Math.min(1, frac), 7, 3.5); ctx.fill(); }
    text(ctx, frac >= 1 ? readyText : '…', innerX + 220, y, { size: 12.5, color: frac >= 1 ? pal.accent : '#8a93a8', weight: 800 });
    y += 26;
  };
  tool('Dash · Shift', 1 - state.player.dashCd / PLAYER.dashCooldown, 'READY');
  tool('Flare · F (−6s oil)', 1 - level.flareCd / FLARE.cooldown, 'READY');
  y += 6;
  const controls = [
    'Move — WASD / arrows / click a corridor',
    'Chalk mark — Q   ·   Pause — P',
    'Wrong turns burn oil. Wardens hunt',
    'the shortest corridor — break line',
    'of pursuit with a flare or a loop.',
  ];
  for (const line of controls) {
    text(ctx, line, innerX, y, { size: 13.5, color: '#8a93a8', weight: 600 });
    y += 21;
  }
}

function drawToast(ctx, state) {
  const level = state.level;
  const alpha = Math.min(1, level.messageT / 0.6);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 17px ${FONT}`;
  const w = Math.min(VIEW_W - 90, ctx.measureText(level.message).width + 44);
  const x = (VIEW_W - w) / 2;
  const y = VIEW.height - 58;
  ctx.fillStyle = 'rgba(10,13,20,0.86)';
  roundRect(ctx, x, y, w, 40, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,160,0.45)';
  ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, 40, 20);
  ctx.stroke();
  text(ctx, level.message, VIEW_W / 2, y + 21, { size: 17, color: '#ffe9c4', weight: 700, align: 'center' });
  ctx.restore();
}

function dim(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(6,8,14,${alpha})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW.height);
}

function drawTitle(ctx, state, now) {
  dim(ctx, 0.58);
  const cx = VIEW_W / 2;
  // Lantern halo behind the title.
  const halo = ctx.createRadialGradient(cx, 218, 20, cx, 218, 330);
  halo.addColorStop(0, 'rgba(255,190,100,0.30)');
  halo.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, VIEW_W, VIEW.height);
  text(ctx, 'A LANTERN, EIGHT DEPTHS, ONE WAY OUT', cx, 118, { size: 14, color: '#ffd9a0', weight: 800, align: 'center', spacing: 3.4 });
  ctx.save();
  ctx.shadowColor = 'rgba(255,170,80,0.55)';
  ctx.shadowBlur = 34;
  text(ctx, 'GLOAMWARD', cx, 196, { size: 96, color: '#fff3da', weight: 900, align: 'center', font: SERIF, spacing: 6 });
  ctx.restore();
  text(ctx, 'Guide Wren down the sunken maze. Her lantern oil is always draining,', cx, 262, { size: 19, color: '#d7deee', weight: 600, align: 'center' });
  text(ctx, 'the wardens hunt the shortest corridor, and every gate wants its keys.', cx, 290, { size: 19, color: '#d7deee', weight: 600, align: 'center' });

  const rows = [
    ['MOVE', 'WASD / arrows — or click a corridor to walk there'],
    ['DASH', 'Shift / Space — burst past a warden'],
    ['FLARE', 'F — burn 6s of oil: stun wardens, ink the map'],
    ['CHALK', 'Q — mark a junction you have already tried'],
    ['GOAL', 'Keys open the EXIT gate. Shards score. Oil keeps you alive.'],
  ];
  let y = 348;
  for (const [key, desc] of rows) {
    ctx.fillStyle = 'rgba(20,26,40,0.88)';
    roundRect(ctx, cx - 330, y - 19, 660, 38, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    roundRect(ctx, cx - 330, y - 19, 660, 38, 10);
    ctx.stroke();
    text(ctx, key, cx - 306, y + 1, { size: 15, color: '#ffb454', weight: 900, spacing: 1.6 });
    text(ctx, desc, cx - 196, y + 1, { size: 16.5, color: '#e8ecf4', weight: 600 });
    y += 50;
  }
  const pulse = 0.72 + Math.sin(now * 3.6) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER or click to descend', cx, y + 26, { size: 23, color: '#ffe9b8', weight: 900, align: 'center' });
  ctx.globalAlpha = 1;
  text(ctx, 'Eight depths · seeded mazes · the map fills as you explore · every run timed & counted',
    cx, y + 62, { size: 14.5, color: '#8a93a8', weight: 600, align: 'center' });
}

function panel(ctx, w, h) {
  const x = (VIEW_W - w) / 2;
  const y = (VIEW.height - h) / 2;
  ctx.fillStyle = 'rgba(13,17,25,0.94)';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,160,0.4)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 18);
  ctx.stroke();
  return { x, y, cx: VIEW_W / 2 };
}

function drawPause(ctx, state) {
  dim(ctx, 0.55);
  const { cx, y } = panel(ctx, 460, 300);
  text(ctx, 'PAUSED', cx, y + 58, { size: 44, color: '#fff3da', weight: 900, align: 'center', font: SERIF, spacing: 4 });
  text(ctx, `Depth ${state.depthIndex + 1} — ${state.level.spec.name}`, cx, y + 104, { size: 18, color: '#c6cede', weight: 700, align: 'center' });
  const lines = ['P / Esc — resume', 'R — restart this depth', 'M — sound on/off', 'Enter — resume'];
  lines.forEach((line, i) => {
    text(ctx, line, cx, y + 150 + i * 34, { size: 17, color: '#e8ecf4', weight: 600, align: 'center' });
  });
}

function drawTally(ctx, state, now, victory) {
  dim(ctx, 0.5);
  const tally = state.lastTally;
  const { cx, y } = panel(ctx, 560, victory ? 520 : 470);
  if (victory) {
    text(ctx, 'YOU ESCAPED THE GLOAM', cx, y + 56, { size: 37, color: '#9dffc9', weight: 900, align: 'center', font: SERIF });
    text(ctx, 'All eight depths, one lantern, still burning.', cx, y + 96, { size: 17, color: '#c6cede', weight: 600, align: 'center' });
  } else {
    text(ctx, `DEPTH ${tally.depth} CLEARED`, cx, y + 56, { size: 40, color: '#fff3da', weight: 900, align: 'center', font: SERIF, spacing: 2 });
    text(ctx, tally.name, cx, y + 96, { size: 18, color: '#ffb454', weight: 800, align: 'center' });
  }
  const rows = victory ? [
    ['Total time', formatTime(state.totalTime)],
    ['Total steps', String(state.totalSteps)],
    ['Ember shards', String(state.totalShards)],
    ['Depths cleared', `${state.depthsCleared}/8`],
    ['FINAL SCORE', String(state.score)],
  ] : [
    ['Time', `${formatTime(tally.time)}  (par ${formatTime(tally.par)})`],
    ['Steps', String(tally.steps)],
    ['Ember shards', `${tally.shards}/${tally.shardsTotal}`],
    ['Par bonus', `+${tally.parBonus}`],
    ['Oil to spare', `+${tally.oilBonus}`],
    ['Depth bonus', `+${tally.gained}`],
    ['SCORE', String(tally.score)],
  ];
  let ry = y + 140;
  for (const [label, value] of rows) {
    const last = label.includes('SCORE');
    text(ctx, label, cx - 210, ry, { size: last ? 20 : 17.5, color: last ? '#ffd166' : '#aab4c8', weight: last ? 900 : 600 });
    text(ctx, value, cx + 210, ry, { size: last ? 24 : 18.5, color: last ? '#ffd166' : '#e8ecf4', weight: 800, align: 'right' });
    ry += last ? 44 : 36;
  }
  const pulse = 0.72 + Math.sin(now * 3.6) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, victory ? 'Press ENTER to play a new descent' : `Press ENTER — down to Depth ${tally.depth + 1}`,
    cx, ry + 22, { size: 20, color: '#ffe9b8', weight: 900, align: 'center' });
  ctx.globalAlpha = 1;
}

function drawGameOver(ctx, state, now) {
  dim(ctx, 0.66);
  const { cx, y } = panel(ctx, 560, 430);
  const dark = state.cause === 'dark';
  text(ctx, dark ? 'THE LANTERN DIED' : 'THE WARDENS PREVAIL', cx, y + 62,
    { size: 38, color: '#ff8fa0', weight: 900, align: 'center', font: SERIF });
  text(ctx, dark
    ? 'Darkness took the maze, one wrong turn at a time.'
    : 'Three strikes, and the gloom closed over Wren.',
  cx, y + 106, { size: 17.5, color: '#c6cede', weight: 600, align: 'center' });
  const rows = [
    ['Depth reached', `${state.depthIndex + 1} — ${state.level.spec.name}`],
    ['Time in the maze', formatTime(state.totalTime)],
    ['Steps taken', String(state.totalSteps)],
    ['Ember shards', String(state.totalShards)],
    ['Map explored', `${Math.round(exploredFraction(state) * 100)}%`],
    ['SCORE', String(state.score)],
  ];
  let ry = y + 152;
  for (const [label, value] of rows) {
    const last = label === 'SCORE';
    text(ctx, label, cx - 210, ry, { size: last ? 20 : 17.5, color: last ? '#ffd166' : '#aab4c8', weight: last ? 900 : 600 });
    text(ctx, value, cx + 210, ry, { size: last ? 24 : 18.5, color: last ? '#ffd166' : '#e8ecf4', weight: 800, align: 'right' });
    ry += 36;
  }
  const pulse = 0.72 + Math.sin(now * 3.6) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER to retry this depth · T for title', cx, ry + 24,
    { size: 19, color: '#ffe9b8', weight: 900, align: 'center' });
  ctx.globalAlpha = 1;
}
