import { access, lstat, readdir, readlink } from 'fs/promises';
import path from 'path';
import os from 'os';
import { FleetConfigError } from '../lib/config.js';
import { constants } from 'fs';
import { getGitStatusSummary } from '../lib/git.js';
import { expandHomePath } from '../lib/paths.js';
import {
  computeBacklogDigest,
  getBacklogCachePath,
  getDefaultBacklogTtlHours,
  hoursToMs,
  isCacheEntryValid,
  loadBacklogCache,
  makeCacheKey,
  saveBacklogCache,
} from '../lib/backlog-cache.js';
import { Spinner } from '../lib/spinner.js';
import { runBacklogPlain, summarizeOpenBacklogCounts } from '../lib/backlog.js';
import { parseAgentFileName, resolveCrewForVessel } from '../lib/crew.js';

const DEFAULT_REBASE_REF = 'origin/main';
const BACKLOG_LIST_ARGS = ['tasks', 'list', '--plain'];

async function exists(dirPath) {
  try {
    await access(dirPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function createStyles({ forceColors = false } = {}) {
  const disabled = !forceColors && (!process.stdout.isTTY || 'NO_COLOR' in process.env);

  const wrap = (open, close) => (text) => {
    if (disabled) {
      return text;
    }
    return `\u001b[${open}m${text}\u001b[${close}m`;
  };

  return {
    bold: wrap(1, 22),
    dim: wrap(2, 22),
    green: wrap(32, 39),
    yellow: wrap(33, 39),
    red: wrap(31, 39),
    cyan: wrap(36, 39),
  };
}

function formatMissingLine(vessel, styles) {
  return `${styles.bold(vessel.name)}: ${styles.red('missing (not cloned)')}`;
}

function formatCrewStateLabel(state, styles) {
  if (state === 'unconfigured') {
    const dim = styles.dim ?? ((text) => text);
    return dim('unconfigured');
  }
  if (state === 'mustered') {
    return styles.green('mustered');
  }
  if (state === 'stale') {
    return styles.yellow('stale');
  }
  const dim = styles.dim ?? ((text) => text);
  return dim('not mustered');
}

function formatStatusLine({ vessel, summary, styles, showAll, showRebase, crewInfo }) {
  const vesselName = styles.bold(vessel.name);
  const branchText = summary.branch ? ` on ${styles.cyan(summary.branch)}` : '';
  const prefix = `${vesselName}${branchText}`;

  const parts = [];
  if (summary.isClean) {
    parts.push(styles.green('clean'));
  } else {
    const dirtyBits = [];
    if (summary.staged > 0) dirtyBits.push(`${summary.staged} staged`);
    if (summary.unstaged > 0) dirtyBits.push(`${summary.unstaged} unstaged`);
    const detail = dirtyBits.length > 0 ? `dirty (${dirtyBits.join(', ')})` : 'dirty';
    parts.push(styles.yellow(detail));
  }

  if (summary.sync) {
    const { ref, exists, isInSync, ahead, behind } = summary.sync;
    if (!ref) {
      parts.push(styles.yellow('no tracking branch configured'));
    } else if (!exists) {
      parts.push(styles.yellow(`${ref} unavailable`));
    } else if (!isInSync) {
      const divergence = [];
      if (ahead > 0) {
        divergence.push(`ahead ${ahead}`);
      }
      if (behind > 0) {
        divergence.push(`behind ${behind}`);
      }
      const detail = divergence.length > 0 ? divergence.join(', ') : 'out of sync';
      parts.push(styles.yellow(`${detail} vs ${ref}`));
    } else if (showAll) {
      parts.push(styles.cyan(`in sync with ${ref}`));
    }
  }

  if (showRebase && summary.rebase) {
    const { status, baseRef, reason } = summary.rebase;
    if (status === 'needs') {
      parts.push(styles.yellow(`needs rebase onto ${baseRef}`));
    } else if (status === 'unknown') {
      const detail = reason === 'missing-base' ? `${baseRef} unavailable` : 'unable to determine rebase status';
      parts.push(styles.red(`rebase baseline ${detail}`));
    } else if (showAll) {
      parts.push(styles.cyan(`contains ${baseRef}`));
    }
  }

  if (crewInfo) {
    if (!crewInfo.configured) {
      const stateLabel = formatCrewStateLabel('unconfigured', styles);
      parts.push(`crew ${stateLabel}`);
    } else {
      const stateLabel = formatCrewStateLabel(crewInfo.state, styles);
      parts.push(
        `crew ${stateLabel} (${crewInfo.assistantCount} assistants; logbooks ${crewInfo.existingLogbooks}/${crewInfo.logbookCount})`,
      );
    }
  }

  return `${prefix}: ${parts.join('; ')}`;
}

function addExpectedLink(linkMap, targetPath, sourcePath) {
  if (!linkMap.has(targetPath)) {
    linkMap.set(targetPath, sourcePath);
  }
}

async function listDirectoryEntries(dirPath) {
  if (!(await exists(dirPath))) {
    return [];
  }

  try {
    return await readdir(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }
}

async function collectExpectedCrewLinks(vessel, crew) {
  const expectedLinks = new Map();

  for (const sourceDir of crew.agents) {
    const entries = await listDirectoryEntries(sourceDir);
    for (const entry of entries) {
      if (!entry.isFile()) {
        continue;
      }

      const parsed = parseAgentFileName(entry.name, crew.assistants);
      if (!parsed) {
        continue;
      }
      if (parsed.unknownAssistant) {
        continue;
      }

      const sourcePath = path.join(sourceDir, entry.name);
      const assistants = parsed.assistant ? [parsed.assistant] : crew.assistants;
      for (const assistant of assistants) {
        addExpectedLink(
          expectedLinks,
          path.join(vessel.target, `.${assistant}`, 'agents', `${parsed.baseName}.md`),
          sourcePath,
        );
      }
    }
  }

  for (const sourceDir of crew.commands) {
    const entries = await listDirectoryEntries(sourceDir);
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) {
        continue;
      }

      const sourcePath = path.join(sourceDir, entry.name);
      for (const assistant of crew.assistants) {
        addExpectedLink(
          expectedLinks,
          path.join(vessel.target, `.${assistant}`, 'commands', entry.name),
          sourcePath,
        );
      }
    }
  }

  for (const sourceDir of crew.skills) {
    const entries = await listDirectoryEntries(sourceDir);
    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }

      const sourcePath = path.join(sourceDir, entry.name);
      for (const assistant of crew.assistants) {
        if (assistant === 'hermes') {
          continue;
        }
        addExpectedLink(
          expectedLinks,
          path.join(vessel.target, `.${assistant}`, 'skills', entry.name),
          sourcePath,
        );
      }
    }
  }

  if (crew.agents_md) {
    addExpectedLink(expectedLinks, path.join(vessel.target, 'AGENTS.md'), crew.agents_md);
  }
  if (crew.claude_md) {
    addExpectedLink(expectedLinks, path.join(vessel.target, 'CLAUDE.md'), crew.claude_md);
  }
  for (const [cargoName, cargoEntry] of Object.entries(crew.cargo || {})) {
    const cargoSource = cargoEntry.source ?? cargoEntry;
    const cargoTarget = cargoEntry.target ?? cargoName;
    addExpectedLink(expectedLinks, path.join(vessel.target, cargoTarget), cargoSource);
  }

  return expectedLinks;
}

