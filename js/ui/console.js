/**
 * Terminal widget: prompt, command history (up/down arrows), output log and clear.
 * It knows nothing about the game; the owner supplies the prompt and the command handler.
 * @module ui/console
 */

import { t } from '../i18n.js';

/** How often the progress of a command is written again, in ms. */
const PROGRESS_MS = 200;

/**
 * Answer of the command handler.
 * @typedef {Object} CommandResponse
 * @property {string} output - Text to print after the command (may be empty).
 * @property {boolean} clear - True when the log must be emptied instead of printing.
 * @property {number[]} dimLines - Positions (from 0) of the output lines shown greyed out.
 * @property {CommandWait} [wait] - Set when the command takes time: the output is only what it prints at once.
 */

/**
 * Rest of a command that takes time.
 * @typedef {Object} CommandWait
 * @property {number} seconds - How long it takes.
 * @property {function(number, number): string} status - Writes how it is going, given the part done (0 to 1) and the seconds left.
 * @property {function(): CommandResponse} finish - Ends it and returns what is left to print. It is not called when the player stops the command.
 */

/**
 * Options of createConsole.
 * @typedef {Object} ConsoleOptions
 * @property {function(): string} getPrompt - Returns the current prompt text.
 * @property {function(string): CommandResponse} onCommand - Runs a command line and returns what to print.
 * @property {function(boolean): void} [onBusy] - Told when a command that takes time starts and ends.
 */

/**
 * Creates the terminal inside a container element.
 * @param {HTMLElement} root - Container that will hold the terminal.
 * @param {ConsoleOptions} options - Prompt and command handler.
 * @returns {{print: function(string, string=): void, clear: function(): void, reset: function(string): void, focus: function(): void, refreshPrompt: function(): void, relabel: function(): void, setTouchInput: function(boolean): void, setDraft: function(string): void, submit: function(): void, interrupt: function(): void, isBusy: function(): boolean}} Terminal controller.
 */
