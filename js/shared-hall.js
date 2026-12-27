/**
 * Hall of fame shared by all the players: the requests to the server (server/worker.js).
 * @module shared-hall
 */

/** Rounds that make guessing a password slow. */
const KEY_ROUNDS = 600000;

/** An error of the server, with its code as the message. */
export class HallError extends Error {}

/**
 * Sends a request to the server.
 * @param {string} method - HTTP method.
 * @param {string} path - Path after /api/.
 * @param {Object} [body] - Content.
 * @returns {Promise<Object>} The answer.
 */
async function send(method, path, body) {
  let response;
  let content;
  try {
    response = await fetch(`api/${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    content = await response.json();
  } catch {
    throw new HallError('no-server');
  }
  if (!response.ok) {
    throw new HallError(content.error ?? 'failed');
  }
  return content;
}

/**
 * Turns the password into the key the server knows, so that the password itself never leaves the browser.
 * @param {string} name - Name of the player.
 * @param {string} password - Password.
 * @returns {Promise<string>} The key in hexadecimal.
 */
async function deriveKey(name, password) {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey('raw', encoder.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const salt = encoder.encode(`netpolar:${name.normalize('NFC').toLowerCase()}`);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: KEY_ROUNDS }, material, 256);
  return [...new Uint8Array(bits)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Reads the best times of every level and who is logged in.
 * @returns {Promise<{user: (string|null), times: Object<string, {name: string, ms: number, own: boolean}[]>}>} Player and lists by level id.
 */
export function fetchTimes() {
  return send('GET', 'times');
}

/**
 * Starts the clock of the server.
 * @param {string} level - Level id.
 * @returns {Promise<string>} Id of the attempt.
 */
export async function startAttempt(level) {
  return (await send('POST', 'attempts', { level })).attempt;
}

/**
 * Stops the clock of the server.
 * @param {string} attempt - Id of the attempt.
 * @returns {Promise<number>} Time in milliseconds.
 */
export async function finishAttempt(attempt) {
  return (await send('POST', 'attempts/finish', { attempt })).ms;
}

/**
 * Saves the time of a finished attempt for the player logged in.
 * @param {string} attempt - Id of the attempt.
 * @returns {Promise<void>} Resolves when it is saved.
 */
export async function claimAttempt(attempt) {
  await send('POST', 'times', { attempt });
}

/**
 * Creates a player and logs them in.
 * @param {string} name - Name.
 * @param {string} password - Password.
 * @returns {Promise<void>} Resolves when they are logged in.
 */
export async function createUser(name, password) {
  await send('POST', 'users', { name, key: await deriveKey(name, password) });
}

/**
 * Logs a player in.
 * @param {string} name - Name.
 * @param {string} password - Password.
 * @returns {Promise<void>} Resolves when they are logged in.
 */
export async function logIn(name, password) {
  await send('POST', 'session', { name, key: await deriveKey(name, password) });
}

/**
 * Logs the player out.
 * @returns {Promise<void>} Resolves when it is done.
 */
export async function logOut() {
  await send('DELETE', 'session');
}

/**
 * Deletes the player logged in, with their times.
 * @returns {Promise<void>} Resolves when it is done.
 */
export async function deleteUser() {
  await send('DELETE', 'users');
}
