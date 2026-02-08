import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { flagVessel } from '../src/commands/vessel.js';
import { cleanupTempPaths, createTempDir } from './helpers/test-helpers.js';

let runCounter = 0;

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

afterEach(cleanupTempPaths);

async function createRepo(repoPath, { commit = true } = {}) {
  await mkdir(repoPath, { recursive: true });
  execFileSync('git', ['init'], { cwd: repoPath, stdio: 'ignore' });
  if (commit) {
    await writeFile(path.join(repoPath, 'README.md'), '# vessel\n', 'utf8');
    execFileSync('git', ['add', '.'], { cwd: repoPath, stdio: 'ignore' });
    execFileSync(
      'git',
      ['-c', 'user.name=Fleet Test', '-c', 'user.email=fleet@test.local', 'commit', '-m', 'init'],
      { cwd: repoPath, stdio: 'ignore' },
    );
  }
}

async function runCliWithArgs(args, cwd) {
  const previousArgv = process.argv;
  const previousLog = console.log;
  const previousError = console.error;
  const previousWarn = console.warn;
  const previousExitCode = process.exitCode;

  let stdout = '';
  let stderr = '';

  process.exitCode = undefined;
  process.argv = ['node', 'fleet', ...args];
  console.log = (...messages) => {
    stdout += `${messages.join(' ')}\n`;
  };
  console.error = (...messages) => {
    stderr += `${messages.join(' ')}\n`;
  };
  console.warn = (...messages) => {
    stderr += `${messages.join(' ')}\n`;
  };

  const previousCwd = process.cwd();
  process.chdir(cwd);

  try {
    runCounter += 1;
    const moduleUrl = new URL(`../src/cli.js?flagtest=${runCounter}`, import.meta.url);
    await import(moduleUrl);
    return {
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      exitCode: process.exitCode ?? 0,
    };
  } finally {
    process.chdir(previousCwd);
    process.argv = previousArgv;
    console.log = previousLog;
    console.error = previousError;
    console.warn = previousWarn;
    process.exitCode = previousExitCode;
  }
}

test('flag sets git remote origin when none exists', { concurrency: false }, async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const repoDir = path.join(root, 'agents');
  const manifestPath = path.join(root, '.fleet.yml');
  await createRepo(repoDir);
  await writeFile(
    manifestPath,
    `vessels:\n  - name: agents\n    remote: local\n    target: ${repoDir}\n`,
    'utf8',
  );

  await flagVessel({
    vessels: [{ name: 'agents', target: repoDir }],
    vesselArg: 'agents',
    remoteUrl: 'git@example.com:org/agents.git',
    manifestPath,
  });

  assert.equal(git(['remote', 'get-url', 'origin'], repoDir), 'git@example.com:org/agents.git');
});

test('flag updates existing git remote origin', { concurrency: false }, async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const repoDir = path.join(root, 'api');
  const manifestPath = path.join(root, '.fleet.yml');
  await createRepo(repoDir);
  execFileSync('git', ['remote', 'add', 'origin', 'git@example.com:old/api.git'], { cwd: repoDir, stdio: 'ignore' });
  await writeFile(
    manifestPath,
    `vessels:\n  - name: api\n    remote: git@example.com:old/api.git\n    target: ${repoDir}\n`,
    'utf8',
  );

  await flagVessel({
    vessels: [{ name: 'api', target: repoDir }],
    vesselArg: 'api',
    remoteUrl: 'git@example.com:new/api.git',
    manifestPath,
  });

  assert.equal(git(['remote', 'get-url', 'origin'], repoDir), 'git@example.com:new/api.git');
});

test('flag updates manifest remote field', { concurrency: false }, async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const repoDir = path.join(root, 'web');
  const manifestPath = path.join(root, '.fleet.yml');
  await createRepo(repoDir);
  await writeFile(
    manifestPath,
    `includes: []\nvessels:\n  - name: web\n    remote: local\n    target: ${repoDir}\n`,
    'utf8',
  );

  await flagVessel({
    vessels: [{ name: 'web', target: repoDir }],
    vesselArg: 'web',
    remoteUrl: 'git@example.com:org/web.git',
    manifestPath,
  });

  const manifest = await readFile(manifestPath, 'utf8');
  assert.match(manifest, /remote: git@example.com:org\/web.git/);
});

