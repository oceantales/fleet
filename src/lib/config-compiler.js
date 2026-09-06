/**
 * @module config-compiler
 * Compiles abstract agents.json permission objects into OpenCode and Claude
 * assistant config formats. Handles path-pattern translation, bash-pattern
 * translation, and prototype-pollution-safe deep merging.
 */

import {
  FORBIDDEN_KEYS,
  isSafeKey,
  isDocumentationKey,
  isPlainObject,
  cloneValue,
} from './object-utils.js';

/**
 * Patterns already reported this run.
 *
 * Compilation runs once per vessel over the same baseline, so without this a
 * fleet of nine vessels reports each offending pattern ten times and the
 * warning stops being read.
 */
const warnedAnchorPatterns = new Set();

/** Clear the reported-pattern cache. Exposed for tests. */
export function resetAnchorWarnings() {
  warnedAnchorPatterns.clear();
}

/**
 * Translate a path permission pattern to Claude's rule syntax.
 *
 * Claude anchors a pattern four ways: `//` at the filesystem root, `~/` at the
 * home directory, `/` relative to the settings source, and a bare name that
 * matches at any depth. Every one of them must be reachable from agents.json,
 * because a pattern that lands on the wrong anchor does not fail loudly — it
 * simply matches nothing, and an inert deny rule reads exactly like an enforced
 * one.
 *
 * @param {string} pattern - Raw path pattern from agents.json.
 * @returns {string|null} Translated pattern, or null to skip the rule.
 */
function toClaudePathPattern(pattern) {
  if (pattern === '*') {
    return null;
  }
  if (pattern.startsWith('./')) {
    return pattern;
  }
  if (pattern.startsWith('../')) {
    return pattern;
  }
  if (pattern.startsWith('/')) {
    // Claude uses a double slash to anchor patterns at the filesystem root.
    return `/${pattern}`;
  }
  if (pattern.startsWith('~/')) {
    // Claude's home anchor. Without this branch the pattern falls through to
    // the bare-name catch-all as `./**/~/…`, which matches no path at all.
    return pattern;
  }
  if (pattern.startsWith('$HOME/')) {
    // Not an anchor in either syntax. Rewriting keeps the operator's rule in
    // force; the warning is what stops the next author reaching for it again.
    const normalized = `~/${pattern.slice('$HOME/'.length)}`;
    if (!warnedAnchorPatterns.has(pattern)) {
      warnedAnchorPatterns.add(pattern);
      console.warn(
        `[warn] agents.json: "${pattern}" is not a Claude anchor; compiled as "${normalized}". Use "~/" for portability.`,
      );
    }
    return normalized;
  }
  if (pattern.startsWith('**/')) {
    return `./${pattern}`;
  }
  return `./**/${pattern}`;
}

/**
 * Translate a bash permission pattern to Claude's `Bash(<pattern>)` format.
 *
 * Claude supports `*` wildcards at any position in Bash rules. Fleet keeps
 * embedded wildcard patterns as-is, but preserves the historical conversion of
 * simple trailing-prefix rules (`git status*` → `git status:*`). The standalone
 * catch-all (`"*"`) is skipped because Fleet treats it as an abstract baseline
 * default rather than emitting an unrestricted Claude Bash rule.
 *
 * @param {string} pattern - Raw bash pattern from agents.json.
 * @returns {string|null} Translated pattern, or null to skip the rule.
 */
function toClaudeBashPattern(pattern) {
  if (pattern === '*') {
    return null;
  }
  if (pattern.endsWith('*')) {
    const prefix = pattern.slice(0, -1);
    if (prefix.includes('*')) {
      return pattern;
    }
    return `${prefix}:*`;
  }
  return pattern;
}

/**
 * Drop documentation keys from one permission map.
 *
 * A note sitting inside `read` or `edit` would otherwise reach OpenCode as a
 * pattern whose verdict is prose.
 *
 * @param {unknown} value - A cloned permission map, or any other value.
 * @returns {unknown}
 */
function withoutDocumentationKeys(value) {
  if (!isPlainObject(value)) {
    return value;
  }
  const filtered = {};
  for (const [key, nested] of Object.entries(value)) {
    if (isDocumentationKey(key)) {
      continue;
    }
    filtered[key] = nested;
  }
  return filtered;
}

function addClaudeRules(target, capability, entries) {
  if (!isPlainObject(entries)) {
    return;
  }

  for (const [pattern, level] of Object.entries(entries)) {
    if (!isSafeKey(pattern) || isDocumentationKey(pattern)) {
      continue;
    }
    if (!['allow', 'deny', 'ask'].includes(level)) {
      continue;
    }
    const normalized = toClaudePathPattern(pattern);
    if (!normalized) {
      continue;
    }
    target[level].add(`${capability}(${normalized})`);
  }
}

/**
 * Deep-merge two agents.json objects, with addon values winning on conflicts.
 *
 * Plain objects are merged recursively; all other value types (arrays, scalars)
 * are replaced by the addon value. Forbidden keys (`__proto__`, `constructor`,
 * `prototype`) are silently dropped from both inputs.
 *
 * @param {object} [base={}] - Org-level baseline agents.json content.
 * @param {object} [addon={}] - Vessel-level override to merge on top.
 * @returns {object} Merged result with safe deep-clone values.
 */