async function inspectExpectedSymlink(targetPath, sourcePath) {
  try {
    const targetStat = await lstat(targetPath);
    if (!targetStat.isSymbolicLink()) {
      return { found: true, correct: false };
    }

    const linkValue = await readlink(targetPath);
    const resolvedLink = path.isAbsolute(linkValue)
      ? path.resolve(linkValue)
      : path.resolve(path.dirname(targetPath), linkValue);
    const resolvedSource = path.resolve(sourcePath);
    return { found: true, correct: resolvedLink === resolvedSource };
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return { found: false, correct: false };
    }
    throw error;
  }
}

/**
 * Inspect a vessel workspace for crew distribution state.
 * @param {object} vessel
 * @param {{fleetCrew?: object|null}} [options]
 * @returns {Promise<{configured:boolean,state:string,assistantCount:number,logbookCount:number,existingLogbooks:number,expectedSymlinks:number}>}
 */
export async function detectCrewState(vessel, { fleetCrew = null } = {}) {
  const crewContext = vessel.fleetCrew ?? fleetCrew;
  const hasCrewConfig = Boolean(crewContext || vessel.crew);
  if (!hasCrewConfig) {
    return {
      configured: false,
      state: 'unconfigured',
      assistantCount: 0,
      logbookCount: 0,
      existingLogbooks: 0,
      expectedSymlinks: 0,
    };
  }

  const crew = resolveCrewForVessel(crewContext, vessel.crew, [], vessel.name);
  const expectedLinks = await collectExpectedCrewLinks(vessel, crew);

  let foundSymlinks = 0;
  let correctSymlinks = 0;
  for (const [targetPath, sourcePath] of expectedLinks.entries()) {
    const status = await inspectExpectedSymlink(targetPath, sourcePath);
    if (status.found) {
      foundSymlinks += 1;
    }
    if (status.correct) {
      correctSymlinks += 1;
    }
  }

  const expectedSymlinks = expectedLinks.size;
  let state = 'mustered';
  if (expectedSymlinks > 0) {
    if (correctSymlinks === expectedSymlinks) {
      state = 'mustered';
    } else if (foundSymlinks === 0) {
      state = 'not mustered';
    } else {
      state = 'stale';
    }
  }

  let existingLogbooks = 0;
  for (const logbookPath of crew.logbooks) {
    if (await exists(path.join(vessel.target, logbookPath))) {
      existingLogbooks += 1;
    }
  }

  return {
    configured: true,
    state,
    assistantCount: crew.assistants.length,
    logbookCount: crew.logbooks.length,
    existingLogbooks,
    expectedSymlinks,
  };
}

