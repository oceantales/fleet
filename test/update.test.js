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

async function cloneBareRepo(sourceDir, targetDir) {
  await execFileAsync('git', ['clone', '--bare', sourceDir, targetDir], {
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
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
      shadow: true,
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

test('updateVessels aligns fetch and explicit push URLs before updating', async () => {
  const { tempDir, remoteDir } = await createRemoteRepo();
  const vesselDir = path.join(tempDir, 'vessel');
  await initLocalRepo(vesselDir);
  await writeFile(path.join(vesselDir, 'README.md'), 'initial\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: vesselDir });
  await runGit(['commit', '-m', 'chore: initial'], { cwd: vesselDir });
  await runGit(['branch', '-M', 'main'], { cwd: vesselDir });
  await runGit(['remote', 'add', 'origin', remoteDir], { cwd: vesselDir });
  await runGit(['push', '-u', 'origin', 'main'], { cwd: vesselDir });

  const migratedRemote = path.join(tempDir, 'gitea.git');
  await cloneBareRepo(remoteDir, migratedRemote);
  await runGit(['remote', 'set-url', '--push', 'origin', remoteDir], { cwd: vesselDir });

  await updateVessels(
    [{ name: 'vessel', branch: 'main', remote: migratedRemote, target: vesselDir }],
    { alignFlags: true, yes: true, interactive: false },
  );

  assert.equal(await runGitWithOutput(['remote', 'get-url', 'origin'], { cwd: vesselDir }), migratedRemote);
  assert.equal(
    await runGitWithOutput(['config', '--get-all', 'remote.origin.pushurl'], { cwd: vesselDir }),
    migratedRemote,
  );
});

test('updateVessels dry-run previews flag alignment without changing origin', async () => {
  const { tempDir, remoteDir } = await createRemoteRepo();
  const vesselDir = path.join(tempDir, 'vessel');
  await initLocalRepo(vesselDir);
  await writeFile(path.join(vesselDir, 'README.md'), 'initial\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: vesselDir });
  await runGit(['commit', '-m', 'chore: initial'], { cwd: vesselDir });
  await runGit(['branch', '-M', 'main'], { cwd: vesselDir });
  await runGit(['remote', 'add', 'origin', remoteDir], { cwd: vesselDir });
  await runGit(['push', '-u', 'origin', 'main'], { cwd: vesselDir });

  const migratedRemote = path.join(tempDir, 'gitea.git');
  await cloneBareRepo(remoteDir, migratedRemote);

  const result = await updateVessels(
    [{ name: 'vessel', branch: 'main', remote: migratedRemote, target: vesselDir }],
    { alignFlags: true, dryRun: true, yes: true, interactive: false },
  );

  assert.equal(result.dryRun, true);
  assert.equal(await runGitWithOutput(['remote', 'get-url', 'origin'], { cwd: vesselDir }), remoteDir);
});

test('updateVessels requires --yes to align mismatches without an interactive terminal', async () => {
  const { tempDir, remoteDir } = await createRemoteRepo();
  const vesselDir = path.join(tempDir, 'vessel');
  await initLocalRepo(vesselDir);
  await writeFile(path.join(vesselDir, 'README.md'), 'initial\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: vesselDir });
  await runGit(['commit', '-m', 'chore: initial'], { cwd: vesselDir });
  await runGit(['branch', '-M', 'main'], { cwd: vesselDir });
  await runGit(['remote', 'add', 'origin', remoteDir], { cwd: vesselDir });
  await runGit(['push', '-u', 'origin', 'main'], { cwd: vesselDir });

  const migratedRemote = path.join(tempDir, 'gitea.git');
  await cloneBareRepo(remoteDir, migratedRemote);

  const result = await updateVessels(
    [{ name: 'vessel', branch: 'main', remote: migratedRemote, target: vesselDir }],
    { alignFlags: true, interactive: false },
  );

  assert.equal(result.exitCode, 1);
  assert.equal(await runGitWithOutput(['remote', 'get-url', 'origin'], { cwd: vesselDir }), remoteDir);
});

test('updateVessels asks once before aligning flags interactively', async () => {
  const { tempDir, remoteDir } = await createRemoteRepo();
  const vesselDir = path.join(tempDir, 'vessel');
  await initLocalRepo(vesselDir);
  await writeFile(path.join(vesselDir, 'README.md'), 'initial\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: vesselDir });
  await runGit(['commit', '-m', 'chore: initial'], { cwd: vesselDir });
  await runGit(['branch', '-M', 'main'], { cwd: vesselDir });
  await runGit(['remote', 'add', 'origin', remoteDir], { cwd: vesselDir });
  await runGit(['push', '-u', 'origin', 'main'], { cwd: vesselDir });

  const migratedRemote = path.join(tempDir, 'gitea.git');
  await cloneBareRepo(remoteDir, migratedRemote);
  let confirmations = 0;
  const result = await updateVessels(
    [{ name: 'vessel', branch: 'main', remote: migratedRemote, target: vesselDir }],
    {
      alignFlags: true,
      interactive: true,
      confirm: async (count) => {
        confirmations += 1;
        assert.equal(count, 1);
        return false;
      },
    },
  );

  assert.equal(confirmations, 1);
  assert.equal(result.proceed, false);
  assert.equal(await runGitWithOutput(['remote', 'get-url', 'origin'], { cwd: vesselDir }), remoteDir);
});

test('updateVessels adds a missing origin without creating an explicit push URL', async () => {
  const { tempDir, remoteDir } = await createRemoteRepo();
  const vesselDir = path.join(tempDir, 'vessel');
  await initLocalRepo(vesselDir);
  await writeFile(path.join(vesselDir, 'README.md'), 'initial\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: vesselDir });
  await runGit(['commit', '-m', 'chore: initial'], { cwd: vesselDir });
  await runGit(['branch', '-M', 'main'], { cwd: vesselDir });
  await runGit(['remote', 'add', 'origin', remoteDir], { cwd: vesselDir });
  await runGit(['push', '-u', 'origin', 'main'], { cwd: vesselDir });
  await runGit(['remote', 'remove', 'origin'], { cwd: vesselDir });

  await updateVessels(
    [{ name: 'vessel', branch: 'main', remote: remoteDir, target: vesselDir }],
    { alignFlags: true, yes: true, interactive: false },
  );

  assert.equal(await runGitWithOutput(['remote', 'get-url', 'origin'], { cwd: vesselDir }), remoteDir);
  await assert.rejects(() => runGit(['config', '--get-all', 'remote.origin.pushurl'], { cwd: vesselDir }));
});

test('updateVessels aligns valid vessels when another target is not a git repository', async () => {
  const { tempDir, remoteDir } = await createRemoteRepo();
  const vesselDir = path.join(tempDir, 'vessel');
  const nonGitDir = path.join(tempDir, 'non-git');
  await mkdir(nonGitDir);
  await initLocalRepo(vesselDir);
  await writeFile(path.join(vesselDir, 'README.md'), 'initial\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: vesselDir });
  await runGit(['commit', '-m', 'chore: initial'], { cwd: vesselDir });
  await runGit(['branch', '-M', 'main'], { cwd: vesselDir });
  await runGit(['remote', 'add', 'origin', remoteDir], { cwd: vesselDir });
  await runGit(['push', '-u', 'origin', 'main'], { cwd: vesselDir });

  const migratedRemote = path.join(tempDir, 'gitea.git');
  await cloneBareRepo(remoteDir, migratedRemote);

  const result = await updateVessels(
    [
      { name: 'non-git', branch: 'main', remote: migratedRemote, target: nonGitDir },
      { name: 'vessel', branch: 'main', remote: migratedRemote, target: vesselDir },
    ],
    { alignFlags: true, yes: true, interactive: false },
  );

  assert.equal(result.vessels.length, 1);
  assert.equal(result.vessels[0].name, 'vessel');
  assert.equal(await runGitWithOutput(['remote', 'get-url', 'origin'], { cwd: vesselDir }), migratedRemote);
});
