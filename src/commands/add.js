import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { parseSimpleYaml, SimpleYamlError } from '../lib/simple-yaml.js';

export function deriveNameFromRemote(remote) {
  if (!remote || typeof remote !== 'string') {
    return null;
  }
  let candidate = remote.trim();
  if (!candidate) {
    return null;
  }

  try {
    const url = new URL(candidate);
    candidate = url.pathname || candidate;
  } catch {
    const scpMatch = candidate.match(/^[^@]+@[^:]+:(.+)$/);
    if (scpMatch) {
      candidate = scpMatch[1];
    }
  }

  candidate = candidate.replace(/\/+$/, '');
  const segments = candidate.split(/[/\\]/).filter(Boolean);
  if (segments.length === 0) {
    return null;
  }

  const last = segments[segments.length - 1];
  return last.replace(/\.git$/i, '');
}

function formatScalar(value) {
  if (value === null) {
    return 'null';
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value !== 'string') {
    return JSON.stringify(value);
  }

  if (/^[A-Za-z0-9@._~\-/:+]+$/.test(value)) {
    return value;
  }
  return JSON.stringify(value);
}

function serializeValue(value, indentLevel) {
  const indent = '  '.repeat(indentLevel);
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return `${indent}[]`;
    }

    const lines = [];
    for (const item of value) {
      if (item !== null && typeof item === 'object') {
        if (Array.isArray(item)) {
          if (item.length === 0) {
            lines.push(`${indent}- []`);
          } else {
            lines.push(`${indent}-`);
            lines.push(serializeValue(item, indentLevel + 1));
          }
          continue;
        }

        const entries = Object.entries(item);
        if (entries.length === 0) {
          lines.push(`${indent}- {}`);
          continue;
        }

        const [firstKey, firstValue] = entries[0];
        if (firstValue !== null && typeof firstValue === 'object') {
          lines.push(`${indent}- ${firstKey}:`);
          lines.push(serializeValue(firstValue, indentLevel + 2));
        } else {
          lines.push(`${indent}- ${firstKey}: ${formatScalar(firstValue)}`);
        }

        for (const [key, entryValue] of entries.slice(1)) {
          if (entryValue !== null && typeof entryValue === 'object') {
            lines.push(`${indent}  ${key}:`);
            lines.push(serializeValue(entryValue, indentLevel + 2));
          } else {
            lines.push(`${indent}  ${key}: ${formatScalar(entryValue)}`);
          }
        }
        continue;
      }

      lines.push(`${indent}- ${formatScalar(item)}`);
    }
    return lines.join('\n');
  }

  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) {
      return `${indent}{}`;
    }

    const lines = [];
    for (const [key, entryValue] of entries) {
      if (entryValue !== null && typeof entryValue === 'object') {
        lines.push(`${indent}${key}:`);
        lines.push(serializeValue(entryValue, indentLevel + 1));
      } else {
        lines.push(`${indent}${key}: ${formatScalar(entryValue)}`);
      }
    }
    return lines.join('\n');
  }

  return `${indent}${formatScalar(value)}`;
}

export function serializeManifest({ includes = [], crew = undefined, vessels = [] }) {
  const lines = [];
  if (includes.length > 0) {
    lines.push('includes:');
    for (const entry of includes) {
      if (typeof entry === 'object' && entry !== null) {
        const { path: includePath, name } = entry;
        lines.push('  - path: ' + formatScalar(includePath));
        if (name) {
          lines.push('    name: ' + formatScalar(name));
        }
      } else {
        lines.push(`  - ${formatScalar(entry)}`);
      }
    }
  } else {
    lines.push('includes: []');
  }

  if (crew !== undefined) {
    lines.push('');
    lines.push('crew:');
    lines.push(serializeValue(crew, 1));
  }

  if (vessels.length === 0) {
    if (lines.length > 0) {
      lines.push('');
    }
    lines.push('vessels: []');
  } else {
    if (lines.length > 0) {
      lines.push('');
    }
    lines.push('vessels:');
    for (const vessel of vessels) {
      const keys = Object.keys(vessel);
      if (!keys.includes('name')) {
        throw new FleetConfigError('Cannot serialize vessel without a name.');
      }

      keys.forEach((key, index) => {
        const value = vessel[key];
        if (value === undefined) {
          return;
        }
        const prefix = index === 0 ? '  - ' : '    ';
        if (value !== null && typeof value === 'object') {
          lines.push(`${prefix}${key}:`);
          lines.push(serializeValue(value, 3));
          return;
        }
        lines.push(`${prefix}${key}: ${formatScalar(value)}`);
      });
    }
  }

  lines.push('');
  return `${lines.join('\n')}\n`;
}

export function parseManifestFile(rawContent, manifestPath) {
  if (!rawContent.trim()) {
    return { includes: [], crew: undefined, vessels: [] };
  }

  try {
    const parsed = parseSimpleYaml(rawContent);
    return {
      includes: Array.isArray(parsed.includes) ? parsed.includes : [],
      crew: parsed.crew,
      vessels: Array.isArray(parsed.vessels)
        ? parsed.vessels
        : Array.isArray(parsed.boats)
          ? parsed.boats
          : [],
    };
  } catch (error) {
    if (error instanceof SimpleYamlError) {
      throw new FleetConfigError(`Failed to parse ${manifestPath}: ${error.message}`);
    }
    throw error;
  }
}

