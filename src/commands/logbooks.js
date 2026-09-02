import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { resolveCrewForVessel } from '../lib/crew.js';
import { scopeVessels } from './status.js';

const execFileAsync = promisify(execFile);

async function pathExists(filePath) {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function detectSearchTool() {
  try {
    await execFileAsync('rg', ['--version'], {
      env: process.env,
      maxBuffer: 1024 * 1024,
    });
    return 'rg';
  } catch {
    return 'grep';
  }
}

function parseSearchLine(rawLine) {
  const match = rawLine.match(/^(.*?):(\d+):(.*)$/);
  if (!match) {
    return null;
  }

  return {
    filePath: match[1],
    lineNumber: match[2],
    content: match[3],
  };
}

async function runSearchCommand(tool, pattern, dirPath, { cwd }) {
  const args =
    tool === 'rg'
      ? ['--line-number', '--with-filename', '--no-heading', '--color', 'never', pattern, dirPath]
      : ['-rnH', '--', pattern, dirPath];

  return new Promise((resolve, reject) => {
    const child = spawn(tool, args, {
      cwd,
      env: process.env,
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
      resolve({ stdout, stderr, code: code ?? 0 });
    });
  });
}

function resolveScopedVessels(vessels, { scope = null, manifestGraph, rootManifestPath } = {}) {
  if (!scope) {
    return vessels;
  }

  return scopeVessels(vessels, {
    targetArg: scope,
    cwd: process.cwd(),
    manifestGraph,
    rootManifestPath,
  });
}

export async function listLogbooks(
  vessels,
  { scope = null, manifestGraph, rootManifestPath, fleetCrew = null } = {},
) {
  const scopedVessels = resolveScopedVessels(vessels, {
    scope,
    manifestGraph,
    rootManifestPath,
  });

  for (const vessel of scopedVessels) {
    const crew = resolveCrewForVessel(vessel.fleetCrew ?? fleetCrew, vessel.crew, [], vessel.name);
    const logbooks = crew.logbooks;

    console.log(`${vessel.name}:`);
    if (logbooks.length === 0) {
      console.log('  [none] no logbooks configured');
      continue;
    }

    for (const logbookPath of logbooks) {
      const absPath = path.join(vessel.target, logbookPath);
      const exists = await pathExists(absPath);
      console.log(`  [${exists ? 'exists' : 'missing'}] ${logbookPath}`);
    }
  }
}

export async function searchLogbooks(
  vessels,
  pattern,
  { scope = null, manifestGraph, rootManifestPath, fleetCrew = null, searchTool = null } = {},
) {
  const scopedVessels = resolveScopedVessels(vessels, {
    scope,
    manifestGraph,
    rootManifestPath,
  });

  const tool = searchTool || (await detectSearchTool());
  const matches = [];

  for (const vessel of scopedVessels) {
    if (!(await pathExists(vessel.target))) {
      console.log(`[skip] ${vessel.name}: not checked out at ${vessel.target}`);
      continue;
    }

    const crew = resolveCrewForVessel(vessel.fleetCrew ?? fleetCrew, vessel.crew, [], vessel.name);
    for (const logbookPath of crew.logbooks) {
      const logbookDir = path.join(vessel.target, logbookPath);
      if (!(await pathExists(logbookDir))) {
        continue;
      }

      const result = await runSearchCommand(tool, pattern, logbookDir, { cwd: vessel.target });
      if (result.code !== 0 && result.code !== 1) {
        const detail = result.stderr.trim() || `exit code ${result.code}`;
        console.warn(`[warn] ${vessel.name}: search failed in ${logbookPath} (${detail})`);
        continue;
      }

      const lines = result.stdout
        .split(/\r?\n/)
        .map((line) => line.trimEnd())
        .filter(Boolean);

      for (const line of lines) {
        const parsed = parseSearchLine(line);
        if (!parsed) {
          continue;
        }

        const absolutePath = path.isAbsolute(parsed.filePath)
          ? parsed.filePath
          : path.resolve(vessel.target, parsed.filePath);
        const relativePath = path.relative(vessel.target, absolutePath);
        matches.push(`${vessel.name}:${relativePath}:${parsed.lineNumber}:${parsed.content}`);
      }
    }
  }

  if (matches.length === 0) {
    console.log('No logbook matches found.');
    return;
  }

  for (const line of matches) {
    console.log(line);
  }
}
