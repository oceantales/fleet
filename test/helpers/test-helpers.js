import { access, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tempPaths = new Set();

export async function createTempDir(prefix = 'fleet-test-') {
  const dir = await mkdtemp(path.join(os.tmpdir(), prefix));
  tempPaths.add(dir);
  return dir;
}

export function registerTempPath(dirPath) {
  if (dirPath) {
    tempPaths.add(dirPath);
  }
}

export async function cleanupTempPaths() {
  const paths = Array.from(tempPaths);
  tempPaths.clear();
  await Promise.all(paths.map((dirPath) => rm(dirPath, { recursive: true, force: true })));
}

export async function pathExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function captureOutput(run) {
  const logs = [];
  const warns = [];
  const originalLog = console.log;
  const originalWarn = console.warn;
  console.log = (...args) => {
    logs.push(args.join(' '));
  };
  console.warn = (...args) => {
    warns.push(args.join(' '));
  };

  try {
    await run();
  } finally {
    console.log = originalLog;
    console.warn = originalWarn;
  }

  return { logs, warns };
}
