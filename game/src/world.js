// The game's rules and state, with no drawing and no browser in it: the river of letter
// tiles, the word tray, the tide that turns it, scoring, the round timer and the win.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react without the world knowing about screens. Nothing here allocates after createWorld
// returns, except the tray's short arrays, which the game reuses by clearing in place.
import {
  FIELD, LEVELS, LENGTH_BONUS, LETTER_BAG, LETTER_VALUE, POOL_SIZE,
  RIVER, ROUND_SECONDS, TARGET_SCORE, TIDE,
} from './config.js';
import { MAX_WORD_LENGTH, isWord } from './words.js';

export const EVENT_TIDE = 1;
export const EVENT_OVER = 2;

/** A tile's worth right now: its base value fading as it travels, tripled when golden. */
function tileValue(tile) {
  const faded = tile.baseValue * (1 - 0.55 * Math.min(1, tile.travel / RIVER.decayDistance));
  const value = Math.max(1, Math.round(faded));
  return tile.golden ? value * 3 : value;
}

export function createWorld(random) {
  const tiles = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    tiles.push({ active: false, letter: 'a', baseValue: 1, golden: false, x: 0, y: 0, size: RIVER.tile, travel: 0, value: 1, lane: 0 });
  }
  /** How many tiles have spawned: lanes take turns, so the river stays readable. */
  let spawned = 0;
  const tray = [];
  const state = {
    tiles, tray,
    score: 0, target: TARGET_SCORE,
    timeLeft: ROUND_SECONDS, elapsed: 0, level: 1,
    tideTimer: TIDE.every, tideTurned: 0, reversed: false,
    spawnTimer: 0.4,
    feedbackText: '', feedbackKind: '', feedbackUntil: 0,
    wordsBanked: 0, bestWord: '', bestWordScore: 0, attempts: 0, validAttempts: 0,
    over: false, won: false,
  };

  function say(text, kind, seconds) {
    state.feedbackText = text;
    state.feedbackKind = kind;
    state.feedbackUntil = state.elapsed + seconds;
  }

  /** Fill the river before the first move, so a word is spellable from the start. */
  function prefill() {
    const perLane = 6;
    for (let lane = 0; lane < RIVER.lanes; lane += 1) {
      for (let index = 0; index < perLane; index += 1) {
        spawnTile();
        const tile = tiles.find((t) => t.active && t.x < 0);
        if (tile === undefined) return;
        tile.x = 40 + index * ((FIELD.width - 120) / perLane) + random() * 40;
        tile.travel = Math.max(0, tile.x);
        tile.value = tileValue(tile);
      }
    }
  }

  function reset() {
    for (const tile of tiles) tile.active = false;
    tray.length = 0;
    prefill();
    state.score = 0;
    state.timeLeft = ROUND_SECONDS;
    state.elapsed = 0;
    state.level = 1;
    state.tideTimer = TIDE.every;
    state.tideTurned = 0;
    state.reversed = false;
    state.spawnTimer = 0.4;
    state.feedbackText = '';
    state.feedbackKind = '';
    state.feedbackUntil = 0;
    state.wordsBanked = 0;
    state.bestWord = '';
    state.bestWordScore = 0;
    state.attempts = 0;
    state.validAttempts = 0;
    state.over = false;
    state.won = false;
  }

  function freeTile() {
    for (let index = 0; index < tiles.length; index += 1) if (!tiles[index].active) return tiles[index];
    return null;
  }

  function drawLetter() {
    return LETTER_BAG[Math.floor(random() * LETTER_BAG.length)];
  }

  function spawnTile(letter, golden) {
    const tile = freeTile();
    if (tile === null) return;
    const picked = letter ?? drawLetter();
    tile.active = true;
    tile.letter = picked;
    tile.baseValue = LETTER_VALUE[picked];
    tile.golden = golden ?? random() < RIVER.goldenChance;
    tile.travel = 0;
    tile.value = tileValue(tile);
    tile.lane = spawned % RIVER.lanes;
    spawned += 1;
    tile.y = RIVER.top + 6 + tile.lane * RIVER.laneGap;
    // Tiles enter on the side the river flows from: left normally, right while turned.
    // A tile spawned out of rhythm (a letter put back with Backspace) waits behind the
    // rearmost tile in its lane instead of landing on top of it.
    let x = state.reversed ? FIELD.width + 4 : -tile.size - 4;
    for (const other of tiles) {
      if (!other.active || other.lane !== tile.lane || other === tile) continue;
      if (state.reversed) x = Math.max(x, other.x + other.size + 12);
      else x = Math.min(x, other.x - tile.size - 12);
    }
    tile.x = x;
  }

  function speed() {
    return RIVER.speed + RIVER.speedPerLevel * (state.level - 1);
  }

  function spawnInterval() {
    return Math.max(RIVER.spawnIntervalMin, RIVER.spawnInterval - 0.12 * (state.level - 1));
  }

  /** The word the tray spells right now. */
  function currentWord() {
    let word = '';
    for (let index = 0; index < tray.length; index += 1) word += tray[index].letter;
    return word;
  }

  /** Grab a tile into the tray, freezing the points it is worth right now. */
  function grabTile(tile) {
    if (!tile.active || tray.length >= MAX_WORD_LENGTH) return false;
    tile.active = false;
    tray.push({ letter: tile.letter, value: tile.value, golden: tile.golden });
    return true;
  }

  /** Grab the tile nearest the edge it is about to fall off, among those showing `letter`. */
  function grabLetter(letter) {
    if (tray.length >= MAX_WORD_LENGTH) return false;
    let best = null;
    for (let index = 0; index < tiles.length; index += 1) {
      const tile = tiles[index];
      if (!tile.active || tile.letter !== letter) continue;
      if (best === null) { best = tile; continue; }
      // Nearest the exit: furthest right normally, furthest left while the tide is turned.
      if (state.reversed ? tile.x < best.x : tile.x > best.x) best = tile;
    }
    return best === null ? false : grabTile(best);
  }

  /** Put the tray's last letter back in the river as a fresh tile at the near edge. */
  function returnLast() {
    const last = tray.pop();
    if (last === undefined) return false;
    spawnTile(last.letter, last.golden);
    return true;
  }

  /**
   * Bank the tray's word. Returns 'short' (tray kept, add more letters), 'invalid' (the
   * letters sink) or 'banked' (points scored). The caller reads the feedback the world set.
   */
  function bank() {
    const word = currentWord();
    if (word.length < 3) {
      say('Too short — words need 3 letters. Keep building!', 'bad', 2);
      return 'short';
    }
    state.attempts += 1;
    if (!isWord(word)) {
      tray.length = 0;
      say(`“${word.toUpperCase()}” is not a word — the letters sink.`, 'bad', 2.5);
      return 'invalid';
    }
    let points = 0;
    for (let index = 0; index < tray.length; index += 1) points += tray[index].value;
    for (const rule of LENGTH_BONUS) {
      if (word.length >= rule.min) { points += rule.bonus; break; }
    }
    state.score += points;
    state.wordsBanked += 1;
    state.validAttempts += 1;
    if (points > state.bestWordScore) {
      state.bestWordScore = points;
      state.bestWord = word.toUpperCase();
    }
    tray.length = 0;
    say(`${word.toUpperCase()}  +${points}!`, 'good', 2.5);
    return 'banked';
  }

  function turnTide() {
    state.tideTurned = TIDE.turnedSeconds;
    state.reversed = true;
    state.tideTimer = TIDE.every;
    for (const tile of tiles) if (tile.active) tile.travel = 0;
    // The renderer announces the turn under the river; no feedback line is needed here.
  }

  /**
   * One fixed step: the river flows, tiles fade and fall off, the tide turns on its clock,
   * and the round ends when the timer runs out. Returns EVENT_TIDE and/or EVENT_OVER.
   */
  function step(dt) {
    let events = 0;
    if (state.over) return events;
    state.elapsed += dt;
    // One clock: the time left is derived from the elapsed time, so the two never drift.
    state.timeLeft = Math.max(0, ROUND_SECONDS - state.elapsed);
    // Level is the count of thresholds the elapsed time has passed.
    let level = 1;
    for (let index = 0; index < LEVELS.length; index += 1) if (state.elapsed >= LEVELS[index]) level = index + 1;
    state.level = level;

    if (state.tideTurned > 0) {
      state.tideTurned -= dt;
      if (state.tideTurned <= 0) {
        state.tideTurned = 0;
        state.reversed = false;
      }
    } else {
      state.tideTimer -= dt;
      if (state.tideTimer <= 0) {
        turnTide();
        events |= EVENT_TIDE;
      }
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnTile();
      state.spawnTimer += spawnInterval();
    }

    const flow = speed() * dt * (state.reversed ? -1 : 1);
    for (let index = 0; index < tiles.length; index += 1) {
      const tile = tiles[index];
      if (!tile.active) continue;
      tile.x += flow;
      tile.travel += Math.abs(flow);
      tile.value = tileValue(tile);
      if ((!state.reversed && tile.x > FIELD.width + tile.size) || (state.reversed && tile.x < -tile.size - 4)) {
        tile.active = false;
      }
    }

    if (state.elapsed > state.feedbackUntil) {
      state.feedbackText = '';
      state.feedbackKind = '';
    }

    // The timer is the elapsed time, not a running subtraction: 5400 steps of 1/60 s do
    // not sum to exactly 90 in floating point, so the end is tested with a small epsilon.
    if (state.elapsed >= ROUND_SECONDS - 1e-9) {
      state.over = true;
      state.won = state.score >= state.target;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step, grabTile, grabLetter, returnLast, bank, currentWord };
}
