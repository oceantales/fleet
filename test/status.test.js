import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getGitStatusSummary } from '../src/lib/git.js';

const execFileAsync = promisify(execFile);

async function execGit(cwd, args) {
  await execFileAsync('git', args, {
    cwd,
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
}

async function setupRepo() {
  const baseDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-status-'));
  const repoDir = path.join(baseDir, 'repo');
  await mkdir(repoDir, { recursive: true });
  await execGit(repoDir, ['init']);
  await execGit(repoDir, ['config', 'user.name', 'Fleet Test']);
  await execGit(repoDir, ['config', 'user.email', 'fleet@example.com']);
  await execGit(repoDir, ['checkout', '-B', 'main']);
  await writeFile(path.join(repoDir, 'README.md'), '# Fleet\n', 'utf8');
  await execGit(repoDir, ['add', 'README.md']);
  await execGit(repoDir, ['commit', '-m', 'chore: initial']);
  const remoteDir = path.join(baseDir, 'remote.git');
  await execFileAsync('git', ['init', '--bare', remoteDir], {
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
  await execGit(repoDir, ['remote', 'add', 'origin', remoteDir]);
  await execGit(repoDir, ['push', '-u', 'origin', 'main']);
  return { repoDir, remoteDir };
}

test('getGitStatusSummary reports clean repos as in sync', async () => {
  const { repoDir } = await setupRepo();
  const summary = await getGitStatusSummary(repoDir, {
    defaultBranch: 'main',
    includeRemote: true,
  });

  assert.equal(summary.isClean, true);
  assert.equal(summary.sync.ref, 'origin/main');
  assert.equal(summary.sync.isInSync, true);
  assert.equal(summary.sync.exists, true);
});

test('detects divergence and rebase needs against origin/main', async () => {
  const { repoDir } = await setupRepo();

  await execGit(repoDir, ['checkout', '-b', 'feature']);
  await execGit(repoDir, ['checkout', 'main']);
  await writeFile(path.join(repoDir, 'main.txt'), 'updated main\n', 'utf8');
  await execGit(repoDir, ['add', 'main.txt']);
  await execGit(repoDir, ['commit', '-m', 'feat: main update']);
  await execGit(repoDir, ['push']);
  await execGit(repoDir, ['checkout', 'feature']);
  await writeFile(path.join(repoDir, 'feature.txt'), 'feature work\n', 'utf8');
  await execGit(repoDir, ['add', 'feature.txt']);
  await execGit(repoDir, ['commit', '-m', 'feat: feature change']);

  const summary = await getGitStatusSummary(repoDir, {
    defaultBranch: 'main',
    includeRemote: true,
    rebaseBaseRef: 'origin/main',
  });

  assert.equal(summary.sync.ref, 'origin/main');
  assert.equal(summary.sync.exists, true);
  assert.equal(summary.sync.isInSync, false);
  assert.equal(summary.sync.ahead, 1);
  assert.equal(summary.sync.behind, 1);
  assert.equal(summary.rebase.status, 'needs');
});
