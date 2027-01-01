/**
 * Window with a picture that changes while the terminal tells what is going on: the reactor of the base that lights up, the link that
 * joins the installations of the planet, or the ship that is left in the hangar.
 * @module ui/scene
 */

import { t } from '../i18n.js';
import { showDialog } from './dialog.js';

/**
 * Scenes by name. Each one has two pictures, img/<name>-off.webp and img/<name>-on.webp, its title (`<name>.title`) and these lines, which
 * the terminal writes over them in order. How the second picture appears is in the style sheet.
 */
const LINES = {
  reactor: ['reactor.on', 'reactor.checked', 'reactor.routing'],
  fibre: ['fibre.added', 'fibre.linked', 'fibre.others'],
  hangar: ['hangar.found', 'hangar.awake', 'hangar.fuel'],
};
const STATES = ['off', 'on'];
/** Times in ms: before the picture changes, before the first line, between letters and between lines. */
const DARK = 900;
const FIRST_LINE = 2300;
const LETTER = 32;
const LINE_PAUSE = 550;

/**
 * Tells where a picture is.
 * @param {keyof typeof LINES} name - Scene.
 * @param {'off'|'on'} state - Which of its two pictures.
 * @returns {string} Address of the file.
 */
function pictureOf(name, state) {
  return `img/${name}-${state}.webp`;
}

/**
 * Loads the pictures of a scene in advance, so that the window opens with them.
 * @param {keyof typeof LINES} name - Scene.
 * @returns {void}
 */
export function preloadScene(name) {
  for (const state of STATES) {
    new Image().src = pictureOf(name, state);
  }
}

/**
 * Creates one of the pictures.
 * @param {keyof typeof LINES} name - Scene.
 * @param {'off'|'on'} state - Which of its two pictures.
 * @returns {HTMLImageElement} The picture.
 */
function createPicture(name, state) {
  const image = document.createElement('img');
  image.className = `scene-${state}`;
  image.src = pictureOf(name, state);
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
 * Shows a scene.
 * @param {keyof typeof LINES} name - Scene.
 * @param {{onStart: function(): void, onLine: function(): void}} options - onStart: called when the picture changes; onLine: called when a line is complete.
 * @returns {Promise<void>} Resolves when the player closes the window.
 */
export function showScene(name, { onStart, onLine }) {
  const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const texts = LINES[name].map((key) => t(key));
  const letters = texts.join('').length;
  const length = isCalm ? 0 : FIRST_LINE + letters * LETTER + texts.length * LINE_PAUSE;

  const content = document.createElement('div');
  content.className = `scene-view scene-view-${name}`;
  const screen = document.createElement('div');
  screen.className = 'scene-screen';
  screen.setAttribute('aria-label', texts.join('. '));
  content.append(createPicture(name, 'off'), createPicture(name, 'on'), screen);

  /**
   * Changes the picture and writes the lines.
   * @returns {Promise<void>} Resolves after the last one.
   */
  async function play() {
    await pause(isCalm ? 0 : DARK);
    content.classList.add('running');
    onStart();
    await pause(isCalm ? 0 : FIRST_LINE - DARK);
    for (const text of texts) {
      const line = document.createElement('p');
      line.className = 'scene-line writing';
      screen.append(line);
      for (const letter of isCalm ? [text] : text) {
        line.append(letter);
        await pause(isCalm ? 0 : LETTER);
      }
      const mark = document.createElement('span');
      mark.className = 'scene-ok';
      mark.textContent = '[ OK ]';
      line.append(' ', mark);
      line.classList.remove('writing');
      onLine();
      await pause(isCalm ? 0 : LINE_PAUSE);
    }
  }

  return new Promise((resolve) => {
    showDialog({ kind: 'scene', title: t(`${name}.title`), content, buttonLabel: t('scene.close'), holdMs: length, onClose: resolve });
    play();
  });
}
