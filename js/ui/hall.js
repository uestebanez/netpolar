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
 * @param {{id: string, onSign: function(string): void}} [own] - Time the player has just made, with the function told the name typed.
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
    if (own !== undefined && entry.id === own.id) {
      line.className = 'own';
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
 * @param {function(): void} onClose - Called when the window closes.
 * @returns {void}
 */
export function showHall(levels, onClose) {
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
      content.append(createTimesTable(entries));
    }
  }
  const note = document.createElement('p');
  note.className = 'hall-note';
  note.textContent = t('hall.local');
  content.append(note);
  showDialog({ kind: 'hall', title: t('hall.title'), content, buttonLabel: t('story.close'), onClose });
}
