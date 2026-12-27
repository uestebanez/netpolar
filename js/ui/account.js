/**
 * Window of the player: log in, create a player, log out and delete it.
 * @module ui/account
 */

import { t } from '../i18n.js';
import { NAME_LENGTH } from '../hall-of-fame.js';
import { HallError, createUser, logIn, logOut, deleteUser } from '../shared-hall.js';
import { showDialog } from './dialog.js';

const PASSWORD_LENGTH = 10;

/**
 * Creates a button.
 * @param {string} label - Text.
 * @param {string} type - "submit" or "button".
 * @returns {HTMLButtonElement} The button.
 */
function createButton(label, type) {
  const button = document.createElement('button');
  button.type = type;
  button.className = 'btn';
  button.textContent = label;
  return button;
}

/**
 * Creates a field with its label.
 * @param {string} label - Text of the label.
 * @param {Object} properties - Properties of the input.
 * @returns {{field: HTMLElement, input: HTMLInputElement}} The label with the input inside, and the input.
 */
function createField(label, properties) {
  const field = document.createElement('label');
  field.className = 'account-field';
  const input = document.createElement('input');
  Object.assign(input, { spellcheck: false, required: true, ...properties });
  field.append(label, input);
  return { field, input };
}

/**
 * Shows the window.
 * @param {string|null} user - Player logged in, or null.
 * @param {function(boolean): void} onClose - Called when the window closes; true when the player changed.
 * @returns {void}
 */
export function showAccount(user, onClose) {
  let changed = false;
  const form = document.createElement('form');
  const message = document.createElement('p');
  message.className = 'account-message';
  message.setAttribute('role', 'alert');
  const buttons = document.createElement('div');
  buttons.className = 'account-buttons';
  let close = () => {};

  /**
   * Runs an action with the buttons blocked and closes the window, or says what went wrong.
   * @param {function(): Promise<void>} action - Action.
   * @returns {Promise<void>} Resolves when it ends.
   */
  async function run(action) {
    const all = [...buttons.children];
    all.forEach((button) => (button.disabled = true));
    message.textContent = t('account.wait');
    try {
      await action();
      changed = true;
      close();
    } catch (error) {
      const code = error instanceof HallError ? error.message : 'failed';
      const known = ['bad-name', 'name-taken', 'wrong-login', 'too-many', 'no-server'];
      message.textContent = t(`account.${known.includes(code) ? code : 'failed'}`);
      all.forEach((button) => (button.disabled = false));
    }
  }

  const note = document.createElement('p');
  note.className = 'hall-note';
  let focus;
  if (user === null) {
    const name = createField(t('account.name'), { type: 'text', name: 'username', autocomplete: 'username', minLength: 3, maxLength: NAME_LENGTH });
    const password = createField(t('account.password'), {
      type: 'password',
      name: 'password',
      autocomplete: 'current-password',
      minLength: PASSWORD_LENGTH,
    });
    const enter = createButton(t('account.logIn'), 'submit');
    const create = createButton(t('account.create'), 'button');
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      run(() => logIn(name.input.value, password.input.value));
    });
    create.addEventListener('click', () => {
      if (form.reportValidity()) {
        run(() => createUser(name.input.value, password.input.value));
      }
    });
    note.textContent = t('account.privacy');
    buttons.append(enter, create);
    form.append(name.field, password.field, buttons, message, note);
    focus = name.input;
  } else {
    const leave = createButton(t('account.logOut'), 'button');
    const remove = createButton(t('account.delete'), 'button');
    let warned = false;
    leave.addEventListener('click', () => run(logOut));
    remove.addEventListener('click', () => {
      if (warned) {
        run(deleteUser);
      } else {
        warned = true;
        remove.textContent = t('account.deleteSure');
        message.textContent = t('account.deleteWarning');
      }
    });
    const who = document.createElement('p');
    who.textContent = t('account.who', { name: user });
    note.textContent = t('account.kept');
    buttons.append(leave, remove);
    form.append(who, buttons, message, note);
  }
  close = showDialog({ kind: 'account', title: t('account.title'), content: form, buttonLabel: t('story.close'), focus, onClose: () => onClose(changed) });
}
