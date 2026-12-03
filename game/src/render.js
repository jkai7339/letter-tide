// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat shapes and canvas text for the HUD, the river, the word tray and the panels.
// Text that holds a number is rebuilt only when the number changes, so a frame allocates
// nothing.
import { FIELD, FONT, PALETTE, RIVER, ROUND_SECONDS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 780, top: 118, line: 32, bottom: 76 };
const TRAY = { x: 190, y: 96, width: 900, height: 92, tile: 64, gap: 10 };
/** The bank button, in playfield coordinates; main.js hit-tests clicks against it. */
export const BANK_RECT = { x: 1010, y: 96, width: 190, height: 92 };
const FEEDBACK_Y = 232;
const TIDE_Y = 500;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const levelLabel = cachedLabel('Level ');
  const timeLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  /** Client (mouse) coordinates into playfield coordinates. */
  function toField(clientX, clientY) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (clientX * ratio - view.x) / view.scale,
      y: (clientY * ratio - view.y) / view.scale,
    };
  }

  /** Playfield coordinates back out to client (mouse) coordinates, for play-testing. */
  function toClient(fieldX, fieldY) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (view.x + fieldX * view.scale) / ratio,
      y: (view.y + fieldY * view.scale) / ratio,
    };
  }

  function drawBackground(state) {
    context.fillStyle = PALETTE.deep;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // The river band, with two wave lines that lean with the flow.
    context.fillStyle = PALETTE.river;
    context.fillRect(0, RIVER.top, FIELD.width, RIVER.height);
    context.strokeStyle = PALETTE.wave;
    context.lineWidth = 3;
    const lean = state.reversed ? -1 : 1;
    for (let row = 0; row < 2; row += 1) {
      const y = RIVER.top + 36 + row * RIVER.laneGap;
      context.beginPath();
      for (let x = 0; x <= FIELD.width; x += 16) {
        const wave = Math.sin((x + state.elapsed * 90 * lean) / 46 + row * 2) * 6;
        if (x === 0) context.moveTo(x, y + wave);
        else context.lineTo(x, y + wave);
      }
      context.stroke();
    }
    // Sand at the bottom, with the controls hint sitting on it.
    context.fillStyle = PALETTE.sand;
    context.fillRect(0, 648, FIELD.width, 4);
  }

  function drawTile(tile) {
    const x = tile.x;
    const y = tile.y;
    context.fillStyle = tile.golden ? PALETTE.golden : PALETTE.tile;
    roundRect(x, y, tile.size, tile.size, 10);
    context.fill();
    context.strokeStyle = tile.golden ? PALETTE.goldenEdge : PALETTE.tileEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'middle';
    text(tile.letter.toUpperCase(), x + tile.size / 2, y + tile.size / 2 - 4, 34, '#1c2b38', 'center');
    text(String(tile.value), x + tile.size - 8, y + tile.size - 8, 16, '#5a4a28', 'right');
    context.textBaseline = 'alphabetic';
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text('LETTER TIDE', 24, 18, 30, PALETTE.text, 'left');
    text(scoreLabel(state.score), 330, 20, 28, PALETTE.text, 'left');
    // Progress to the target, with the target number at its end.
    const bar = { x: 560, y: 24, width: 300, height: 20 };
    context.fillStyle = PALETTE.progressTrack;
    roundRect(bar.x, bar.y, bar.width, bar.height, 10);
    context.fill();
    const filled = Math.min(1, state.score / state.target);
    if (filled > 0) {
      context.fillStyle = PALETTE.progress;
      roundRect(bar.x, bar.y, Math.max(20, bar.width * filled), bar.height, 10);
      context.fill();
    }
    text(`/ ${state.target}`, bar.x + bar.width + 10, 20, 24, PALETTE.muted, 'left');
    const seconds = Math.ceil(state.timeLeft);
    const timeText = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    text(timeLabel(timeText), FIELD.width - 170, 20, 28, seconds <= 15 ? PALETTE.bad : PALETTE.text, 'left');
    text(levelLabel(state.level), FIELD.width - 24, 20, 24, PALETTE.muted, 'right');
    context.textBaseline = 'alphabetic';
  }

  function drawTray(state) {
    context.fillStyle = PALETTE.tray;
    roundRect(TRAY.x, TRAY.y, TRAY.width, TRAY.height, 12);
    context.fill();
    context.strokeStyle = PALETTE.trayEdge;
    context.lineWidth = 2;
    context.stroke();
    const tray = state.tray;
    if (tray.length === 0) {
      text('Click letters in the river — or just type them', FIELD.width / 2 - 110, TRAY.y + 56, 22, PALETTE.muted, 'center');
    } else {
      const total = tray.length * TRAY.tile + (tray.length - 1) * TRAY.gap;
      let x = TRAY.x + (TRAY.width - total) / 2;
      const y = TRAY.y + (TRAY.height - TRAY.tile) / 2;
      context.textBaseline = 'middle';
      for (let index = 0; index < tray.length; index += 1) {
        const held = tray[index];
        context.fillStyle = held.golden ? PALETTE.golden : PALETTE.tile;
        roundRect(x, y, TRAY.tile, TRAY.tile, 10);
        context.fill();
        context.strokeStyle = held.golden ? PALETTE.goldenEdge : PALETTE.tileEdge;
        context.lineWidth = 2;
        context.stroke();
        text(held.letter.toUpperCase(), x + TRAY.tile / 2, y + TRAY.tile / 2 - 4, 36, '#1c2b38', 'center');
        text(String(held.value), x + TRAY.tile - 8, y + TRAY.tile - 8, 16, '#5a4a28', 'right');
        x += TRAY.tile + TRAY.gap;
      }
      context.textBaseline = 'alphabetic';
    }
    // The bank button.
    const bank = BANK_RECT;
    const ready = tray.length >= 3;
    context.fillStyle = ready ? PALETTE.accent : PALETTE.trayEdge;
    roundRect(bank.x, bank.y, bank.width, bank.height, 12);
    context.fill();
    context.textBaseline = 'middle';
    text('BANK', bank.x + bank.width / 2, bank.y + 34, 30, ready ? '#1c2b38' : PALETTE.muted, 'center');
    text('Enter ⏎', bank.x + bank.width / 2, bank.y + 68, 20, ready ? '#1c2b38' : PALETTE.muted, 'center');
    context.textBaseline = 'alphabetic';
  }

  function drawFeedback(state) {
    if (state.feedbackText === '') return;
    const color = state.feedbackKind === 'good' ? PALETTE.good : state.feedbackKind === 'tide' ? PALETTE.accent : PALETTE.bad;
    text(state.feedbackText, FIELD.width / 2, FEEDBACK_Y, 26, color, 'center');
  }

  function drawTide(state) {
    const arrow = state.reversed ? '◀◀◀' : '▶▶▶';
    if (state.tideTurned > 0) {
      text(`TIDE TURNED — the river runs backwards!  ${arrow}`, FIELD.width / 2, TIDE_Y, 24, PALETTE.accent, 'center');
    } else {
      const seconds = Math.ceil(state.tideTimer);
      text(`Tide turns in ${seconds}s  ${arrow}   (letters go fresh again)`, FIELD.width / 2, TIDE_Y, 22, PALETTE.muted, 'center');
    }
    // How far along the river a tile has to travel before it is worth the minimum.
    text('Letters lose points as they drift — grab them early. Golden tiles are worth triple.', FIELD.width / 2, TIDE_Y + 34, 20, PALETTE.muted, 'center');
  }

  function drawControlsHint() {
    text('Click or type letters  ·  Enter banks the word  ·  Backspace puts a letter back  ·  P pauses', FIELD.width / 2, 688, 20, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 52, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.accent, 'center');
  }

  const TITLE_LINES = [
    'Steal letters from the river. Click tiles — or type — to spell a word.',
    'Every tile’s points tick down as it drifts. Bank fast, bank long.',
    'Every 25 seconds the TIDE TURNS: the river runs backwards',
    'and every letter is fresh again. Golden tiles are worth triple.',
    'Reach 120 points in 90 seconds to beat the tide.',
    '',
    'Best score so far: ',
  ];
  const PAUSED_LINES = ['The river waits for you.'];
  const OVER_LINES = ['', '', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackground(state);
    // The river flows behind every screen, title included, so the game is visibly
    // alive before the first move.
    for (let index = 0; index < state.tiles.length; index += 1) {
      const tile = state.tiles[index];
      if (tile.active) drawTile(tile);
    }
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[6] = `Best score so far: ${best}`;
      drawPanel('LETTER TIDE', TITLE_LINES, 'Press Space or click to play');
      return;
    }
    drawHud(state);
    drawTray(state);
    drawFeedback(state);
    drawTide(state);
    drawControlsHint();
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to carry on');
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = `Score ${state.score}  ·  target ${state.target}`;
      OVER_LINES[1] = state.bestWord === '' ? 'No word banked yet.' : `Best word: ${state.bestWord} (+${state.bestWordScore})`;
      const accuracy = state.attempts === 0 ? 0 : Math.round((100 * state.validAttempts) / state.attempts);
      OVER_LINES[2] = `${state.wordsBanked} words banked  ·  ${accuracy}% of banks were real words`;
      OVER_LINES[3] = bestLabel(best);
      drawPanel(state.won ? 'You beat the tide!' : 'The tide wins this time', OVER_LINES, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField, toClient };
}