/**
 * Print fleet status lines (optionally with crew and backlog summaries).
 * @param {Array<object>} vessels
 * @param {object} [options]
 * @returns {Promise<void>}
 */
export async function reportStatus(
  vessels,
  {
    showAll = false,
    showRebase = false,
    verbose = false,
    deep = false,
    forceColors = false,
    rootManifestPath,
    targetArg,
    manifestGraph,
    withShadow = false,
    showCrew = false,
    fleetCrew = null,
    backlog = { showSections: false },
  } = {},
) {
  const styles = createStyles({ forceColors });
  const cwd = process.cwd();

  const scopedVessels = selectStatusVessels(vessels, {
    targetArg,
    cwd,
    manifestGraph,
    rootManifestPath,
    withShadow,
  });

  const entries = [];
  const backlogRuntime = await createBacklogRuntime(backlog);
  const backlogOptions = backlogRuntime ? { showSections: backlogRuntime.showSections } : backlog;

  for (const vessel of scopedVessels) {
    const repoPath = vessel.target;
    const isPresent = await exists(repoPath);

    if (!isPresent) {
      entries.push({ vessel, status: 'missing' });
      continue;
    }

    try {
      const summary = await getGitStatusSummary(repoPath, {
        defaultBranch: vessel.branch,
        includeRemote: true,
        rebaseBaseRef: showRebase ? DEFAULT_REBASE_REF : null,
      });

      let backlogDetails = null;
      if (backlogRuntime) {
        try {
          backlogDetails = await resolveBacklogData({ vessel, runtime: backlogRuntime });
        } catch (error) {
          backlogDetails = { error: error.message };
        }
      }

      let crewInfo = null;
      if (showCrew) {
        crewInfo = await detectCrewState(vessel, { fleetCrew });
      }

      entries.push({ vessel, summary, backlog: backlogDetails, crew: crewInfo });
    } catch (error) {
      entries.push({ vessel, status: 'error', error: error.message });
    }
  }

  const homeManifestPath = path.join(os.homedir(), '.config', 'fleet', 'fleet.yml');
  const scopedEntries = scopeEntries(entries, { targetArg, homeManifestPath, rootManifestPath, cwd, manifestGraph });

  const lines = formatFleetStatusLines({
    entries: scopedEntries,
    showAll,
    showRebase,
    verbose,
    deep,
    styles,
    cwd,
    rootManifestPath,
    homeManifestPath,
    backlog: backlogOptions,
    showCrew,
  });
  for (const line of lines) {
    console.log(line);
  }

  if (backlogRuntime) {
    if (backlogRuntime.mode === 'auto') {
      await refreshBacklogCounts(backlogRuntime);
    }
    if (backlogRuntime.cacheDirty) {
      await saveBacklogCache(backlogRuntime.cache, backlogRuntime.cachePath ?? getBacklogCachePath());
      backlogRuntime.cacheDirty = false;
    }
  }
}

