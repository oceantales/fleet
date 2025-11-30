import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runBacklogPlain, streamBacklogCommand, summarizeOpenBacklogCounts } from '../src/lib/backlog.js';
import { createBacklogStubScript } from './helpers/backlog-stub.js';

function parseLogFile(contents) {
  const lines = contents.trim().split('\n');
  const argsLine = lines.find((line) => line.startsWith('args:')) ?? 'args:';
  const cwdLine = lines.find((line) => line.startsWith('cwd:')) ?? 'cwd:';
  const args = argsLine.slice('args:'.length).trim();
  return {
    args: args.length > 0 ? args.split(' ') : [],
    cwd: cwdLine.slice('cwd:'.length).trim(),
  };
}

async function configureStubEnv({ stdout = '', stderr = null, exitCode = '0', logPath }) {
  const { binPath } = await createBacklogStubScript();
  const previous = {
    bin: process.env.BACKLOG_BIN,
    stdout: process.env.BACKLOG_STUB_STDOUT,
    stderr: process.env.BACKLOG_STUB_STDERR,
    log: process.env.BACKLOG_STUB_LOG,
    exit: process.env.BACKLOG_STUB_EXIT,
  };
  process.env.BACKLOG_BIN = binPath;
  process.env.BACKLOG_STUB_STDOUT = stdout;
  if (stderr) process.env.BACKLOG_STUB_STDERR = stderr;
  else delete process.env.BACKLOG_STUB_STDERR;
  if (logPath) process.env.BACKLOG_STUB_LOG = logPath;
  else delete process.env.BACKLOG_STUB_LOG;
  process.env.BACKLOG_STUB_EXIT = exitCode;

  return () => {
    if (previous.bin === undefined) delete process.env.BACKLOG_BIN;
    else process.env.BACKLOG_BIN = previous.bin;
    if (previous.stdout === undefined) delete process.env.BACKLOG_STUB_STDOUT;
    else process.env.BACKLOG_STUB_STDOUT = previous.stdout;
    if (previous.stderr === undefined) delete process.env.BACKLOG_STUB_STDERR;
    else process.env.BACKLOG_STUB_STDERR = previous.stderr;
    if (previous.log === undefined) delete process.env.BACKLOG_STUB_LOG;
    else process.env.BACKLOG_STUB_LOG = previous.log;
    if (previous.exit === undefined) delete process.env.BACKLOG_STUB_EXIT;
    else process.env.BACKLOG_STUB_EXIT = previous.exit;
  };
}

test('summarizeOpenBacklogCounts tallies To Do and In Progress lines', () => {
  const output = `To Do:
  [HIGH] Setup project
  [MEDIUM] Review docs

In Progress:
  [LOW] Polish UI

Done:
  [HIGH] Draft design`;
  const counts = summarizeOpenBacklogCounts(output);
  assert.equal(counts.toDo, 2);
  assert.equal(counts.inProgress, 1);
  assert.equal(counts.done, 1);
});

test('summarizeOpenBacklogCounts handles inline section entries', () => {
  const output = 'To Do: [HIGH] Single task\nIn Progress: No tasks found.';
  const counts = summarizeOpenBacklogCounts(output);
  assert.equal(counts.toDo, 1);
  assert.equal(counts.inProgress, 0);
  assert.equal(counts.done, 0);
});

test('runBacklogPlain executes the stub backlog binary', { concurrency: false }, async () => {
  const logDir = await mkdtemp(path.join(os.tmpdir(), 'fleet-backlog-log-'));
  const logPath = path.join(logDir, 'log.txt');
  const restore = await configureStubEnv({ stdout: 'To Do: demo task', logPath });

  try {
    const result = await runBacklogPlain(['tasks', 'list', '--plain'], { cwd: os.tmpdir() });
    assert.match(result.stdout, /demo task/);

    const logged = parseLogFile(await readFile(logPath, 'utf8'));
    assert.deepEqual(logged.args, ['tasks', 'list', '--plain']);
    assert.equal(logged.cwd, os.tmpdir());
  } finally {
    restore();
  }
});

test('runBacklogPlain surfaces stderr output on failure', { concurrency: false }, async () => {
  const restore = await configureStubEnv({ stderr: 'mock failure', exitCode: '3' });
  try {
    await assert.rejects(() => runBacklogPlain(['tasks', 'list'], { cwd: os.tmpdir() }), /mock failure/);
  } finally {
    restore();
  }
});

test('streamBacklogCommand propagates exit codes', { concurrency: false }, async () => {
  const restore = await configureStubEnv({ exitCode: '5' });
  try {
    const code = await streamBacklogCommand([], { cwd: os.tmpdir() });
    assert.equal(code, 5);
  } finally {
    restore();
  }
});
