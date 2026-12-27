/**
 * The player: logging in, the progress that follows them to any device, and the best times of everybody.
 * Without a player the progress stays in this browser, as before.
 * @module player
 */

/** Address of the server (server/worker.js). It is null until there is one on the internet. */
const PUBLIC_SERVER = null;
const LOCAL_SERVER = 'http://localhost:8002';
const SERVER = ['localhost', '127.0.0.1'].includes(window.location.hostname) ? LOCAL_SERVER : PUBLIC_SERVER;
const NAME_KEY = 'netpolar.playerName.v1';
/** Saved items that hold solved levels: the game keeps {"solved": {"<level id>": <commands>}} in each. */
const PROGRESS_PREFIX = 'netpolar.progress.';
const GAME_KEYS = ['netpolar.progress.v1', 'netpolar.progress.windows.v1', 'netpolar.lastLevel.v1', 'netpolar.system.v1'];
/** Rounds that make guessing a password slow. */
const KEY_ROUNDS = 600000;
/** Wait before trying again to save the progress, in milliseconds. */
const RETRY = 15000;

export const NAME_LENGTH = 12;

/** An error of the server, with its code as the message. */
export class PlayerError extends Error {}

/** Player logged in, with the key that proves it (null for a guest). It is only kept in memory: every visit starts by logging in. */
let player = null;
/** Items saved by the game for that player. */
let items = {};
let saving = false;
let changed = false;
let onSaved = () => {};

/**
 * Sends a request to the server.
 * @param {string} path - Path.
 * @param {Object} [body] - Content; without it the request only reads.
 * @returns {Promise<Object>} The answer.
 */
async function send(path, body) {
  let response;
  let content;
  try {
    if (SERVER === null) {
      throw new Error('There is no server yet');
    }
    // keepalive: the request ends even if the page is closed meanwhile.
    const options = body === undefined ? {} : { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    response = await fetch(SERVER + path, options);
    content = await response.json();
  } catch {
    throw new PlayerError('no-server');
  }
  if (!response.ok) {
    throw new PlayerError(content.error ?? 'failed');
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
  const salt = encoder.encode(`netpolar:${name.toLowerCase()}`);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: KEY_ROUNDS }, material, 256);
  return [...new Uint8Array(bits)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Reads what the game saved in this browser while playing as a guest.
 * @returns {Object<string, string>} Saved items by key.
 */
function readGuestItems() {
  try {
    return Object.fromEntries(GAME_KEYS.map((key) => [key, localStorage.getItem(key)]).filter(([, value]) => value !== null));
  } catch {
    return {};
  }
}

/**
 * Adds the levels solved as a guest to the ones of the player. For anything else, what the player had wins.
 * @param {Object<string, string>} guest - Items saved as a guest.
 * @param {Object<string, string>} own - Items of the player.
 * @returns {Object<string, string>} The items together.
 */
function mergeItems(guest, own) {
  const merged = { ...guest, ...own };
  for (const key of Object.keys(guest).filter((name) => name.startsWith(PROGRESS_PREFIX) && own[name] !== undefined)) {
    try {
      merged[key] = JSON.stringify({ solved: { ...JSON.parse(guest[key]).solved, ...JSON.parse(own[key]).solved } });
    } catch {
      // Broken data of the guest: the one of the player is enough.
    }
  }
  return merged;
}

/**
 * Logs in or creates a player. What was played as a guest passes to the player.
 * @param {string} path - Path of the request.
 * @param {string} name - Name.
 * @param {string} password - Password.
 * @returns {Promise<void>} Resolves when the player is logged in.
 */
async function enter(path, name, password) {
  const clean = name.trim().normalize('NFC');
  const key = await deriveKey(clean, password);
  const answer = await send(path, { name: clean, key });
  items = mergeItems(readGuestItems(), answer.progress);
  player = { name: answer.name, key };
  await save();
  try {
    localStorage.setItem(NAME_KEY, answer.name);
    if (!changed) {
      GAME_KEYS.forEach((item) => localStorage.removeItem(item));
    }
  } catch {
    // Storage blocked: there was nothing to remove.
  }
}

/**
 * Logs a player in.
 * @param {string} name - Name.
 * @param {string} password - Password.
 * @returns {Promise<void>} Resolves when the player is logged in.
 */
export function logIn(name, password) {
  return enter('/login', name, password);
}

/**
 * Creates a player and logs them in.
 * @param {string} name - Name.
 * @param {string} password - Password.
 * @returns {Promise<void>} Resolves when the player is logged in.
 */
export function createPlayer(name, password) {
  return enter('/register', name, password);
}

/**
 * Deletes the player, with their progress and their times.
 * @returns {Promise<void>} Resolves when it is done.
 */
export async function deletePlayer() {
  await send('/delete', player);
}

/**
 * Returns the player logged in.
 * @returns {string|null} The name, or null for a guest.
 */
export function playerName() {
  return player?.name ?? null;
}

/**
 * Returns the name used last in this browser, to write it in the login window.
 * @returns {string} The name, empty when there is none.
 */
export function lastName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

/**
 * Sends the progress to the server and keeps trying until it arrives. One request at a time, so an old one never lands last.
 * @returns {Promise<void>} Resolves after the first try.
 */
async function save() {
  changed = true;
  if (saving) {
    return;
  }
  saving = true;
  try {
    while (changed) {
      changed = false;
      await send('/progress', { ...player, progress: items });
    }
  } catch (error) {
    changed = true;
    // A player deleted from another device has nowhere to save.
    if (error.message !== 'wrong-login') {
      setTimeout(save, RETRY);
    }
  }
  saving = false;
  onSaved(!changed);
}

/**
 * Tells whether the progress of the player has reached the server.
 * @param {function(boolean): void} listener - Called after each try; false when it could not be saved.
 * @returns {void}
 */
export function watchSaving(listener) {
  onSaved = listener;
}

/** Where the game keeps its progress: the server for a player, this browser for a guest. */
export const playerStorage = {
  /**
   * Reads an item.
   * @param {string} key - Key.
   * @returns {string|null} The value, or null when there is none.
   */
  getItem(key) {
    return player === null ? localStorage.getItem(key) : (items[key] ?? null);
  },

  /**
   * Saves an item.
   * @param {string} key - Key.
   * @param {string} value - Value.
   * @returns {void}
   */
  setItem(key, value) {
    if (player === null) {
      localStorage.setItem(key, value);
    } else if (items[key] !== value) {
      items[key] = value;
      save();
    }
  },
};

/**
 * Saves a time of the player. Only the best one of each level is kept.
 * @param {string} level - Level id.
 * @param {number} ms - Time in milliseconds.
 * @returns {Promise<void>} Resolves when it is saved.
 */
export async function saveRecord(level, ms) {
  await send('/record', { ...player, level, ms: Math.max(1, Math.round(ms)) });
}

/**
 * Reads the best times of every level.
 * @returns {Promise<Object<string, {name: string, ms: number}[]>>} Lists by level id, best first.
 */
export function fetchRecords() {
  return send('/records');
}
