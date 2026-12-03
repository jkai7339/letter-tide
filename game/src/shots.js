// The screenshot scenes behind ?shot=start|play|tide|end. Each one plays the real rules
// forward from a fresh world, steered by a small autopilot that spells real words from the
// river (it looks for a dictionary word the tray can grow into, grabs its next letter, and
// banks when the tray spells a word), so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { ROUND_SECONDS, STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_OVER } from './world.js';
import { WORD_LIST, isWord, wordsStartingWith } from './words.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 35;
const END_LIMIT_SECONDS = ROUND_SECONDS;

/** How often, in steps, the autopilot acts. */
const BOT_EVERY_STEPS = 24;

/**
 * One autopilot move: grow the tray toward a real word, bank it the moment it spells one,
 * and drop the last letter when the tray leads nowhere. Longer target words are preferred:
 * they score more, and the dictionary is ordered short-first, so the pool is re-cut to the
 * longer candidates when there are any.
 */
function botAct(world, random) {
  const prefix = world.currentWord();
  if (prefix.length >= 4 && isWord(prefix)) {
    world.bank();
    return;
  }
  const candidates = prefix === '' ? WORD_LIST : wordsStartingWith(prefix);
  if (candidates.length === 0) {
    if (prefix.length >= 3 && isWord(prefix)) world.bank();
    else world.returnLast();
    return;
  }
  const longer = candidates.filter((word) => word.length >= 5);
  // The whole longer list, not a slice of it: the dictionary is ordered short-first and
  // near-alphabetical, so a slice would be forty words all starting with the same letter.
  const pool = longer.length > 0 ? longer : candidates;
  for (let tries = 0; tries < 12; tries += 1) {
    const target = pool[Math.floor(random() * pool.length)];
    if (world.grabLetter(target[prefix.length])) return;
  }
  if (prefix.length >= 3 && isWord(prefix)) world.bank();
  else world.returnLast();
}

/**
 * Grow the tray toward a real word without banking, so a staged frame shows a word
 * half-built: up to three more letters, stopping at four in the tray or when the next
 * letter is not on the river.
 */
function topUpTray(world, random) {
  for (let count = 0; count < 3 && world.state.tray.length < 4; count += 1) {
    const prefix = world.currentWord();
    const candidates = prefix === '' ? WORD_LIST : wordsStartingWith(prefix);
    if (candidates.length === 0) return;
    const longer = candidates.filter((word) => word.length >= 5);
    const pool = longer.length > 0 ? longer : candidates;
    let grabbed = false;
    for (let tries = 0; tries < 12 && !grabbed; tries += 1) {
      const target = pool[Math.floor(random() * pool.length)];
      grabbed = world.grabLetter(target[prefix.length]);
    }
    if (!grabbed) return;
  }
}

/** Run the world forward for `seconds`, the autopilot steering every BOT_EVERY_STEPS steps. */
function playForward(world, seconds, random) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (index % BOT_EVERY_STEPS === 0) botAct(world, random);
    if (world.step(STEP) & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene (start, play, tide or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const random = createRandom(987654321);
  if (name !== 'play' && name !== 'tide' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'tide') {
    // Play until the first tide turn, then a half second more, so the banner is up.
    let steps = 0;
    while (world.state.tideTurned <= 0 && steps < 4000) {
      if (steps % BOT_EVERY_STEPS === 0) botAct(world, random);
      world.step(STEP);
      steps += 1;
    }
    for (let index = 0; index < 30; index += 1) world.step(STEP);
    topUpTray(world, random);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    playForward(world, END_LIMIT_SECONDS, random);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  playForward(world, PLAY_SECONDS, random);
  // Leave a word visibly half-built in the tray for the frame.
  topUpTray(world, random);
  return { screen: SCREEN_PLAY, best: world.state.score };
}