test('flag preserves crew config, includes, and other vessels', { concurrency: false }, async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const agentsDir = path.join(root, 'agents');
  const docsDir = path.join(root, 'docs');
  const manifestPath = path.join(root, '.fleet.yml');
  const includePath = path.join(root, 'platform', '.fleet.yml');

  await createRepo(agentsDir);
  await createRepo(docsDir);
  await mkdir(path.dirname(includePath), { recursive: true });
  await writeFile(includePath, 'vessels: []\n', 'utf8');

  await writeFile(
    manifestPath,
    [
      'includes:',
      `  - path: ${includePath}`,
      '    name: platform',
      'crew:',
      '  assistants:',
      '    - claude',
      '    - opencode',
      '  agents: agents',
      'vessels:',
      '  - name: agents',
      '    remote: local',
      `    target: ${agentsDir}`,
      '  - name: docs',
      '    remote: git@example.com:org/docs.git',
      `    target: ${docsDir}`,
      '',
    ].join('\n'),
    'utf8',
  );

  await flagVessel({
    vessels: [
      { name: 'agents', target: agentsDir },
      { name: 'docs', target: docsDir },
    ],
    vesselArg: 'agents',
    remoteUrl: 'git@example.com:org/agents.git',
    manifestPath,
  });

  const manifest = await readFile(manifestPath, 'utf8');
  assert.match(manifest, /includes:\n  - path:/);
  assert.match(manifest, /crew:\n  assistants:\n    - claude\n    - opencode\n  agents: agents/);
  assert.match(manifest, /- name: docs\n    remote: git@example.com:org\/docs.git/);
  assert.match(manifest, /- name: agents\n    remote: git@example.com:org\/agents.git/);
});

test('flag warns on non-placeholder remote override', { concurrency: false }, async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const repoDir = path.join(root, 'api');
  const manifestPath = path.join(root, '.fleet.yml');
  await createRepo(repoDir);
  await writeFile(
    manifestPath,
    `vessels:\n  - name: api\n    remote: git@example.com:old/api.git\n    target: ${repoDir}\n`,
    'utf8',
  );

  const warnings = [];
  const previousWarn = console.warn;
  console.warn = (message) => {
    warnings.push(String(message));
  };

  try {
    await flagVessel({
      vessels: [{ name: 'api', target: repoDir }],
      vesselArg: 'api',
      remoteUrl: 'git@example.com:new/api.git',
      manifestPath,
    });
  } finally {
    console.warn = previousWarn;
  }

  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Overriding manifest remote/);
});

test('flag errors on missing vessel target directory', async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const repoDir = path.join(root, 'ghost');
  const manifestPath = path.join(root, '.fleet.yml');
  await writeFile(
    manifestPath,
    `vessels:\n  - name: ghost\n    remote: local\n    target: ${repoDir}\n`,
    'utf8',
  );

  await assert.rejects(
    () =>
      flagVessel({
        vessels: [{ name: 'ghost', target: repoDir }],
        vesselArg: 'ghost',
        remoteUrl: 'git@example.com:org/ghost.git',
        manifestPath,
      }),
    /Vessel target missing on disk/,
  );
});

test('flag errors on non-git directory', async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const repoDir = path.join(root, 'docs');
  const manifestPath = path.join(root, '.fleet.yml');
  await mkdir(repoDir, { recursive: true });
  await writeFile(
    manifestPath,
    `vessels:\n  - name: docs\n    remote: local\n    target: ${repoDir}\n`,
    'utf8',
  );

  await assert.rejects(
    () =>
      flagVessel({
        vessels: [{ name: 'docs', target: repoDir }],
        vesselArg: 'docs',
        remoteUrl: 'git@example.com:org/docs.git',
        manifestPath,
      }),
    /not a git repository/,
  );
});

test('flag rejects invalid remote URLs', async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const repoDir = path.join(root, 'api');
  const manifestPath = path.join(root, '.fleet.yml');
  await createRepo(repoDir);
  await writeFile(
    manifestPath,
    `vessels:\n  - name: api\n    remote: local\n    target: ${repoDir}\n`,
    'utf8',
  );

  await assert.rejects(
    () =>
      flagVessel({
        vessels: [{ name: 'api', target: repoDir }],
        vesselArg: 'api',
        remoteUrl: 'not a url',
        manifestPath,
      }),
    /valid git URL or file path/,
  );
});

