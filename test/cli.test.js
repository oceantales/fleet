import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');
let runCounter = 0;

async function runCliWithArgs(args) {
  const previousArgv = process.argv;
  const previousLog = console.log;
  let output = '';
  process.argv = ['node', 'fleet', ...args];
  console.log = (...messages) => {
    output += `${messages.join(' ')}\n`;
  };

  try {
    runCounter += 1;
    const moduleUrl = new URL(`../src/cli.js?test=${runCounter}`, import.meta.url);
    await import(moduleUrl);
  } finally {
    process.argv = previousArgv;
    console.log = previousLog;
  }

  return output.trim();
}

async function runCliWithArgsDetailed(args, cwd) {
  const previousArgv = process.argv;
  const previousLog = console.log;
  const previousError = console.error;
  const previousExitCode = process.exitCode;
  const previousCwd = process.cwd();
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
  process.chdir(cwd);

  try {
    runCounter += 1;
    const moduleUrl = new URL(`../src/cli.js?test=${runCounter}`, import.meta.url);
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
    process.exitCode = previousExitCode;
  }
}

test('fleet version reports the package version', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['version']);
  assert.equal(output, `fleet v${pkg.version}`);
});

test('fleet ensign prints the declared ensign and reports absence', { concurrency: false }, async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-cli-'));
  await writeFile(path.join(tempDir, '.fleet.yml'), 'ensign: bh\nvessels: []\n', 'utf8');

  const declared = await runCliWithArgsDetailed(['ensign'], tempDir);
  assert.equal(declared.exitCode, 0);
  assert.equal(declared.stdout, 'bh');
  assert.equal(declared.stderr, '');

  await writeFile(path.join(tempDir, '.fleet.yml'), 'vessels: []\n', 'utf8');
  const absent = await runCliWithArgsDetailed(['ensign'], tempDir);
  assert.equal(absent.exitCode, 1);
  assert.equal(absent.stdout, '');
  assert.match(absent.stderr, /declares no ensign/);
  assert.ok(absent.stderr.includes(path.join(tempDir, '.fleet.yml')));
  assert.match(absent.stderr, /ensign: my-fleet/);
  assert.match(absent.stderr, /lowercase slug/);
});

test('fleet ensign help describes its declared-only semantics', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['ensign', '--help']);
  assert.match(output, /fleet ensign/);
  assert.match(output, /declares no ensign/);
});

test('legacy --version flag still works', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['--version']);
  assert.equal(output, `fleet v${pkg.version}`);
});

test('fleet acquire -h prints command-specific help', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['acquire', '-h']);
  assert.match(output, /fleet acquire <remote\|path> \[target\]/);
  assert.match(output, /remote hub or existing vessel berth/i);
});

test('fleet crew shows namespace help', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['crew']);
  assert.match(output, /fleet crew <subcommand> \[options\]/);
  assert.match(output, /init\s+Scaffold and acquire an agents vessel/);
  assert.match(output, /muster\s+Distribute crew files/);
});

test('fleet crew init --help shows crew-init usage', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['crew', 'init', '--help']);
  assert.match(output, /fleet crew init \[--name <name>\] \[--target <path>\]/);
  assert.match(output, /default: agents/);
});

test('fleet crew muster --help shows fit-out flag', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['crew', 'muster', '--help']);
  assert.match(output, /--fit-out/);
  assert.match(output, /Fit out missing per-vessel crew stubs/);
});

test('fleet status help includes verbose flag', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['status', '--help']);
  assert.match(output, /-v, --verbose\s+Add target and remote lines for each vessel\./);
});

test('fleet status help documents independent shadow visibility', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['status', '--help']);
  assert.match(output, /--with-shadow\s+Include shadows; combine with --all to show clean shadows\./);
});

test('fleet status parses --with-shadow with --all and rejects unknown options', { concurrency: false }, async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-cli-'));
  await writeFile(
    path.join(tempDir, '.fleet.yml'),
    [
      'vessels:',
      '  - name: ordinary',
      '    remote: git@example.com:ordinary.git',
      '  - name: support-index',
      '    remote: git@example.com:support-index.git',
      '    shadow: true',
      '',
    ].join('\n'),
    'utf8',
  );

  const visible = await runCliWithArgsDetailed(['status', '--all'], tempDir);
  assert.equal(visible.exitCode, 0);
  assert.match(visible.stdout, /ordinary/);
  assert.doesNotMatch(visible.stdout, /support-index/);

  const withShadow = await runCliWithArgsDetailed(
    ['status', '--with-shadow', '--all'],
    tempDir,
  );
  assert.equal(withShadow.exitCode, 0);
  assert.match(withShadow.stdout, /ordinary/);
  assert.match(withShadow.stdout, /support-index/);

  const unknown = await runCliWithArgsDetailed(['status', '--unknown'], tempDir);
  assert.equal(unknown.exitCode, 1);
  assert.match(unknown.stderr, /Unknown option for status: --unknown/);
});

test('fleet update help includes align-flags options', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['update', '--help']);
  assert.match(output, /fleet update \[--align-flags\] \[--dry-run\] \[--yes\]/);
  assert.match(output, /--align-flags\s+Reflag mismatching local origins/);
});

test('fleet update rejects dry-run without align-flags', { concurrency: false }, async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-cli-'));
  await writeFile(path.join(tempDir, '.fleet.yml'), 'vessels: []\n', 'utf8');

  const result = await runCliWithArgsDetailed(['update', '--dry-run'], tempDir);

  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /--dry-run and --yes require --align-flags/);
});

test('fleet vessel commission --help shows usage', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['vessel', 'commission', '--help']);
  assert.match(output, /fleet vessel \[vessel\] commission/);
  assert.match(output, /bootstrap script/);
});

test('fleet vessel sail --help shows usage', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['vessel', 'sail', '--help']);
  assert.match(output, /fleet vessel \[vessel\] sail/);
  assert.match(output, /start script/);
});

test('fleet vessel anchor --help shows usage', { concurrency: false }, async () => {
  const output = await runCliWithArgs(['vessel', 'anchor', '--help']);
  assert.match(output, /fleet vessel \[vessel\] anchor/);
  assert.match(output, /stop script/);
});

test('fleet acquire --fleet accepts positional directory path', { concurrency: false }, async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-cli-'));
  const baseDir = path.join(tempDir, 'base');
  const subFleetDir = path.join(baseDir, 'sub');
  await mkdir(subFleetDir, { recursive: true });
  await writeFile(path.join(baseDir, '.fleet.yml'), 'vessels: []\n', 'utf8');
  await writeFile(path.join(subFleetDir, '.fleet.yml'), 'vessels: []\n', 'utf8');

  const result = await runCliWithArgsDetailed(['acquire', '--fleet', '--name=b', 'sub/'], baseDir);

  assert.equal(result.exitCode, 0);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /Included sub-fleet b/);
});

test('fleet flagship bearings outside any fleet reports legacy topology', { concurrency: false }, async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-cli-'));

  const result = await runCliWithArgsDetailed(['flagship', 'bearings'], tempDir);

  assert.equal(result.exitCode, 0);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), {
    mode: 'legacy',
    base_root: null,
    overlay_root: null,
    flagship_vessel: null,
  });
});
