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

export async function checkoutVessels(vessels) {
  for (const vessel of vessels) {
    const destination = vessel.target;
    const alreadyExists = await exists(destination);

    if (alreadyExists) {
      console.log(`[skip] ${vessel.name}: already present at ${destination}`);
      continue;
    }

    await ensureParentDirectory(destination);
    console.log(`[clone] ${vessel.name}: git clone ${vessel.remote} ${destination}`);
    try {
      await runGit(['clone', vessel.remote, destination], {
        cwd: path.dirname(destination),
        capture: false,
      });
      console.log(`[done] ${vessel.name}: cloned successfully`);
    } catch (error) {
      console.error(`[error] ${vessel.name}: failed to clone - ${error.message}`);
    }
  }
}
