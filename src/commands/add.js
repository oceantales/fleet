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

function serializeManifest({ includes = [], boats = [] }) {
  const lines = [];
  if (includes.length > 0) {
    lines.push('includes:');
    for (const entry of includes) {
      lines.push(`  - ${formatScalar(entry)}`);
    }
    if (boats.length > 0) {
      lines.push('');
    }
  }

  lines.push('boats:');
  if (boats.length === 0) {
    lines.push('  []');
  } else {
    for (const boat of boats) {
      const keys = Object.keys(boat);
      if (!keys.includes('name')) {
        throw new FleetConfigError('Cannot serialize boat without a name.');
      }

      keys.forEach((key, index) => {
        const value = boat[key];
        if (value === undefined) {
          return;
        }
        const prefix = index === 0 ? '  - ' : '    ';
        lines.push(`${prefix}${key}: ${formatScalar(value)}`);
      });
    }
  }

  lines.push('');
  return `${lines.join('\n')}\n`;
}

function parseManifestFile(rawContent, manifestPath) {
  if (!rawContent.trim()) {
    return { includes: [], boats: [] };
  }

  try {
    const parsed = parseSimpleYaml(rawContent);
    return {
      includes: Array.isArray(parsed.includes) ? parsed.includes : [],
      boats: Array.isArray(parsed.boats) ? parsed.boats : [],
    };
  } catch (error) {
    if (error instanceof SimpleYamlError) {
      throw new FleetConfigError(`Failed to parse ${manifestPath}: ${error.message}`);
    }
    throw error;
  }
}

export async function appendBoatToManifest({
  manifestPath,
  existingBoats,
  boat,
  operationLabel = 'add',
}) {
  const { name, remote, target, description } = boat ?? {};

  if (!remote) {
    throw new FleetConfigError(
      `Remote URL is required: fleet ${operationLabel} <remote> [name] [description]`,
    );
  }

  if (!name) {
    throw new FleetConfigError('Boat name is required before writing to the manifest.');
  }

  if (!target) {
    throw new FleetConfigError('Target path is required before writing to the manifest.');
  }

  const duplicateRemote = existingBoats.find((existingBoat) => existingBoat.remote === remote);
  if (duplicateRemote) {
    throw new FleetConfigError(
      `Remote "${remote}" already exists under boat "${duplicateRemote.name}".`,
    );
  }

  const duplicateName = existingBoats.find((existingBoat) => existingBoat.name === name);
  if (duplicateName) {
    throw new FleetConfigError(
      `Boat "${name}" already exists in manifest ${duplicateName.source}. Choose a different name.`,
    );
  }

  let manifestContent;
  try {
    manifestContent = await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(
        `Cannot ${operationLabel} boat because manifest ${manifestPath} does not exist. Run "fleet init" first.`,
      );
    }
    throw error;
  }

  const manifestData = parseManifestFile(manifestContent, manifestPath);
  const updatedBoats = Array.isArray(manifestData.boats)
    ? [...manifestData.boats]
    : [];

  const nameAlreadyPresent = updatedBoats.some((boatEntry) => boatEntry.name === name);
  if (nameAlreadyPresent) {
    throw new FleetConfigError(
      `Boat "${name}" already exists in ${manifestPath}.`,
    );
  }

  updatedBoats.push({
    name,
    remote,
    target,
    description,
  });

  const serialized = serializeManifest({
    includes: manifestData.includes,
    boats: updatedBoats,
  });

  await writeFile(manifestPath, serialized, 'utf8');

  console.log(`[${operationLabel}] Added "${name}" to ${manifestPath}`);
  console.log(`      remote: ${remote}`);
  console.log(`      target: ${target}`);
  if (description) {
    console.log(`      description: ${description}`);
  }
}

export async function addBoatEntry({
  manifestPath,
  existingBoats,
  remote,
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

  const manifestDir = path.dirname(manifestPath);
  const defaultTarget = path.join(manifestDir, candidateName);

  await appendBoatToManifest({
    manifestPath,
    existingBoats,
    boat: {
      name: candidateName,
      remote,
      target: defaultTarget,
      description,
    },
    operationLabel,
  });
}