export function scopeEntries(entries, { targetArg, homeManifestPath, rootManifestPath, cwd, manifestGraph }) {
  if (!targetArg) return entries;

  const scoped = scopeVessels(
    entries.map((e) => e.vessel),
    { targetArg, cwd, manifestGraph, rootManifestPath },
  );
  const allowed = new Set(scoped.map((v) => `${path.resolve(v.source)}::${v.name}`));
  return entries.filter((e) => allowed.has(`${path.resolve(e.vessel.source)}::${e.vessel.name}`));
}

function collectDescendantManifests(startPaths, manifestGraph) {
  const queue = [...startPaths];
  const result = new Set();
  while (queue.length > 0) {
    const next = path.resolve(queue.shift());
    if (result.has(next)) continue;
    result.add(next);
    const children = manifestGraph?.get(next) || [];
    queue.push(...children);
  }
  return result;
}

export function scopeVessels(vessels, { targetArg, cwd, manifestGraph, rootManifestPath }) {
  if (!targetArg) return vessels;

  const manifestPaths = manifestGraph
    ? Array.from(manifestGraph.keys())
    : Array.from(new Set(vessels.map((v) => path.resolve(v.source))));

  const scopeByManifests = (startPaths) => {
    if (manifestGraph) {
      const allowedManifests = collectDescendantManifests(startPaths, manifestGraph);
      return vessels.filter((v) => allowedManifests.has(path.resolve(v.source)));
    }
    const resolvedStarts = startPaths.map((p) => path.resolve(p));
    const allowed = new Set(
      vessels
        .filter((v) => resolvedStarts.some((start) => isDescendantManifest(v.source, start)))
        .map((v) => path.resolve(v.source)),
    );
    return vessels.filter((v) => allowed.has(path.resolve(v.source)));
  };

  const vesselMatch = vessels.filter((v) => v.name === targetArg);
  if (vesselMatch.length === 1) return vesselMatch;

  const namedMatch = vessels.filter((v) => v.sourceName === targetArg);
  if (namedMatch.length > 0) {
    const manifests = Array.from(new Set(namedMatch.map((v) => path.resolve(v.source))));
    return scopeByManifests(manifests);
  }

  const targetPath = resolveManifestPath(targetArg, cwd);
  const looksLikePath =
    path.isAbsolute(targetArg) ||
    targetArg.includes(path.sep) ||
    targetArg === '.' ||
    targetArg === '..' ||
    targetArg.endsWith('.fleet.yml');
  const treatAsPath = looksLikePath || manifestPaths.includes(targetPath);

  if (treatAsPath) {
    if (manifestPaths.includes(targetPath)) {
      return scopeByManifests([targetPath]);
    }

    const targetDir = path.dirname(targetPath);
    const ancestorMatch = manifestPaths
      .map((p) => path.resolve(p))
      .filter((p) => targetDir === path.dirname(p) || targetDir.startsWith(path.dirname(p) + path.sep))
      .sort((a, b) => path.dirname(b).length - path.dirname(a).length)[0];
    if (ancestorMatch) {
      return scopeByManifests([ancestorMatch]);
    }
  }

  const knownVessels = vessels
    .map((v) => v.name)
    .filter(Boolean)
    .sort();
  const knownManifests = Array.from(
    new Set(vessels.map((v) => v.sourceName || path.basename(v.source))),
  ).sort();
  throw new FleetConfigError(
    `Target "${targetArg}" not found. Known vessels: ${knownVessels.join(', ')}; fleets: ${knownManifests.join(', ')}`,
  );
}

