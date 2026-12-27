/**
 * Server of the game: keeps the players, their progress and their best times.
 *
 * Every request of a player carries their name and key, so there are no sessions. The times are the ones the browser measures: this is
 * a game without prizes, and cheating is accepted.
 * @module server/worker
 */

const HALL_SIZE = 10;
const NAME_PATTERN = /^[\p{L}\p{N}_-]{3,12}$/u;
const KEY_PATTERN = /^[0-9a-f]{64}$/;
const LEVEL_PATTERN = /^[\w-]{1,60}$/;
const MAX_MS = 24 * 60 * 60 * 1000;
const MAX_PROGRESS = 20000;
/** The game is on another address, so the browser asks for permission. No cookies are used, so any page may have it. */
const HEADERS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store' };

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
 * Computes the fingerprint of a key. SHA-256 is enough: the slow part of protecting a password is done in the browser.
 * @param {string} salt - Random text of the player.
 * @param {string} key - Key.
 * @returns {Promise<string>} The fingerprint in hexadecimal.
 */
async function fingerprint(salt, key) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + key));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Checks the progress of a request.
 * @param {Object} body - Content of the request.
 * @returns {string} The progress as JSON.
 */
function readProgress(body) {
  const progress = JSON.stringify(body.progress ?? {});
  if (progress.length > MAX_PROGRESS) {
    throw new ApiError(400, 'bad-request');
  }
  return progress;
}

/**
 * Finds the player of a request and checks the key.
 * @param {Object} body - Content of the request.
 * @param {Object} env - Bindings.
 * @returns {Promise<{id: string, name: string, progress: string}>} The player.
 */
async function findPlayer(body, env) {
  const player = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(body.name.toLowerCase()).first();
  if (player === null || (await fingerprint(player.salt, body.key)) !== player.key_hash) {
    throw new ApiError(401, 'wrong-login');
  }
  return player;
}

/** What a player can ask for, by path. Each one receives the content of the request and the bindings, and returns the answer. */
const ACTIONS = {
  async '/register'(body, env) {
    const salt = crypto.randomUUID();
    const { meta } = await env.DB.prepare('INSERT INTO players (id, name, salt, key_hash, progress) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
      .bind(body.name.toLowerCase(), body.name, salt, await fingerprint(salt, body.key), readProgress(body))
      .run();
    if (meta.changes === 0) {
      throw new ApiError(409, 'name-taken');
    }
    return { name: body.name, progress: body.progress ?? {} };
  },

  async '/login'(body, env) {
    const { name, progress } = await findPlayer(body, env);
    return { name, progress: JSON.parse(progress) };
  },

  async '/progress'(body, env) {
    const { id } = await findPlayer(body, env);
    await env.DB.prepare('UPDATE players SET progress = ? WHERE id = ?').bind(readProgress(body), id).run();
    return {};
  },

  async '/record'(body, env) {
    const { id } = await findPlayer(body, env);
    if (!LEVEL_PATTERN.test(body.level) || !Number.isInteger(body.ms) || body.ms <= 0 || body.ms > MAX_MS) {
      throw new ApiError(400, 'bad-request');
    }
    await env.DB.prepare('INSERT INTO records (player, level, ms) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET ms = min(ms, excluded.ms)')
      .bind(id, body.level, body.ms)
      .run();
    return {};
  },

  async '/delete'(body, env) {
    const { id } = await findPlayer(body, env);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM records WHERE player = ?').bind(id),
      env.DB.prepare('DELETE FROM players WHERE id = ?').bind(id),
    ]);
    return {};
  },
};

/**
 * Lists the best times of every level.
 * @param {Object} env - Bindings.
 * @returns {Promise<Object<string, {name: string, ms: number}[]>>} Lists by level id, best first.
 */
async function listRecords(env) {
  const { results } = await env.DB.prepare(
    `SELECT level, name, ms FROM (SELECT *, row_number() OVER (PARTITION BY level ORDER BY ms, rowid) AS place FROM records)
     JOIN players ON players.id = player WHERE place <= ? ORDER BY level, place`,
  )
    .bind(HALL_SIZE)
    .all();
  const lists = {};
  for (const { level, name, ms } of results) {
    (lists[level] ??= []).push({ name, ms });
  }
  return lists;
}

/**
 * Answers a request.
 * @param {Request} request - Request.
 * @param {Object} env - Bindings.
 * @returns {Promise<Object>} Content of the answer.
 */
async function answer(request, env) {
  const path = new URL(request.url).pathname;
  if (request.method === 'GET' && path === '/records') {
    return listRecords(env);
  }
  if (request.method !== 'POST' || !Object.hasOwn(ACTIONS, path)) {
    throw new ApiError(404, 'not-found');
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.name !== 'string' || !NAME_PATTERN.test(body.name)) {
    throw new ApiError(400, 'bad-name');
  }
  if (!KEY_PATTERN.test(body.key)) {
    throw new ApiError(400, 'bad-request');
  }
  if (!(await env.PLAYER_LIMIT.limit({ key: body.name.toLowerCase() })).success) {
    throw new ApiError(429, 'too-many');
  }
  return ACTIONS[path](body, env);
}

export default {
  /**
   * Entry point of the server.
   * @param {Request} request - Request.
   * @param {Object} env - Bindings.
   * @returns {Promise<Response>} The answer.
   */
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: HEADERS });
    }
    try {
      return Response.json(await answer(request, env), { headers: HEADERS });
    } catch (error) {
      if (error instanceof ApiError) {
        return Response.json({ error: error.message }, { status: error.status, headers: HEADERS });
      }
      console.error(error);
      return Response.json({ error: 'failed' }, { status: 500, headers: HEADERS });
    }
  },
};
