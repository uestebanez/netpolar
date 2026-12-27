/**
 * Window over the whole game with a title, some content and one button.
 * @module ui/dialog
 */

/**
 * Shows the window until the player presses its button or Escape.
 * @param {{kind: string, title: string, content: HTMLElement, buttonLabel: string, holdMs?: number, onClose: function(): void}} options - kind: CSS class that
 *   gives it its look; holdMs: time it cannot be closed, for a window that opens while the player is typing; onClose: called once it is closed.
 * @returns {void}
 */
export function showDialog({ kind, title, content, buttonLabel, holdMs = 0, onClose }) {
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
  button.className = 'btn btn-primary';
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
      event.preventDefault();
      button.focus();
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
    button.focus();
  }
}
