/**
 * Story screen: how the campaign starts, shown as an overlay on top of the game.
 * The text comes from levels/story.json (with its translation applied by the caller).
 * @module ui/story
 */

import { t } from '../i18n.js';

/** First part of the story. */
const PREQUEL_URL = 'https://netlab.estebanez.me';

/**
 * Story text, as stored in levels/story.json.
 * @typedef {Object} Story
 * @property {string} header - Header line.
 * @property {(string|{header: string, paragraphs: string[]})[]} paragraphs - Body paragraphs (plain text). One with its own header is a message
 *   somebody else wrote, shown in a box.
 */

/**
 * Shows the story overlay until the player closes it.
 * @param {Story} story - Text to show.
 * @param {{hidden?: boolean, startLabel: string, onClose: function(boolean): void}} options - hidden: initial
 *   state of the "No volver a mostrar" checkbox, left out when the text does not open by itself; startLabel: text of the button that closes
 *   the overlay; onClose: called with the checkbox state when the overlay closes.
 * @returns {void}
 */
export function showStory(story, options) {
  const backdrop = document.createElement('div');
  backdrop.className = 'story-backdrop';
  const dialog = document.createElement('div');
  dialog.className = 'story';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', t('story.label'));

  const prequel = document.createElement('a');
  prequel.className = 'story-prequel';
  prequel.href = PREQUEL_URL;
  prequel.target = '_blank';
  prequel.rel = 'noopener';
  const play = document.createElement('strong');
  play.textContent = t('prequel.play');
  prequel.append(t('prequel.story'), ' ', play);
  dialog.append(prequel);

  const header = document.createElement('p');
  header.className = 'story-header';
  header.textContent = story.header;
  dialog.append(header);
  const createLine = (className, text) => {
    const line = document.createElement('p');
    line.className = className;
    line.textContent = text;
    return line;
  };
  for (const part of story.paragraphs) {
    if (typeof part === 'string') {
      dialog.append(createLine('story-text', part));
    } else {
      const message = document.createElement('blockquote');
      message.className = 'story-message';
      message.append(createLine('story-message-header', part.header), ...part.paragraphs.map((text) => createLine('story-text', text)));
      dialog.append(message);
    }
  }

  const footer = document.createElement('div');
  footer.className = 'story-footer';
  const label = document.createElement('label');
  label.className = 'story-hide';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  if (options.hidden !== undefined) {
    checkbox.checked = options.hidden;
    label.append(checkbox, document.createTextNode(` ${t('story.hide')}`));
  }
  const start = document.createElement('button');
  start.type = 'button';
  start.className = 'btn btn-primary';
  start.textContent = options.startLabel;
  footer.append(label);
  footer.append(start);
  dialog.append(footer);
  backdrop.append(dialog);

  /**
   * Removes the overlay and reports the checkbox state.
   * @returns {void}
   */
  function close() {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    options.onClose(checkbox.checked);
  }

  /**
   * Closes the overlay on Escape.
   * @param {KeyboardEvent} event - Key event.
   * @returns {void}
   */
  function onKey(event) {
    if (event.key === 'Escape') {
      close();
    }
  }

  start.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  document.body.append(backdrop);
  // On a small screen the button is at the end of the text: the text must not scroll down to it.
  start.focus({ preventScroll: true });
}
