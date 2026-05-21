import { access } from 'fs/promises';
import { constants } from 'fs';
import { ensureCleanWorkingTree, runGit } from '../lib/git.js';
import { findCrewVessel } from '../lib/crew.js';

async function exists(dirPath) {
  try {
    await access(dirPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function updateVessels(vessels, { fleetCrew = null } = {}) {
  const crewVessel = findCrewVessel(vessels, fleetCrew);
  const orderedVessels = crewVessel
    ? [crewVessel, ...vessels.filter((v) => v.name !== crewVessel.name)]
    : vessels;

  for (const vessel of orderedVessels) {
    const repoPath = vessel.target;
    const isPresent = await exists(repoPath);

    if (!isPresent) {
      console.warn(`[missing] ${vessel.name}: repository not cloned`);
      continue;
    }

    try {
      await runGit(['fetch', 'origin'], { cwd: repoPath, capture: false });
    } catch (error) {
      console.error(`[error] ${vessel.name}: failed to fetch origin - ${error.message}`);
      continue;
    }

    let statusLines;
    try {
      statusLines = await ensureCleanWorkingTree(repoPath);
    } catch (error) {
      console.error(`[error] ${vessel.name}: unable to read status - ${error.message}`);
      continue;
    }

    if (statusLines.length > 0) {
      console.warn(
        `[skip] ${vessel.name}: local changes detected (${statusLines.length} files); resolve before updating`,
      );
      continue;
    }

    try {
      const currentBranch = (
        await runGit(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoPath, capture: true })
      ).trim();
      const headCommit = (
        await runGit(['rev-parse', 'HEAD'], { cwd: repoPath, capture: true })
      ).trim();
      const originCommit = (
        await runGit(['rev-parse', `origin/${vessel.branch}`], { cwd: repoPath, capture: true })
      ).trim();

      if (currentBranch === vessel.branch && headCommit === originCommit) {
        console.info(`[up-to-date] ${vessel.name}`);
        continue;
      }
    } catch {
      // If any ref doesn't exist, proceed with rebase
    }

    try {
      await runGit(['rebase', `origin/${vessel.branch}`], { cwd: repoPath, capture: false });
      console.log(`[updated] ${vessel.name}: rebased ${vessel.branch} onto origin/${vessel.branch}`);

      // Run post-update hooks if defined
      if (Array.isArray(vessel.postUpdate) && vessel.postUpdate.length > 0) {
        for (const hook of vessel.postUpdate) {
          try {
            const { execSync } = require('child_process');
            execSync(hook, { cwd: repoPath, stdio: 'inherit' });
            console.log(`[hook] ${vessel.name}: ran ${hook}`);
          } catch (hookError) {
            console.error(`[hook-error] ${vessel.name}: hook failed: ${hook} — ${hookError.message}`);
          }
        }
      }
    } catch (error) {
      let aborted = false;
      try {
        await runGit(['rebase', '--abort'], { cwd: repoPath, capture: false });
        aborted = true;
      } catch {
        // ignore abort failure; either no rebase in progress or abort failed
      }

      if (aborted) {
        console.error(
          `[conflict] ${vessel.name}: rebase aborted due to conflicts; resolve manually and rerun update.`,
        );
      } else {
        console.error(
          `[error] ${vessel.name}: failed during rebase - ${error.message}`,
        );
      }
    }
  }
}
