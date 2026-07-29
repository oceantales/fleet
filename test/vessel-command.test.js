import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, mkdir, writeFile, chmod } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runVesselBacklog, runVesselScript } from '../src/commands/vessel.js';
import { createBacklogStubScript } from './helpers/backlog-stub.js';

function parseLogRecord(contents) {
  const lines = contents.trim().split('\n');
  const argsLine = lines.find((line) => line.startsWith('args:')) ?? 'args:';
  const cwdLine = lines.find((line) => line.startsWith('cwd:')) ?? 'cwd:';
  const args = argsLine.slice('args:'.length).trim();
  return {
    args: args.length > 0 ? args.split(' ') : [],
    cwd: cwdLine.slice('cwd:'.length).trim(),
  };
}

async function setupStubEnv({ stdout = '', exitCode = '0', logPath }) {
  const { binPath } = await createBacklogStubScript();
  const previous = {
    bin: process.env.BACKLOG_BIN,
    stdout: process.env.BACKLOG_STUB_STDOUT,
    log: process.env.BACKLOG_STUB_LOG,
    exit: process.env.BACKLOG_STUB_EXIT,
  };
  process.env.BACKLOG_BIN = binPath;
  process.env.BACKLOG_STUB_STDOUT = stdout;
  if (logPath) {
    process.env.BACKLOG_STUB_LOG = logPath;
  } else {
    delete process.env.BACKLOG_STUB_LOG;
  }
  process.env.BACKLOG_STUB_EXIT = exitCode;
  return previous;
}

function restoreStubEnv(previous) {
  if (previous.bin === undefined) delete process.env.BACKLOG_BIN;
  else process.env.BACKLOG_BIN = previous.bin;
  if (previous.stdout === undefined) delete process.env.BACKLOG_STUB_STDOUT;
  else process.env.BACKLOG_STUB_STDOUT = previous.stdout;
  if (previous.log === undefined) delete process.env.BACKLOG_STUB_LOG;
  else process.env.BACKLOG_STUB_LOG = previous.log;
  if (previous.exit === undefined) delete process.env.BACKLOG_STUB_EXIT;
  else process.env.BACKLOG_STUB_EXIT = previous.exit;
}

