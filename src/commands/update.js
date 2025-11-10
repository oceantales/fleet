import { access } from 'fs/promises';
import { constants } from 'fs';
import { ensureCleanWorkingTree, runGit } from '../lib/git.js';

async function exists(dirPath) {
  try {
    await access(dirPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function updateBoats(boats) {
  for (const boat of boats) {
    const repoPath = boat.target;
    const isPresent = await exists(repoPath);

    if (!isPresent) {
      console.warn(`[missing] ${boat.name}: repository not cloned`);
      continue;
    }

    try {
      await runGit(['fetch', 'origin'], { cwd: repoPath, capture: false });
    } catch (error) {
      console.error(`[error] ${boat.name}: failed to fetch origin - ${error.message}`);
      continue;
    }

    let statusLines;
    try {
      statusLines = await ensureCleanWorkingTree(repoPath);
    } catch (error) {
      console.error(`[error] ${boat.name}: unable to read status - ${error.message}`);
      continue;
    }

    if (statusLines.length > 0) {
      console.warn(
        `[skip] ${boat.name}: local changes detected (${statusLines.length} files); resolve before updating`,
      );
      continue;
    }

    try {
      await runGit(['rebase', `origin/${boat.branch}`], { cwd: repoPath, capture: false });
      console.log(`[updated] ${boat.name}: rebased ${boat.branch} onto origin/${boat.branch}`);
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
          `[conflict] ${boat.name}: rebase aborted due to conflicts; resolve manually and rerun update.`,
        );
      } else {
        console.error(
          `[error] ${boat.name}: failed during rebase - ${error.message}`,
        );
      }
    }
  }
}
