import path from 'node:path';
import { isInsideFleetRoot } from './manifest.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeKey(key) {
  return !FORBIDDEN_KEYS.has(key);
}

function normalizeGlob(relativePath) {
  const normalized = relativePath.split(path.sep).join('/');
  if (!normalized || normalized === '.') {
    return null;
  }
  return `${normalized}/**`;
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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

export function deepMergePermissions(existing = {}, computed = {}) {
  if (!isPlainObject(existing)) {
    return clonePermissionValue(computed);
  }
  if (!isPlainObject(computed)) {
    return clonePermissionValue(existing);
  }
  return mergePermissionValues(existing, computed);
}

export function computeVesselPermissions(vessels, coupled = [], manifestDir = null) {
  const inTreeVessels = manifestDir
    ? vessels.filter((vessel) => isInsideFleetRoot(vessel.target, manifestDir))
    : [...vessels];
  const inTreeNames = new Set(inTreeVessels.map((vessel) => vessel.name));

  const coupledNames = new Set();
  for (const pair of coupled) {
    if (!Array.isArray(pair) || pair.length !== 2) {
      continue;
    }
    const [left, right] = pair;
    if (!inTreeNames.has(left) || !inTreeNames.has(right)) {
      continue;
    }
    coupledNames.add(left);
    coupledNames.add(right);
  }

  const opencodeExternal = new Set();
  const opencodeEditDeny = new Set();
  const claudeAllow = new Set();
  const claudeDeny = new Set();

  for (const source of inTreeVessels) {
    for (const target of inTreeVessels) {
      if (source.name === target.name) {
        continue;
      }

      const relative = normalizeGlob(path.relative(source.target, target.target));
      if (!relative) {
        continue;
      }

      opencodeExternal.add(relative);
      claudeAllow.add(`Read(${relative})`);

      const writeCapabilities = [
        `Edit(${relative})`,
        `Write(${relative})`,
        `MultiEdit(${relative})`,
      ];

      if (coupledNames.has(target.name)) {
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
