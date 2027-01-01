/**
 * The `nmap` command, limited to the search for machines that are switched on (`nmap -sn`), for their open TCP ports and for the
 * programs behind them (`nmap -sV`), with the output of the real one.
 * @module shell/nmap
 */

import { parseIp, parseCidr, formatIp, networkAddress } from '../engine/ip.js';
import { getHost, isLocalAddress, ping, reach, trace } from '../engine/network.js';
import { t } from '../i18n.js';
import { LOCAL_ERRORS, result, createRandom, macAddress, resolveHost } from './common.js';

const VERSION = '7.95';
/** Ports a scan looks at when it is not told which ones. */
const USUAL_COUNT = 1000;
/** The same with `-F`. */
const FAST_COUNT = 100;
const LAST_PORT = 65535;
/** With -Pn, beyond this many addresses a scan takes hours, so nobody gets to read what it would say of each one. */
const MAX_ASSUMED = 4096;
/** Closed ports are listed one by one up to this many. */
const MAX_LISTED = 25;
/** Name nmap gives to the ports that the lab uses. All of them are among the 100 most usual ones. */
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
  '  -Pn: Treat all hosts as online -- skip host discovery',
  'PORT SPECIFICATION:',
  '  -p <port ranges>: Only scan specified ports',
  '    Ex: -p22; -p1-65535; -p-',
  '  -F: Fast mode - Scan fewer ports than the default scan',
  'SERVICE/VERSION DETECTION:',
  '  -sV: Probe open ports to determine service/version info',
  '  -n: Never do DNS resolution',
  'SCAN TECHNIQUES:',
  '  -sS/sT: TCP SYN/Connect() scans',
  'TIMING AND PERFORMANCE:',
  '  -T<0-5>: Set timing template (higher is faster)',
  'OUTPUT:',
  '  --open: Only show open (or possibly open) ports',
].join('\n');

/**
 * Ranges of the four numbers of an address, as written in a target such as "10.0.1.1-50".
 * @typedef {number[][][]} OctetRanges - Four lists of [first, last] pairs.
 */

/**
 * Parses a target.
 * @param {string} text - "10.0.1.5", "10.0.1.0/24", "10.0.1.1-50" or "10.0.1.5,9" (ranges and lists are allowed in any of the four
 *   numbers).
 * @returns {{count: number, includes: function(number): boolean, first: number, list: function(): number[]}|null} How many addresses it has,
 *   whether one is among them, the first one and all of them; null when the text is not a valid target.
 */
