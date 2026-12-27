/**
 * Best times of each level. They are kept in this browser only, so for now the rivals are the people who share the computer.
 * Every function is asynchronous although it does not need to be: a list shared through a server can take the place of this
 * one without changing anything else.
 * @module hall-of-fame
 */

const TIMES_KEY = 'netpolar.hallOfFame.v1';
const NAME_KEY = 'netpolar.playerName.v1';
/** Times kept for each level. */
export const HALL_SIZE = 10;
export const NAME_LENGTH = 12;

/**
 * A time in the list.
 * @typedef {{id: string, name: string, ms: number, date: string}} HallEntry - Identifier, player ("" until they sign), time and day.
 */

/**
 * Reads the times of every level.
 * @returns {Object<string, HallEntry[]>} Lists by level id, best first.
 */
function readAll() {
  try {
    const stored = JSON.parse(localStorage.getItem(TIMES_KEY));
    return stored !== null && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}

/**
 * Saves the times of every level.
 * @param {Object<string, HallEntry[]>} all - Lists by level id.
 * @returns {void}
 */
function writeAll(all) {
  try {
    localStorage.setItem(TIMES_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked: the times last until the page is closed at most.
  }
}

/**
 * Returns the best times of a level.
 * @param {string} levelId - Level id.
 * @returns {Promise<HallEntry[]>} The list, best first.
 */
export async function getTimes(levelId) {
  return readAll()[levelId] ?? [];
}

/**
 * Adds a time, signed with the name used last. A time equal to another one goes after it.
 * @param {string} levelId - Level id.
 * @param {number} ms - Time in milliseconds.
 * @returns {Promise<{entries: HallEntry[], id: (string|null)}>} The list and the id of the new time, null when it is not good enough to enter.
 */
export async function addTime(levelId, ms) {
  const all = readAll();
  const entry = { id: `${Date.now()}-${Math.round(ms)}`, name: loadName(), ms: Math.round(ms), date: new Date().toISOString().slice(0, 10) };
  const entries = [...(all[levelId] ?? []), entry].sort((a, b) => a.ms - b.ms).slice(0, HALL_SIZE);
  all[levelId] = entries;
  writeAll(all);
  return { entries, id: entries.includes(entry) ? entry.id : null };
}

/**
 * Signs a time and remembers the name for the next one.
 * @param {string} levelId - Level id.
 * @param {string} id - Id of the time.
 * @param {string} name - Name of the player.
 * @returns {Promise<void>} Resolves when it is saved.
 */
export async function signTime(levelId, id, name) {
  const clean = name.trim().slice(0, NAME_LENGTH);
  const all = readAll();
  const entry = (all[levelId] ?? []).find((candidate) => candidate.id === id);
  if (entry !== undefined) {
    entry.name = clean;
    writeAll(all);
  }
  try {
    localStorage.setItem(NAME_KEY, clean);
  } catch {
    // Not remembering the name is harmless.
  }
}

/**
 * Reads the name used last.
 * @returns {string} The name, empty when there is none.
 */
function loadName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}