test('runVesselBacklog executes backlog inside the explicit vessel', { concurrency: false }, async () => {
  const vesselDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-vessel-'));
  const logPath = path.join(vesselDir, 'args.json');
  const previousEnv = await setupStubEnv({ logPath });

  try {
    const result = await runVesselBacklog({
      vessels: [{ name: 'api', target: vesselDir }],
      vesselArg: 'api',
      backlogArgs: ['tasks', 'list', '--plain'],
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.vessel.name, 'api');

    const logged = parseLogRecord(await readFile(logPath, 'utf8'));
    assert.deepEqual(logged.args, ['tasks', 'list', '--plain']);
    assert.equal(logged.cwd, vesselDir);
  } finally {
    restoreStubEnv(previousEnv);
  }
});

test('runVesselBacklog auto-detects vessel from cwd', { concurrency: false }, async () => {
  const vesselDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-vessel-'));
  const previousEnv = await setupStubEnv({});
  try {
    const result = await runVesselBacklog({
      vessels: [{ name: 'web', target: vesselDir }],
      vesselArg: null,
      backlogArgs: ['tasks', 'list'],
      cwd: vesselDir,
    });
    assert.equal(result.vessel.name, 'web');
  } finally {
    restoreStubEnv(previousEnv);
  }
});

test('runVesselBacklog reports missing vessel names', async () => {
  await assert.rejects(
    () =>
      runVesselBacklog({
        vessels: [{ name: 'docs', target: '/tmp/nowhere' }],
        vesselArg: 'unknown',
        backlogArgs: [],
      }),
    /Vessel 'unknown' not found/,
  );
});

test('runVesselBacklog aborts when target directory missing', async () => {
  const vesselDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-vessel-'));
  await rm(vesselDir, { recursive: true, force: true });
  await assert.rejects(
    () =>
      runVesselBacklog({
        vessels: [{ name: 'ghost', target: vesselDir }],
        vesselArg: 'ghost',
        backlogArgs: [],
      }),
    /Vessel target missing/,
  );
});

test('runVesselBacklog propagates non-zero exit codes', { concurrency: false }, async () => {
  const vesselDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-vessel-'));
  const previousEnv = await setupStubEnv({ exitCode: '7' });
  try {
    const result = await runVesselBacklog({
      vessels: [{ name: 'api', target: vesselDir }],
      vesselArg: 'api',
      backlogArgs: [],
    });
    assert.equal(result.exitCode, 7);
  } finally {
    restoreStubEnv(previousEnv);
  }
});

test('runVesselScript runs default bootstrap script', { concurrency: false }, async () => {
  const vesselDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-vessel-'));
  const binDir = path.join(vesselDir, 'bin');
  await mkdir(binDir, { recursive: true });
  const scriptPath = path.join(binDir, 'bootstrap');
  await writeFile(scriptPath, '#!/bin/sh\necho "bootstrapped"\n', 'utf8');
  await chmod(scriptPath, 0o755);

  const result = await runVesselScript({
    vessels: [{ name: 'app', target: vesselDir, shadow: true }],
    vesselArg: 'app',
    scriptName: 'bootstrap',
  });
  assert.equal(result.exitCode, 0);
  assert.equal(result.vessel.name, 'app');
});

test('runVesselScript uses vessel-level script override', { concurrency: false }, async () => {
  const vesselDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-vessel-'));
  const scriptPath = path.join(vesselDir, 'custom-start');
  await writeFile(scriptPath, '#!/bin/sh\necho "custom"\n', 'utf8');
  await chmod(scriptPath, 0o755);

  const result = await runVesselScript({
    vessels: [{ name: 'app', target: vesselDir, scripts: { start: './custom-start' } }],
    vesselArg: 'app',
    scriptName: 'start',
  });
  assert.equal(result.exitCode, 0);
});

test('runVesselScript supports array command form', { concurrency: false }, async () => {
  const vesselDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-vessel-'));

  const result = await runVesselScript({
    vessels: [{ name: 'app', target: vesselDir, scripts: { stop: ['sh', '-c', 'exit 0'] } }],
    vesselArg: 'app',
    scriptName: 'stop',
  });
  assert.equal(result.exitCode, 0);
});

test('runVesselScript propagates non-zero exit codes', { concurrency: false }, async () => {
  const vesselDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-vessel-'));

  const result = await runVesselScript({
    vessels: [{ name: 'app', target: vesselDir, scripts: { start: ['sh', '-c', 'exit 3'] } }],
    vesselArg: 'app',
    scriptName: 'start',
  });
  assert.equal(result.exitCode, 3);
});

test('runVesselScript returns shell exit code when default script is missing', async () => {
  const vesselDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-vessel-'));

  const result = await runVesselScript({
    vessels: [{ name: 'app', target: vesselDir }],
    vesselArg: 'app',
    scriptName: 'bootstrap',
  });
  assert.equal(result.exitCode, 127);
});

test('runVesselScript auto-detects vessel from cwd', { concurrency: false }, async () => {
  const vesselDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-vessel-'));
  const binDir = path.join(vesselDir, 'bin');
  await mkdir(binDir, { recursive: true });
  const scriptPath = path.join(binDir, 'start');
  await writeFile(scriptPath, '#!/bin/sh\necho "sailed"\n', 'utf8');
  await chmod(scriptPath, 0o755);

  const result = await runVesselScript({
    vessels: [{ name: 'web', target: vesselDir }],
    vesselArg: null,
    scriptName: 'start',
    cwd: vesselDir,
  });
  assert.equal(result.vessel.name, 'web');
});
