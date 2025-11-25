import { realpath } from 'node:fs/promises';
import path from 'node:path';

async function resolveRealPath(maybePath) {
  try {
    return await realpath(maybePath);
  } catch {
    return path.resolve(maybePath);
  }
}

export async function detectVesselFromCwd({ vessels = [], cwd = process.cwd() } = {}) {
  if (!Array.isArray(vessels) || vessels.length === 0) {
    return null;
  }

  const resolvedCwd = await resolveRealPath(cwd);
  const matches = [];

  for (const vessel of vessels) {
    if (!vessel?.target) continue;
    const resolvedTarget = await resolveRealPath(vessel.target);
    if (resolvedCwd === resolvedTarget || resolvedCwd.startsWith(resolvedTarget + path.sep)) {
      matches.push({ vessel, resolvedTarget });
    }
  }

  if (matches.length === 0) {
    return null;
  }

  matches.sort((a, b) => b.resolvedTarget.length - a.resolvedTarget.length);
  return matches[0].vessel;
}