function parseTarget(text) {
  const block = text.includes('/') ? parseCidr(text) : null;
  if (block !== null) {
    const first = networkAddress(block.ip, block.prefixLen);
    const count = 2 ** (32 - block.prefixLen);
    return { count, first, includes: (ip) => ip >= first && ip < first + count, list: () => Array.from({ length: count }, (_, i) => first + i) };
  }
  const parts = text.split('.');
  if (parts.length !== 4) {
    return null;
  }
  /** @type {OctetRanges} */
  const octets = parts.map((part) => part.split(',').map((piece) => {
    const match = /^(?:(\d{1,3})|(\d{0,3})-(\d{0,3}))$/.exec(piece);
    return match === null ? [1, 0] : [Number(match[1] ?? (match[2] || 0)), Number(match[1] ?? (match[3] || 255))];
  }));
  if (octets.flat().some(([first, last]) => first > last || last > 255)) {
    return null;
  }
  const numbers = octets.map((ranges) => new Set(ranges.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, i) => first + i))));
  return {
    count: numbers.reduce((total, { size }) => total * size, 1),
    first: parseIp(numbers.map((options) => Math.min(...options)).join('.')),
    includes: (ip) => formatIp(ip).split('.').every((part, i) => numbers[i].has(Number(part))),
    list: () => numbers.reduce((starts, options) => starts.flatMap((start) => [...options].map((number) => start * 256 + number)), [0]),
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
 * Writes how a scan is going, as the real one does when a key is pressed.
 * @param {string} phase - What it is doing ("SYN Stealth Scan").
 * @param {number} done - Part already done, from 0 to 1.
 * @param {number} left - Seconds left.
 * @returns {string} One line.
 */
export function scanStatus(phase, done, left) {
  const end = new Date(Date.now() + left * 1000).toISOString().slice(11, 16);
  const seconds = Math.ceil(left);
  const two = (number) => String(number).padStart(2, '0');
  const time = `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
  return `${phase} Timing: About ${(done * 100).toFixed(2)}% done; ETC: ${end} (${time} remaining)`;
}

/**
 * Ports a scan looks at.
 * @typedef {{count: number, includes: function(number): boolean, listed: number[]}} PortSet - How many there are, whether one is among them, and
 *   all of them when they are few.
 */

/**
 * Parses the ports of `-p`.
 * @param {string} text - "80", "22,80", "1-1024", "1024-" or "-" for all of them.
 * @returns {PortSet|null} The ports, or null when the text is not valid.
 */
function parsePorts(text) {
  const ranges = text.split(',').map((part) => {
    const match = /^(?:(\d{1,5})|(\d{0,5})-(\d{0,5}))$/.exec(part);
    return match === null ? null : [Number(match[1] ?? (match[2] || 1)), Number(match[1] ?? (match[3] || LAST_PORT))];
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
 * @returns {{error: string}|{names: string[], onlyHosts: boolean, allUp: boolean, versions: boolean, onlyOpen: boolean, ports: PortSet}} Error text, or what to scan.
 */
function parseArgs(args) {
  const names = [];
  let onlyHosts = false;
  let allUp = false;
  let versions = false;
  let onlyOpen = false;
  const usual = (count) => ({ count, includes: (port) => Object.hasOwn(USUAL_PORTS, port), listed: [] });
  let ports = usual(USUAL_COUNT);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '-sn') {
      onlyHosts = true;
    } else if (arg === '-Pn') {
      allUp = true;
    } else if (arg === '-sV') {
      versions = true;
    } else if (arg === '--open') {
      onlyOpen = true;
    } else if (arg === '-F') {
      ports = usual(FAST_COUNT);
    } else if (arg.startsWith('-p')) {
      if (arg === '-p') {
        i += 1;
      }
      const text = arg === '-p' ? args[i] ?? '' : arg.slice(2);
      ports = parsePorts(text);
      if (ports === null) {
        return { error: `Error #487: Your port specifications are illegal.  Example of proper form: "-100,200-1024,T:3000-4000,U:60000-"\nQUITTING!` };
      }
    } else if (arg.startsWith('-') && !/^-(?:n|sS|sT|T[0-5])$/.test(arg)) {
      return { error: t('nmap.badOption', { option: arg }) };
    } else if (!arg.startsWith('-')) {
      names.push(arg);
    }
  }
  return { names, onlyHosts, allUp, versions, onlyOpen, ports };
}

/**
 * Writes what a scan found in the ports of a machine.
 * @param {import('../engine/network.js').Host|null} host - Machine scanned, or null when nobody has that address.
 * @param {string} ip - Address it was scanned at.
 * @param {PortSet} ports - Ports looked at.
 * @param {boolean} versions - Whether to tell the program behind each open port too.
 * @param {boolean} onlyOpen - Whether to leave the closed ports out.
 * @returns {string[]} Lines of the output.
 */
