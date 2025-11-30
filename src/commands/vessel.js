import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { detectVesselFromCwd } from '../lib/vessel-context.js';
import { streamBacklogCommand } from '../lib/backlog.js';

function formatAvailableVessels(vessels) {
  const names = (vessels ?? []).map((v) => v.name).filter(Boolean);
  return names.length > 0 ? `Available vessels: ${names.join(', ')}` : 'No vessels configured.';
}

async function resolveVessel({ vessels, vesselName, cwd }) {
  if (vesselName) {
    const match = vessels?.find((v) => v.name === vesselName);
    if (match) return match;
    throw new Error(`Vessel '${vesselName}' not found. ${formatAvailableVessels(vessels)}`);
  }

  const detected = await detectVesselFromCwd({ vessels, cwd });
  if (detected) return detected;

  throw new Error(`Not in a vessel directory. Specify a vessel explicitly.\n${formatAvailableVessels(vessels)}`);
}

async function ensureTargetExists(vessel) {
  try {
    await access(vessel.target, constants.F_OK);
  } catch {
    throw new Error(`Vessel target missing on disk: ${vessel.target}`);
  }
}

export async function runVesselBacklog({ vessels, vesselArg, backlogArgs = [], cwd = process.cwd() }) {
  const vessel = await resolveVessel({ vessels, vesselName: vesselArg, cwd });
  await ensureTargetExists(vessel);

  const exitCode = await streamBacklogCommand(backlogArgs, { cwd: vessel.target });
  return { exitCode, vessel };
}
