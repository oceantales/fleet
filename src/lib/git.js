import { spawn, execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

class GitCommandError extends Error {
  constructor(message, { cause, code } = {}) {
    super(message);
    this.name = 'GitCommandError';
    this.cause = cause;
    this.code = code ?? cause?.code ?? null;
  }
}

function inferHint(output) {
  if (!output) {
    return null;
  }
  const text = output.toLowerCase();
  if (text.includes('permission denied') || text.includes('access denied')) {
    return 'Verify that your SSH keys or access tokens allow cloning this repository.';
  }
  if (text.includes('could not resolve host') || text.includes('unable to access')) {
    return 'Check your internet connection or proxy/VPN settings.';
  }
  if (text.includes('could not read from remote repository')) {
    return 'Ensure the repository exists and you have permission to read it.';
  }
  return null;
}

function createGitError({ error, args, cwd, stderr }) {
  if (error?.code === 'ENOENT') {
    return new GitCommandError(
      'Git executable not found. Install Git and ensure it is available on your PATH.',
      { cause: error, code: error.code },
    );
  }

  const command = `git ${args.join(' ')}`;
  const location = cwd ? ` in ${cwd}` : '';
  const rawOutput =
    typeof stderr === 'string'
      ? stderr
      : Buffer.isBuffer(stderr)
        ? stderr.toString('utf8')
        : '';
  const output = rawOutput.trim();
  const hint = inferHint(output || error?.message || '');
  const parts = [`${command} failed${location}.`];
  if (output) {
    parts.push(output);
  }
  if (hint) {
    parts.push(`Hint: ${hint}`);
  }

  return new GitCommandError(parts.join('\n'), { cause: error, code: error?.code });
}

async function execGit(args, options = {}) {
  try {
    return await execFileAsync('git', args, options);
  } catch (error) {
    throw createGitError({ error, args, cwd: options.cwd, stderr: error?.stderr });
  }
}

export async function runGit(args, { cwd, capture = true } = {}) {
  const options = {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
    env: process.env,
  };

  if (capture) {
    const { stdout } = await execGit(args, options);
    return stdout;
  }

  await new Promise((resolve, reject) => {
    const child = spawn('git', args, {
      cwd,
      env: process.env,
      stdio: 'inherit',
    });

    child.on('error', (error) => {
      reject(createGitError({ error, args, cwd }));
    });
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        const message = `git ${args.join(' ')} exited with code ${code}${cwd ? ` in ${cwd}` : ''}`;
        reject(
          new GitCommandError(
            `${message}. See git output above for details.`,
            { code },
          ),
        );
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

  const branchOutput = await execGit(['rev-parse', '--abbrev-ref', 'HEAD'], execOptions);

  const statusOutput = await execGit(['status', '--porcelain'], execOptions);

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
    const upstream = await execGit(
      ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'],
      execOptions,
    );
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
    source = 'vessel-branch';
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
    await execGit(['rev-parse', '--verify', ref], execOptions);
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
    const divergence = await execGit(
      ['rev-list', '--left-right', '--count', `HEAD...${ref}`],
      execOptions,
    );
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
    await execGit(['rev-parse', '--verify', baseRef], execOptions);
  } catch {
    return info;
  }

  info.reason = null;

  try {
    await execGit(['merge-base', '--is-ancestor', baseRef, 'HEAD'], execOptions);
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
  const statusOutput = await execGit(
    ['status', '--porcelain'],
    {
      cwd,
      maxBuffer: 10 * 1024 * 1024,
      env: process.env,
    },
  );
  const lines = statusOutput.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines;
}

export { GitCommandError };
