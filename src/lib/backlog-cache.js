import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const CACHE_VERSION = 1;
const DEFAULT_TTL_HOURS = 8;

export function getBacklogCachePath() {
  return path.join(os.homedir(), '.cache', 'fleet', 'backlog-counts.json');
}

export function getDefaultBacklogTtlHours() {
  return DEFAULT_TTL_HOURS;
}

export async function loadBacklogCache(cachePath = getBacklogCachePath()) {
  try {
    const raw = await readFile(cachePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return emptyCache();
    if (parsed.version !== CACHE_VERSION || typeof parsed.entries !== 'object') {
      return emptyCache();
    }
    return parsed;
  } catch {
    return emptyCache();
  }
}

export async function saveBacklogCache(cache, cachePath = getBacklogCachePath()) {
  const dir = path.dirname(cachePath);
  await mkdir(dir, { recursive: true });
  const payload = JSON.stringify(cache, null, 2);
  await writeFile(cachePath, payload, 'utf8');
}

export function makeCacheKey(vessel) {
  return path.resolve(vessel.target);
}

export function isCacheEntryValid(entry, digestValue, ttlMs) {
  if (!entry) return false;
  if (!entry.digest || entry.digest.value !== digestValue) return false;
  if (!entry.fetchedAt) return false;
  return Date.now() - entry.fetchedAt <= ttlMs;
}

export async function computeBacklogDigest(vessel, { digestProvider } = {}) {
  const provider = digestProvider ?? defaultDigestProvider;
  return provider(vessel);
}

async function defaultDigestProvider(vessel) {
  const tasksDir = path.join(vessel.target, 'backlog', 'tasks');
  try {
    const entries = await readdir(tasksDir, { withFileTypes: true });
    const files = entries.filter((dirent) => dirent.isFile()).length;
    const dirStats = await stat(tasksDir);
    return { type: 'file-count', value: files, mtimeMs: dirStats.mtimeMs };
  } catch {
    return { type: 'file-count', value: 0, mtimeMs: 0 };
  }
}

function emptyCache() {
  return { version: CACHE_VERSION, entries: {} };
}

export function hoursToMs(hours) {
  return hours * 60 * 60 * 1000;
}
