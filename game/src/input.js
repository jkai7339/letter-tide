// Keyboard and pointer input. One-shot presses (start, bank, pause, backspace) are queued
// as bit flags and taken once by the loop, so a press between two frames is never lost and
// never counted twice. Typed letters are queued in order; pointer clicks are queued as
// client coordinates, which the loop turns into playfield coordinates.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_BACKSPACE = 4;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let actions = 0;
  const letters = [];
  const clicks = [];

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Backspace') {
      if (!event.repeat) actions |= ACTION_BACKSPACE;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code.startsWith('Key') && event.code.length === 4 && !event.repeat) {
      const letter = event.code.slice(3).toLowerCase();
      if (!event.metaKey && !event.ctrlKey && !event.altKey) letters.push(letter);
    } else return;
    event.preventDefault();
  });
  // A key released while the tab is hidden never sends keyup; letters are one-shot, so
  // there is nothing held to clear on blur.
  target.addEventListener('pointerdown', (event) => {
    clicks.push({ x: event.clientX, y: event.clientY });
  });

  return {
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Letters typed since the last call, in order. */
    takeLetters() {
      return letters.splice(0, letters.length);
    },
    /** Pointer clicks since the last call, in client coordinates. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
  };
}
