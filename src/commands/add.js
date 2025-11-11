import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FleetConfigError } from '../lib/config.js';
import { parseSimpleYaml, SimpleYamlError } from '../lib/simple-yaml.js';

function deriveNameFromRemote(remote) {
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

export async function addBoatEntry({
  manifestPath,
  existingBoats,
  remote,
  name,
  description,
}) {
  if (!remote) {
    throw new FleetConfigError('Remote URL is required: fleet add <remote> [name] [description]');
  }

  const duplicateRemote = existingBoats.find((boat) => boat.remote === remote);
  if (duplicateRemote) {
    throw new FleetConfigError(
      `Remote "${remote}" already exists under boat "${duplicateRemote.name}".`,
    );
  }

  const candidateName = name || deriveNameFromRemote(remote);
  if (!candidateName) {
    throw new FleetConfigError('Unable to derive repository name from remote. Please specify a name explicitly.');
  }

  const duplicate = existingBoats.find((boat) => boat.name === candidateName);
  if (duplicate) {
    throw new FleetConfigError(
      `Boat "${candidateName}" already exists in manifest ${duplicate.source}. Choose a different name.`,
    );
  }

  let manifestContent;
  try {
    manifestContent = await readFile(manifestPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FleetConfigError(
        `Cannot add boat because manifest ${manifestPath} does not exist. Run "fleet init" first.`,
      );
    }
    throw error;
  }

  const manifestDir = path.dirname(manifestPath);
  const defaultTarget = path.join(manifestDir, candidateName);

  const manifestData = parseManifestFile(manifestContent, manifestPath);
  const updatedBoats = Array.isArray(manifestData.boats)
    ? [...manifestData.boats]
    : [];

  const nameAlreadyPresent = updatedBoats.some((boat) => boat.name === candidateName);
  if (nameAlreadyPresent) {
    throw new FleetConfigError(
      `Boat "${candidateName}" already exists in ${manifestPath}.`,
    );
  }

  const newBoat = {};
  newBoat.name = candidateName;
  newBoat.remote = remote;
  newBoat.target = defaultTarget;
  if (description) {
    newBoat.description = description;
  }

  updatedBoats.push(newBoat);

  const serialized = serializeManifest({
    includes: manifestData.includes,
    boats: updatedBoats,
  });

  await writeFile(manifestPath, serialized, 'utf8');

  console.log(`[add] Added "${candidateName}" to ${manifestPath}`);
  console.log(`      remote: ${remote}`);
  console.log(`      target: ${defaultTarget}`);
  if (description) {
    console.log(`      description: ${description}`);
  }
}
