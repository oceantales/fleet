/**
 * @module config-compiler
 * Compiles abstract agents.json permission objects into OpenCode and Claude
 * assistant config formats. Handles path-pattern translation, bash-pattern
 * translation, and prototype-pollution-safe deep merging.
 */

import { FORBIDDEN_KEYS, isSafeKey, isPlainObject, cloneValue } from './object-utils.js';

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
    return `.${pattern}`;
  }
  if (pattern.startsWith('**/')) {
    return `./${pattern}`;
  }
  return `./**/${pattern}`;
}

/**
 * Translate a bash permission pattern to Claude's `Bash(cmd:*)` format.
 *
 * Supported input contract: the wildcard `*` may only appear as a standalone
 * catch-all (`"*"`) or as the final character of a prefix pattern (trailing `*`).
 * Embedded wildcards (e.g. `git commit -m "*"`) are ambiguous after slicing and
 * will produce a misleadingly broad pattern — these are rejected with a warning.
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
    // Embedded wildcard guard: if the remaining prefix still contains '*',
    // the transformation would be lossy and produce an unintended broad pattern.
    if (prefix.includes('*')) {
      console.warn(
        `[warn] toClaudeBashPattern: pattern "${pattern}" has embedded wildcard(s); rule skipped. Only trailing '*' is supported.`,
      );
      return null;
    }
    return `${prefix}:*`;
  }
  return pattern;
}

function addClaudeRules(target, capability, entries) {
  if (!isPlainObject(entries)) {
    return;
  }

  for (const [pattern, level] of Object.entries(entries)) {
    if (!isSafeKey(pattern) || !['allow', 'deny', 'ask'].includes(level)) {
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
  const OPENCODE_TOPLEVEL_KEYS = new Set(['agent', 'model', 'lsp']);
  const toplevel = {};

  if (isPlainObject(agentsJson)) {
    for (const [key, value] of Object.entries(agentsJson)) {
      if (!isSafeKey(key)) {
        continue;
      }
      if (OPENCODE_TOPLEVEL_KEYS.has(key)) {
        toplevel[key] = cloneValue(value);
      } else {
        permission[key] = cloneValue(value);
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
 * - `edit` entries → `Edit(<pattern>)`, `Write(<pattern>)`, `MultiEdit(<pattern>)` triplets
 * - `bash` entries → `Bash(<prefix>:*)` rules (pattern translation via `toClaudeBashPattern`)
 * - Permission levels `allow`, `deny`, and `ask` route to the corresponding array.
 * - The wildcard `"*"` pattern is dropped (Claude does not support open wildcards).
 * - Bash patterns with embedded wildcards are warned and dropped (trailing `*` only).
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

  addClaudeRules(translated, 'Read', agentsJson.read);
  addClaudeRules(translated, 'Edit', agentsJson.edit);
  addClaudeRules(translated, 'Write', agentsJson.edit);
  addClaudeRules(translated, 'MultiEdit', agentsJson.edit);

  if (isPlainObject(agentsJson.bash)) {
    for (const [pattern, level] of Object.entries(agentsJson.bash)) {
      if (!isSafeKey(pattern) || !['allow', 'deny', 'ask'].includes(level)) {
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
