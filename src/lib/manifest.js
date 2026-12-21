import { readFile, access, constants } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from './config.js';
import { parseSimpleYaml, parseScalar, SimpleYamlError } from './simple-yaml.js';

export async function loadManifest(manifestPath) {
  try {
    return await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(`Manifest not found at ${manifestPath}.`);
    }
    throw error;
  }
}

export async function manifestExists(manifestPath) {
  try {
    await access(manifestPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function pathExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function isPathInside(childPath, parentPath) {
  const resolvedChild = path.resolve(childPath);
  const resolvedParent = path.resolve(parentPath);
  return resolvedChild.startsWith(resolvedParent + path.sep) || resolvedChild === resolvedParent;
}

/**
 * Assert that a vessel target (or any path) is inside the fleet root directory.
 *
 * The fleet root is the directory containing the manifest file that owns the
 * vessel. All vessel targets must remain within this tree so that muster can
 * produce portable relative paths between sibling vessel directories.
 *
 * Symlink semantics: the check is performed at the location of the symbolic
 * link itself (i.e. the link path), not at the resolved target. This means a
 * symlink whose link path is inside the fleet root passes even if its target
 * resolves outside the tree. This is intentional — the file-system layout
 * visible to the fleet manifest is what matters.
 *
 * @param {string} vesselTarget - Absolute path to the vessel's working directory.
 * @param {string} manifestDir  - Absolute path to the manifest's parent directory (fleet root).
 * @returns {boolean}
 */
export function isInsideFleetRoot(vesselTarget, manifestDir) {
  return isPathInside(vesselTarget, manifestDir);
}

// ---------------------------------------------------------------------------
// Manifest document: read the whole manifest, write it back whole.
//
// Every command that rewrites a manifest goes through parseManifestFile and
// serializeManifest. The parsed document is carried along so that top-level
// keys the command does not touch (ensign, scripts, crew, keys Fleet does not
// know yet) are written back unchanged. Comments and formatting are not kept.
// ---------------------------------------------------------------------------

const PLAIN_SCALAR = /^[A-Za-z0-9@._~\-/:+]+$/;

function isMapping(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isContainer(value) {
  return value !== null && typeof value === 'object';
}

function definedEntries(object) {
  return Object.entries(object).filter(([, value]) => value !== undefined);
}

function isEmptyContainer(value) {
  return Array.isArray(value) ? value.length === 0 : definedEntries(value).length === 0;
}

/**
 * Format a scalar so that parseSimpleYaml reads back the same value.
 * Strings that would read back as another type (true, 42, null) are quoted.
 */
export function formatScalar(value) {
  if (value === null) {
    return 'null';
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value !== 'string') {
    return JSON.stringify(value);
  }

  if (PLAIN_SCALAR.test(value) && typeof parseScalar(value) === 'string') {
    return value;
  }
  if (!/["\\\n\r]/.test(value)) {
    return `"${value}"`;
  }
  if (!/['\n\r]/.test(value)) {
    return `'${value}'`;
  }
  return JSON.stringify(value);
}

// parseSimpleYaml reads any block list item containing a colon as a mapping,
// so a list holding such a string is written in flow style instead.
function needsFlowList(value) {
  return Array.isArray(value)
    && value.some((item) => typeof item === 'string' && item.includes(':'));
}

function formatFlow(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => formatFlow(item)).join(', ')}]`;
  }
  if (isMapping(value)) {
    return `{${definedEntries(value).map(([key, entry]) => `${key}: ${formatFlow(entry)}`).join(', ')}}`;
  }
  return formatScalar(value);
}

function formatInline(value) {
  if (needsFlowList(value) || isContainer(value)) {
    return formatFlow(value);
  }
  return formatScalar(value);
}

function pushEntry(lines, prefix, key, value, childLevel) {
  if (isContainer(value) && !isEmptyContainer(value) && !needsFlowList(value)) {
    lines.push(`${prefix}${key}:`);
    lines.push(serializeValue(value, childLevel));
    return;
  }
  lines.push(`${prefix}${key}: ${formatInline(value)}`);
}

function serializeValue(value, indentLevel) {
  const indent = '  '.repeat(indentLevel);
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return `${indent}[]`;
    }

    const lines = [];
    for (const item of value) {
      if (Array.isArray(item)) {
        if (item.length === 0 || needsFlowList(item)) {
          lines.push(`${indent}- ${formatInline(item)}`);
        } else {
          lines.push(`${indent}-`);
          lines.push(serializeValue(item, indentLevel + 1));
        }
        continue;
      }

      if (isMapping(item)) {
        const entries = definedEntries(item);
        if (entries.length === 0) {
          lines.push(`${indent}- {}`);
          continue;
        }
        // parseSimpleYaml opens `- key:` as a mapping, so an item whose first
        // value is a block list starts on its own line after a bare dash.
        const [, firstValue] = entries[0];
        if (Array.isArray(firstValue) && firstValue.length > 0 && !needsFlowList(firstValue)) {
          lines.push(`${indent}-`);
          lines.push(serializeValue(item, indentLevel + 1));
          continue;
        }
        entries.forEach(([key, entryValue], index) => {
          const prefix = index === 0 ? `${indent}- ` : `${indent}  `;
          pushEntry(lines, prefix, key, entryValue, indentLevel + 2);
        });
        continue;
      }

      lines.push(`${indent}- ${formatScalar(item)}`);
    }
    return lines.join('\n');
  }

  if (isMapping(value)) {
    const entries = definedEntries(value);
    if (entries.length === 0) {
      return `${indent}{}`;
    }

    const lines = [];
    for (const [key, entryValue] of entries) {
      pushEntry(lines, indent, key, entryValue, indentLevel + 1);
    }
    return lines.join('\n');
  }

  return `${indent}${formatScalar(value)}`;
}

/**
 * The key a manifest keeps its vessels under: "vessels", or the legacy
 * "boats" alias, chosen as the config loader does. Null when the manifest
 * has neither.
 */
export function resolveVesselKey(document) {
  const vessels = Array.isArray(document.vessels) ? document.vessels : [];
  const boats = Array.isArray(document.boats) ? document.boats : [];
  if (vessels.length === 0 && boats.length > 0) return 'boats';
  if (Array.isArray(document.vessels) || Object.hasOwn(document, 'vessels')) return 'vessels';
  if (Array.isArray(document.boats)) return 'boats';
  return null;
}

/**
 * Parse manifest text. Returns the fields Fleet edits (includes, crew,
 * vessels) plus the whole parsed document, which serializeManifest needs to
 * write the manifest back without losing keys.
 * @param {string} rawContent
 * @param {string} manifestPath
 * @returns {{includes: Array, crew: unknown, vessels: Array<object>, document: object}}
 */
export function parseManifestFile(rawContent, manifestPath) {
  if (!rawContent.trim()) {
    return { includes: [], crew: undefined, vessels: [], document: {} };
  }

  let parsed;
  try {
    parsed = parseSimpleYaml(rawContent);
  } catch (error) {
    if (error instanceof SimpleYamlError) {
      throw new FleetConfigError(`Failed to parse ${manifestPath}: ${error.message}`);
    }
    throw error;
  }

  const vesselKey = resolveVesselKey(parsed);
  return {
    includes: Array.isArray(parsed.includes) ? parsed.includes : [],
    crew: parsed.crew,
    vessels: vesselKey && Array.isArray(parsed[vesselKey]) ? parsed[vesselKey] : [],
    document: parsed,
  };
}

/**
 * Write a manifest document back to text.
 *
 * Top-level keys keep their order. includes, crew and vessels take the given
 * values when passed and their document values otherwise; every other key is
 * written as it was read. Legacy "boats" is written as "vessels" in its place.
 * A full rewrite does not keep comments or formatting.
 * A manifest without keys gets the starter shape (includes and vessels).
 *
 * @param {{document?: object, includes?: Array, crew?: unknown, vessels?: Array<object>}} manifest
 * @returns {string}
 */
export function serializeManifest({ document = {}, includes, crew, vessels } = {}) {
  const source = isMapping(document) ? document : {};
  const vesselKey = resolveVesselKey(source);

  const nextIncludes = includes ?? (Array.isArray(source.includes) ? source.includes : []);
  const nextCrew = crew !== undefined ? crew : source.crew;
  const nextVessels = vessels ?? (vesselKey && Array.isArray(source[vesselKey]) ? source[vesselKey] : []);

  for (const vessel of nextVessels) {
    if (!isMapping(vessel) || vessel.name === undefined || vessel.name === null) {
      throw new FleetConfigError('Cannot serialize vessel without a name.');
    }
  }

  const sourceKeys = Object.keys(source);
  const sections = [];
  if (!Object.hasOwn(source, 'includes') && (sourceKeys.length === 0 || nextIncludes.length > 0)) {
    sections.push(['includes', nextIncludes]);
  }
  for (const key of sourceKeys) {
    if (key === 'includes') {
      sections.push(['includes', nextIncludes]);
    } else if (key === 'crew') {
      if (nextCrew !== undefined) sections.push(['crew', nextCrew]);
    } else if (key === vesselKey) {
      sections.push(['vessels', nextVessels]);
    } else if (key === 'vessels' && vesselKey === 'boats') {
      // An empty or malformed "vessels" beside legacy "boats" is replaced by
      // the boats list, which is written as "vessels".
      continue;
    } else if (source[key] !== undefined) {
      sections.push([key, source[key]]);
    }
  }
  if (!Object.hasOwn(source, 'crew') && nextCrew !== undefined) {
    const vesselIndex = sections.findIndex(([key]) => key === 'vessels');
    sections.splice(vesselIndex === -1 ? sections.length : vesselIndex, 0, ['crew', nextCrew]);
  }
  if (vesselKey === null) {
    sections.push(['vessels', nextVessels]);
  }

  const blocks = sections.map(([key, value]) => {
    const lines = [];
    pushEntry(lines, '', key, value, 1);
    return lines.join('\n');
  });

  return `${blocks.join('\n\n')}\n\n`;
}
