import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pushVessels } from '../src/commands/push.js';

const execFileAsync = promisify(execFile);

async function runGit(args, { cwd } = {}) {
  await execFileAsync('git', args, {
    cwd,
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
}

async function runGitWithOutput(args, { cwd } = {}) {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout.trim();
}

async function configureUser(repoPath) {
  await runGit(['config', 'user.name', 'Fleet Test'], { cwd: repoPath });
  await runGit(['config', 'user.email', 'fleet@example.com'], { cwd: repoPath });
}

async function initBareRemote(baseDir) {
  const remoteDir = path.join(baseDir, 'remote.git');
  await runGit(['init', '--bare', remoteDir]);
  return remoteDir;
}

async function cloneRemote(remoteDir, targetDir) {
  await execFileAsync('git', ['clone', remoteDir, targetDir], {
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
  await configureUser(targetDir);
}

test('pushVessels pushes only clean repos that are ahead', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-push-'));
  await mkdir(tempDir, { recursive: true });
  const remoteDir = await initBareRemote(tempDir);

  const cleanDir = path.join(tempDir, 'clean');
  await cloneRemote(remoteDir, cleanDir);
  await writeFile(path.join(cleanDir, 'README.md'), 'initial\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: cleanDir });
  await runGit(['commit', '-m', 'chore: initial'], { cwd: cleanDir });
  await runGit(['push', '-u', 'origin', 'main'], { cwd: cleanDir });

  await writeFile(path.join(cleanDir, 'feature.txt'), 'feature 1\n', 'utf8');
  await runGit(['add', 'feature.txt'], { cwd: cleanDir });
  await runGit(['commit', '-m', 'feat: ahead work'], { cwd: cleanDir });
  const aheadCommit = await runGitWithOutput(['rev-parse', 'HEAD'], { cwd: cleanDir });

  const dirtyDir = path.join(tempDir, 'dirty');
  await cloneRemote(remoteDir, dirtyDir);
  await writeFile(path.join(dirtyDir, 'README.md'), 'dirty edit\n', 'utf8');

  await pushVessels([
    { name: 'clean-vessel', branch: 'main', target: cleanDir, shadow: true },
    { name: 'dirty-vessel', branch: 'main', target: dirtyDir },
  ]);

  const remoteHead = await runGitWithOutput(['rev-parse', 'refs/heads/main'], { cwd: remoteDir });
  assert.equal(remoteHead, aheadCommit);

  const dirtyStatus = await runGitWithOutput(['status', '--porcelain'], { cwd: dirtyDir });
  assert.ok(dirtyStatus.includes('README.md'));
});