export function selectStatusVessels(
  vessels,
  {
    targetArg,
    cwd,
    manifestGraph,
    rootManifestPath,
    withShadow = false,
  } = {},
) {
  const scopedVessels = scopeVessels(vessels, {
    targetArg,
    cwd,
    manifestGraph,
    rootManifestPath,
  });

  if (withShadow) {
    return scopedVessels;
  }

  const isExplicitVesselTarget =
    Boolean(targetArg) && vessels.filter((vessel) => vessel.name === targetArg).length === 1;
  if (isExplicitVesselTarget) {
    return scopedVessels;
  }

  return scopedVessels.filter((vessel) => !vessel.shadow);
}

function resolveManifestPath(arg, cwd) {
  const expanded = expandHomePath(arg);
  const absolute = path.isAbsolute(expanded) ? expanded : path.resolve(cwd, expanded);
  if (absolute.endsWith('.fleet.yml')) {
    return absolute;
  }
  return path.join(absolute, '.fleet.yml');
}

function isDescendantManifest(source, ancestorManifest) {
  const sourceDir = path.dirname(path.resolve(source));
  const ancestorDir = path.dirname(path.resolve(ancestorManifest));
  return sourceDir === ancestorDir || sourceDir.startsWith(ancestorDir + path.sep);
}

function getEntryStatus(entry) {
  if (entry.status) return entry.status;
  if (entry.error || !entry.summary) return 'error';
  return 'ok';
}

function makeFleetLabel(manifestPath, cwd, styles, fleetName) {
  if (fleetName) {
    return styles.bold(fleetName);
  }
  const relative = path.relative(cwd, manifestPath);
  const label = relative && !relative.startsWith('..') ? relative : manifestPath;
  return styles.bold(label);
}

export { resolveManifestPath };

function vesselNeedsAttention(entry, { showRebase }) {
  const status = getEntryStatus(entry);
  const summary = entry.summary;
  if (status === 'missing' || status === 'error') return true;
  if (!summary) return false;
  const syncState = summary.sync ?? { isInSync: true };
  const rebaseAttention =
    showRebase && summary.rebase && (summary.rebase.status === 'needs' || summary.rebase.status === 'unknown');
  return !summary.isClean || !syncState.isInSync || rebaseAttention;
}

function describeAttention(entry, styles, { showRebase }) {
  const status = getEntryStatus(entry);
  if (status === 'missing') return styles.red('missing');
  if (status === 'error') return styles.red('error');
  const summary = entry.summary;
  const syncState = summary.sync ?? { isInSync: true };
  if (!summary.isClean) return styles.yellow('dirty');
  if (!syncState.isInSync) return styles.yellow('out of sync');
  if (showRebase && summary.rebase && summary.rebase.status === 'needs') return styles.yellow('needs rebase');
  if (showRebase && summary.rebase && summary.rebase.status === 'unknown') return styles.red('rebase unknown');
  return styles.green('clean');
}