function portLines(host, ip, ports, versions, onlyOpen) {
  const open = (host?.services ?? []).filter(({ port }) => ports.includes(port)).map(({ port }) => port);
  // A firewall says nothing about the ports with nothing behind, and a router tells when there is no machine.
  const [state, reason] = host === null ? ['filtered', 'host-unreach'] : host.silent ? ['filtered', 'no-response'] : ['closed', 'reset'];
  const lists = ports.listed.length > 0 && !onlyOpen;
  const shown = lists ? ports.listed : [...open].sort((a, b) => a - b);
  const closed = ports.count - open.length;
  const lines = [];
  if (shown.length === 0) {
    lines.push(`All ${ports.count} scanned ports on ${ip} are in ignored states.`);
  }
  if (closed > 0 && !lists) {
    lines.push(`Not shown: ${closed} ${state} tcp ports (${reason})`);
  }
  if (shown.length > 0) {
    const rows = shown.map((port) => {
      const usual = USUAL_PORTS[port] ?? 'unknown';
      if (!open.includes(port)) {
        return [`${port}/tcp`, state, usual];
      }
      // The usual name of a port is only a guess: asking the program tells what really is there.
      const { program } = host.services.find((service) => service.port === port);
      return [`${port}/tcp`, 'open', ...(versions && program !== undefined ? [program.service, program.version] : [usual])];
    });
    const table = [['PORT', 'STATE', 'SERVICE', ...(versions ? ['VERSION'] : [])], ...rows];
    const widths = [0, 1, 2].map((column) => Math.max(...table.map((row) => row[column].length)));
    lines.push(...table.map((row) => row.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join(' ').trimEnd()));
  }
  return lines;
}