export function createConsole(root, options) {
  const history = [];
  let historyIndex = 0;
  /** True while the commands come from the keypad: the on-screen keyboard must never open. */
  let touchInput = false;
  /** Command that is taking its time: its timer and the line with its progress (null when there is none). */
  let running = null;

  root.classList.add('console');
  root.textContent = '';

  const screen = document.createElement('div');
  screen.className = 'console-screen';
  const log = document.createElement('div');
  log.className = 'console-log';
  const inputLine = document.createElement('div');
  inputLine.className = 'console-line';
  const promptEl = document.createElement('span');
  promptEl.className = 'console-prompt';
  const input = document.createElement('input');
  input.className = 'console-input';
  input.type = 'text';
  input.spellcheck = false;
  input.autocomplete = 'off';
  input.autocapitalize = 'off';
  /** Stands in for the input with the keypad: unlike an input, it wraps long commands. */
  const draftEl = document.createElement('span');
  draftEl.className = 'console-draft';
  inputLine.append(promptEl, input, draftEl);
  screen.append(log, inputLine);
  root.append(screen);

  /**
   * Scrolls the terminal to the bottom, and back to the left in case long lines were being read.
   * @returns {void}
   */
  function scrollToEnd() {
    screen.scrollTop = screen.scrollHeight;
    screen.scrollLeft = 0;
  }

  /**
   * Updates the prompt text from the owner.
   * @returns {void}
   */
  function refreshPrompt() {
    promptEl.textContent = options.getPrompt();
  }

  /**
   * Appends a block of text to the log.
   * @param {string} text - Text to show (plain text, newlines kept).
   * @param {string} [kind] - Optional extra CSS class ("echo" or "note").
   * @param {number[]} [dimLines] - Positions (from 0) of the lines shown greyed out.
   * @returns {void}
   */
  function print(text, kind, dimLines = []) {
    const block = document.createElement('div');
    block.className = kind ? `console-out ${kind}` : 'console-out';
    if (dimLines.length === 0) {
      block.textContent = text;
    } else {
      text.split('\n').forEach((line, i) => {
        const span = document.createElement('span');
        span.className = dimLines.includes(i) ? 'dim' : '';
        span.textContent = line;
        block.append(i === 0 ? '' : '\n', span);
      });
    }
    log.append(block);
    scrollToEnd();
  }

  /**
   * Empties the log.
   * @returns {void}
   */
  function clear() {
    log.textContent = '';
  }

  /**
   * Moves the keyboard focus to the input (not with the keypad, where it would open the on-screen keyboard).
   * @returns {void}
   */
  function focus() {
    if (!touchInput) {
      input.focus();
    }
  }

  /**
   * Shows a command that is being built outside the terminal, ready for submit().
   * @param {string} line - Command line so far.
   * @returns {void}
   */
  function setDraft(line) {
    input.value = line;
    draftEl.textContent = line;
    scrollToEnd();
  }

  /**
   * Chooses where the commands come from.
   * @param {boolean} value - True for the keypad (setDraft and submit), false for the keyboard.
   * @returns {void}
   */
  function setTouchInput(value) {
    touchInput = value;
    root.classList.toggle('touch-input', value);
    setDraft('');
    if (value) {
      input.blur();
    }
  }

  /**
   * Clears the log and shows a welcome note (used when a level starts).
   * @param {string} banner - Note printed at the top.
   * @returns {void}
   */
  function reset(banner) {
    stopRunning();
    clear();
    setDraft('');
    refreshPrompt();
    if (banner) {
      print(banner, 'note');
    }
  }

  /**
   * Runs the text currently in the input.
   * @returns {void}
   */
  function submit() {
    if (running !== null) {
      return;
    }
    const line = input.value;
    print(`${options.getPrompt()}${line}`, 'echo');
    setDraft('');
    if (line.trim() !== '' && history[history.length - 1] !== line) {
      history.push(line);
    }
    historyIndex = history.length;
    const response = options.onCommand(line);
    printResponse(response);
    if (response.wait !== undefined) {
      waitFor(response.wait);
    }
  }

  /**
   * Prints the answer of a command.
   * @param {CommandResponse} response - The answer.
   * @returns {void}
   */
  function printResponse(response) {
    if (response.clear) {
      clear();
    }
    if (response.output) {
      print(response.output, undefined, response.dimLines);
    }
    scrollToEnd();
  }

  /**
   * Shows the progress of a command until its time is over, and then prints the rest.
   * @param {CommandWait} wait - What is left of the command.
   * @returns {void}
   */
  function waitFor({ seconds, status, finish }) {
    const startedAt = performance.now();
    const line = document.createElement('div');
    line.className = 'console-out note';
    const update = () => {
      const elapsed = (performance.now() - startedAt) / 1000;
      if (elapsed >= seconds) {
        stopRunning();
        printResponse(finish());
        refreshPrompt();
        return;
      }
      line.textContent = status(elapsed / seconds, seconds - elapsed);
    };
    running = { line, timer: setInterval(update, PROGRESS_MS) };
    log.append(line);
    root.classList.add('busy');
    options.onBusy?.(true);
    update();
    scrollToEnd();
  }

  /**
   * Forgets the command that is taking its time, if there is one, and brings the prompt back.
   * @returns {boolean} True when there was one.
   */
  function stopRunning() {
    if (running === null) {
      return false;
    }
    clearInterval(running.timer);
    running.line.remove();
    running = null;
    root.classList.remove('busy');
    options.onBusy?.(false);
    return true;
  }

  /**
   * Stops the command that is taking its time, as Ctrl+C does. It finds out nothing.
   * @returns {void}
   */
  function interrupt() {
    if (stopRunning()) {
      print('^C', 'echo');
    }
  }

  /**
   * Puts a history entry in the input and moves the caret to its end.
   * @param {string} value - Text to show.
   * @returns {void}
   */
  function setInput(value) {
    input.value = value;
    window.setTimeout(() => input.setSelectionRange(value.length, value.length), 0);
  }

  /**
   * Rewrites the widget's own texts in the current language. Lines already printed stay as they are.
   * @returns {void}
   */
  function relabel() {
    input.setAttribute('aria-label', t('console.input'));
  }

  input.addEventListener('keydown', (event) => {
    if (running !== null) {
      if (event.ctrlKey && event.key.toLowerCase() === 'c') {
        if (String(window.getSelection()) === '') {
          event.preventDefault();
          interrupt();
        }
      } else if (event.key !== 'Tab') {
        event.preventDefault();
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (historyIndex > 0) {
        historyIndex -= 1;
        setInput(history[historyIndex]);
      }
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (historyIndex < history.length - 1) {
        historyIndex += 1;
        setInput(history[historyIndex]);
      } else {
        historyIndex = history.length;
        input.value = '';
      }
    } else if (event.ctrlKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      clear();
    } else if (event.ctrlKey && event.key.toLowerCase() === 'c' && input.selectionStart === input.selectionEnd) {
      event.preventDefault();
      print(`${options.getPrompt()}${input.value}^C`, 'echo');
      input.value = '';
    }
  });

  screen.addEventListener('mouseup', () => {
    if (String(window.getSelection()) === '') {
      focus();
    }
  });

  /**
   * Writes an address at the cursor, separated from the other words, or inside a URL. It replaces the text selected, or the
   * address just before the cursor: one half typed, or one chosen by mistake.
   * @param {function(string): string} textFor - Returns the text to write, given what the line has before it.
   * @returns {void}
   */
  function insertAddress(textFor) {
    let before = input.value.slice(0, input.selectionStart);
    let after = input.value.slice(input.selectionEnd);
    const typed = /(?:^|[\s=]|\/\/)(\d{1,3}\.[\d./]*)$/.exec(before);
    // In "route add 10.0.2.0 mask 255.255.255.0" the last word is a mask: what comes next is another address.
    if (typed !== null && !/\bmask\s+\S+$/i.test(before)) {
      before = before.slice(0, -typed[1].length);
      after = after.replace(/^[\d./]+/, '');
    }
    if (before !== '' && !/(?:[\s=]|\/\/)$/.test(before)) {
      before += ' ';
    }
    before += textFor(before);
    input.value = after === '' || /^[ :/]/.test(after) ? before + after : `${before} ${after}`;
    input.setSelectionRange(before.length, before.length);
    input.focus();
  }

  relabel();
  refreshPrompt();
  return { print, clear, reset, focus, refreshPrompt, relabel, setTouchInput, setDraft, insertAddress, submit, interrupt, isBusy: () => running !== null };
}
