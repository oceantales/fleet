import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

let cachedBacklogBin = null;

function loadBacklogPkg() {
  const require = createRequire(import.meta.url);
  const pkgPath = require.resolve('backlog.md/package.json');
  return { pkg: require(pkgPath), pkgPath };
}

export function resolveBacklogBin() {
  if (process.env.BACKLOG_BIN) {
    return process.env.BACKLOG_BIN;
  }

  if (cachedBacklogBin) {
    return cachedBacklogBin;
  }

  try {
    const { pkg, pkgPath } = loadBacklogPkg();
    const binField = pkg.bin;
    let binRelative;
    if (typeof binField === 'string') {
      binRelative = binField;
    } else if (binField && typeof binField.backlog === 'string') {
      binRelative = binField.backlog;
    } else {
      throw new Error('backlog.md package does not expose a backlog binary');
    }
    cachedBacklogBin = path.resolve(path.dirname(pkgPath), binRelative);
    return cachedBacklogBin;
  } catch (error) {
    const hint = error?.code === 'MODULE_NOT_FOUND' ? 'Install the backlog.md dependency.' : error.message;
    throw new Error(`Unable to resolve backlog binary: ${hint}`);
  }
}

export function summarizeOpenBacklogCounts(output = '') {
  const counts = { toDo: 0, inProgress: 0, done: 0 };
  const lines = output.split(/\r?\n/);
  let currentSection = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const normalized = line.toLowerCase();
    const sectionMatch = normalized.match(/^(to do|in progress|done):/);
    if (sectionMatch) {
      const section = sectionMatch[1];
      if (section === 'to do') {
        currentSection = 'to-do';
      } else if (section === 'in progress') {
        currentSection = 'in-progress';
      } else {
        currentSection = 'done';
      }

      const remainder = line.slice(line.indexOf(':') + 1).trim();
      if (remainder && remainder.toLowerCase() !== 'no tasks found.') {
        if (currentSection === 'to-do') counts.toDo += 1;
        else if (currentSection === 'in-progress') counts.inProgress += 1;
        else if (currentSection === 'done') counts.done += 1;
      }
      continue;
    }

    if (normalized === 'no tasks found.') {
      continue;
    }

    if (currentSection === 'to-do') {
      counts.toDo += 1;
    } else if (currentSection === 'in-progress') {
      counts.inProgress += 1;
    } else if (currentSection === 'done') {
      counts.done += 1;
    }
  }

  return counts;
}

export async function runBacklogPlain(args, { cwd = process.cwd(), env = process.env } = {}) {
  const backlogBin = resolveBacklogBin();
  return new Promise((resolve, reject) => {
    const child = spawn(backlogBin, args, {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr, code });
      } else {
        const detail = stderr.trim() || stdout.trim() || `exit code ${code}`;
        reject(new Error(`backlog command failed: ${detail}`));
      }
    });
  });
}

export async function streamBacklogCommand(args, { cwd = process.cwd(), env = process.env } = {}) {
  const backlogBin = resolveBacklogBin();
  return new Promise((resolve, reject) => {
    const child = spawn(backlogBin, args, {
      cwd,
      env,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (signal) {
        reject(new Error(`backlog command terminated by signal ${signal}`));
      } else {
        resolve(code ?? 0);
      }
    });
  });
}
