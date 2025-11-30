import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  computeBacklogDigest,
  getBacklogCachePath,
  loadBacklogCache,
  makeCacheKey,
  saveBacklogCache,
  isCacheEntryValid,
  hoursToMs,
} from '../src/lib/backlog-cache.js';

function sampleVessel(root) {
  return { name: 'app', target: root };
}

test('computeBacklogDigest counts files in backlog/tasks', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fleet-cache-'));
  const tasksDir = path.join(dir, 'backlog', 'tasks');
  await mkdir(tasksDir, { recursive: true });
  await writeFile(path.join(tasksDir, '1.md'), '- task', 'utf8');
  await writeFile(path.join(tasksDir, '2.md'), '- task', 'utf8');

  const digest = await computeBacklogDigest(sampleVessel(dir));
  assert.equal(digest.value, 2);
});

test('load/save backlog cache round-trips entries', async () => {
  const cachePath = path.join(await mkdtemp(path.join(os.tmpdir(), 'fleet-cache-')), 'cache.json');
  const cache = { version: 1, entries: {} };
  const vessel = sampleVessel('/tmp/project');
  cache.entries[makeCacheKey(vessel)] = {
    counts: { toDo: 2, inProgress: 1, done: 0 },
    digest: { type: 'file-count', value: 3 },
    fetchedAt: Date.now(),
    lines: ['To Do: demo'],
  };
  await saveBacklogCache(cache, cachePath);
  const loaded = await loadBacklogCache(cachePath);
  assert.equal(loaded.entries[makeCacheKey(vessel)].counts.toDo, 2);
});

test('isCacheEntryValid respects digest and ttl', () => {
  const entry = {
    counts: { toDo: 1, inProgress: 0, done: 0 },
    digest: { type: 'file-count', value: 1 },
    fetchedAt: Date.now(),
  };
  assert.equal(isCacheEntryValid(entry, 1, hoursToMs(1)), true);
  assert.equal(isCacheEntryValid(entry, 2, hoursToMs(1)), false);
  entry.fetchedAt = Date.now() - hoursToMs(2);
  assert.equal(isCacheEntryValid(entry, 1, hoursToMs(1)), false);
});
