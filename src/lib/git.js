import { spawn } from 'child_process';
import { promisify } from 'util';
import { execFile } from 'child_process';

const execFileAsync = promisify(execFile);

export async function runGit(args, { cwd, capture = true } = {}) {
  const options = {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
    env: process.env,
  };

  if (capture) {
    const { stdout } = await execFileAsync('git', args, options);
    return stdout;
  }

  await new Promise((resolve, reject) => {
    const child = spawn('git', args, {
      cwd,
      env: process.env,
      stdio: 'inherit',
    });

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`git ${args.join(' ')} exited with code ${code}`));
      }
    });
  });

  return '';
}

export async function getGitStatusSummary(
  cwd,
  { defaultBranch = 'main', includeRemote = false, rebaseBaseRef = null } = {},
) {
  const execOptions = {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
    env: process.env,
  };

  const branchOutput = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], execOptions);

  const statusOutput = await execFileAsync('git', ['status', '--porcelain'], execOptions);

  const branch = branchOutput.stdout.trim();
  const lines = statusOutput.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  let staged = 0;
  let unstaged = 0;

  for (const line of lines) {
    if (line.length >= 1 && line[0] !== '?') {
      staged += line[0] !== ' ' ? 1 : 0;
    }
    if (line.length >= 2) {
      const second = line[1];
      if (second !== ' ') {
        unstaged += 1;
      }
    }
  }

  const isClean = lines.length === 0;

  const summary = {
    branch,
    staged,
    unstaged,
    isClean,
  };

  if (includeRemote) {
    const fallbackBranch = defaultBranch || 'main';
    const { ref, source } = await detectUpstreamRef({ cwd, fallbackBranch, execOptions });
    const sync = await calculateSyncState({ cwd, execOptions, ref, source });
    summary.sync = sync;
  }

  if (rebaseBaseRef) {
    summary.rebase = await determineRebaseState({
      cwd,
      execOptions,
      baseRef: rebaseBaseRef,
    });
  }

  return summary;
}

async function detectUpstreamRef({ cwd, fallbackBranch, execOptions }) {
  let ref = null;
  let source = 'none';

  try {
    const upstream = await execFileAsync('git', ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], execOptions);
    const value = upstream.stdout.trim();
    if (value && value !== 'HEAD') {
      ref = value;
      source = 'upstream';
    }
  } catch {
    // ignore; fall back below
  }

  if (!ref && fallbackBranch) {
    ref = `origin/${fallbackBranch}`;
    source = 'boat-branch';
  }

  return { ref, source };
}

async function calculateSyncState({ cwd, execOptions, ref, source }) {
  if (!ref) {
    return {
      ref: null,
      source,
      exists: false,
      ahead: 0,
      behind: 0,
      isInSync: false,
    };
  }

  try {
    await execFileAsync('git', ['rev-parse', '--verify', ref], execOptions);
  } catch {
    return {
      ref,
      source,
      exists: false,
      ahead: 0,
      behind: 0,
      isInSync: false,
    };
  }

  try {
    const divergence = await execFileAsync('git', ['rev-list', '--left-right', '--count', `HEAD...${ref}`], execOptions);
    const [aheadStr, behindStr] = divergence.stdout.trim().split(/\s+/);
    const ahead = Number.parseInt(aheadStr, 10) || 0;
    const behind = Number.parseInt(behindStr, 10) || 0;
    return {
      ref,
      source,
      exists: true,
      ahead,
      behind,
      isInSync: ahead === 0 && behind === 0,
    };
  } catch {
    return {
      ref,
      source,
      exists: true,
      ahead: 0,
      behind: 0,
      isInSync: false,
    };
  }
}

async function determineRebaseState({ cwd, execOptions, baseRef }) {
  const info = {
    baseRef,
    status: 'unknown',
    reason: 'missing-base',
  };

  try {
    await execFileAsync('git', ['rev-parse', '--verify', baseRef], execOptions);
  } catch {
    return info;
  }

  info.reason = null;

  try {
    await execFileAsync('git', ['merge-base', '--is-ancestor', baseRef, 'HEAD'], execOptions);
    info.status = 'clean';
    return info;
  } catch (error) {
    if (typeof error.code === 'number' && error.code === 1) {
      info.status = 'needs';
      return info;
    }
    info.status = 'unknown';
    info.reason = 'error';
    return info;
  }
}

export async function ensureCleanWorkingTree(cwd) {
  try {
    const statusOutput = await execFileAsync('git', ['status', '--porcelain'], {
      cwd,
      maxBuffer: 10 * 1024 * 1024,
      env: process.env,
    });
    const lines = statusOutput.stdout
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    return lines;
  } catch (error) {
    throw new Error(`Failed to read git status in ${cwd}: ${error.message}`);
  }
}
