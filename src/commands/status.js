import { access } from 'fs/promises';
import { constants } from 'fs';
import { getGitStatusSummary } from '../lib/git.js';

const DEFAULT_REBASE_REF = 'origin/main';

async function exists(dirPath) {
  try {
    await access(dirPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function createStyles() {
  const disabled = !process.stdout.isTTY || 'NO_COLOR' in process.env;

  const wrap = (open, close) => (text) => {
    if (disabled) {
      return text;
    }
    return `\u001b[${open}m${text}\u001b[${close}m`;
  };

  return {
    bold: wrap(1, 22),
    green: wrap(32, 39),
    yellow: wrap(33, 39),
    red: wrap(31, 39),
    cyan: wrap(36, 39),
  };
}

function formatMissingLine(vessel, styles) {
  return `${styles.bold(vessel.name)}: ${styles.red('missing (not cloned)')}`;
}

function formatStatusLine({ vessel, summary, styles, showAll, showRebase }) {
  const vesselName = styles.bold(vessel.name);
  const branchText = summary.branch ? ` on ${styles.cyan(summary.branch)}` : '';
  const prefix = `${vesselName}${branchText}`;

  const parts = [];
  if (summary.isClean) {
    parts.push(styles.green('clean'));
  } else {
    const dirtyBits = [];
    if (summary.staged > 0) dirtyBits.push(`${summary.staged} staged`);
    if (summary.unstaged > 0) dirtyBits.push(`${summary.unstaged} unstaged`);
    const detail = dirtyBits.length > 0 ? `dirty (${dirtyBits.join(', ')})` : 'dirty';
    parts.push(styles.yellow(detail));
  }

  if (summary.sync) {
    const { ref, exists, isInSync, ahead, behind } = summary.sync;
    if (!ref) {
      parts.push(styles.yellow('no tracking branch configured'));
    } else if (!exists) {
      parts.push(styles.yellow(`${ref} unavailable`));
    } else if (!isInSync) {
      const divergence = [];
      if (ahead > 0) {
        divergence.push(`ahead ${ahead}`);
      }
      if (behind > 0) {
        divergence.push(`behind ${behind}`);
      }
      const detail = divergence.length > 0 ? divergence.join(', ') : 'out of sync';
      parts.push(styles.yellow(`${detail} vs ${ref}`));
    } else if (showAll) {
      parts.push(styles.cyan(`in sync with ${ref}`));
    }
  }

  if (showRebase && summary.rebase) {
    const { status, baseRef, reason } = summary.rebase;
    if (status === 'needs') {
      parts.push(styles.yellow(`needs rebase onto ${baseRef}`));
    } else if (status === 'unknown') {
      const detail = reason === 'missing-base' ? `${baseRef} unavailable` : 'unable to determine rebase status';
      parts.push(styles.red(`rebase baseline ${detail}`));
    } else if (showAll) {
      parts.push(styles.cyan(`contains ${baseRef}`));
    }
  }

  return `${prefix}: ${parts.join('; ')}`;
}

export async function reportStatus(vessels, { showAll = false, showRebase = false } = {}) {
  const styles = createStyles();

  for (const vessel of vessels) {
    const repoPath = vessel.target;
    const isPresent = await exists(repoPath);

    if (!isPresent) {
      console.log(formatMissingLine(vessel, styles));
      continue;
    }

    try {
      const summary = await getGitStatusSummary(repoPath, {
        defaultBranch: vessel.branch,
        includeRemote: true,
        rebaseBaseRef: showRebase ? DEFAULT_REBASE_REF : null,
      });

      const syncState = summary.sync ?? { isInSync: true };
      const isActionable = !summary.isClean || !syncState.isInSync;
      const rebaseAttention =
        showRebase && summary.rebase && (summary.rebase.status === 'needs' || summary.rebase.status === 'unknown');

      if (!showAll && !isActionable && !rebaseAttention) {
        continue;
      }

      console.log(formatStatusLine({ vessel, summary, styles, showAll, showRebase }));
    } catch (error) {
      const message = `${styles.bold(vessel.name)}: ${styles.red(`failed to read status - ${error.message}`)}`;
      console.error(message);
    }
  }
}
