import { mkdir, access } from 'fs/promises';
import { constants } from 'fs';
import path from 'path';
import { runGit } from '../lib/git.js';
import { findCrewVessel } from '../lib/crew.js';
import { musterVessel } from './muster.js';

async function exists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function ensureParentDirectory(dirPath) {
  const parent = path.dirname(dirPath);
  await mkdir(parent, { recursive: true });
}

/**
 * Clone missing vessels, optionally mustering each one.
 *
 * @returns {Promise<number>} How many vessels were mustered.
 */
export async function checkoutVessels(
  vessels,
  { muster = false, fleetCrew = null, dryRun = false } = {},
) {
  const crewVessel = findCrewVessel(vessels, fleetCrew);
  const orderedVessels = crewVessel
    ? [crewVessel, ...vessels.filter((v) => v.name !== crewVessel.name)]
    : vessels;

  let mustered = 0;
  for (const vessel of orderedVessels) {
    const destination = vessel.target;
    const alreadyExists = await exists(destination);

    if (alreadyExists) {
      console.log(`[skip] ${vessel.name}: already present at ${destination}`);
      continue;
    }

    await ensureParentDirectory(destination);
    console.log(`[clone] ${vessel.name}: git clone --recursive ${vessel.remote} ${destination}`);
    try {
      await runGit(['clone', '--recursive', vessel.remote, destination], {
        cwd: path.dirname(destination),
        capture: false,
      });
      console.log(`[done] ${vessel.name}: cloned successfully`);
    } catch (error) {
      console.error(`[error] ${vessel.name}: failed to clone - ${error.message}`);
      continue;
    }

    if (muster) {
      try {
        await musterVessel(vessel, fleetCrew, { dryRun });
        mustered += 1;
      } catch (error) {
        console.error(`[error] ${vessel.name}: failed to muster - ${error.message}`);
      }
    }
  }

  return mustered;
}
