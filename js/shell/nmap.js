/**
 * The `nmap` command, limited to the search for machines that are switched on (`nmap -sn`) and for their open TCP ports, with the output of
 * the real one.
 * @module shell/nmap
 */

import { parseIp, parseCidr, formatIp, networkAddress } from '../engine/ip.js';
import { getHost, isLocalAddress, ping, trace } from '../engine/network.js';
import { t } from '../i18n.js';
import { LOCAL_ERRORS, result, createRandom, macAddress } from './common.js';

/** Most addresses a single command may scan in this lab (a /20). */
const MAX_TARGETS = 4096;
const VERSION = '7.95';
/** Ports a scan looks at when it is not told which ones. */
const USUAL_COUNT = 1000;
const LAST_PORT = 65535;
/** Closed ports are listed one by one up to this many. */
const MAX_LISTED = 25;
/** Name nmap gives to the ports that the lab uses. All of them are among the 1000 it looks at by default. */
const USUAL_PORTS = {
  21: 'ftp', 22: 'ssh', 23: 'telnet', 25: 'smtp', 53: 'domain', 80: 'http', 110: 'pop3', 139: 'netbios-ssn', 143: 'imap', 443: 'https',
  445: 'microsoft-ds', 631: 'ipp', 3306: 'mysql', 3389: 'ms-wbt-server', 5060: 'sip', 5432: 'postgresql', 5900: 'vnc', 8000: 'http-alt',
  8080: 'http-proxy', 9100: 'jetdirect',
};

const USAGE = [
  `Nmap ${VERSION} ( https://nmap.org )`,
  'Usage: nmap [Scan Type(s)] [Options] {target specification}',
  'TARGET SPECIFICATION:',
  '  Ex: 192.168.0.1; 192.168.0.0/24; 192.168.0.1-50',
  'HOST DISCOVERY:',
  '  -sn: Ping Scan - disable port scan',
  'PORT SPECIFICATION:',
  '  -p <port ranges>: Only scan specified ports',
  '    Ex: -p22; -p1-65535; -p-',
  '  -n: Never do DNS resolution',
].join('\n');

/**
 * Ranges of the four numbers of an address, as written in a target such as "10.0.1.1-50".
 * @typedef {number[][]} OctetRanges - Four [first, last] pairs.
 */

/**
 * Parses a target.
 * @param {string} text - "10.0.1.5", "10.0.1.0/24" or "10.0.1.1-50" (a range is allowed in any of the four numbers).
 * @returns {{count: number, includes: function(number): boolean, first: number}|null} How many addresses it has, whether one is among
 *   them and the first one; null when the text is not a valid target.
 */
function parseTarget(text) {
  const block = text.includes('/') ? parseCidr(text) : null;
  if (block !== null) {
    const first = networkAddress(block.ip, block.prefixLen);
    const count = 2 ** (32 - block.prefixLen);
    return { count, first, includes: (ip) => ip >= first && ip < first + count };
  }
  const parts = text.split('.');
  if (parts.length !== 4) {
    return null;
  }
  const ranges = parts.map((part) => {
    const match = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(part);
    return match === null ? null : [Number(match[1]), Number(match[2] ?? match[1])];
  });
  if (ranges.some((range) => range === null || range[0] > range[1] || range[1] > 255)) {
    return null;
  }
  return {
    count: ranges.reduce((total, [first, last]) => total * (last - first + 1), 1),
    first: parseIp(ranges.map(([first]) => first).join('.')),
    includes: (ip) => formatIp(ip).split('.').every((part, i) => Number(part) >= ranges[i][0] && Number(part) <= ranges[i][1]),
  };
}

/**
 * Writes the header of a scan.
 * @returns {string} First line of the output.
 */
function header() {
  const now = new Date().toISOString();
  return `Starting Nmap ${VERSION} ( https://nmap.org ) at ${now.slice(0, 10)} ${now.slice(11, 16)} UTC`;
}

/**
 * Ports a scan looks at.
 * @typedef {{count: number, includes: function(number): boolean, listed: number[]}} PortSet - How many there are, whether one is among them, and
 *   all of them when they are few.
 */

