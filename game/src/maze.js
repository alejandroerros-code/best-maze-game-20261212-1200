// Maze generation and pathfinding. A depth is a grid of tiles: odd coordinates
// are cells, the tiles between them are walls or carved passages. Generation is
// a recursive-backtracker walk, then "braiding" knocks through a few extra
// walls so loops exist and a warden can be dodged around a block.

export const WALL = 1;
export const FLOOR = 0;
export const DIRS = [
  { x: 1, y: 0, name: 'east' },
  { x: -1, y: 0, name: 'west' },
  { x: 0, y: 1, name: 'south' },
  { x: 0, y: -1, name: 'north' },
];

/** Build a maze of cols x rows cells. Returns { cols, rows, w, h, tiles }. */
export function generateMaze(cols, rows, braid, rng) {
  const w = cols * 2 + 1;
  const h = rows * 2 + 1;
  const tiles = new Uint8Array(w * h).fill(WALL);
  const at = (x, y) => y * w + x;
  const visited = new Uint8Array(cols * rows);
  const stack = [{ cx: 0, cy: 0 }];
  visited[0] = 1;
  tiles[at(1, 1)] = FLOOR;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cell.cx + d.x;
      const ny = cell.cy + d.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[ny * cols + nx]) options.push({ nx, ny, d });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { nx, ny, d } = rng.pick(options);
    tiles[at(cell.cx * 2 + 1 + d.x, cell.cy * 2 + 1 + d.y)] = FLOOR; // passage
    tiles[at(nx * 2 + 1, ny * 2 + 1)] = FLOOR; // next cell
    visited[ny * cols + nx] = 1;
    stack.push({ cx: nx, cy: ny });
  }
  // Braid: open some interior walls that separate two floors, making loops.
  const candidates = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (tiles[at(x, y)] !== WALL) continue;
      const horiz = tiles[at(x - 1, y)] === FLOOR && tiles[at(x + 1, y)] === FLOOR;
      const vert = tiles[at(x, y - 1)] === FLOOR && tiles[at(x, y + 1)] === FLOOR;
      if (horiz !== vert) candidates.push(at(x, y));
    }
  }
  rng.shuffle(candidates);
  const openings = Math.floor(candidates.length * braid);
  for (let i = 0; i < openings; i++) tiles[candidates[i]] = FLOOR;
  return { cols, rows, w, h, tiles };
}

export function isWall(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.w || y >= maze.h) return true;
  return maze.tiles[y * maze.w + x] === WALL;
}

/** Breadth-first distances (in tiles) from a floor tile; -1 where unreachable. */
export function distanceField(maze, sx, sy) {
  const dist = new Int32Array(maze.w * maze.h).fill(-1);
  const queue = [sy * maze.w + sx];
  dist[sy * maze.w + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % maze.w;
    const cy = (cur / maze.w) | 0;
    for (const d of DIRS) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (isWall(maze, nx, ny)) continue;
      const ni = ny * maze.w + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

/** Shortest tile path from (sx,sy) to (tx,ty), start excluded, target included. */
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Int32Array(maze.w * maze.h).fill(-2);
  const queue = [sy * maze.w + sx];
  prev[sy * maze.w + sx] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % maze.w;
    const cy = (cur / maze.w) | 0;
    if (cx === tx && cy === ty) break;
    for (const d of DIRS) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (isWall(maze, nx, ny)) continue;
      const ni = ny * maze.w + nx;
      if (prev[ni] !== -2) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  const target = ty * maze.w + tx;
  if (prev[target] === -2) return null;
  const path = [];
  for (let cur = target; cur !== -1; cur = prev[cur]) {
    path.push({ x: cur % maze.w, y: (cur / maze.w) | 0 });
  }
  path.reverse();
  path.shift();
  return path;
}

/** All cell tiles (odd, odd) with their BFS distance from the start cell. */
export function rankedCells(maze, dist) {
  const cells = [];
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      const x = cx * 2 + 1;
      const y = cy * 2 + 1;
      cells.push({ x, y, d: dist[y * maze.w + x] });
    }
  }
  return cells.sort((a, b) => b.d - a.d);
}

/** How many floor neighbours a tile has; 1 means a dead end. */
export function floorNeighbours(maze, x, y) {
  let n = 0;
  for (const d of DIRS) if (!isWall(maze, x + d.x, y + d.y)) n++;
  return n;
}
