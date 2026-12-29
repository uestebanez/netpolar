/**
 * What the player can know about the network. A machine not discovered yet leaves no trace at all: neither itself, nor
 * its cables, nor how many of them there are.
 * @module engine/discovery
 */

/**
 * Tells which segments the player knows exist: those with the console or with any known machine that is not a router.
 * A router found on one side does not give away what it has on the other one. A segment that only joins routers comes with the machine it names.
 * @param {import('./network.js').Level} level - Level definition.
 * @param {Iterable<string>} hiddenHosts - Names of the hosts not discovered yet.
 * @returns {Set<string>} Segment ids.
 */
export function knownSegments(level, hiddenHosts) {
  const hidden = new Set(hiddenHosts);
  return new Set([
    ...level.hosts
      .filter((host) => !hidden.has(host.name) && (host.name === level.console || !host.forward))
      .flatMap((host) => host.interfaces.map((iface) => iface.segment)),
    ...level.segments.filter(({ knownWith }) => knownWith !== undefined && !hidden.has(knownWith)).map(({ id }) => id),
  ]);
}