/**
 * Parses the ports of `-p`.
 * @param {string} text - "80", "22,80", "1-1024" or "-" for all of them.
 * @returns {PortSet|null} The ports, or null when the text is not valid.
 */
function parsePorts(text) {
  const ranges = (text === '-' ? `1-${LAST_PORT}` : text).split(',').map((part) => {
    const match = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(part);
    return match === null ? null : [Number(match[1]), Number(match[2] ?? match[1])];
  });
  if (ranges.some((range) => range === null || range[0] > range[1] || range[1] > LAST_PORT)) {
    return null;
  }
  const ports = new Set(ranges.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, i) => first + i)));
  return {
    count: ports.size,
    includes: (port) => ports.has(port),
    listed: ports.size <= MAX_LISTED ? [...ports].sort((a, b) => a - b) : [],
  };
}

/**
 * Splits the arguments of `nmap` into options and targets.
 * @param {string[]} args - Arguments after "nmap".
 * @returns {{error: string}|{names: string[], onlyHosts: boolean, ports: PortSet}} Error text, or what to scan.
 */
function parseArgs(args) {
  const names = [];
  let onlyHosts = false;
  let ports = { count: USUAL_COUNT, includes: (port) => Object.hasOwn(USUAL_PORTS, port), listed: [] };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '-sn') {
      onlyHosts = true;
    } else if (arg.startsWith('-p')) {
      if (arg === '-p') {
        i += 1;
      }
      const text = arg === '-p' ? args[i] ?? '' : arg.slice(2);
      ports = parsePorts(text);
      if (ports === null) {
        return { error: `Error #487: Your port specifications are illegal.  Example of proper form: "-100,200-1024,T:3000-4000,U:60000-"\nQUITTING!` };
      }
    } else if (arg.startsWith('-') && arg !== '-n') {
      return { error: t('nmap.badOption', { option: arg }) };
    } else if (!arg.startsWith('-')) {
      names.push(arg);
    }
  }
  return { names, onlyHosts, ports };
}

/**
 * Writes what a scan found in the ports of a machine.
 * @param {import('../engine/network.js').Host} host - Machine scanned.
 * @param {string} ip - Address it was scanned at.
 * @param {PortSet} ports - Ports looked at.
 * @returns {string[]} Lines of the output.
 */
function portLines(host, ip, ports) {
  const open = host.services.filter(({ port }) => ports.includes(port)).map(({ port }) => port);
  const shown = ports.listed.length > 0 ? ports.listed : open;
  const closed = ports.count - open.length;
  const lines = [];
  if (shown.length === 0) {
    lines.push(`All ${ports.count} scanned ports on ${ip} are in ignored states.`);
  }
  if (closed > 0 && ports.listed.length === 0) {
    lines.push(`Not shown: ${closed} closed tcp ports (reset)`);
  }
  if (shown.length > 0) {
    const rows = shown.map((port) => [`${port}/tcp`, open.includes(port) ? 'open' : 'closed', USUAL_PORTS[port] ?? 'unknown']);
    const widths = [0, 1].map((column) => Math.max(...[['PORT', 'STATE'], ...rows].map((row) => row[column].length)));
    lines.push(...[['PORT', 'STATE', 'SERVICE'], ...rows].map(([port, state, name]) => `${port.padEnd(widths[0])} ${state.padEnd(widths[1])} ${name}`));
  }
  return lines;
}

/**
 * Handles `nmap [-sn] [-p ports] <target>...`.
 * @param {string[]} args - Arguments after "nmap".
 * @param {import('./common.js').ShellContext} ctx - Shell context.
 * @returns {import('./common.js').ShellResult} Output and effects.
 */
