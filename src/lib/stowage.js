import path from 'path';

/**
 * Stowage: the fleet-owned region of a vessel's ignore rules.
 *
 * Muster used to append one exclude line per symlink it created, which made the
 * rules unprunable (append-only), machine-local (`.git/info/exclude` is never
 * cloned), and wrong (an exact path emitted as a slash-free *pattern* matches
 * that basename at any depth). The region here replaces all three properties:
 * it is regenerated in full every run, written to a tracked file by default,
 * and every derived path is anchored and escaped.
 */

/**
 * Region delimiters.
 *
 * `start` carries a note for whoever opens the file; detection matches the bare
 * marker so a hand-trimmed line is still recognised as half of a pair and gets
 * reported rather than silently duplicated.
 */
export const STOWAGE_MARKERS = {
  start: '# FLEET:STOWAGE:START — managed by fleet crew muster; do not edit',
  end: '# FLEET:STOWAGE:END',
  startPattern: /^[ \t]*# FLEET:STOWAGE:START\b.*$/m,
  endPattern: /^[ \t]*# FLEET:STOWAGE:END\b.*$/m,
};

/** Collection directories under `.{assistant}/` that fleet owns wholesale. */
export const COLLECTION_DIRS = ['agents', 'commands', 'skills', 'plugins'];

/** Ignore modes accepted by `crew.stowage`, in documentation order. */
export const STOWAGE_MODES = ['gitignore', 'exclude', 'none'];

export const DEFAULT_STOWAGE_MODE = 'gitignore';

/**
 * Normalize a vessel-relative path to the forward-slash form gitignore reads.
 *
 * @param {string} relPath
 * @returns {string}
 */
export function toPosixPath(relPath) {
  return relPath.split(path.sep).join('/');
}

/**
 * Turn a path fleet wrote into a rule that matches only that path.
 *
 * The leading `/` anchors the rule to the repository root, so `/AGENTS.md`
 * cannot also hide `apps/<vessel>/AGENTS.md`. Metacharacters are escaped
 * because this is a known path, not a pattern the operator authored. The anchor
 * also neutralises a leading `#` or `!`, which would otherwise be read as a
 * comment or a negation.
 *
 * @param {string} relPath - Vessel-relative path.
 * @returns {string}
 */
export function escapeIgnorePath(relPath) {
  const escaped = toPosixPath(relPath)
    .replace(/[\\*?[\]]/g, (char) => `\\${char}`)
    // Git drops unescaped trailing spaces; escaping the last one keeps the rest
    // from being trailing at all.
    .replace(/ $/, '\\ ');
  return `/${escaped}`;
}

/**
 * Classify a distributed target as a member of a fleet-owned collection.
 *
 * A collection member sits at `.{assistant}/{collection}/{entry}[/…]`.
 * Everything else — root instruction files, cargo targets — is an explicit path
 * and gets its own rule.
 *
 * @param {string} relPath - Vessel-relative POSIX path.
 * @returns {{dir: string, entry: string}|null}
 */
export function classifyTarget(relPath) {
  const segments = relPath.split('/');
  if (segments.length < 3) {
    return null;
  }
  const [assistantDir, collection, entry] = segments;
  if (!assistantDir.startsWith('.') || assistantDir.length < 2) {
    return null;
  }
  if (!COLLECTION_DIRS.includes(collection) || entry.length === 0) {
    return null;
  }
  return { dir: `${assistantDir}/${collection}`, entry };
}

/**
 * Name the collection directories fleet populated on this run.
 *
 * @param {Iterable<string>} targets - Vessel-relative paths fleet distributed.
 * @returns {string[]} Sorted collection directories.
 */
export function stowedCollectionDirs(targets) {
  const dirs = new Set();
  for (const target of targets) {
    const classified = classifyTarget(toPosixPath(target));
    if (classified) {
      dirs.add(classified.dir);
    }
  }
  return [...dirs].sort();
}

/**
 * Reduce tracked file paths to the entries directly under a collection
 * directory, remembering which of them are directories.
 *
 * `git ls-files` reports files, so a tracked native skill arrives as
 * `.claude/skills/deploy-runbook/SKILL.md`; the negation has to name the
 * directory, with a trailing slash, or git will not re-include it.
 *
 * @param {string} dir
 * @param {Iterable<string>} trackedEntries - Vessel-relative POSIX file paths.
 * @returns {Map<string, boolean>} entry name -> isDirectory
 */
