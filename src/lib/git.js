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

export async function getGitStatusSummary(cwd) {
  const branchOutput = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
    env: process.env,
  });

  const statusOutput = await execFileAsync('git', ['status', '--porcelain'], {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
    env: process.env,
  });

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
        if (line[0] === '?') {
          unstaged += 1;
        } else {
          unstaged += 1;
        }
      }
    }
  }

  const isClean = lines.length === 0;

  return {
    branch,
    staged,
    unstaged,
    isClean,
  };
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
