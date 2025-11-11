import { access } from 'fs/promises';
import { constants } from 'fs';
import { runGit, getGitStatusSummary } from '../lib/git.js';

async function exists(dirPath) {
  try {
    await access(dirPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function pushBoats(boats) {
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

    let summary;
    try {
      summary = await getGitStatusSummary(repoPath, {
        defaultBranch: boat.branch,
        includeRemote: true,
      });
    } catch (error) {
      console.error(`[error] ${boat.name}: unable to read status - ${error.message}`);
      continue;
    }

    if (!summary.isClean) {
      console.warn(
        `[skip] ${boat.name}: local changes detected (${summary.staged} staged, ${summary.unstaged} unstaged); resolve before pushing`,
      );
      continue;
    }

    const sync = summary.sync;
    if (!sync || !sync.ref) {
      console.warn(`[skip] ${boat.name}: no tracking branch configured`);
      continue;
    }

    if (!sync.exists) {
      console.warn(`[skip] ${boat.name}: tracking ref ${sync.ref} is unavailable`);
      continue;
    }

    if (sync.ahead <= 0) {
      console.log(`[skip] ${boat.name}: already in sync with ${sync.ref}`);
      continue;
    }

    try {
      await runGit(['push', 'origin', boat.branch], { cwd: repoPath, capture: false });
      console.log(`[pushed] ${boat.name}: pushed ${sync.ahead} commit(s) to ${sync.ref}`);
    } catch (error) {
      console.error(`[error] ${boat.name}: failed to push - ${error.message}`);
    }
  }
}
