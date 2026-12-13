// Gloamward tuning: the eight depths, their palettes, and every shared constant.
// A depth is a fresh seeded maze; deeper means larger, darker, more wardens,
// more keys on the exit gate, and less lantern oil to waste on wrong turns.

export const TILE = 44; // world pixels per maze tile
export const VIEW = { width: 1280, height: 720 };
export const HUD_H = 64; // top bar: depth, timer, oil, hearts, shards, keys, steps, score
export const PANEL_W = 304; // right rail: the filling map, legend, controls
export const STEP = 1 / 60; // fixed simulation step, so runs and screenshots repeat

export const PLAYER = {
  radius: 0.30, // in tiles
  speed: 3.35, // tiles per second
  dashSpeed: 7.4,
  dashTime: 0.22,
  dashCooldown: 1.6,
  hearts: 3,
  hurtInvulnerable: 1.6,
  lightRadius: 5.2, // tiles of lantern light around Wren
  exploreRadius: 4.6, // tiles written onto the map as she walks
};

export const FLARE = { cost: 6, radius: 9.5, time: 1.1, stun: 2.6, cooldown: 4 };
export const OIL = { flaskSeconds: 28, drainPerSecond: 1 };
export const SCORE = { shard: 25, key: 150, flask: 40, heart: 60, depth: 500, parBonusPerSecond: 4 };

// Each depth: maze size in cells, wardens hunting, keys the exit gate wants,
// starting oil (seconds of lantern), par time for the bonus, braid = fraction
// of dead walls knocked through to make loops, and the depth's own palette.
export const DEPTHS = [
  { name: 'The Threshold', cols: 13, rows: 9, wardens: 1, keys: 1, oil: 110, par: 50, braid: 0.10,
    palette: { floor: '#232b3a', floorAlt: '#1d2431', wall: '#3d4a63', wallTop: '#55688c', accent: '#ffb454', glow: '#ffd9a0' } },
  { name: 'Mosslight Halls', cols: 15, rows: 11, wardens: 1, keys: 1, oil: 125, par: 65, braid: 0.12,
    palette: { floor: '#1f2b26', floorAlt: '#1a241f', wall: '#38503f', wallTop: '#4f7257', accent: '#a8e063', glow: '#e6ffb0' } },
  { name: 'The Cistern', cols: 17, rows: 11, wardens: 2, keys: 2, oil: 140, par: 80, braid: 0.14,
    palette: { floor: '#1c2733', floorAlt: '#17212b', wall: '#33506b', wallTop: '#48708f', accent: '#4fd8e8', glow: '#b8f4ff' } },
  { name: 'Ember Vaults', cols: 17, rows: 13, wardens: 2, keys: 2, oil: 150, par: 95, braid: 0.15,
    palette: { floor: '#2b211c', floorAlt: '#241b17', wall: '#5c3a2a', wallTop: '#7d5038', accent: '#ff7a3c', glow: '#ffc49a' } },
  { name: 'The Violet Deep', cols: 19, rows: 13, wardens: 3, keys: 2, oil: 160, par: 110, braid: 0.16,
    palette: { floor: '#251f33', floorAlt: '#1f1a2b', wall: '#473a66', wallTop: '#5f4f87', accent: '#c792ff', glow: '#ecd9ff' } },
  { name: 'Gloam Market', cols: 19, rows: 15, wardens: 3, keys: 3, oil: 175, par: 125, braid: 0.18,
    palette: { floor: '#2a2430', floorAlt: '#231e29', wall: '#55405c', wallTop: '#71557a', accent: '#ff6fa5', glow: '#ffd3e4' } },
  { name: 'The Sunken Choir', cols: 21, rows: 15, wardens: 4, keys: 3, oil: 190, par: 145, braid: 0.20,
    palette: { floor: '#1d2a2e', floorAlt: '#182326', wall: '#37555c', wallTop: '#4a7078', accent: '#5fe8c8', glow: '#c2fff0' } },
  { name: 'Heart of the Gloam', cols: 23, rows: 17, wardens: 5, keys: 3, oil: 210, par: 170, braid: 0.22,
    palette: { floor: '#2e1f26', floorAlt: '#271a20', wall: '#63384a', wallTop: '#844c62', accent: '#ffd166', glow: '#fff0c2' } },
];

export const KEY_COLORS = ['#ffd166', '#4fd8e8', '#ff6fa5'];
export const KEY_NAMES = ['brass', 'tideglass', 'roseiron'];
