const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeKey(key) {
  return !FORBIDDEN_KEYS.has(key);
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneValue(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => cloneValue(entry));
  }
  if (!isPlainObject(value)) {
    return value;
  }
  const cloned = {};
  for (const [key, nested] of Object.entries(value)) {
    if (!isSafeKey(key)) {
      continue;
    }
    cloned[key] = cloneValue(nested);
  }
  return cloned;
}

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

function toClaudeBashPattern(pattern) {
  if (pattern === '*') {
    return null;
  }
  if (pattern.endsWith('*')) {
    return `${pattern.slice(0, -1)}:*`;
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

export function compileToOpencode(agentsJson = {}) {
  const permission = {};

  if (isPlainObject(agentsJson)) {
    for (const [key, value] of Object.entries(agentsJson)) {
      if (!isSafeKey(key)) {
        continue;
      }
      permission[key] = cloneValue(value);
    }
  }

  return {
    $schema: 'https://opencode.ai/config.json',
    permission,
  };
}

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
