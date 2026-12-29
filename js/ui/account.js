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
 * What the player had written in the login window.
 * @typedef {{name: string, password: string, repeated: string, isCreating: boolean}} LoginDraft
 */

/**
 * Shows the window that lets the player in.
 * @param {{isStart: boolean, switchLanguage?: function(): void, draft?: LoginDraft, onClose: function(): void}} options - isStart: true when
 *   it opens before playing, over the picture of the story; switchLanguage: changes the language of the game, offered here because the window
 *   covers the top bar; draft: what was in the window before the language changed; onClose: called when it closes, with the player already in
 *   or as a guest.
 * @returns {void}
 */
export function showLogin({ isStart, switchLanguage, draft, onClose }) {
  const form = document.createElement('form');
  const name = createField(t('account.name'), {
    type: 'text',
    name: 'username',
    autocomplete: 'username',
    minLength: 3,
    maxLength: NAME_LENGTH,
    value: draft?.name ?? lastName(),
  });
  const password = createField(t('account.password'), {
    type: 'password',
    name: 'password',
    autocomplete: 'current-password',
    minLength: PASSWORD_LENGTH,
  });
  const repeated = createField(t('account.repeat'), { type: 'password', name: 'repeated', autocomplete: 'new-password' });
  const enter = createButton('', 'submit');
  const switchMode = createButton('', 'button');
  /** True while the window creates a player instead of letting one in. */
  let isCreating = false;
  /** Set when the window closes only to open again in the other language. */
  let nextDraft = null;
  const language = createButton(t('language.switch'), 'button');
  language.classList.add('login-language');
  language.hidden = switchLanguage === undefined;
  const buttons = document.createElement('div');
  buttons.className = 'account-buttons';
  buttons.append(enter, switchMode);
  const message = createText('account-message', '');
  message.setAttribute('role', 'alert');
  form.append(language, createText('account-intro', t('account.intro')), name.field, password.field, repeated.field, buttons, message, createText('hall-note', t('account.privacy')));

  const close = showDialog({
    kind: isStart ? 'login login-start' : 'login',
    title: isStart ? 'netpolar' : t('account.logIn'),
    content: form,
    buttonLabel: t(isStart ? 'account.guest' : 'story.close'),
    isQuiet: true,
    focus: draft !== undefined ? language : name.input.value === '' ? name.input : password.input,
    onClose() {
      if (nextDraft === null) {
        onClose();
      } else {
        switchLanguage();
        showLogin({ isStart, switchLanguage, draft: nextDraft, onClose });
      }
    },
  });

  /**
   * Prepares the window to let a player in or to create one. A forgotten password cannot be recovered, so a new one is written twice.
   * @param {boolean} creating - True to create a player.
   * @returns {void}
   */
  function setCreating(creating) {
    isCreating = creating;
    enter.textContent = t(creating ? 'account.create' : 'account.logIn');
    switchMode.textContent = t(creating ? 'account.haveOne' : 'account.create');
    password.input.autocomplete = creating ? 'new-password' : 'current-password';
    repeated.field.hidden = !creating;
    repeated.input.disabled = !creating;
    repeated.input.value = '';
    message.textContent = '';
  }
  setCreating(draft?.isCreating ?? false);
  password.input.value = draft?.password ?? '';
  repeated.input.value = draft?.repeated ?? '';
  language.addEventListener('click', () => {
    if (enter.disabled) {
      // Waiting for the server: its answer needs this window.
      return;
    }
    nextDraft = { name: name.input.value, password: password.input.value, repeated: repeated.input.value, isCreating };
    close();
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
    if (isCreating && repeated.input.value !== password.input.value) {
      message.textContent = t('account.mismatch');
      repeated.input.value = '';
      repeated.input.focus();
      return;
    }
    letIn(isCreating ? createPlayer : logIn);
  });
  switchMode.addEventListener('click', () => {
    setCreating(!isCreating);
    (name.input.value === '' ? name.input : password.input).focus();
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