export function mergeAgentsJson(base = {}, addon = {}) {
  if (!isPlainObject(base) && !isPlainObject(addon)) {
    return {};
  }
  if (!isPlainObject(base)) {
    return cloneValue(addon);
  }
  if (!isPlainObject(addon)) {
    return cloneValue(base);
  }

  const merged = {};
  const keys = new Set([...Object.keys(base), ...Object.keys(addon)].filter(isSafeKey));

  for (const key of keys) {
    const hasBase = Object.prototype.hasOwnProperty.call(base, key);
    const hasAddon = Object.prototype.hasOwnProperty.call(addon, key);

    if (!hasAddon) {
      merged[key] = cloneValue(base[key]);
      continue;
    }
    if (!hasBase) {
      merged[key] = cloneValue(addon[key]);
      continue;
    }

    if (isPlainObject(base[key]) && isPlainObject(addon[key])) {
      merged[key] = mergeAgentsJson(base[key], addon[key]);
      continue;
    }
    merged[key] = cloneValue(addon[key]);
  }

  return merged;
}

/**
 * Compile an agents.json object into an OpenCode config file structure.
 *
 * Most top-level keys from agentsJson are placed under the `permission` key.
 * Keys in OPENCODE_TOPLEVEL_KEYS (`agent`, `model`, `lsp`) are passed through
 * to the top level of the output alongside `$schema`, allowing non-permission
 * OpenCode config (e.g. agent model overrides, LSP server definitions) to be
 * managed via agents.json. These keys are OpenCode-specific and are not
 * translated into Claude config by `compileToClaude`.
 * Forbidden keys are dropped.
 *
 * @param {object} [agentsJson={}] - Merged agents.json content.
 * @returns {{ $schema: string, agent?: object, model?: string, lsp?: object, permission: object }} OpenCode config object.
 */
export function compileToOpencode(agentsJson = {}) {
  const permission = {};
  const PERMISSION_KEYS = new Set([
    'read', 'edit', 'bash', 'webfetch', 'task', 'skill',
    'glob', 'grep', 'list', 'todoread', 'todowrite',
    'external_directory', 'doom_loop',
  ]);
  const toplevel = {};

  if (isPlainObject(agentsJson)) {
    for (const [key, value] of Object.entries(agentsJson)) {
      if (!isSafeKey(key) || isDocumentationKey(key)) {
        continue;
      }
      if (PERMISSION_KEYS.has(key)) {
        permission[key] = withoutDocumentationKeys(cloneValue(value));
      } else {
        toplevel[key] = cloneValue(value);
      }
    }
  }

  return {
    $schema: 'https://opencode.ai/config.json',
    ...toplevel,
    permission,
  };
}

/**
 * Compile an agents.json object into a Claude Code settings file structure.
 *
 * Translation rules:
 * - `read` entries → `Read(<pattern>)` rules (path translation via `toClaudePathPattern`)
 * - `edit` entries → `Edit(<pattern>)` rules; `Write`/`MultiEdit` are deliberately
 *   not emitted, as Claude consults neither for file permission checks
 * - `bash` entries → `Bash(<pattern>)` rules (pattern translation via `toClaudeBashPattern`)
 * - Permission levels `allow`, `deny`, and `ask` route to the corresponding array.
 * - The wildcard `"*"` pattern is dropped instead of emitting an unrestricted Bash rule.
 * - Bash patterns with embedded wildcards are preserved because Claude supports them.
 * - `_`-prefixed keys are documentation and are dropped.
 *
 * @param {object} [agentsJson={}] - Merged agents.json content.
 * @returns {{ permissions: { allow: string[], deny: string[], ask: string[] } }} Claude settings object.
 */
export function compileToClaude(agentsJson = {}) {
  const allow = new Set();
  const deny = new Set();
  const ask = new Set();
  const translated = { allow, deny, ask };

  if (!isPlainObject(agentsJson)) {
    return {
      permissions: { allow: [], deny: [], ask: [] },
    };
  }

  // Edit only: Claude checks file permissions against Edit(path) and Read(path)
  // rules alone. A Write() or MultiEdit() path rule is accepted, never
  // consulted, and reported as unmatched at startup.
  addClaudeRules(translated, 'Read', agentsJson.read);
  addClaudeRules(translated, 'Edit', agentsJson.edit);

  if (isPlainObject(agentsJson.bash)) {
    for (const [pattern, level] of Object.entries(agentsJson.bash)) {
      if (!isSafeKey(pattern) || isDocumentationKey(pattern)) {
        continue;
      }
      if (!['allow', 'deny', 'ask'].includes(level)) {
        continue;
      }
      const normalized = toClaudeBashPattern(pattern);
      if (!normalized) {
        continue;
      }
      translated[level].add(`Bash(${normalized})`);
    }
  }

  return {
    permissions: {
      allow: Array.from(allow).sort(),
      deny: Array.from(deny).sort(),
      ask: Array.from(ask).sort(),
    },
  };
}
