/**
 * Hall of fame on screen: the table of the best times of a level, for the victory card, and the window with all of them.
 * @module ui/hall
 */

import { t } from '../i18n.js';
import { formatTime } from './clock.js';
import { showDialog } from './dialog.js';

/**
 * Builds the table of a level.
 * @param {{name: string, ms: number}[]} entries - Times, best first.
 * @param {string|null} own - Name of the player, whose line stands out.
 * @returns {HTMLElement} The table.
 */
export function createTimesTable(entries, own) {
  const table = document.createElement('ol');
  table.className = 'hall-table';
  entries.forEach((entry, i) => {
    const line = document.createElement('li');
    line.classList.toggle('own', entry.name === own);
    const cells = { place: String(i + 1), name: entry.name, time: formatTime(entry.ms, 2) };
    for (const [part, text] of Object.entries(cells)) {
      const cell = document.createElement('span');
      cell.className = `hall-${part}`;
      cell.textContent = text;
      line.append(cell);
    }
    table.append(line);
  });
  return table;
}

/**
 * Shows the times of every level.
 * @param {{title: string, entries: {name: string, ms: number}[]}[]} levels - Levels in order.
 * @param {{own: (string|null), note: string, onClose: function(): void}} options - own: name of the player; note: text under the lists;
 *   onClose: called when the window closes.
 * @returns {void}
 */
export function showHall(levels, { own, note, onClose }) {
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
      content.append(createTimesTable(entries, own));
    }
  }
  const footnote = document.createElement('p');
  footnote.className = 'hall-note';
  footnote.textContent = note;
  content.append(footnote);
  showDialog({ kind: 'hall', title: t('hall.title'), content, buttonLabel: t('story.close'), onClose });
}
