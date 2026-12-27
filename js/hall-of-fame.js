/**
 * Best times of each level. All the players share them through the server; without a server they are kept in this browser.
 * @module hall-of-fame
 */

import { fetchTimes, startAttempt, finishAttempt, claimAttempt } from './shared-hall.js';

const TIMES_KEY = 'netpolar.hallOfFame.v1';
const NAME_KEY = 'netpolar.playerName.v1';
/** Times kept for each level. */
const HALL_SIZE = 10;
export const NAME_LENGTH = 12;
/** Id of the entry of the player in a shared list. */
const OWN_ID = 'own';

/**
 * A time in the list.
 * @typedef {{id: string, name: string, ms: number}} HallEntry - Identifier, player ("" until they sign) and time.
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
 * What the hall of fame knows.
 * @typedef {{shared: boolean, user: (string|null), times: Object<string, HallEntry[]>}} Hall - Whether all the players share it, player
 *   logged in (always null when it is not shared) and lists by level id.
 */

/**
 * Reads the hall of fame.
 * @returns {Promise<Hall>} The one of the server, or the one of this browser when there is no server.
 */
export async function getHall() {
  try {
    const { user, times } = await fetchTimes();
    const lists = Object.entries(times).map(([level, list]) => [level, list.map(({ name, ms, own }) => ({ id: own ? OWN_ID : '', name, ms }))]);
    return { shared: true, user, times: Object.fromEntries(lists) };
  } catch {
    return { shared: false, user: null, times: readAll() };
  }
}

/**
 * Starts an attempt. The server measures its time on its own.
 * @param {string} levelId - Level id.
 * @returns {Promise<string|null>} Id of the attempt, or null when there is no server.
 */
export async function beginAttempt(levelId) {
  try {
    return await startAttempt(levelId);
  } catch {
    return null;
  }
}

/**
 * What came of the time of an attempt.
 * @typedef {{ms: number, entries: HallEntry[], id: (string|null), shared: boolean, claim: (string|null)}} TimeResult - Time, list of the
 *   level, id of the entry of the player in it (null when it is not there), whether the list is shared, and the attempt that waits
 *   for the player to log in (null when there is nothing left to save).
 */

/**
 * Ends an attempt and adds its time to the hall of fame.
 * @param {string} levelId - Level id.
 * @param {number} ms - Time measured by the browser, used when there is no server.
 * @param {string|null} attempt - Id given by beginAttempt.
 * @returns {Promise<TimeResult>} What came of it.
 */
export async function addTime(levelId, ms, attempt) {
  if (attempt !== null) {
    try {
      return await claimTime(levelId, await finishAttempt(attempt), attempt);
    } catch {
      // The server failed half way: the time stays in this browser.
    }
  }
  return { ms, ...addLocalTime(levelId, ms), shared: false, claim: null };
}

/**
 * Saves the time of a finished attempt for the player logged in, if there is one.
 * @param {string} levelId - Level id.
 * @param {number} ms - Time measured by the server.
 * @param {string} attempt - Id of the attempt.
 * @returns {Promise<TimeResult>} What came of it.
 */
export async function claimTime(levelId, ms, attempt) {
  let claim = null;
  try {
    await claimAttempt(attempt);
  } catch (error) {
    if (error.message !== 'login-needed') {
      throw error;
    }
    claim = attempt;
  }
  const { times } = await getHall();
  const entries = times[levelId] ?? [];
  return { ms, entries, id: entries.some((entry) => entry.id === OWN_ID) ? OWN_ID : null, shared: true, claim };
}

/**
 * Adds a time to the list of this browser, signed with the name used last. A time equal to another one goes after it.
 * @param {string} levelId - Level id.
 * @param {number} ms - Time in milliseconds.
 * @returns {{entries: HallEntry[], id: (string|null)}} The list and the id of the new time, null when it is not good enough to enter.
 */
function addLocalTime(levelId, ms) {
  const all = readAll();
  const entry = { id: `${Date.now()}-${Math.round(ms)}`, name: loadName(), ms: Math.round(ms) };
  const entries = [...(all[levelId] ?? []), entry].sort((a, b) => a.ms - b.ms).slice(0, HALL_SIZE);
  all[levelId] = entries;
  writeAll(all);
  return { entries, id: entries.includes(entry) ? entry.id : null };
}

/**
 * Signs a time of this browser and remembers the name for the next one.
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
