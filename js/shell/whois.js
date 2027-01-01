/**
 * The `whois` command, limited to asking whose an address is. It answers like the registry of North America, which tells the block both as
 * a range and with its mask.
 * @module shell/whois
 */

import { contains, formatIp, parseCidr, parseIp } from '../engine/ip.js';
import { t } from '../i18n.js';
import { result } from './common.js';

const USAGE = 'Usage: whois [OPTION]... OBJECT...';

/** Blocks anybody may use inside, which belong to nobody: as the real registry tells them. */
const PRIVATE = [
  ['10.0.0.0/8', 'PRIVATE-ADDRESS-ABLK-RFC1918-IANA-RESERVED'],
  ['172.16.0.0/12', 'PRIVATE-ADDRESS-BBLK-RFC1918-IANA-RESERVED'],
  ['192.168.0.0/16', 'PRIVATE-ADDRESS-CBLK-RFC1918-IANA-RESERVED'],
].map(([block, name]) => ({ block, name, type: 'IANA Special Use', owner: 'Internet Assigned Numbers Authority (IANA)' }));

/**
 * Handles `whois <ip>`.
 * @param {string[]} args - Arguments after "whois".
 * @param {import('./common.js').ShellContext} ctx - Shell context.
 * @returns {import('./common.js').ShellResult} Output and effects.
 */
export function runWhois(args, ctx) {
  if (args.length === 0) {
    return result(USAGE);
  }
  const option = args.find((arg) => arg.startsWith('-'));
  if (option !== undefined) {
    return result(t('whois.badOption', { option }));
  }
  // A whole block may be asked about too, by its first address.
  const ip = parseIp(args[0]) ?? parseCidr(args[0])?.ip ?? null;
  if (ip === null || args.length > 1) {
    return result(t('whois.onlyAddresses'));
  }
  const { registry } = ctx.network;
  if (registry === undefined) {
    // The network has no way out, so the registry cannot be found.
    return result('getaddrinfo(whois.iana.org): Temporary failure in name resolution');
  }
  const entry = [...registry, ...PRIVATE].find(({ block }) => {
    const { ip: dst, prefixLen } = parseCidr(block);
    return contains(dst, prefixLen, ip);
  });
  if (entry === undefined) {
    return result(`No match found for ${formatIp(ip)}.`, [{ type: 'ran', command: 'whois', dst: null, ok: false }]);
  }
  const { ip: first, prefixLen } = parseCidr(entry.block);
  const rows = [
    ['NetRange', `${formatIp(first)} - ${formatIp(first + 2 ** (32 - prefixLen) - 1)}`],
    ['CIDR', entry.block],
    ['NetName', entry.name],
    ['NetType', entry.type ?? 'Direct Assignment'],
    ['Organization', entry.owner],
  ];
  return result(rows.map(([key, value]) => `${`${key}:`.padEnd(15)} ${value}`).join('\n'), [
    { type: 'ran', command: 'whois', dst: entry.block, ok: true },
    { type: 'block', block: entry.block },
  ]);
}
