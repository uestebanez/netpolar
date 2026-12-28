/**
 * The `nmap` command, limited to the search for machines that are switched on (`nmap -sn`), with the output of the real one.
 * @module shell/nmap
 */

import { parseIp, parseCidr, formatIp, networkAddress } from '../engine/ip.js';
import { getHost, isLocalAddress, ping, trace } from '../engine/network.js';
import { t } from '../i18n.js';
import { LOCAL_ERRORS, result, createRandom, macAddress } from './common.js';

/** Most addresses a single command may scan in this lab (a /20). */
const MAX_TARGETS = 4096;
const VERSION = '7.95';

const USAGE = [
  `Nmap ${VERSION} ( https://nmap.org )`,
  'Usage: nmap [Scan Type(s)] [Options] {target specification}',
  'TARGET SPECIFICATION:',
  '  Ex: 192.168.0.1; 192.168.0.0/24; 192.168.0.1-50',
  'HOST DISCOVERY:',
  '  -sn: Ping Scan - disable port scan',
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
 * Handles `nmap -sn <target>...`.
 * @param {string[]} args - Arguments after "nmap".
 * @param {import('./common.js').ShellContext} ctx - Shell context.
 * @returns {import('./common.js').ShellResult} Output and effects.
 */
export function runNmap(args, ctx) {
  const options = args.filter((arg) => arg.startsWith('-'));
  const names = args.filter((arg) => !arg.startsWith('-'));
  if (args.length === 0) {
    return result(USAGE);
  }
  const unknown = options.find((option) => option !== '-sn' && option !== '-n');
  if (unknown !== undefined) {
    return result(t('nmap.badOption', { option: unknown }));
  }
  if (!options.includes('-sn')) {
    return result(t('nmap.onlyDiscovery'));
  }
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
    // The hardware address is only seen on the own cable.
    if (ownSegments.includes(iface.segment) && links === 1) {
      lines.push(`MAC Address: ${macAddress(ctx.network, host, index).toUpperCase()} (Unknown)`);
    }
  }
  for (const { ip } of own) {
    lines.push(`Nmap scan report for ${formatIp(ip)}`, 'Host is up.');
  }
  if (count === 1 && found.length === 0) {
    lines.push('Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn');
  }
  const seconds = (count === 1 ? 0.1 : 1.8 + Math.log2(count) * 0.08) + (found.length === 0 ? 2.9 : 0) + random() * 0.4;
  const plural = (number, one, many) => `${number} ${number === 1 ? one : many}`;
  lines.push(`Nmap done: ${plural(count, 'IP address', 'IP addresses')} (${plural(found.length, 'host', 'hosts')} up) scanned in ${seconds.toFixed(2)} seconds`);
  return result(lines.join('\n'), [
    { type: 'scan', found: others.map(({ host, ip, outcome }) => ({ host: host.name, ip, request: outcome.request, reply: outcome.reply })) },
    { type: 'ran', command: 'nmap-sn', dst: names[0], ok: others.length > 0 },
  ]);
}
