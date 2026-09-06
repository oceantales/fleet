/**
 * @module object-utils
 * Shared helpers for safe object cloning and key filtering.
 * Centralises prototype-pollution guards used across config-compiler and vessel-permissions.
 */

/** Keys that must never be copied into output objects (prototype-pollution guard). */
export const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Return true when the key is safe to copy into a plain object.
 * @param {string} key
 * @returns {boolean}
 */
export function isSafeKey(key) {
  return !FORBIDDEN_KEYS.has(key);
}

/**
 * Return true when the key is a documentation note rather than configuration.
 *
 * `config/agents.json` is JSON and cannot carry comments, so an `_`-prefixed key
 * is the way to record a convention beside the rules it governs. Such keys are
 * dropped from every compiled output. Kept separate from `isSafeKey()` on
 * purpose: that one is a prototype-pollution guard, this one is an authoring
 * convention, and collapsing them would hide both.
 *
 * @param {string} key
 * @returns {boolean}
 */
export function isDocumentationKey(key) {
  return typeof key === 'string' && key.startsWith('_');
}

/**
 * Return true when value is a plain (non-array, non-null) object.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Deep-clone a value, filtering out forbidden keys from any plain objects.
 * Arrays are cloned element-by-element; scalars are returned as-is.
 *
 * @param {unknown} value - The value to clone.
 * @param {number} [depth=0] - Current recursion depth (used internally).
 * @param {number} [maxDepth=50] - Maximum allowed recursion depth.
 *   When exceeded, a warning is logged and `null` is returned.
 * @returns {unknown} A safe deep clone of the value.
 */
export function cloneValue(value, depth = 0, maxDepth = 50) {
  if (depth > maxDepth) {
    console.warn(
      `[warn] cloneValue: maximum depth (${maxDepth}) exceeded; returning null for deeply nested value`,
    );
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => cloneValue(entry, depth + 1, maxDepth));
  }
  if (!isPlainObject(value)) {
    return value;
  }
  const cloned = {};
  for (const [key, nested] of Object.entries(value)) {
    if (!isSafeKey(key)) {
      continue;
    }
    cloned[key] = cloneValue(nested, depth + 1, maxDepth);
  }
  return cloned;
}
