/**
 * Map of the whole network, with what the player has discovered in all the challenges.
 * @module ui/map
 */

import { t } from '../i18n.js';
import { createNetwork, isForwarding } from '../engine/network.js';
import { createTopology } from './topology.js';
import { showDialog } from './dialog.js';

/**
 * Tells what the player knows of the network: everything in the solved challenges and what has been found in the one on screen.
 * @param {import('../engine/network.js').Level[]} solvedLevels - Challenges already solved.
 * @param {import('../game.js').GameView} view - Challenge on screen.
 * @returns {{found: Set<string>, exposed: Set<string>, labels: Set<string>}} Names of the machines found, of those the player knows what they are,
 *   and labels of the segments whose addresses are known.
 */
export function collectKnown(solvedLevels, view) {
  const all = solvedLevels.flatMap(({ hosts, staysHidden = [] }) => hosts.filter((host) => !staysHidden.includes(host.name)));
  const current = view.level.hosts;
  // In the first challenges nothing tells what a machine is, not even once they are solved.
  const known = [
    ...solvedLevels.flatMap(({ hosts, reveals }) => hosts.filter((host) => !host.disguised || reveals === undefined || reveals.includes(host.name))),
    ...current.filter((host) => !view.disguisedHosts.includes(host.name)),
  ];
  return {
    found: new Set([...all, ...current.filter((host) => !view.hiddenHosts.includes(host.name))].map((host) => host.name)),
    exposed: new Set(known.filter((host) => host.shape !== 'unknown').map((host) => host.name)),
    labels: new Set([
      ...solvedLevels.flatMap(({ segments, staysHidden = [] }) => segments.map(({ label }) => label).filter((label) => !staysHidden.includes(label))),
      ...view.level.segments.filter(({ id }) => !view.unlabelledSegments.includes(id)).map(({ label }) => label),
    ]),
  };
}

/**
 * Shows the map.
 * @param {{map: import('../engine/network.js').Level, solvedLevels: import('../engine/network.js').Level[], view: import('../game.js').GameView, onClose: function(): void}} options -
 *   map: level whose drawing holds the whole network; solvedLevels: challenges already solved; view: challenge on screen; onClose: called when it closes.
 * @returns {void}
 */
export function showMap({ map, solvedLevels, view, onClose }) {
  const { found, exposed, labels } = collectKnown(solvedLevels, view);
  const content = document.createElement('div');
  const drawing = document.createElement('div');
  drawing.className = 'map-drawing';
  const note = document.createElement('p');
  note.className = 'hall-note';
  note.textContent = t('map.note');
  content.append(drawing, note);

  const { hosts } = createNetwork(map);
  const topology = createTopology(drawing);
  topology.render({ ...map, title: t('map.title') });
  topology.setHidden(
    map.hosts.filter((host) => !found.has(host.name)).map((host) => host.name),
    map.hosts.filter((host) => host.disguised && !exposed.has(host.name)).map((host) => host.name),
  );
  topology.setUnlabelled(map.segments.filter(({ label, labelWhenAsked }) => labelWhenAsked && !labels.has(label)).map(({ id }) => id));
  topology.setAddresses(hosts);
  topology.setRouters(hosts.filter(isForwarding).map((host) => host.name));
  showDialog({ kind: 'map', title: t('map.title'), content, buttonLabel: t('story.close'), onClose });
}