/**
 * Handles `nmap [-sn] [-Pn] [-sV] [-p ports] [-F] [--open] <target>...`. The timing and the scan technique are accepted, but change nothing.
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
  const { names, onlyHosts, allUp, onlyOpen, ports } = parsed;
  const versions = parsed.versions && !onlyHosts;
  // A name stands for its address.
  const targets = names.map((name) => {
    const ip = /[a-z]/i.test(name) ? resolveHost(ctx.network, name) : null;
    return { name, target: parseTarget(ip === null ? name : formatIp(ip)) };
  });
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
  if (count === 0) {
    lines.push('WARNING: No targets were specified, so 0 hosts scanned.');
    lines.push('Nmap done: 0 IP addresses (0 hosts up) scanned in 0.04 seconds');
    return result(lines.join('\n'));
  }

  const self = getHost(ctx.network, ctx.hostName);
  const ownSegments = self.interfaces.map((iface) => iface.segment);
  const owners = ctx.network.hosts
    .flatMap((host) => host.interfaces.flatMap((iface, index) => iface.addresses.map(({ ip }) => ({ host, iface, index, ip }))))
    .filter(({ ip }) => valid.some((target) => target.includes(ip)));
  const openPorts = (host) => (host?.services ?? []).filter(({ port }) => ports.includes(port));
  const answering = owners
    // On the own cable it asks with ARP, which no firewall drops.
    .map((entry) => ({ ...entry, outcome: (ownSegments.includes(entry.iface.segment) ? reach : ping)(ctx.network, ctx.hostName, entry.ip) }))
    .filter(({ outcome }) => outcome.ok);
  // With -Pn, every address counts as a machine, except on the own cable, where ARP has the last word.
  const isNear = (ip) => self.interfaces.some(({ addresses }) => addresses.some((own) => networkAddress(own.ip, own.prefixLen) === networkAddress(ip, own.prefixLen)));
  const assumed = [];
  if (allUp && count <= MAX_ASSUMED) {
    const known = new Set(answering.map(({ ip }) => ip));
    for (const ip of new Set(valid.flatMap((target) => target.list()))) {
      if (!known.has(ip) && !isNear(ip)) {
        const owner = owners.find((entry) => entry.ip === ip);
        const outcome = owner === undefined ? null : reach(ctx.network, ctx.hostName, ip);
        assumed.push(outcome?.ok ? { ...owner, outcome } : { host: null, iface: null, index: 0, ip, outcome: null });
      }
    }
  }
  const found = [...answering, ...assumed].sort((a, b) => a.ip - b.ip);
  // As the real one does: the machine itself goes last.
  const others = found.filter(({ ip }) => !isLocalAddress(self, ip));
  const own = found.filter(({ ip }) => isLocalAddress(self, ip));
  // What really was heard: with -Pn, a machine that drops everything looks the same as an address nobody has.
  const heard = others.filter(({ host }) => host !== null && (!host.silent || answering.some((entry) => entry.host === host)
    || (!onlyHosts && openPorts(host).length > 0)));

  const random = createRandom(valid[0].first ^ count);
  // With --open, a machine with nothing open is not even mentioned.
  const isListed = ({ host }) => onlyHosts || !onlyOpen || openPorts(host).length > 0;
  for (const entry of others.filter(isListed)) {
    const { host, iface, index, ip, outcome } = entry;
    const links = outcome === null ? 0 : outcome.request.hops.length - 1;
    lines.push(`Nmap scan report for ${formatIp(ip)}`);
    lines.push(heard.includes(entry) ? `Host is up (${(links * (0.0003 + random() * 0.0005)).toFixed(5)}s latency).` : 'Host is up.');
    if (!onlyHosts) {
      lines.push(...portLines(host, formatIp(ip), ports, versions, onlyOpen));
    }
    // The hardware address is only seen on the own cable.
    if (iface !== null && ownSegments.includes(iface.segment) && links === 1) {
      lines.push(`MAC Address: ${macAddress(ctx.network, host, index).toUpperCase()} (Unknown)`);
    }
    if (!onlyHosts) {
      lines.push('');
    }
  }
  for (const { host, ip } of own.filter(isListed)) {
    lines.push(`Nmap scan report for ${formatIp(ip)}`, 'Host is up.', ...(onlyHosts ? [] : [...portLines(host, formatIp(ip), ports, versions, onlyOpen), '']));
  }
  if (count === 1 && found.length === 0) {
    lines.push('Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn');
  }
  const probed = versions ? found.filter(({ host }) => openPorts(host).length > 0) : [];
  if (probed.length > 0) {
    lines.push('Service detection performed. Please report any incorrect results at https://nmap.org/submit/ .');
  }
  // Every address costs time, and every port of the machines that answer. A port that says nothing costs much more: nmap waits and asks again.
  const mute = allUp && count > MAX_ASSUMED ? count - answering.length : assumed.length;
  const seconds = (count === 1 ? 0.1 : 1.8 + count * 0.0027) + (found.length === 0 ? 2.9 : 0) + random() * 0.4
    + (onlyHosts ? 0 : answering.length * ports.count * 0.00008 + (mute > 0 ? 2 + mute * ports.count * 0.0015 : 0)) + (probed.length > 0 ? 6 : 0);
  const plural = (number, one, many) => `${number} ${number === 1 ? one : many}`;
  lines.push(`Nmap done: ${plural(count, 'IP address', 'IP addresses')} (${plural(found.length, 'host', 'hosts')} up) scanned in ${seconds.toFixed(2)} seconds`);
  return result(lines.join('\n'), [
    { type: 'wait', seconds, phase: onlyHosts || found.length === 0 ? 'Ping Scan' : 'SYN Stealth Scan' },
    { type: 'scan', found: heard.map(({ host, ip, outcome }) => ({ host: host.name, ip, request: outcome.request, reply: outcome.reply })) },
    // An unusual port does not say what the machine is for, and some machines only tell it in their page.
    { type: 'identify', hosts: onlyHosts ? [] : heard.filter(({ host }) => host.identifiedBy !== 'curl' && openPorts(host).some(({ port }) => Object.hasOwn(USUAL_PORTS, port))).map(({ host }) => host.name) },
    { type: 'ran', command: onlyHosts ? 'nmap-sn' : 'nmap-ports', dst: names[0], ok: heard.length > 0 },
    ...probed.map(({ ip }) => ({ type: 'ran', command: 'nmap-versions', dst: formatIp(ip), ok: true })),
  ]);
}
