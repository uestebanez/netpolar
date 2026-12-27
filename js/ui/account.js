/**
 * Windows of the player: the one that lets them in before playing, and the one to leave or delete the player.
 * @module ui/account
 */

import { t } from '../i18n.js';
import { NAME_LENGTH, PlayerError, playerName, lastName, logIn, createPlayer, deletePlayer } from '../player.js';
import { showDialog } from './dialog.js';

const PASSWORD_LENGTH = 6;
/** Errors with a text of their own. */
const KNOWN_ERRORS = ['bad-name', 'name-taken', 'wrong-login', 'too-many', 'no-server'];

/**
 * Creates a paragraph.
 * @param {string} className - Class.
 * @param {string} text - Text.
 * @returns {HTMLElement} The paragraph.
 */
function createText(className, text) {
  const paragraph = document.createElement('p');
  paragraph.className = className;
  paragraph.textContent = text;
  return paragraph;
}

/**
 * Creates a button.
 * @param {string} label - Text.
 * @param {string} type - "submit" or "button".
 * @returns {HTMLButtonElement} The button.
 */
function createButton(label, type) {
  const button = document.createElement('button');
  button.type = type;
  button.className = type === 'submit' ? 'btn btn-primary' : 'btn';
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
  Object.assign(input, { spellcheck: false, required: true, autocapitalize: 'none', ...properties });
  field.append(label, input);
  return { field, input };
}

/**
 * Runs an action with the buttons blocked, and says what went wrong if it fails.
 * @param {HTMLElement} buttons - Box with the buttons.
 * @param {HTMLElement} message - Where to say it.
 * @param {function(): Promise<void>} action - Action.
 * @returns {Promise<boolean>} True when it went well.
 */
async function run(buttons, message, action) {
  const all = [...buttons.children];
  all.forEach((button) => (button.disabled = true));
  message.textContent = t('account.wait');
  try {
    await action();
    return true;
  } catch (error) {
    const code = error instanceof PlayerError && KNOWN_ERRORS.includes(error.message) ? error.message : 'failed';
    message.textContent = t(`account.${code}`);
    all.forEach((button) => (button.disabled = false));
    return false;
  }
}

/**
 * Shows the window that lets the player in.
 * @param {{isStart: boolean, onClose: function(): void}} options - isStart: true when it opens before playing, over the picture of the
 *   story; onClose: called when it closes, with the player already in or as a guest.
 * @returns {void}
 */
export function showLogin({ isStart, onClose }) {
  const form = document.createElement('form');
  const name = createField(t('account.name'), {
    type: 'text',
    name: 'username',
    autocomplete: 'username',
    minLength: 3,
    maxLength: NAME_LENGTH,
    value: lastName(),
  });
  const password = createField(t('account.password'), {
    type: 'password',
    name: 'password',
    autocomplete: 'current-password',
    minLength: PASSWORD_LENGTH,
  });
  const enter = createButton(t('account.logIn'), 'submit');
  const create = createButton(t('account.create'), 'button');
  const buttons = document.createElement('div');
  buttons.className = 'account-buttons';
  buttons.append(enter, create);
  const message = createText('account-message', '');
  message.setAttribute('role', 'alert');
  form.append(createText('account-intro', t('account.intro')), name.field, password.field, buttons, message, createText('hall-note', t('account.privacy')));

  const close = showDialog({
    kind: isStart ? 'login login-start' : 'login',
    title: isStart ? 'netpolar' : t('account.logIn'),
    content: form,
    buttonLabel: t(isStart ? 'account.guest' : 'story.close'),
    isQuiet: true,
    focus: name.input.value === '' ? name.input : password.input,
    onClose,
  });

  /**
   * Lets the player in and closes the window.
   * @param {function(string, string): Promise<void>} action - Way in.
   * @returns {Promise<void>} Resolves when it ends.
   */
  async function letIn(action) {
    if (await run(buttons, message, () => action(name.input.value, password.input.value))) {
      close();
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    letIn(logIn);
  });
  create.addEventListener('click', () => {
    if (form.reportValidity()) {
      letIn(createPlayer);
    }
  });
}

/**
 * Shows the window of the player logged in.
 * @param {{onLeave: function(): void, onClose: function(): void}} options - onLeave: called when the player leaves or is deleted; onClose:
 *   called when the window closes.
 * @returns {void}
 */
export function showPlayer({ onLeave, onClose }) {
  const content = document.createElement('div');
  const leave = createButton(t('account.logOut'), 'button');
  const remove = createButton(t('account.delete'), 'button');
  const buttons = document.createElement('div');
  buttons.className = 'account-buttons';
  buttons.append(leave, remove);
  const message = createText('account-message', '');
  message.setAttribute('role', 'alert');
  let warned = false;
  leave.addEventListener('click', onLeave);
  remove.addEventListener('click', async () => {
    if (!warned) {
      warned = true;
      remove.textContent = t('account.deleteSure');
      message.textContent = t('account.deleteWarning');
    } else if (await run(buttons, message, deletePlayer)) {
      onLeave();
    }
  });
  content.append(createText('account-intro', t('account.who', { name: playerName() })), buttons, message, createText('hall-note', t('account.kept')));
  showDialog({ kind: 'player', title: t('account.title'), content, buttonLabel: t('story.close'), onClose });
}