function normalizeIncludePath(includePath, manifestDir) {
  if (typeof includePath !== 'string' || includePath.trim().length === 0) {
    throw new FleetConfigError('Include path must be a non-empty string.');
  }

  if (path.isAbsolute(includePath)) {
    return includePath;
  }

  return path.resolve(manifestDir, includePath);
}

export async function appendVesselToManifest({
  manifestPath,
  existingVessels,
  vessel,
  operationLabel = 'add',
}) {
  const { name, remote, target, description, branch, crew } = vessel ?? {};

  if (!remote) {
    throw new FleetConfigError(
      `Remote URL is required: fleet ${operationLabel} <remote> [name] [description]`,
    );
  }

  if (!name) {
    throw new FleetConfigError('Vessel name is required before writing to the manifest.');
  }

  if (!target) {
    throw new FleetConfigError('Target path is required before writing to the manifest.');
  }

  const duplicateRemote = existingVessels.find((existing) => existing.remote === remote);
  if (duplicateRemote) {
    throw new FleetConfigError(
      `Remote "${remote}" already exists under vessel "${duplicateRemote.name}".`,
    );
  }

  const duplicateName = existingVessels.find((existing) => existing.name === name);
  if (duplicateName) {
    throw new FleetConfigError(
      `Vessel "${name}" already exists in manifest ${duplicateName.source}. Choose a different name.`,
    );
  }

  let manifestContent;
  try {
    manifestContent = await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(
        `Cannot ${operationLabel} vessel because manifest ${manifestPath} does not exist. Run "fleet init" first.`,
      );
    }
    throw error;
  }

  const manifestData = parseManifestFile(manifestContent, manifestPath);
  const updatedVessels = Array.isArray(manifestData.vessels)
    ? [...manifestData.vessels]
    : [];

  const nameAlreadyPresent = updatedVessels.some((entry) => entry.name === name);
  if (nameAlreadyPresent) {
    throw new FleetConfigError(`Vessel "${name}" already exists in ${manifestPath}.`);
  }

  updatedVessels.push({
    name,
    remote,
    target,
    description,
    branch,
    crew,
  });

  const serialized = serializeManifest({
    includes: manifestData.includes,
    crew: manifestData.crew,
    vessels: updatedVessels,
  });

  await writeFile(manifestPath, serialized, 'utf8');

  console.log(`[${operationLabel}] Added "${name}" to ${manifestPath}`);
  console.log(`      remote: ${remote}`);
  console.log(`      target: ${target}`);
  if (description) {
    console.log(`      description: ${description}`);
  }
}

export async function appendIncludeToManifest({ manifestPath, includePath, includeName, operationLabel = 'add' }) {
  if (!includePath) {
    throw new FleetConfigError('Include path is required when adding a sub-fleet.');
  }

  let manifestContent;
  try {
    manifestContent = await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(
        `Cannot ${operationLabel} include because manifest ${manifestPath} does not exist. Run "fleet init" first.`,
      );
    }
    throw error;
  }

  const manifestData = parseManifestFile(manifestContent, manifestPath);
  const manifestDir = path.dirname(manifestPath);
  const normalizedPath = normalizeIncludePath(includePath, manifestDir);

  const updatedIncludes = Array.isArray(manifestData.includes)
    ? [...manifestData.includes]
    : [];

  const existingIndex = updatedIncludes.findIndex((entry) => {
    if (typeof entry === 'string') return normalizeIncludePath(entry, manifestDir) === normalizedPath;
    if (typeof entry === 'object' && entry !== null) {
      return normalizeIncludePath(entry.path, manifestDir) === normalizedPath;
    }
    return false;
  });

  if (existingIndex !== -1) {
    if (includeName) {
      updatedIncludes[existingIndex] = { path: normalizedPath, name: includeName };
    } else {
      throw new FleetConfigError(`Sub-fleet ${normalizedPath} is already included in ${manifestPath}.`);
    }
  } else {
    updatedIncludes.push(includeName ? { path: normalizedPath, name: includeName } : normalizedPath);
  }

  const existingVessels = Array.isArray(manifestData.vessels)
    ? manifestData.vessels
    : Array.isArray(manifestData.boats)
      ? manifestData.boats
      : [];

  const serialized = serializeManifest({
    includes: updatedIncludes,
    vessels: existingVessels,
  });

  await writeFile(manifestPath, serialized, 'utf8');

  const label = includeName ? `${includeName} (${normalizedPath})` : normalizedPath;
  const action = existingIndex !== -1 && includeName ? 'Updated' : 'Included';
  console.log(`[${operationLabel}] ${action} sub-fleet ${label} in ${manifestPath}`);
}

export async function addVesselEntry({
  manifestPath,
  existingVessels,
  remote,
  target,
  name,
  description,
  operationLabel = 'add',
}) {
  if (!remote) {
    throw new FleetConfigError('Remote URL is required: fleet add <remote> [name] [description]');
  }

  const candidateName = name || deriveNameFromRemote(remote);
  if (!candidateName) {
    throw new FleetConfigError('Unable to derive repository name from remote. Please specify a name explicitly.');
  }

  let effectiveTarget = candidateName;
  if (target) {
    effectiveTarget = path.join(target, candidateName);
  }

  await appendVesselToManifest({
    manifestPath,
    existingVessels,
    vessel: {
      name: candidateName,
      remote,
      target: effectiveTarget,
      description,
    },
    operationLabel,
  });
}
