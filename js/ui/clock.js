/**
 * Clock of the attempt. It is only seen when the level has a limit, counting down; otherwise it measures the time out of sight.
 * @module ui/clock
 */

/** How often the clock is redrawn, in ms. */
const REFRESH_MS = 100;
/** Share of the time left under which the clock turns yellow. */
const WARNING = 0.5;
/** Seconds left under which it turns red and the hurry starts. */
export const HURRY_SECONDS = 30;

/**
 * Writes a time.
 * @param {number} ms - Milliseconds.
 * @param {number} [digits] - Decimals of the seconds.
 * @returns {string} Text such as "02:07.4".
 */
export function formatTime(ms, digits = 1) {
  // Whole units first, so that 59.99 never becomes "00:60.0".
  const units = Math.floor(ms / 10 ** (3 - digits));
  const perMinute = 60 * 10 ** digits;
  const seconds = ((units % perMinute) / 10 ** digits).toFixed(digits);
  return `${String(Math.floor(units / perMinute)).padStart(2, '0')}:${seconds.padStart(digits === 0 ? 2 : 3 + digits, '0')}`;
}

/**
 * Creates the clock.
 * @param {HTMLElement} root - Element that shows it.
 * @param {{onSecond: function(number): void, onExpire: function(): void}} handlers - onSecond: told the whole seconds left each time they
 *   change, only with a limit; onExpire: the time is over.
 * @returns {{reset: function((number|undefined)): void, start: function(): void, stop: function(): number, isPending: function(): boolean, check: function(): boolean}} Clock controller.
 */
export function createClock(root, handlers) {
  /** Time allowed in ms (null without a limit). */
  let limit = null;
  /** When the attempt started (null before that) and how long it took (null until it ends). */
  let startedAt = null;
  let total = null;
  let lastSecond = null;
  let timer = null;

  /**
   * Tells the time played, never more than the limit.
   * @returns {number} Milliseconds.
   */
  function elapsed() {
    const ms = total ?? (startedAt === null ? 0 : performance.now() - startedAt);
    return limit === null ? ms : Math.min(ms, limit);
  }

  /**
   * Redraws the clock.
   * @returns {void}
   */
  function draw() {
    const ms = elapsed();
    const left = limit === null ? null : limit - ms;
    // Rounded up: a countdown only shows zero when it is over.
    root.hidden = limit === null;
    root.textContent = formatTime(left === null ? ms : Math.ceil(left / 100) * 100);
    root.classList.toggle('running', startedAt !== null && total === null);
    root.classList.toggle('countdown', left !== null);
    root.classList.toggle('warning', left !== null && left < limit * WARNING && left > HURRY_SECONDS * 1000);
    root.classList.toggle('danger', left !== null && left <= HURRY_SECONDS * 1000);
  }

  /**
   * Ends the attempt.
   * @returns {number} How long it took, in ms.
   */
  function stop() {
    total = elapsed();
    clearInterval(timer);
    draw();
    return total;
  }

  /**
   * Redraws the clock and ends the attempt when the time is over.
   * @returns {boolean} True when it has just ended for that reason.
   */
  function check() {
    if (startedAt === null || total !== null) {
      return false;
    }
    if (limit !== null) {
      const left = limit - elapsed();
      if (left <= 0) {
        stop();
        handlers.onExpire();
        return true;
      }
      const second = Math.ceil(left / 1000);
      if (second !== lastSecond) {
        lastSecond = second;
        handlers.onSecond(second);
      }
    }
    draw();
    return false;
  }

  return {
    /**
     * Prepares the clock for a new attempt, stopped.
     * @param {number} [seconds] - Time allowed, if there is a limit.
     * @returns {void}
     */
    reset(seconds) {
      clearInterval(timer);
      limit = seconds === undefined ? null : seconds * 1000;
      startedAt = null;
      total = null;
      lastSecond = null;
      draw();
    },

    /**
     * Starts the clock; does nothing if it has already started.
     * @returns {void}
     */
    start() {
      if (startedAt === null) {
        startedAt = performance.now();
        timer = setInterval(check, REFRESH_MS);
        check();
      }
    },

    stop,

    /**
     * Tells whether the attempt has not started yet.
     * @returns {boolean} True before start().
     */
    isPending: () => startedAt === null,

    check,
  };
}
