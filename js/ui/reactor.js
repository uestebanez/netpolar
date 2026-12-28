/**
 * Window with the reactor of the base, which lights up while the terminal tells what is going on.
 * @module ui/reactor
 */

import { t } from '../i18n.js';
import { showDialog } from './dialog.js';

const PICTURES = { off: 'img/reactor-off.webp', on: 'img/reactor-on.webp' };
/** What the terminal writes over the picture, in order. */
const LINES = ['reactor.on', 'reactor.checked', 'reactor.routing'];
/** Times in ms: before the reactor lights up, before the first line, between letters and between lines. */
const DARK = 900;
const FIRST_LINE = 2300;
const LETTER = 32;
const LINE_PAUSE = 550;

/**
 * Loads the pictures in advance, so that the window opens with them.
 * @returns {void}
 */
export function preloadReactor() {
  for (const src of Object.values(PICTURES)) {
    new Image().src = src;
  }
}

/**
 * Creates one of the pictures.
 * @param {'off'|'on'} state - State of the reactor.
 * @returns {HTMLImageElement} The picture.
 */
function createPicture(state) {
  const image = document.createElement('img');
  image.className = `reactor-${state}`;
  image.src = PICTURES[state];
  image.alt = '';
  return image;
}

/**
 * Waits.
 * @param {number} ms - Time to wait.
 * @returns {Promise<void>} Resolves after that time.
 */
function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Shows the reactor being switched on.
 * @param {{onStart: function(): void, onLine: function(): void}} options - onStart: called when it lights up; onLine: called when a line is complete.
 * @returns {Promise<void>} Resolves when the player closes the window.
 */
export function showReactor({ onStart, onLine }) {
  const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const texts = LINES.map((key) => t(key));
  const letters = texts.join('').length;
  const length = isCalm ? 0 : FIRST_LINE + letters * LETTER + texts.length * LINE_PAUSE;

  const content = document.createElement('div');
  content.className = 'reactor-view';
  const screen = document.createElement('div');
  screen.className = 'reactor-screen';
  screen.setAttribute('aria-label', texts.join('. '));
  content.append(createPicture('off'), createPicture('on'), screen);

  /**
   * Lights the reactor up and writes the lines.
   * @returns {Promise<void>} Resolves after the last one.
   */
  async function play() {
    await pause(isCalm ? 0 : DARK);
    content.classList.add('running');
    onStart();
    await pause(isCalm ? 0 : FIRST_LINE - DARK);
    for (const text of texts) {
      const line = document.createElement('p');
      line.className = 'reactor-line writing';
      screen.append(line);
      for (const letter of isCalm ? [text] : text) {
        line.append(letter);
        await pause(isCalm ? 0 : LETTER);
      }
      const mark = document.createElement('span');
      mark.className = 'reactor-ok';
      mark.textContent = '[ OK ]';
      line.append(' ', mark);
      line.classList.remove('writing');
      onLine();
      await pause(isCalm ? 0 : LINE_PAUSE);
    }
  }

  return new Promise((resolve) => {
    showDialog({ kind: 'reactor', title: t('reactor.title'), content, buttonLabel: t('reactor.close'), holdMs: length, onClose: resolve });
    play();
  });
}
