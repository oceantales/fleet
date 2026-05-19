import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { updateVessels } from '../src/commands/update.js';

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

test('updateVessels fetches dirty repos before skipping rebase', async () => {
  const { tempDir, remoteDir } = await createRemoteRepo();
  const vesselDir = path.join(tempDir, 'vessel');
  await initLocalRepo(vesselDir);
  await writeFile(path.join(vesselDir, 'README.md'), 'initial\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: vesselDir });
  await runGit(['commit', '-m', 'chore: initial'], { cwd: vesselDir });
  await runGit(['branch', '-M', 'main'], { cwd: vesselDir });
  await runGit(['remote', 'add', 'origin', remoteDir], { cwd: vesselDir });
  await runGit(['push', '-u', 'origin', 'main'], { cwd: vesselDir });
  const firstCommit = await runGitWithOutput(['rev-parse', 'HEAD'], { cwd: vesselDir });

  const otherDir = path.join(tempDir, 'other');
  await cloneRepo(remoteDir, otherDir);
  await writeFile(path.join(otherDir, 'feature.txt'), 'feature\n', 'utf8');
  await runGit(['add', 'feature.txt'], { cwd: otherDir });
  await runGit(['commit', '-m', 'feat: remote advance'], { cwd: otherDir });
  await runGit(['push'], { cwd: otherDir });
  const remoteHead = await runGitWithOutput(['rev-parse', 'HEAD'], { cwd: otherDir });
  assert.notEqual(remoteHead, firstCommit);

  await writeFile(path.join(vesselDir, 'dirty.txt'), 'dirty\n', 'utf8');

  const beforeFetch = await runGitWithOutput(['rev-parse', 'origin/main'], { cwd: vesselDir });
  assert.equal(beforeFetch, firstCommit);

  await updateVessels([
    {
      name: 'vessel',
      branch: 'main',
      target: vesselDir,
    },
  ]);

  const afterFetch = await runGitWithOutput(['rev-parse', 'origin/main'], { cwd: vesselDir });
  assert.equal(afterFetch, remoteHead);

  const statusLines = await runGitWithOutput(['status', '--porcelain'], { cwd: vesselDir });
  assert.ok(statusLines.includes('dirty.txt'));
});

test('updateVessels skips rebase and updated message when already up to date', async () => {
  const { tempDir, remoteDir } = await createRemoteRepo();
  const vesselDir = path.join(tempDir, 'vessel');
  await initLocalRepo(vesselDir);
  await writeFile(path.join(vesselDir, 'README.md'), 'initial\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: vesselDir });
  await runGit(['commit', '-m', 'chore: initial'], { cwd: vesselDir });
  await runGit(['branch', '-M', 'main'], { cwd: vesselDir });
  await runGit(['remote', 'add', 'origin', remoteDir], { cwd: vesselDir });
  await runGit(['push', '-u', 'origin', 'main'], { cwd: vesselDir });

  const beforeUpdate = await runGitWithOutput(['rev-parse', 'HEAD'], { cwd: vesselDir });

  await updateVessels([
    {
      name: 'vessel',
      branch: 'main',
      target: vesselDir,
    },
  ]);

  const afterUpdate = await runGitWithOutput(['rev-parse', 'HEAD'], { cwd: vesselDir });
  assert.equal(afterUpdate, beforeUpdate);
});
