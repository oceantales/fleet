import path from 'node:path';
import { isSafeKey, isPlainObject } from './object-utils.js';

function normalizeGlob(relativePath) {
  const normalized = relativePath.split(path.sep).join('/');
  if (!normalized || normalized === '.') {
    return null;
  }
  return `${normalized}/**`;
}

function clonePermissionValue(value) {
  if (Array.isArray(value)) {
    return [...value];
  }
  if (isPlainObject(value)) {
    const cloned = {};
    for (const [key, nested] of Object.entries(value)) {
      cloned[key] = clonePermissionValue(nested);
    }
    return cloned;
  }
  return value;
}

function mergePermissionValues(existing, computed) {
  if (Array.isArray(existing) && Array.isArray(computed)) {
    return Array.from(new Set([...existing, ...computed]));
  }

  if (isPlainObject(existing) && isPlainObject(computed)) {
    const merged = {};
    const keys = new Set(
      [...Object.keys(existing), ...Object.keys(computed)].filter(isSafeKey),
    );
    for (const key of keys) {
      if (!(key in computed)) {
        merged[key] = clonePermissionValue(existing[key]);
        continue;
      }
      if (!(key in existing)) {
        merged[key] = clonePermissionValue(computed[key]);
        continue;
      }
      merged[key] = mergePermissionValues(existing[key], computed[key]);
    }
    return merged;
  }

  return clonePermissionValue(computed);
}

/**
 * Deep-merge two permission config objects, union-deduplicating arrays and
 * recursively merging plain objects. Scalar values are overwritten by the
 * computed value when types differ.
 *
 * Purpose: preserve the existing security baseline (e.g. org-wide rules
 * already in the cargo file) while adding fleet-computed cross-vessel entries.
 * Arrays are treated as ordered sets — duplicates are removed, but order is
 * not guaranteed beyond what Set iteration provides.
 *
 * @param {object} [existing={}] - The current config object from the cargo file.
 * @param {object} [computed={}] - The fleet-computed permissions to merge in.
 * @returns {object} A new object with both sources merged.
 */
export function deepMergePermissions(existing = {}, computed = {}) {
  if (!isPlainObject(existing)) {
    return clonePermissionValue(computed);
  }
  if (!isPlainObject(computed)) {
    return clonePermissionValue(existing);
  }
  return mergePermissionValues(existing, computed);
}

/**
 * Filter topology deny entries that conflict with explicit per-app allows.
 *
 * When a per-app agents.json (merged with the org baseline) explicitly sets a
 * pattern to `"allow"` under `edit`, that intentional override should suppress
 * the corresponding topology deny — giving vessels the ability to opt into
 * write access to specific siblings without requiring a coupled declaration.
 *
 * For OpenCode, both relative (`../sibling/**`) and resolved absolute forms are
 * removed from `topology.opencode.edit`.  For Claude, the matching
 * `Edit(…)`, `Write(…)`, and `MultiEdit(…)` entries are removed from
 * `topology.claude.deny`.
 *
 * @param {object} topology  - Output of `computeVesselPermissionsForVessel`.
 * @param {object} mergedAgents - The merged agents.json (baseline + per-app addon).
 * @param {string} [vesselTarget] - The source vessel's target directory (used to
 *   resolve relative → absolute paths for OpenCode matching).
 * @returns {object} A shallow-cloned topology with conflicting denies removed.
 */
export function filterTopologyWithExplicitAllows(topology, mergedAgents, vesselTarget) {
  if (!isPlainObject(mergedAgents) || !isPlainObject(topology)) {
    return topology;
  }

  // Collect explicitly allowed edit patterns from the merged agents config.
  const allowedEditPatterns = new Set();
  if (isPlainObject(mergedAgents.edit)) {
    for (const [pattern, level] of Object.entries(mergedAgents.edit)) {
      if (!isSafeKey(pattern) || level !== 'allow') {
        continue;
      }
      allowedEditPatterns.add(pattern);

      // If the pattern is a relative sibling glob (../path/**), also resolve
      // the absolute form so the OpenCode absolute deny entry is suppressed too.
      if (vesselTarget && pattern.startsWith('../') && pattern.endsWith('/**')) {
        const basePath = pattern.slice(0, -3); // strip /**
        const absolute = path.resolve(vesselTarget, basePath);
        allowedEditPatterns.add(`${absolute}/**`);
      }
    }
  }

  if (allowedEditPatterns.size === 0) {
    return topology;
  }

  // Clone topology to avoid mutation of the original.
  const filtered = {
    opencode: {
      external_directory: { ...topology.opencode.external_directory },
      edit: { ...topology.opencode.edit },
    },
    claude: {
      allow: [...topology.claude.allow],
      deny: [...topology.claude.deny],
    },
  };

  // Remove OpenCode edit deny entries for explicitly allowed patterns.
  for (const pattern of allowedEditPatterns) {
    delete filtered.opencode.edit[pattern];
  }

  // Remove Claude deny entries for explicitly allowed edit patterns.
  // Topology Claude denies use the form: Edit(../path/**), Write(../path/**), MultiEdit(../path/**).
  const claudeCapabilities = ['Edit', 'Write', 'MultiEdit'];
  filtered.claude.deny = filtered.claude.deny.filter((entry) => {
    for (const pattern of allowedEditPatterns) {
      for (const cap of claudeCapabilities) {
        if (entry === `${cap}(${pattern})`) {
          return false;
        }
      }
    }
    return true;
  });

  return filtered;
}