export function formatFleetStatusLines({
  entries,
  showAll,
  showRebase,
  verbose = false,
  showCrew = false,
  deep,
  styles = createStyles(),
  cwd = process.cwd(),
  rootManifestPath,
  homeManifestPath,
  backlog = { showSections: false },
}) {
  const groups = new Map();
  const backlogOptions = backlog === null ? null : { showSections: false, ...backlog };

  for (const entry of entries) {
    const source = entry.vessel.source || '<unknown>'; // group by manifest path
    if (!groups.has(source)) {
      groups.set(source, []);
    }
    groups.get(source).push(entry);
  }

  const lines = [];

  for (const [manifestPath, fleetEntries] of groups.entries()) {
    const total = fleetEntries.length;
    const attentionEntries = fleetEntries.filter((e) => vesselNeedsAttention(e, { showRebase }));
    const cleanCount = total - attentionEntries.length;

    const aggregate = shouldAggregate(manifestPath, { cwd, rootManifestPath, homeManifestPath });

    if (aggregate) {
      if (!showAll && attentionEntries.length === 0) {
        continue;
      }

      const label = makeFleetLabel(manifestPath, cwd, styles, fleetEntries[0]?.vessel.sourceName);
      let line;
      if (attentionEntries.length === 0) {
        line = `${label}: ${styles.green('clean')} (${cleanCount}/${total})`;
      } else if (deep) {
        const vesselLabel = attentionEntries.length === 1 ? 'vessel needs attention' : 'vessels need attention';
        line = `${label}: ${styles.yellow(`${cleanCount}/${total} clean`)}, ${attentionEntries.length} ${vesselLabel}`;
      } else {
        const attentionText = attentionEntries
          .map((e) => `${styles.bold(e.vessel.name)} ${describeAttention(e, styles, { showRebase })}`)
          .join(', ');
        line = `${label}: ${styles.yellow(`${cleanCount}/${total} clean`)}, attention: ${attentionText}`;
      }

      lines.push(line);

      if (deep) {
        const sorted = fleetEntries.slice().sort((a, b) => a.vessel.name.localeCompare(b.vessel.name));
        for (const entry of sorted) {
          const needs = vesselNeedsAttention(entry, { showRebase });
          if (!showAll && !needs) continue;

          const status = getEntryStatus(entry);

          if (status === 'missing') {
            lines.push(`  - ${formatMissingLine(entry.vessel, styles)}`);
            lines.push(...renderVerboseLines({ vessel: entry.vessel, indent: '  - ', verbose }));
            continue;
          }
          if (status === 'error') {
            lines.push(`  - ${styles.bold(entry.vessel.name)}: ${styles.red(`failed to read status - ${entry.error}`)}`);
            lines.push(...renderVerboseLines({ vessel: entry.vessel, indent: '  - ', verbose }));
            continue;
          }

          const baseLine = formatStatusLine({
            vessel: entry.vessel,
            summary: entry.summary,
            styles,
            showAll: true,
            showRebase,
            crewInfo: showCrew ? entry.crew : null,
          });
          const renderedLine = backlogOptions ? applyBacklogSuffix(baseLine, entry) : baseLine;
          lines.push(`  - ${renderedLine}`);
          lines.push(...renderVerboseLines({ vessel: entry.vessel, indent: '  - ', verbose }));
          lines.push(
            ...renderBacklogLines({
              entry,
              indent: '  - ',
              backlogOptions,
              styles,
            }),
          );
        }
      }
    } else {
      // Detailed per-vessel output
      const sorted = fleetEntries.slice().sort((a, b) => a.vessel.name.localeCompare(b.vessel.name));
      for (const entry of sorted) {
        const needs = vesselNeedsAttention(entry, { showRebase });
        if (!showAll && !needs) continue;

        const status = getEntryStatus(entry);

        if (status === 'missing') {
          lines.push(formatMissingLine(entry.vessel, styles));
          lines.push(...renderVerboseLines({ vessel: entry.vessel, verbose }));
          continue;
        }
        if (status === 'error') {
          lines.push(`${styles.bold(entry.vessel.name)}: ${styles.red(`failed to read status - ${entry.error}`)}`);
          lines.push(...renderVerboseLines({ vessel: entry.vessel, verbose }));
          continue;
        }

        const baseLine = formatStatusLine({
          vessel: entry.vessel,
          summary: entry.summary,
          styles,
          showAll,
          showRebase,
          crewInfo: showCrew ? entry.crew : null,
        });
        const renderedLine = backlogOptions ? applyBacklogSuffix(baseLine, entry) : baseLine;
        lines.push(renderedLine);
        lines.push(...renderVerboseLines({ vessel: entry.vessel, verbose }));
        lines.push(
          ...renderBacklogLines({
            entry,
            indent: '',
            backlogOptions,
            styles,
          }),
        );
      }
    }
  }

  return lines;
}

