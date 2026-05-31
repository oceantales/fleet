import path from 'node:path';

/**
 * Walk upward from a vessel through its flagship chain.
 *
 * @param {object} vessel - The starting vessel (must have name, source, flagship).
 * @param {Map} vesselMap - Full vessel map keyed by `${manifestPath}::${name}`.
 * @returns {string[]} Ordered array from immediate flagship to root flagship.
 */
export function getFlagshipChain(vessel, vesselMap) {
  const chain = [];
  const seen = new Set();
  let current = vessel;
  while (current && current.flagship) {
    const key = `${path.resolve(current.source)}::${current.flagship}`;
    if (seen.has(key)) break;
    seen.add(key);
    const flagship = vesselMap.get(key);
    if (!flagship) break;
    chain.push(flagship.name);
    current = flagship;
  }
  return chain;
}

/**
 * Find all vessels that report to the given vessel (directly or indirectly).
 *
 * @param {object} vessel - The flagship vessel to query.
 * @param {Map} vesselMap - Full vessel map keyed by `${manifestPath}::${name}`.
 * @returns {string[]} Names of all subordinate vessels (direct and indirect).
 */
export function getSquadron(vessel, vesselMap) {
  const squadron = [];
  const source = path.resolve(vessel.source);
  for (const entry of vesselMap.values()) {
    if (path.resolve(entry.source) !== source) continue;
    const chain = getFlagshipChain(entry, vesselMap);
    if (chain.includes(vessel.name)) {
      squadron.push(entry.name);
    }
  }
  return squadron;
}
