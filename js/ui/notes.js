/**
 * Notebook with how each command works. It starts almost empty and grows as the challenges present commands and options.
 * @module ui/notes
 */

import { t } from '../i18n.js';
import { showDialog } from './dialog.js';

/**
 * One way of using a command.
 * @typedef {Object} NoteUse
 * @property {string} from - Id of the challenge that presents it: before getting there it is not in the notebook.
 * @property {string} example - Command line, with made-up addresses.
 * @property {string} text - What it does and how to read its answer (basic HTML).
 * @property {string} [output] - Part of the answer.
 */

/**
 * Notes about a command, as stored in levels/notes.json.
 * @typedef {Object} Note
 * @property {string} command - Its name.
 * @property {string} about - What it is for (basic HTML).
 * @property {NoteUse[]} uses - Ways of using it, in the order they are learnt.
 */

/**
 * Leaves only what the player has got to.
 * @param {Note[]} notes - The whole notebook.
 * @param {string[]} order - Ids of all the challenges, in order.
 * @param {string[]} reached - Ids of the challenges solved and of the one on screen.
 * @returns {Note[]} The commands already presented, each one with the uses already presented.
 */
export function learntNotes(notes, order, reached) {
  const last = Math.max(...reached.map((id) => order.indexOf(id)));
  return notes
    .map((note) => ({ ...note, uses: note.uses.filter(({ from }) => order.includes(from) && order.indexOf(from) <= last) }))
    .filter(({ uses }) => uses.length > 0);
}

/**
 * Creates an element with some basic HTML inside.
 * @param {string} tag - Tag name.
 * @param {string} className - CSS class.
 * @param {string} html - Content, from the files of the game.
 * @returns {HTMLElement} The element.
 */
function createHtml(tag, className, html) {
  const element = document.createElement(tag);
  element.className = className;
  element.innerHTML = html;
  return element;
}

/**
 * Shows the notebook. The commands with something of the challenge on screen are open and the others, folded.
 * @param {Note[]} notes - What the player has learnt.
 * @param {{levelId: string, onClose: function(): void}} options - levelId: challenge on screen; onClose: called when the notebook closes.
 * @returns {void}
 */
export function showNotes(notes, { levelId, onClose }) {
  const content = document.createElement('div');
  content.append(createHtml('p', 'hall-note', t('notes.intro')));
  for (const { command, about, uses } of notes) {
    const section = document.createElement('details');
    section.className = 'notes-command';
    section.open = uses.some(({ from }) => from === levelId);
    const heading = document.createElement('summary');
    const name = document.createElement('code');
    name.textContent = command;
    heading.append(name, createHtml('span', 'note-about', about));
    section.append(heading);
    for (const { from, example, text, output } of uses) {
      const use = document.createElement('div');
      use.className = 'note-use';
      const line = document.createElement('p');
      line.className = 'note-example';
      const code = document.createElement('code');
      code.textContent = example;
      line.append(code);
      if (from === levelId) {
        const mark = document.createElement('span');
        mark.className = 'note-new';
        mark.textContent = t('notes.new');
        line.append(' ', mark);
      }
      use.append(line, createHtml('p', 'note-text', text));
      if (output !== undefined) {
        const answer = document.createElement('pre');
        answer.className = 'note-output';
        answer.textContent = output;
        use.append(answer);
      }
      section.append(use);
    }
    content.append(section);
  }
  showDialog({ kind: 'notes', title: t('notes.title'), content, buttonLabel: t('story.close'), onClose });
}