function shouldAggregate(manifestPath, { cwd, rootManifestPath, homeManifestPath }) {
  const normalized = path.resolve(manifestPath);
  if (rootManifestPath && path.resolve(rootManifestPath) === normalized) return false;
  if (homeManifestPath && path.resolve(homeManifestPath) === normalized) return false;

  // Aggregate all other manifests (included sub-fleets), regardless of location.
  return true;
}

async function createBacklogRuntime(options = {}) {
  const mode = options.mode ?? 'auto';
  const showSections = mode === 'force' ? true : Boolean(options.showSections);
  if (mode === 'disabled') return null;
  if (!showSections && mode !== 'force') return null;

  const ttlHours = options.ttlHours ?? getDefaultBacklogTtlHours();
  const ttlMs = hoursToMs(ttlHours);
  const cachePath = options.cachePath ?? getBacklogCachePath();
  const cache = await loadBacklogCache(cachePath);

  return {
    mode,
    showSections,
    ttlHours,
    ttlMs,
    cachePath,
    cache,
    fetcher: options.fetcher || defaultBacklogFetcher,
    digestProvider: options.digestProvider,
    refreshQueue: [],
    cacheDirty: false,
  };
}

async function resolveBacklogData({ vessel, runtime }) {
  const digest = await computeBacklogDigest(vessel, { digestProvider: runtime.digestProvider });
  const key = makeCacheKey(vessel);

  if (runtime.mode === 'force') {
    const entry = await fetchCountsEntry({ vessel, digest, runtime });
    runtime.cache.entries[key] = entry;
    runtime.cacheDirty = true;
    return { counts: entry.counts, lines: runtime.showSections ? entry.lines : [], digest };
  }

  const cacheEntry = runtime.cache.entries[key];
  if (isCacheEntryValid(cacheEntry, digest.value, runtime.ttlMs)) {
    return {
      counts: cacheEntry.counts,
      lines: runtime.showSections ? cacheEntry.lines ?? [] : [],
      digest,
    };
  }

  runtime.refreshQueue.push({ vessel, digest, key });
  return { placeholder: digest.value };
}

async function refreshBacklogCounts(runtime) {
  if (!runtime.refreshQueue.length) return;
  const vesselNames = runtime.refreshQueue.map((item) => item.vessel.name).join(', ');
  const spinner = new Spinner(`Refreshing backlog counts: ${vesselNames}`);
  spinner.start();
  let finalText = 'Backlog refresh complete';
  try {
    let updated = 0;
    for (const item of runtime.refreshQueue) {
      try {
        const entry = await fetchCountsWithRetry(item, runtime);
        if (entry) {
          runtime.cache.entries[item.key] = entry;
          runtime.cacheDirty = true;
          updated += 1;
        }
      } catch (error) {
        console.error(`Failed to refresh backlog for ${item.vessel.name}: ${error.message}`);
      }
    }
    finalText = `Refreshed backlog for ${updated} vessel${updated === 1 ? '' : 's'}`;
  } finally {
    spinner.stop(finalText);
    runtime.refreshQueue.length = 0;
  }
}

