/**
 * Block injection helpers for AGENTS.md files.
 *
 * Marker format:
 *   <!-- <ID>:START -->
 *   ...content...
 *   <!-- <ID>:END -->
 */

/**
 * Inject (or refresh) a single block into a content string.
 *
 * @param {string} content - The current file content.
 * @param {string} blockId - The block identifier (e.g. 'SECURITY').
 * @param {string} blockContent - The content to inject between the markers.
 * @returns {{ content: string, status: 'injected'|'appended'|'skipped', reason?: string }}
 */
export function injectBlock(content, blockId, blockContent) {
  const startMarker = `<!-- ${blockId}:START -->`;
  const endMarker = `<!-- ${blockId}:END -->`;
  const hasStart = content.includes(startMarker);
  const hasEnd = content.includes(endMarker);

  if (hasStart && hasEnd) {
    // Replace content between markers
    const block = `${startMarker}\n${blockContent}\n${endMarker}`;
    const replaced = content.replace(
      new RegExp(
        `${escapeRegex(startMarker)}[\\s\\S]*?${escapeRegex(endMarker)}`,
      ),
      block,
    );
    return { content: replaced, status: 'injected' };
  }

  if (hasStart || hasEnd) {
    // Mismatched markers — do not modify
    return { content, status: 'skipped', reason: 'mismatched-markers' };
  }

  // No markers — append at end of file
  const block = `${startMarker}\n${blockContent}\n${endMarker}`;
  const trimmed = content.trimEnd();
  const appended = trimmed.length > 0 ? `${trimmed}\n\n${block}\n` : `${block}\n`;
  return { content: appended, status: 'appended' };
}

/**
 * Build a stub AGENTS.md for a new vessel.
 *
 * @param {string} vesselName - The vessel name.
 * @param {Array<{id: string, content: string}>} blocks - Blocks to inject.
 * @returns {string}
 */
export function buildStub(vesselName, blocks) {
  const header = [
    `# Agent Instructions for \`${vesselName}\``,
    '',
    '<!-- Add vessel-specific instructions here. -->',
  ].join('\n');

  let result = header;
  for (const { id, content } of blocks) {
    const startMarker = `<!-- ${id}:START -->`;
    const endMarker = `<!-- ${id}:END -->`;
    result = `${result}\n\n${startMarker}\n${content}\n${endMarker}`;
  }

  return `${result}\n`;
}

/**
 * Strip a block's markers and content from a content string.
 *
 * @param {string} content - The current file content.
 * @param {string} blockId - The block identifier to strip.
 * @returns {string} Content with the block removed.
 */
export function stripBlock(content, blockId) {
  const startMarker = `<!-- ${blockId}:START -->`;
  const endMarker = `<!-- ${blockId}:END -->`;
  const pattern = new RegExp(
    `${escapeRegex(startMarker)}[\\s\\S]*?${escapeRegex(endMarker)}\\n?`,
    'g',
  );
  return content.replace(pattern, '');
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