/**
 * Compute cross-vessel read/write permission entries for a set of vessels.
 *
 * Callers are expected to pre-filter the vessel list to in-tree vessels only
 * before calling this function. Out-of-tree vessels produce meaningless relative
 * paths that would break the portable permission scheme.
 *
 * @param {Array<{name: string, target: string}>} vessels - In-tree vessel list.
 * @param {Array<[string, string]>} [coupled=[]] - Pairs of vessel names that
 *   may write to each other. All other vessels are generated as read-only.
 *
 * OpenCode topology entries are emitted as both source-relative and absolute
 * globs so permissions still match when tool calls set `workdir` to either
 * form.
 *
 * @returns {{ opencode: { external_directory: object, edit: object }, claude: { allow: string[], deny: string[] } }}
 */
export function computeVesselPermissions(vessels, coupled = []) {
  const inTreeVessels = [...vessels];
  const coupledMap = buildCoupledMap(inTreeVessels, coupled);

  const opencodeExternal = new Set();
  const opencodeEditDeny = new Set();
  const claudeAllow = new Set();
  const claudeDeny = new Set();

  for (const source of inTreeVessels) {
    const permissions = computeVesselPermissionsForVessel(source, inTreeVessels, coupled, coupledMap);
    for (const entry of Object.keys(permissions.opencode.external_directory || {})) {
      opencodeExternal.add(entry);
    }
    for (const entry of Object.keys(permissions.opencode.edit || {})) {
      opencodeEditDeny.add(entry);
    }
    for (const capability of permissions.claude.allow || []) {
      claudeAllow.add(capability);
    }
    for (const capability of permissions.claude.deny || []) {
      claudeDeny.add(capability);
    }
  }

  const externalDirectory = {};
  for (const entry of Array.from(opencodeExternal).sort()) {
    externalDirectory[entry] = 'allow';
  }

  const edit = {};
  for (const entry of Array.from(opencodeEditDeny).sort()) {
    edit[entry] = 'deny';
  }

  return {
    opencode: {
      external_directory: externalDirectory,
      edit,
    },
    claude: {
      allow: Array.from(claudeAllow).sort(),
      deny: Array.from(claudeDeny).sort(),
    },
  };
}

/**
 * Build a per-vessel adjacency map from the coupled pairs.
 *
 * Returns a Map where each key is a vessel name and its value is a Set of
 * vessel names it is coupled with. Only pairs where both members are in the
 * provided vessel list are included.
 *
 * @param {Array<{name: string}>} vessels - In-tree vessel list.
 * @param {Array<[string, string]>} [coupled=[]] - Expanded coupled pairs.
 * @returns {Map<string, Set<string>>}
 */
export function buildCoupledMap(vessels, coupled = []) {
  const inTreeNames = new Set(vessels.map((vessel) => vessel.name));

  const coupledMap = new Map();
  for (const pair of coupled) {
    if (!Array.isArray(pair) || pair.length !== 2) {
      continue;
    }
    const [left, right] = pair;
    if (!inTreeNames.has(left) || !inTreeNames.has(right)) {
      continue;
    }
    if (!coupledMap.has(left)) {
      coupledMap.set(left, new Set());
    }
    if (!coupledMap.has(right)) {
      coupledMap.set(right, new Set());
    }
    coupledMap.get(left).add(right);
    coupledMap.get(right).add(left);
  }

  return coupledMap;
}

/**
 * Compute cross-vessel permissions as seen from a single vessel.
 *
 * @param {{name: string, target: string}} sourceVessel
 * @param {Array<{name: string, target: string}>} vessels
 * @param {Array<[string, string]>} [coupled=[]]
 * @param {Map<string, Set<string>>|null} [precomputedCoupledMap=null]
 * @returns {{ opencode: { external_directory: object, edit: object }, claude: { allow: string[], deny: string[] } }}
 */
export function computeVesselPermissionsForVessel(
  sourceVessel,
  vessels,
  coupled = [],
  precomputedCoupledMap = null,
) {
  const inTreeVessels = [...vessels];
  const coupledMap = precomputedCoupledMap ?? buildCoupledMap(inTreeVessels, coupled);

  const opencodeExternal = new Set();
  const opencodeEditDeny = new Set();
  const claudeAllow = new Set();
  const claudeDeny = new Set();

  for (const target of inTreeVessels) {
    if (!sourceVessel || sourceVessel.name === target.name) {
      continue;
    }

    const relative = normalizeGlob(path.relative(sourceVessel.target, target.target));
    const absolute = normalizeGlob(path.resolve(target.target));
    if (!relative && !absolute) {
      continue;
    }

    if (relative) {
      opencodeExternal.add(relative);
    }
    if (absolute) {
      opencodeExternal.add(absolute);
    }

    const isCoupled = coupledMap.get(sourceVessel.name)?.has(target.name) ?? false;
    if (relative) {
      claudeAllow.add(`Read(${relative})`);

      const writeCapabilities = [
        `Edit(${relative})`,
        `Write(${relative})`,
        `MultiEdit(${relative})`,
      ];

      if (isCoupled) {
        for (const capability of writeCapabilities) {
          claudeAllow.add(capability);
        }
      } else {
        opencodeEditDeny.add(relative);
        for (const capability of writeCapabilities) {
          claudeDeny.add(capability);
        }
      }
    }

    if (!isCoupled && absolute) {
      opencodeEditDeny.add(absolute);
    }
  }

  const externalDirectory = {};
  for (const entry of Array.from(opencodeExternal).sort()) {
    externalDirectory[entry] = 'allow';
  }

  const edit = {};
  for (const entry of Array.from(opencodeEditDeny).sort()) {
    edit[entry] = 'deny';
  }

  return {
    opencode: {
      external_directory: externalDirectory,
      edit,
    },
    claude: {
      allow: Array.from(claudeAllow).sort(),
      deny: Array.from(claudeDeny).sort(),
    },
  };
}
