import { access } from 'fs/promises';
import { constants } from 'fs';
import path from 'path';
import { getGitStatusSummary } from '../lib/git.js';

async function exists(dirPath) {
  try {
    await access(dirPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function formatStatusLine(boat, status) {
  if (!status) {
    return `${boat.name}: missing (not cloned)`;
  }

  const { branch, staged, unstaged, isClean } = status;
  if (isClean) {
    return `${boat.name}: ${branch} clean`;
  }

  const parts = [];
  if (staged > 0) {
    parts.push(`${staged} staged`);
  }
  if (unstaged > 0) {
    parts.push(`${unstaged} unstaged`);
  }

  return `${boat.name}: ${branch} dirty (${parts.join(', ')})`;
}

export async function reportStatus(boats) {
  for (const boat of boats) {
    const repoPath = boat.target;
    const isPresent = await exists(repoPath);

    if (!isPresent) {
      console.log(formatStatusLine(boat, null));
      continue;
    }

    try {
      const summary = await getGitStatusSummary(repoPath);
      console.log(formatStatusLine(boat, summary));
    } catch (error) {
      console.error(`[error] ${boat.name}: failed to read status - ${error.message}`);
    }
  }
}