export function runNmap(args, ctx) {
  if (args.length === 0) {
    return result(USAGE);
  }
  const parsed = parseArgs(args);
  if ('error' in parsed) {
    return result(parsed.error);
  }
  const { names, onlyHosts, ports } = parsed;
  const targets = names.map((name) => ({ name, target: parseTarget(name) }));
  const lines = [header()];
  const valid = [];
  for (const { name, target } of targets) {
    if (target === null) {
      lines.push(`Failed to resolve "${name}".`);
      continue;
    }
    const { outcome } = trace(ctx.network, ctx.hostName, target.first);
    if (Object.hasOwn(LOCAL_ERRORS, outcome)) {
      lines.push(`setup_target: failed to determine route to ${formatIp(target.first)}`);
      continue;
    }
    valid.push(target);
  }
  const count = valid.reduce((total, target) => total + target.count, 0);
  if (count > MAX_TARGETS) {
    return result(t('nmap.tooMany', { count, max: MAX_TARGETS }));
  }
  if (!onlyHosts && ports.count > USUAL_COUNT && count > 1) {
    return result(t('nmap.oneMachine', { ports: ports.count }));
  }
  if (count === 0) {
    lines.push('WARNING: No targets were specified, so 0 hosts scanned.');
    lines.push('Nmap done: 0 IP addresses (0 hosts up) scanned in 0.04 seconds');
    return result(lines.join('\n'));
  }

  const self = getHost(ctx.network, ctx.hostName);
  const ownSegments = self.interfaces.map((iface) => iface.segment);
  const found = ctx.network.hosts
    .flatMap((host) => host.interfaces.flatMap((iface, index) => iface.addresses.map(({ ip }) => ({ host, iface, index, ip }))))
    .filter(({ ip }) => valid.some((target) => target.includes(ip)))
    .map((entry) => ({ ...entry, outcome: ping(ctx.network, ctx.hostName, entry.ip) }))
    .filter(({ outcome }) => outcome.ok)
    .sort((a, b) => a.ip - b.ip);
  // As the real one does: the machine itself goes last.
  const others = found.filter(({ ip }) => !isLocalAddress(self, ip));
  const own = found.filter(({ ip }) => isLocalAddress(self, ip));

  const random = createRandom(valid[0].first ^ count);
  for (const { host, iface, index, ip, outcome } of others) {
    const links = outcome.request.hops.length - 1;
    lines.push(`Nmap scan report for ${formatIp(ip)}`);
    lines.push(`Host is up (${(links * (0.0003 + random() * 0.0005)).toFixed(5)}s latency).`);
    if (!onlyHosts) {
      lines.push(...portLines(host, formatIp(ip), ports));
    }
    // The hardware address is only seen on the own cable.
    if (ownSegments.includes(iface.segment) && links === 1) {
      lines.push(`MAC Address: ${macAddress(ctx.network, host, index).toUpperCase()} (Unknown)`);
    }
    if (!onlyHosts) {
      lines.push('');
    }
  }
  for (const { host, ip } of own) {
    lines.push(`Nmap scan report for ${formatIp(ip)}`, 'Host is up.', ...(onlyHosts ? [] : [...portLines(host, formatIp(ip), ports), '']));
  }
  if (count === 1 && found.length === 0) {
    lines.push('Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn');
  }
  const seconds = (count === 1 ? 0.1 : 1.8 + Math.log2(count) * 0.08) + (found.length === 0 ? 2.9 : 0) + random() * 0.4
    + (onlyHosts ? 0 : found.length * ports.count * 0.00008);
  const plural = (number, one, many) => `${number} ${number === 1 ? one : many}`;
  lines.push(`Nmap done: ${plural(count, 'IP address', 'IP addresses')} (${plural(found.length, 'host', 'hosts')} up) scanned in ${seconds.toFixed(2)} seconds`);
  return result(lines.join('\n'), [
    { type: 'scan', found: others.map(({ host, ip, outcome }) => ({ host: host.name, ip, request: outcome.request, reply: outcome.reply })) },
    { type: 'identify', hosts: onlyHosts ? [] : others.filter(({ host }) => host.services.some(({ port }) => ports.includes(port))).map(({ host }) => host.name) },
    { type: 'ran', command: onlyHosts ? 'nmap-sn' : 'nmap-ports', dst: names[0], ok: others.length > 0 },
  ]);
}
