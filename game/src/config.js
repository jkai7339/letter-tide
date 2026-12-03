// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One round lasts this long; reach TARGET points before it ends to beat the tide. */
export const ROUND_SECONDS = 90;
export const TARGET_SCORE = 120;

/**
 * The river: a band of tiles drifting left to right (right to left while the tide is
 * turned), in two lanes so tiles never pile on top of each other: a lane spawns a tile
 * every other spawn, so the gap along a lane is twice speed times the interval.
 */
export const RIVER = {
  top: 332,
  height: 140,
  tile: 62,
  lanes: 2,
  laneGap: 70,
  speed: 55,
  speedPerLevel: 14,
  spawnInterval: 0.8,
  spawnIntervalMin: 0.5,
  /** A tile that has travelled this far is worth its minimum (1 point). */
  decayDistance: 900,
  /** Chance a spawned tile is golden (worth triple). */
  goldenChance: 0.05,
};

/** Seconds between tide turns, and how long a turned tide runs. */
export const TIDE = { every: 25, turnedSeconds: 6 };

/** A round's levels: speed and spawn rate grow at these elapsed seconds. */
export const LEVELS = [0, 30, 60];

/** Letter values, Scrabble-flavoured: common letters cheap, rare letters dear. */
export const LETTER_VALUE = {
  a: 1, b: 3, c: 3, d: 2, e: 1, f: 4, g: 2, h: 4, i: 1, j: 8, k: 5, l: 1, m: 3,
  n: 1, o: 1, p: 3, q: 10, r: 1, s: 1, t: 1, u: 1, v: 4, w: 4, x: 8, y: 4, z: 10,
};

/**
 * The letter bag: how often each letter spawns, roughly English frequency, with enough
 * vowels that a word is usually within reach. A letter's count is its weight.
 */
export const LETTER_BAG =
  'aaaaaaaaaaaa' + 'eeeeeeeeeeee' + 'iiiiiiiiii' + 'oooooooo' + 'uuuuu' +
  'nnnnnnnn' + 'rrrrrrrr' + 'tttttttt' + 'llll' + 'ssss' + 'dddd' + 'gggg' +
  'bb' + 'cc' + 'mm' + 'pp' + 'ff' + 'hh' + 'ww' + 'yy' + 'vv' + 'kk' + 'jj' + 'xx' + 'qq' + 'zz';

/** Length bonuses, added to the tiles' points when a word is banked. */
export const LENGTH_BONUS = [
  { min: 7, bonus: 25 },
  { min: 5, bonus: 10 },
];

/** How many tiles can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 48;

export const PALETTE = {
  backdrop: '#0d1b2a',
  deep: '#0a1520',
  river: '#123a52',
  riverLight: '#175a7a',
  wave: '#1e6f92',
  sand: '#e8d5a3',
  tile: '#f4ead2',
  tileEdge: '#c9b489',
  golden: '#ffd94a',
  goldenEdge: '#c9930a',
  tray: '#16283a',
  trayEdge: '#2e4a63',
  text: '#f2f6f8',
  muted: '#9db4c2',
  good: '#7fe08a',
  bad: '#ff8a7a',
  accent: '#ffb347',
  panel: '#13293d',
  panelEdge: '#2e4a63',
  progress: '#3fb68b',
  progressTrack: '#1d3a4d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'letter-tide.best';
