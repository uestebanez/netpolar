/**
 * Hall of fame on screen: the table of the best times of a level, for the victory card, and the window with all of them.
 * @module ui/hall
 */

import { t } from '../i18n.js';
import { NAME_LENGTH } from '../hall-of-fame.js';
import { formatTime } from './clock.js';
import { showDialog } from './dialog.js';

/**
 * Builds the table of a level.
 * @param {import('../hall-of-fame.js').HallEntry[]} entries - Times, best first.
 * @param {{id: string, onSign?: function(string): void}} [own] - Time of the player, with the function told the name typed when it can be signed.
 * @returns {HTMLElement} The table.
 */
export function createTimesTable(entries, own) {
  const table = document.createElement('ol');
  table.className = 'hall-table';
  entries.forEach((entry, i) => {
    const line = document.createElement('li');
    const place = document.createElement('span');
    place.className = 'hall-place';
    place.textContent = String(i + 1);
    let name;
    const isOwn = own !== undefined && entry.id === own.id;
    line.classList.toggle('own', isOwn);
    if (isOwn && own.onSign !== undefined) {
      name = document.createElement('input');
      name.type = 'text';
      name.maxLength = NAME_LENGTH;
      name.value = entry.name;
      name.placeholder = t('hall.yourName');
      name.setAttribute('aria-label', t('hall.yourName'));
      name.spellcheck = false;
      name.autocomplete = 'off';
      name.addEventListener('input', () => {
        entry.name = name.value;
        own.onSign(name.value);
      });
      name.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          name.blur();
        }
      });
    } else {
      name = document.createElement('span');
      name.textContent = entry.name === '' ? t('hall.nobody') : entry.name;
    }
    name.classList.add('hall-name');
    const time = document.createElement('span');
    time.className = 'hall-time';
    time.textContent = formatTime(entry.ms, 2);
    line.append(place, name, time);
    table.append(line);
  });
  return table;
}

/**
 * Shows the times of every level.
 * @param {{title: string, entries: import('../hall-of-fame.js').HallEntry[]}[]} levels - Levels in order.
 * @param {{note: string, action: (string|null), onAction: function(): void, onClose: function(): void}} options - note: text under the lists;
 *   action: label of the button next to it, null for none; onAction: called when it is pressed, once the window is closed; onClose: called when
 *   the window closes in any other way.
 * @returns {void}
 */
export function showHall(levels, { note, action, onAction, onClose }) {
  const content = document.createElement('div');
  for (const { title, entries } of levels) {
    const heading = document.createElement('h3');
    heading.className = 'hall-level';
    heading.textContent = title;
    content.append(heading);
    if (entries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'hall-empty';
      empty.textContent = t('hall.empty');
      content.append(empty);
    } else {
      content.append(createTimesTable(entries, { id: 'own' }));
    }
  }
  const footnote = document.createElement('p');
  footnote.className = 'hall-note';
  footnote.textContent = note;
  content.append(footnote);
  let acted = false;
  const close = showDialog({
    kind: 'hall',
    title: t('hall.title'),
    content,
    buttonLabel: t('story.close'),
    onClose: () => (acted ? onAction() : onClose()),
  });
  if (action !== null) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    button.textContent = action;
    button.addEventListener('click', () => {
      acted = true;
      close();
    });
    footnote.append(' ', button);
  }
}
