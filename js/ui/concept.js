/**
 * Explains a word of a challenge in a window. The texts of the levels link to it with
 * `<button type="button" class="concept-link" data-concept="cidr">CIDR</button>`.
 * @module ui/concept
 */

import { t } from '../i18n.js';
import { formatIp, parseCidr } from '../engine/ip.js';
import { showDialog } from './dialog.js';

/** Block of the example: none of those of the game, not to give any away. */
const EXAMPLE = '192.168.5.16/28';
/** Sizes of the list, to see that each bit more leaves half of the addresses. */
const SIZES = [24, 25, 26, 27, 28];
const ADDRESS_BITS = 32;

/**
 * Creates an element with text.
 * @param {string} tag - Element name.
 * @param {string} className - CSS class.
 * @param {string} [text] - Text content.
 * @returns {HTMLElement} The element.
 */
function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * Draws an address bit by bit, telling apart the ones all the block shares.
 * @param {number} ip - Address.
 * @param {number} prefixLen - Bits that do not change inside the block.
 * @returns {HTMLElement} The address and its bits.
 */
function drawBits(ip, prefixLen) {
  const row = element('div', 'concept-address');
  const bits = element('div', 'concept-bits');
  for (let start = 0; start < ADDRESS_BITS; start += 8) {
    const byte = element('span', 'concept-byte');
    for (let bit = start; bit < start + 8; bit += 1) {
      byte.append(element('span', bit < prefixLen ? 'concept-fixed' : 'concept-free', String((ip >>> (ADDRESS_BITS - 1 - bit)) & 1)));
    }
    bits.append(byte);
  }
  row.append(element('code', '', formatIp(ip)), bits);
  return row;
}

/**
 * Explains how a block of addresses is written.
 * @returns {HTMLElement} Content of the window.
 */
function explainCidr() {
  const { ip, prefixLen } = parseCidr(EXAMPLE);
  const free = ADDRESS_BITS - prefixLen;
  const count = 2 ** free;
  const content = element('div', 'concept');
  const drawing = element('div', 'concept-drawing');
  const legend = element('p', 'concept-legend');
  legend.append(
    element('span', 'concept-fixed', t('concept.cidr.fixed', { bits: prefixLen })),
    element('span', 'concept-free', t('concept.cidr.free', { bits: free })),
  );
  drawing.append(element('p', 'concept-example', EXAMPLE), drawBits(ip, prefixLen), drawBits(ip + count - 1, prefixLen), legend);
  const sizes = element('ul', 'concept-sizes');
  for (const size of SIZES) {
    const item = element('li', size === prefixLen ? 'concept-current' : '');
    item.append(element('code', '', `/${size}`), ` ${2 ** (ADDRESS_BITS - size)}`);
    sizes.append(item);
  }
  content.append(
    element('p', '', t('concept.cidr.idea')),
    drawing,
    element('p', '', t('concept.cidr.count', { bits: free, count, first: formatIp(ip), last: formatIp(ip + count - 1) })),
    element('p', '', t('concept.cidr.sizes')),
    sizes,
  );
  return content;
}

/** What explains each concept, by the name the links use. */
const CONCEPTS = { cidr: explainCidr };

/**
 * Makes the links to concepts inside an element open their window.
 * @param {HTMLElement} root - Element whose links respond, also those added later.
 * @returns {void}
 */
export function wireConceptLinks(root) {
  root.addEventListener('click', (event) => {
    const link = event.target.closest('.concept-link');
    const explain = CONCEPTS[link?.dataset.concept];
    if (explain !== undefined) {
      showDialog({
        kind: 'concept-window',
        title: t(`concept.${link.dataset.concept}.title`),
        content: explain(),
        buttonLabel: t('story.close'),
        onClose: () => link.focus({ preventScroll: true }),
      });
    }
  });
}