test('cli vessel flag errors when URL is missing', { concurrency: false }, async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const manifestPath = path.join(root, '.fleet.yml');
  const repoDir = path.join(root, 'api');
  await createRepo(repoDir);
  await writeFile(
    manifestPath,
    `vessels:\n  - name: api\n    remote: local\n    target: ${repoDir}\n`,
    'utf8',
  );

  const result = await runCliWithArgs(['vessel', 'api', 'flag'], root);
  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /Usage: fleet vessel \[vessel\] flag <url> \[--push\]/);
});

test('flag auto-detects vessel from cwd', { concurrency: false }, async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const repoDir = path.join(root, 'agents');
  const nestedDir = path.join(repoDir, 'docs', 'notes');
  const manifestPath = path.join(root, '.fleet.yml');
  await createRepo(repoDir);
  await mkdir(nestedDir, { recursive: true });
  await writeFile(
    manifestPath,
    `vessels:\n  - name: agents\n    remote: local\n    target: ${repoDir}\n`,
    'utf8',
  );

  await flagVessel({
    vessels: [{ name: 'agents', target: repoDir }],
    vesselArg: null,
    remoteUrl: 'git@example.com:org/agents.git',
    cwd: nestedDir,
    manifestPath,
  });

  assert.equal(git(['remote', 'get-url', 'origin'], repoDir), 'git@example.com:org/agents.git');
});

test('flag with --push pushes to a bare remote', { concurrency: false }, async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const repoDir = path.join(root, 'agents');
  const bareDir = path.join(root, 'agents-remote.git');
  const manifestPath = path.join(root, '.fleet.yml');
  await createRepo(repoDir);
  execFileSync('git', ['init', '--bare', bareDir], { cwd: root, stdio: 'ignore' });
  await writeFile(
    manifestPath,
    `vessels:\n  - name: agents\n    remote: local\n    target: ${repoDir}\n`,
    'utf8',
  );

  await flagVessel({
    vessels: [{ name: 'agents', target: repoDir }],
    vesselArg: 'agents',
    remoteUrl: bareDir,
    push: true,
    manifestPath,
  });

  const branch = git(['branch', '--show-current'], repoDir);
  const pushedRef = git(['--git-dir', bareDir, 'rev-parse', '--verify', `refs/heads/${branch}`], root);
  assert.ok(pushedRef.length > 0);
});

test('flag with --push reports failure without rollback', { concurrency: false }, async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  const repoDir = path.join(root, 'agents');
  const failingRemoteUrl = 'ssh://127.0.0.1:1/does-not-exist.git';
  const manifestPath = path.join(root, '.fleet.yml');

  await createRepo(repoDir);
  await writeFile(
    manifestPath,
    `vessels:\n  - name: agents\n    remote: local\n    target: ${repoDir}\n`,
    'utf8',
  );

  const previousExitCode = process.exitCode;
  process.exitCode = undefined;
  const errors = [];
  const previousError = console.error;
  console.error = (message) => {
    errors.push(String(message));
  };

  try {
    const result = await flagVessel({
      vessels: [{ name: 'agents', target: repoDir }],
      vesselArg: 'agents',
      remoteUrl: failingRemoteUrl,
      push: true,
      manifestPath,
    });
    assert.equal(result.pushed, false);
    assert.ok(result.pushError);
    assert.equal(process.exitCode, 1);
  } finally {
    console.error = previousError;
    process.exitCode = previousExitCode;
  }

  const manifest = await readFile(manifestPath, 'utf8');
  assert.match(manifest, /remote: ssh:\/\/127.0.0.1:1\/does-not-exist.git/);
  assert.equal(git(['remote', 'get-url', 'origin'], repoDir), failingRemoteUrl);
  assert.match(errors.join('\n'), /Push failed/);
});

test('fleet help vessel lists flag subcommand', { concurrency: false }, async () => {
  const root = await createTempDir('fleet-vessel-flag-');
  await writeFile(path.join(root, '.fleet.yml'), 'vessels: []\n', 'utf8');

  const result = await runCliWithArgs(['help', 'vessel'], root);
  assert.equal(result.exitCode, 0);
  assert.match(result.stdout, /fleet vessel \[vessel\] flag <url> \[--push\]/);
  assert.match(result.stdout, /fleet vessel \[vessel\] backlog/);
});
