/**
 * Server of the game: players, sessions and the shared hall of fame. The page itself is served as static files.
 *
 * The time of an attempt is measured here, between two requests, so the browser cannot choose it. The server does not check that
 * the challenge was really solved: somebody who studies the requests can still cheat.
 * @module server/worker
 */

import index from '../levels/index.json';

const LEVELS = index.groups.flatMap((group) => group.levels.map((level) => level.id));
const HALL_SIZE = 10;
const DAY = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;
const NAME_PATTERN = /^[\p{L}\p{N}_-]{3,12}$/u;
const KEY_PATTERN = /^[0-9a-f]{64}$/;

/** An error the player can be told about: its code is translated by the page. */
class ApiError extends Error {
  /**
   * Creates the error.
   * @param {number} status - HTTP status.
   * @param {string} code - Code of the error.
   */
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

/**
 * Writes bytes in hexadecimal.
 * @param {ArrayBuffer|Uint8Array} bytes - Bytes.
 * @returns {string} Two digits per byte.
 */
function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Creates a random value nobody can guess.
 * @returns {string} 32 random bytes in hexadecimal.
 */
function randomToken() {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

/**
 * Computes the SHA-256 of a text. It is enough for keys and tokens: the slow part of protecting a password is done in the browser.
 * @param {string} text - Text.
 * @returns {Promise<string>} The digest in hexadecimal.
 */
async function digest(text) {
  return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

/**
 * Builds a JSON answer that is never stored.
 * @param {Object} body - Content.
 * @param {{status?: number, cookie?: string}} [options] - HTTP status and session cookie to set.
 * @returns {Response} The answer.
 */
function json(body, { status = 200, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (cookie !== undefined) {
    headers['Set-Cookie'] = cookie;
  }
  return new Response(JSON.stringify(body), { status, headers });
}

/**
 * Builds the cookie of a session. Scripts cannot read it and other sites cannot use it.
 * @param {string} token - Token, empty to remove the cookie.
 * @returns {string} Value of the Set-Cookie header.
 */
function sessionCookie(token) {
  const age = token === '' ? 0 : SESSION_DAYS * 24 * 60 * 60;
  return `session=${token}; Path=/api; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
}

/**
 * Reads the session token of a request.
 * @param {Request} request - Request.
 * @returns {string} The token, empty when there is none.
 */
function readToken(request) {
  return /(?:^|;\s*)session=([0-9a-f]{64})/.exec(request.headers.get('Cookie') ?? '')?.[1] ?? '';
}

/**
 * Finds the player of a request.
 * @param {Request} request - Request.
 * @param {Object} env - Bindings.
 * @returns {Promise<{id: number, name: string}|null>} The player, or null when nobody is logged in.
 */
async function findUser(request, env) {
  const token = readToken(request);
  if (token === '') {
    return null;
  }
  return env.DB.prepare('SELECT users.id, users.name FROM sessions JOIN users ON users.id = user_id WHERE token_hash = ? AND expires > ?')
    .bind(await digest(token), Date.now())
    .first();
}

/**
 * Finds the player of a request that needs one.
 * @param {Request} request - Request.
 * @param {Object} env - Bindings.
 * @returns {Promise<{id: number, name: string}>} The player.
 */
async function requireUser(request, env) {
  const user = await findUser(request, env);
  if (user === null) {
    throw new ApiError(401, 'login-needed');
  }
  return user;
}

/**
 * Opens a session.
 * @param {Object} env - Bindings.
 * @param {{id: number, name: string}} user - Player.
 * @returns {Promise<Response>} Answer with the cookie.
 */
async function openSession(env, user) {
  const token = randomToken();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)').bind(await digest(token), user.id, now + SESSION_DAYS * DAY),
  ]);
  return json({ user: user.name }, { cookie: sessionCookie(token) });
}

/**
 * Checks the name and the key of a request.
 * @param {Object} body - Content of the request.
 * @returns {{name: string, handle: string, key: string}} The checked values.
 */
function readCredentials(body) {
  const name = String(body.name ?? '').normalize('NFC');
  if (!NAME_PATTERN.test(name)) {
    throw new ApiError(400, 'bad-name');
  }
  if (!KEY_PATTERN.test(body.key)) {
    throw new ApiError(400, 'bad-request');
  }
  return { name, handle: name.toLowerCase(), key: body.key };
}

/**
 * Creates a player and logs them in.
 * @param {{body: Object, env: Object}} context - Content of the request and bindings.
 * @returns {Promise<Response>} Answer with the cookie.
 */
async function createUser({ body, env }) {
  const { name, handle, key } = readCredentials(body);
  const salt = randomToken();
  const user = await env.DB.prepare('INSERT INTO users (name, handle, salt, key_hash) VALUES (?, ?, ?, ?) ON CONFLICT (handle) DO NOTHING RETURNING id, name')
    .bind(name, handle, salt, await digest(salt + key))
    .first();
  if (user === null) {
    throw new ApiError(409, 'name-taken');
  }
  return openSession(env, user);
}

/**
 * Logs a player in.
 * @param {{body: Object, env: Object}} context - Content of the request and bindings.
 * @returns {Promise<Response>} Answer with the cookie.
 */
async function logIn({ body, env }) {
  const { handle, key } = readCredentials(body);
  const user = await env.DB.prepare('SELECT id, name, salt, key_hash FROM users WHERE handle = ?').bind(handle).first();
  if (user === null || (await digest(user.salt + key)) !== user.key_hash) {
    throw new ApiError(401, 'wrong-login');
  }
  return openSession(env, user);
}

/**
 * Logs the player out.
 * @param {{request: Request, env: Object}} context - Request and bindings.
 * @returns {Promise<Response>} Answer that removes the cookie.
 */
async function logOut({ request, env }) {
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digest(readToken(request))).run();
  return json({ user: null }, { cookie: sessionCookie('') });
}

/**
 * Deletes the player with everything kept about them.
 * @param {{request: Request, env: Object}} context - Request and bindings.
 * @returns {Promise<Response>} Answer that removes the cookie.
 */
async function deleteUser({ request, env }) {
  const { id } = await requireUser(request, env);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM times WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id),
  ]);
  return json({ user: null }, { cookie: sessionCookie('') });
}

/**
 * Starts the clock of an attempt.
 * @param {{body: Object, env: Object}} context - Content of the request and bindings.
 * @returns {Promise<Response>} Answer with the id of the attempt.
 */
async function startAttempt({ body, env }) {
  if (!LEVELS.includes(body.level)) {
    throw new ApiError(400, 'bad-request');
  }
  const id = randomToken();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM attempts WHERE started < ?').bind(now - DAY),
    env.DB.prepare('INSERT INTO attempts (id, level, started) VALUES (?, ?, ?)').bind(id, body.level, now),
  ]);
  return json({ attempt: id });
}

/**
 * Stops the clock of an attempt. Only the first time counts.
 * @param {{body: Object, env: Object}} context - Content of the request and bindings.
 * @returns {Promise<Response>} Answer with the time.
 */
async function finishAttempt({ body, env }) {
  const row = await env.DB.prepare('UPDATE attempts SET ms = ? - started WHERE id = ? AND ms IS NULL RETURNING ms')
    .bind(Date.now(), String(body.attempt))
    .first();
  if (row === null) {
    throw new ApiError(404, 'no-attempt');
  }
  return json(row);
}

/**
 * Gives the time of a finished attempt to the player, who keeps the best one of each level.
 * @param {{request: Request, body: Object, env: Object}} context - Request, its content and bindings.
 * @returns {Promise<Response>} Empty answer.
 */
async function claimTime({ request, body, env }) {
  const user = await requireUser(request, env);
  const attempt = await env.DB.prepare('DELETE FROM attempts WHERE id = ? AND ms IS NOT NULL RETURNING level, ms').bind(String(body.attempt)).first();
  if (attempt === null) {
    throw new ApiError(404, 'no-attempt');
  }
  await env.DB.prepare('INSERT INTO times (user_id, level, ms) VALUES (?, ?, ?) ON CONFLICT (user_id, level) DO UPDATE SET ms = min(ms, excluded.ms)')
    .bind(user.id, attempt.level, attempt.ms)
    .run();
  return json({});
}

/**
 * Lists the best times of every level.
 * @param {{request: Request, env: Object}} context - Request and bindings.
 * @returns {Promise<Response>} Answer with the player logged in and the lists by level id.
 */
async function listTimes({ request, env }) {
  const user = await findUser(request, env);
  const query = env.DB.prepare('SELECT name, ms, user_id FROM times JOIN users ON users.id = user_id WHERE level = ? ORDER BY ms, times.rowid LIMIT ?');
  const lists = await env.DB.batch(LEVELS.map((level) => query.bind(level, HALL_SIZE)));
  const times = Object.fromEntries(
    lists.map(({ results }, i) => [LEVELS[i], results.map(({ name, ms, user_id: id }) => ({ name, ms, own: id === user?.id }))]),
  );
  return json({ user: user?.name ?? null, times });
}

const ROUTES = {
  'GET /api/times': listTimes,
  'POST /api/times': claimTime,
  'POST /api/attempts': startAttempt,
  'POST /api/attempts/finish': finishAttempt,
  'POST /api/users': createUser,
  'DELETE /api/users': deleteUser,
  'POST /api/session': logIn,
  'DELETE /api/session': logOut,
};

/**
 * Answers a request of the API.
 * @param {Request} request - Request.
 * @param {Object} env - Bindings.
 * @returns {Promise<Response>} The answer.
 */
async function answer(request, env) {
  const url = new URL(request.url);
  const action = ROUTES[`${request.method} ${url.pathname}`];
  if (action === undefined) {
    throw new ApiError(404, 'not-found');
  }
  // Another site must not be able to act in the name of the player.
  if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) {
    throw new ApiError(403, 'bad-origin');
  }
  // The address is only a key of the counter of requests: it is not stored.
  const limiter = action === logIn || action === createUser ? env.LOGIN_LIMIT : env.API_LIMIT;
  if (!(await limiter.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'local' })).success) {
    throw new ApiError(429, 'too-many');
  }
  let body = {};
  if (request.method === 'POST') {
    body = await request.json().catch(() => null);
    if (body === null || typeof body !== 'object') {
      throw new ApiError(400, 'bad-request');
    }
  }
  return action({ request, body, env });
}

export default {
  /**
   * Entry point of the server.
   * @param {Request} request - Request.
   * @param {Object} env - Bindings.
   * @returns {Promise<Response>} The answer.
   */
  async fetch(request, env) {
    try {
      return await answer(request, env);
    } catch (error) {
      if (error instanceof ApiError) {
        return json({ error: error.message }, { status: error.status });
      }
      console.error(error);
      return json({ error: 'failed' }, { status: 500 });
    }
  },
};