async function fetchCountsWithRetry(item, runtime) {
  const first = await fetchCountsEntry({ vessel: item.vessel, digest: item.digest, runtime });
  if (countsMatchDigest(first, item.digest)) {
    return first;
  }

  const retry = await fetchCountsEntry({ vessel: item.vessel, digest: item.digest, runtime });
  if (!countsMatchDigest(retry, item.digest)) {
    console.warn(
      `Backlog counts for ${item.vessel.name} differ from filesystem snapshot (expected ${item.digest.value}). Using latest backlog output.`,
    );
  }
  return retry;
}

function countsMatchDigest(entry, digest) {
  const total = (entry.counts?.toDo ?? 0) + (entry.counts?.inProgress ?? 0) + (entry.counts?.done ?? 0);
  return total === digest.value;
}

async function fetchCountsEntry({ vessel, digest, runtime }) {
  const result = await runtime.fetcher(vessel);
  if (!result || !result.counts) {
    throw new Error('backlog command returned no data');
  }
  return {
    counts: result.counts,
    lines: runtime.showSections ? result.lines ?? [] : [],
    digest: { type: 'file-count', value: digest.value },
    fetchedAt: Date.now(),
  };
}

function applyBacklogSuffix(line, entry) {
  const backlog = entry.backlog;
  if (!backlog) return line;
  if (backlog.counts) {
    const parts = [];
    if (backlog.counts.toDo > 0) parts.push(`${backlog.counts.toDo} To Do`);
    if (backlog.counts.inProgress > 0) parts.push(`${backlog.counts.inProgress} In Progress`);
    if (backlog.counts.done > 0) parts.push(`${backlog.counts.done} Done`);
    if (parts.length === 0) return line;
    return `${line}, ${parts.join(', ')}`;
  }
  if (typeof backlog.placeholder === 'number' && backlog.placeholder > 0) {
    return `${line}, (~${backlog.placeholder} tasks)`;
  }
  if (backlog.error) {
    return `${line}, backlog unavailable`;
  }
  return line;
}

function renderBacklogLines({ entry, indent = '', backlogOptions, styles }) {
  if (!backlogOptions?.showSections) return [];
  if (!entry?.backlog) return [];

  const backlog = entry.backlog;
  const continuationIndent = makeBacklogIndent(indent);
  const lines = [];

  if (backlog.error) {
    lines.push(`${continuationIndent}${styles.red(`backlog unavailable: ${backlog.error}`)}`);
    return lines;
  }

  if (!backlog.lines || backlog.lines.length === 0) {
    return lines;
  }

  for (const blockLine of backlog.lines) {
    lines.push(`${continuationIndent}${blockLine}`);
  }
  return lines;
}

function makeBacklogIndent(indent) {
  if (!indent) return '    ';
  const spacesOnly = indent.replace(/\S/g, ' ');
  return `${spacesOnly}    `;
}

function renderVerboseLines({ vessel, indent = '', verbose = false }) {
  if (!verbose) {
    return [];
  }

  const detailsIndent = makeBacklogIndent(indent);
  return [
    `${detailsIndent}target: ${vessel.target ?? '<unknown>'}`,
    `${detailsIndent}remote: ${vessel.remote ?? '<unknown>'}`,
  ];
}

async function defaultBacklogFetcher(vessel) {
  const { stdout } = await runBacklogPlain(BACKLOG_LIST_ARGS, { cwd: vessel.target });
  const trimmed = stdout.replace(/\s+$/, '');
  const lines = trimmed ? trimmed.split(/\r?\n/) : [];
  return { lines, counts: summarizeOpenBacklogCounts(trimmed) };
}

async function safeBacklogFetch(fetcher, vessel) {
  try {
    return await fetcher(vessel);
  } catch (error) {
    const message = error?.message ?? String(error);
    return { error: message };
  }
}