function trackedEntriesUnder(dir, trackedEntries) {
  const found = new Map();
  const prefix = `${dir}/`;
  for (const tracked of trackedEntries) {
    const relPath = toPosixPath(tracked);
    if (!relPath.startsWith(prefix)) {
      continue;
    }
    const rest = relPath.slice(prefix.length);
    if (rest.length === 0) {
      continue;
    }
    const slash = rest.indexOf('/');
    const entry = slash === -1 ? rest : rest.slice(0, slash);
    found.set(entry, found.get(entry) || slash !== -1);
  }
  return found;
}

/**
 * Build the ordered rule lines for one vessel's region.
 *
 * Pure: no filesystem, no git, no hostname. Determinism is the point — a
 * committed region that differs between machines produces commit ping-pong — so
 * the result is a function of the manifest plus the paths git already tracks.
 *
 * @param {object} options
 * @param {Iterable<string>} options.targets - Vessel-relative paths fleet distributed.
 * @param {Iterable<string>} [options.trackedEntries] - Vessel-relative paths git tracks.
 * @param {Iterable<string>} [options.excludes] - Operator patterns, written verbatim.
 * @returns {string[]}
 */
export function buildStowageRules({ targets, trackedEntries = [], excludes = [] }) {
  const explicit = new Set();
  const collections = new Set();
  const fleetOwned = new Set();

  for (const target of targets) {
    const relPath = toPosixPath(target);
    if (relPath.length === 0) {
      continue;
    }
    const classified = classifyTarget(relPath);
    if (classified) {
      collections.add(classified.dir);
      fleetOwned.add(`${classified.dir}/${classified.entry}`);
      continue;
    }
    explicit.add(relPath);
  }

  // Root instruction files first, then everything nested — the order someone
  // scanning the region would expect, and stable either way.
  const explicitRules = [...explicit]
    .sort((left, right) => {
      const leftNested = left.includes('/') ? 1 : 0;
      const rightNested = right.includes('/') ? 1 : 0;
      return leftNested - rightNested || left.localeCompare(right, 'en');
    })
    .map(escapeIgnorePath);

  const collectionRules = [];
  for (const dir of [...collections].sort()) {
    // Glob the contents, not the directory: git cannot re-include a file whose
    // parent directory is excluded, so ignoring `<dir>/` would make every
    // negation below inert.
    collectionRules.push(`${escapeIgnorePath(dir)}/*`);
    const tracked = trackedEntriesUnder(dir, trackedEntries);
    const negations = [...tracked.keys()]
      .filter((entry) => !fleetOwned.has(`${dir}/${entry}`))
      .sort()
      .map((entry) => `!${escapeIgnorePath(`${dir}/${entry}`)}${tracked.get(entry) ? '/' : ''}`);
    collectionRules.push(...negations);
  }

  // Operator patterns are patterns by intent: never anchored, never escaped,
  // and kept in the order they were declared so their own negations still work.
  const verbatim = [];
  for (const pattern of excludes) {
    if (typeof pattern === 'string' && pattern.length > 0 && !verbatim.includes(pattern)) {
      verbatim.push(pattern);
    }
  }

  return [...explicitRules, ...collectionRules, ...verbatim];
}

/**
 * Render rule lines into the region body.
 *
 * @param {string[]} rules
 * @returns {string}
 */
export function renderStowageRegion(rules) {
  return rules.join('\n');
}

/**
 * Every form a legacy `.git/info/exclude` line could have taken for a path
 * fleet emits now: the anchored rule and the unanchored path the old appender
 * wrote. Matching is exact, so anything a human added survives.
 *
 * @param {Iterable<string>} targets
 * @param {Iterable<string>} [excludes]
 * @returns {Set<string>}
 */
export function legacyExcludeLines(targets, excludes = []) {
  const lines = new Set();
  for (const target of targets) {
    const relPath = toPosixPath(target);
    if (relPath.length === 0) {
      continue;
    }
    lines.add(relPath);
    lines.add(escapeIgnorePath(relPath));
  }
  for (const pattern of excludes) {
    if (typeof pattern === 'string' && pattern.length > 0) {
      lines.add(pattern);
    }
  }
  return lines;
}
