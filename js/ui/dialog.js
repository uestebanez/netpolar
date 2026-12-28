/**
 * Window over the whole game with a title, some content and a button to close it.
 * @module ui/dialog
 */

/**
 * Shows the window until the player presses its button or Escape.
 * @param {{kind: string, title: string, content: HTMLElement, buttonLabel: string, isQuiet?: boolean, holdMs?: number, focus?: HTMLElement, onClose: function(): void}} options - kind: CSS class that
 *   gives it its look; isQuiet: true when the button is not the main one of the window; holdMs: time it cannot be closed, for a window that opens while the player is typing; focus: element focused at the start, the button by default;
 *   onClose: called once it is closed.
 * @returns {function(): void} Closes the window.
 */
export function showDialog({ kind, title, content, buttonLabel, isQuiet = false, holdMs = 0, focus, onClose }) {
  const backdrop = document.createElement('div');
  backdrop.className = `dialog-backdrop ${kind}`;
  const dialog = document.createElement('div');
  dialog.className = 'dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', title);
  const heading = document.createElement('h2');
  heading.className = 'dialog-title';
  heading.textContent = title;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = isQuiet ? 'btn' : 'btn btn-primary';
  button.textContent = buttonLabel;
  const footer = document.createElement('div');
  footer.className = 'dialog-footer';
  footer.append(button);
  dialog.append(heading, content, footer);
  backdrop.append(dialog);

  /**
   * Removes the window.
   * @returns {void}
   */
  function close() {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    onClose();
  }

  /**
   * Closes on Escape and keeps the focus inside.
   * @param {KeyboardEvent} event - Key event.
   * @returns {void}
   */
  function onKey(event) {
    if (event.key === 'Escape' && !button.disabled) {
      close();
    } else if (event.key === 'Tab') {
      const stops = [...dialog.querySelectorAll('button, input, summary')].filter((element) => !element.disabled);
      const next = stops.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1);
      event.preventDefault();
      stops.at(next % stops.length)?.focus();
    }
  }

  button.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  document.body.append(backdrop);
  if (holdMs > 0) {
    button.disabled = true;
    document.activeElement.blur();
    setTimeout(() => {
      button.disabled = false;
      button.focus();
    }, holdMs);
  } else {
    // A long window opens at its beginning, although the button is at the end.
    (focus ?? button).focus({ preventScroll: true });
  }
  return close;
}
