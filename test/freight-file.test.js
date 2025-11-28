import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, stat as fsStat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  TaskState,
  appendTask,
  ensureFreightFile,
  loadFreightFile,
  parseFreight,
  removeTask,
  serializeFreightLines,
  updateTaskState,
  writeFreightFile,
} from '../src/lib/freight-file.js';

async function tempDir() {
  return mkdtemp(path.join(os.tmpdir(), 'fleet-freight-'));
}

test('parses freight markdown states and preserves non-checkbox lines', () => {
  const sample = '- [ ] open task\n- [~] wip task\r\n- [x] done task\nNotes line\n';
  const { tasks, lines } = parseFreight(sample);

  assert.equal(tasks.length, 3);
  assert.equal(tasks[0].state, TaskState.OPEN);
  assert.equal(tasks[1].state, TaskState.IN_PROGRESS);
  assert.equal(tasks[2].state, TaskState.DONE);
  assert.equal(tasks[2].lineNumber, 3);

  const otherLines = lines.filter((line) => line.kind === 'other');
  assert.equal(otherLines.length, 1);
  assert.equal(otherLines[0].raw, 'Notes line');
});

test('append, update, and remove freight tasks keep order', () => {
  const initial = parseFreight('- [ ] first task\n');
  const appended = appendTask(initial.lines, 'second task');
  assert.equal(appended.lineNumber, 2);

  const progressed = updateTaskState(appended.lines, 1, TaskState.IN_PROGRESS);
  assert.equal(progressed.updated?.state, TaskState.IN_PROGRESS);
  assert.equal(progressed.lines[0].raw.includes('[~]'), true);

  const removed = removeTask(progressed.lines, 1);
  assert.equal(removed.removed?.text, 'first task');
  const output = serializeFreightLines(removed.lines);
  assert.match(output, /second task/);
  assert.doesNotMatch(output, /first task/);
});

test('writeFreightFile preserves permissions and updates content atomically', async () => {
  const dir = await tempDir();
  const freightPath = path.join(dir, 'FREIGHT.md');
  await writeFile(freightPath, '- [ ] ship supplies\n', { mode: 0o755 });

  const loaded = await loadFreightFile(freightPath);
  const updated = updateTaskState(loaded.lines, 1, TaskState.DONE);
  await writeFreightFile(freightPath, updated.lines, { stats: loaded.stats });

  const finalStats = await fsStat(freightPath);
  assert.equal(finalStats.mode & 0o777, loaded.stats.mode & 0o777);

  const content = await readFile(freightPath, 'utf8');
  assert.equal(content.includes('- [x] ship supplies'), true);
});

test('ensureFreightFile creates empty flat file when missing', async () => {
  const dir = await tempDir();
  const freightPath = path.join(dir, 'FREIGHT.md');

  const created = await ensureFreightFile({ freightPath });
  assert.equal(created.exists, true);

  const content = await readFile(freightPath, 'utf8');
  assert.equal(content, '');
});
