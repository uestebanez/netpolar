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
 * @returns {{found: Set<string>, exposed: Set<string>}} Names of the machines found, and of the disguised routers known to be routers.
 */
export function collectKnown(solvedLevels, view) {
  const all = solvedLevels.flatMap((level) => level.hosts);
  const current = view.level.hosts;
  return {
    found: new Set([...all, ...current.filter((host) => !view.hiddenHosts.includes(host.name))].map((host) => host.name)),
    exposed: new Set([...all, ...current.filter((host) => !view.disguisedHosts.includes(host.name))]
      .filter((host) => host.disguised)
      .map((host) => host.name)),
  };
}

/**
 * Shows the map.
 * @param {{map: import('../engine/network.js').Level, solvedLevels: import('../engine/network.js').Level[], view: import('../game.js').GameView, onClose: function(): void}} options -
 *   map: level whose drawing holds the whole network; solvedLevels: challenges already solved; view: challenge on screen; onClose: called when it closes.
 * @returns {void}
 */
export function showMap({ map, solvedLevels, view, onClose }) {
  const { found, exposed } = collectKnown(solvedLevels, view);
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
  topology.setAddresses(hosts);
  topology.setRouters(hosts.filter(isForwarding).map((host) => host.name));
  showDialog({ kind: 'map', title: t('map.title'), content, buttonLabel: t('story.close'), onClose });
}
