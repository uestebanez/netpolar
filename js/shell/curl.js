/**
 * The `curl` command, limited to reading web pages and giving orders to an API over plain http, with the messages of the real one.
 * @module shell/curl
 */

import { formatIp, parseIp } from '../engine/ip.js';
import { findHostByIp, reach } from '../engine/network.js';
import { t } from '../i18n.js';
import { LOCAL_ERRORS, resolveHost, result } from './common.js';

const HINT = "curl: try 'curl --help' or 'curl --manual' for more information";
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

/**
 * Parses the arguments of `curl`.
 * @param {string[]} args - Arguments after "curl".
 * @returns {{error: string}|{method: string, url: string}} Error text, or what to ask for.
 */
function parseArgs(args) {
  let method = 'GET';
  let url = null;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '-X' || arg === '--request') {
      i += 1;
      if (args[i] === undefined) {
        return { error: `curl: option ${arg}: requires parameter\n${HINT}` };
      }
      method = args[i];
    } else if (/^-X./.test(arg)) {
      method = arg.slice(2);
    } else if (arg.startsWith('-') && !['-s', '--silent', '-4', '--ipv4'].includes(arg)) {
      return { error: t('curl.badOption', { option: arg }) };
    } else if (!arg.startsWith('-')) {
      if (url !== null) {
        return { error: t('curl.oneUrl') };
      }
      url = arg.replace(/^(["'])(.*)\1$/, '$2');
    }
  }
  return url === null ? { error: `curl: (2) no URL specified\n${HINT}` } : { method, url };
}

/**
 * Splits a URL into its parts.
 * @param {string} url - "http://10.0.1.5:8000/page", where only the machine is needed.
 * @returns {{scheme: string, host: string, port: number, path: string}|null} The parts, or null when it is not a valid URL.
 */
function parseUrl(url) {
  const match = /^(?:([a-z][a-z0-9+.-]*):\/\/)?([^/:?#]+)(?::(\d{1,5}))?(\/[^?#]*)?(?:[?#].*)?$/i.exec(url);
  if (match === null || Number(match[3] ?? 80) > 65535) {
    return null;
  }
  return { scheme: (match[1] ?? 'http').toLowerCase(), host: match[2], port: Number(match[3] ?? 80), path: match[4] ?? '/' };
}

/**
 * Writes the body of an answer: a page in the current language, the data of an API as JSON.
 * @param {string|Object} body - Body as written in the level: a page is a key of i18n, or a text that is the same in every language.
 * @returns {string} Text for the terminal.
 */
function writeBody(body) {
  return typeof body === 'string' ? t(body) : JSON.stringify(body, null, 2);
}

/**
 * Asks a web service for something. An order may change its state.
 * @param {import('../engine/network.js').Service} service - The service, whose state may change.
 * @param {string} method - "GET", "POST"...
 * @param {string} path - Path asked for.
 * @param {string} from - Address the service sees the request come from.
 * @returns {{ok: boolean, body: string|Object, event: (string|null)}} Whether the service accepted it, its answer, and what the order sets off.
 */
function askService(service, method, path, from) {
  const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
  const { members, echo } = service.http;
  if (echo && method === 'GET' && ['/', '/ip'].includes(clean)) {
    return { ok: true, body: from, event: null };
  }
  if (members !== undefined) {
    const address = method === 'POST' && clean.startsWith(members.path) ? clean.slice(members.path.length) : null;
    if (address !== null) {
      if (parseIp(address) === null) {
        return { ok: false, body: { error: 400, message: 'Bad Request' }, event: null };
      }
      members.list = [...new Set([...members.list, address])];
      const answer = t(members.added, { address });
      // Whoever is on the list also gets the page.
      return { ok: true, body: members.list.includes(from) ? `${answer}\n\n${t(service.http.pages['/'])}` : answer, event: null };
    }
    if (!members.list.includes(from)) {
      return { ok: false, body: t(members.denied), event: null };
    }
  }
  const action = service.http.actions?.[`${method} ${clean}`];
  if (action !== undefined) {
    const changed = service.state !== action.state;
    service.state = action.state;
    return { ok: true, body: service.http.pages['/'][service.state], event: changed ? action.event ?? null : null };
  }
  const page = service.http.pages[clean];
  if (page !== undefined && method === 'GET') {
    return { ok: true, body: typeof page === 'string' ? page : page[service.state], event: null };
  }
  const other = page !== undefined ? 'GET' : METHODS.find((name) => service.http.actions?.[`${name} ${clean}`] !== undefined);
  return {
    ok: false,
    body: other === undefined ? { error: 404, message: 'Not Found' } : { error: 405, message: 'Method Not Allowed', allow: other },
    event: null,
  };
}

/**
 * Handles `curl [-X method] <url>`.
 * @param {string[]} args - Arguments after "curl".
 * @param {import('./common.js').ShellContext} ctx - Shell context.
 * @returns {import('./common.js').ShellResult} Output and effects.
 */
export function runCurl(args, ctx) {
  if (args.length === 0) {
    return result(HINT);
  }
  const parsed = parseArgs(args);
  if ('error' in parsed) {
    return result(parsed.error);
  }
  const url = parseUrl(parsed.url);
  if (url === null) {
    return result('curl: (3) URL rejected: Malformed input to a URL function');
  }
  if (url.scheme !== 'http') {
    return result(url.scheme === 'https' ? t('curl.onlyHttp') : `curl: (1) Protocol "${url.scheme}" not supported`);
  }
  const dstIp = resolveHost(ctx.network, url.host);
  if (dstIp === null) {
    return result(`curl: (6) Could not resolve host: ${url.host}`);
  }
  const dst = formatIp(dstIp);
  const outcome = reach(ctx.network, ctx.hostName, dstIp);
  const isLocal = Object.hasOwn(LOCAL_ERRORS, outcome.request.outcome);
  const effect = { type: 'animate', request: outcome.request, reply: outcome.reply, ok: outcome.ok, silent: !outcome.ok && !isLocal };
  const refuse = (ms) => `curl: (${ms > 1000 ? 28 : 7}) Failed to connect to ${url.host} port ${url.port} after ${ms} ms: Could not connect to server`;
  if (!outcome.ok) {
    return result(refuse(isLocal ? 0 : 134208), [effect]);
  }
  const owner = findHostByIp(ctx.network, dstIp)?.host ?? ctx.network.hosts.find((host) => host.name === ctx.hostName);
  const service = owner.services.find(({ port }) => port === url.port);
  if (service === undefined && owner.silent && owner.name !== ctx.hostName) {
    return result(refuse(134208), [{ ...effect, ok: false, silent: true }]);
  }
  if (service === undefined) {
    return result(refuse(1), [{ ...effect, refused: true }]);
  }
  if (service.http === undefined) {
    return result('curl: (52) Empty reply from server', [effect]);
  }
  const method = parsed.method;
  const { ok, body, event } = askService(service, method, url.path, formatIp(outcome.request.src));
  const effects = [effect, { type: 'identify', hosts: [owner.name] }, { type: 'ran', command: 'curl', dst, request: `${method} ${url.path}`, ok }];
  if (event !== null) {
    effects.push({ type: 'event', name: event });
  }
  return result(writeBody(body), effects);
}
