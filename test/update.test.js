import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { updateBoats } from '../src/commands/update.js';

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

async function initLocalRepo(repoPath) {
  await mkdir(repoPath, { recursive: true });
  await runGit(['init'], { cwd: repoPath });
  await configureUser(repoPath);
}

async function createRemoteRepo() {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-update-'));
  const remoteDir = path.join(tempDir, 'remote.git');
  await runGit(['init', '--bare', remoteDir]);
  return { tempDir, remoteDir };
}

async function cloneRepo(remoteDir, targetDir) {
  await execFileAsync('git', ['clone', remoteDir, targetDir], {
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
  await configureUser(targetDir);
}

test('updateBoats fetches dirty repos before skipping rebase', async () => {
  const { tempDir, remoteDir } = await createRemoteRepo();
  const boatDir = path.join(tempDir, 'boat');
  await initLocalRepo(boatDir);
  await writeFile(path.join(boatDir, 'README.md'), 'initial\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: boatDir });
  await runGit(['commit', '-m', 'chore: initial'], { cwd: boatDir });
  await runGit(['branch', '-M', 'main'], { cwd: boatDir });
  await runGit(['remote', 'add', 'origin', remoteDir], { cwd: boatDir });
  await runGit(['push', '-u', 'origin', 'main'], { cwd: boatDir });
  const firstCommit = await runGitWithOutput(['rev-parse', 'HEAD'], { cwd: boatDir });

  const otherDir = path.join(tempDir, 'other');
  await cloneRepo(remoteDir, otherDir);
  await writeFile(path.join(otherDir, 'feature.txt'), 'feature\n', 'utf8');
  await runGit(['add', 'feature.txt'], { cwd: otherDir });
  await runGit(['commit', '-m', 'feat: remote advance'], { cwd: otherDir });
  await runGit(['push'], { cwd: otherDir });
  const remoteHead = await runGitWithOutput(['rev-parse', 'HEAD'], { cwd: otherDir });
  assert.notEqual(remoteHead, firstCommit);

  await writeFile(path.join(boatDir, 'dirty.txt'), 'dirty\n', 'utf8');

  const beforeFetch = await runGitWithOutput(['rev-parse', 'origin/main'], { cwd: boatDir });
  assert.equal(beforeFetch, firstCommit);

  await updateBoats([
    {
      name: 'boat',
      branch: 'main',
      target: boatDir,
    },
  ]);

  const afterFetch = await runGitWithOutput(['rev-parse', 'origin/main'], { cwd: boatDir });
  assert.equal(afterFetch, remoteHead);

  const statusLines = await runGitWithOutput(['status', '--porcelain'], { cwd: boatDir });
  assert.ok(statusLines.includes('dirty.txt'));
});
