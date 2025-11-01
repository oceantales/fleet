import { mkdir, access } from 'fs/promises';
import { constants } from 'fs';
import path from 'path';
import { runGit } from '../lib/git.js';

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

export async function checkoutBoats(boats) {
  for (const boat of boats) {
    const destination = boat.target;
    const alreadyExists = await exists(destination);

    if (alreadyExists) {
      console.log(`[skip] ${boat.name}: already present at ${destination}`);
      continue;
    }

    await ensureParentDirectory(destination);
    console.log(`[clone] ${boat.name}: git clone ${boat.remote} ${destination}`);
    try {
      await runGit(['clone', boat.remote, destination], {
        cwd: path.dirname(destination),
        capture: false,
      });
      console.log(`[done] ${boat.name}: cloned successfully`);
    } catch (error) {
      console.error(`[error] ${boat.name}: failed to clone - ${error.message}`);
    }
  }
}
