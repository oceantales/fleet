/**
 * Block injection helpers for AGENTS.md files.
 *
 * Marker format:
 *   <!-- <ID>:START -->
 *   ...content...
 *   <!-- <ID>:END -->
 */

/**
 * A marked region is a start marker, a body, and an end marker.
 *
 * `start` and `end` are the exact lines written. Detection is separate: a
 * marker set may carry `startPattern` / `endPattern` regexes so a hand-written
 * marker that omits a trailing comment still counts as the pair's half. The
 * patterns must be non-global; anchored ones must carry the `m` flag.
 *
 * @typedef {{start: string, end: string, startPattern?: RegExp, endPattern?: RegExp}} RegionMarkers
 */

function markerPattern(marker, custom) {
  return custom ?? new RegExp(escapeRegex(marker));
}

function spanningPattern(startRe, endRe, flags) {
  return new RegExp(`${startRe.source}[\\s\\S]*?${endRe.source}`, flags);
}

function regionFlags(markers) {
  return markers.startPattern || markers.endPattern ? 'm' : '';
}

function renderRegion(markers, body) {
  return body.length > 0
    ? `${markers.start}\n${body}\n${markers.end}`
    : `${markers.start}\n${markers.end}`;
}

/**
 * Insert (or refresh) a marked region in a content string.
 *
 * The region is rewritten in full: whatever sat between the markers is
 * replaced, so a caller that regenerates its body every run never has to prune
 * anything. Content outside the markers is untouched.
 *
 * @param {string} content - The current file content.
 * @param {RegionMarkers} markers
 * @param {string} body - The content to place between the markers.
 * @returns {{ content: string, status: 'injected'|'appended'|'skipped', reason?: string }}
 */
export function upsertRegion(content, markers, body) {
  const flags = regionFlags(markers);
  const startRe = markerPattern(markers.start, markers.startPattern);
  const endRe = markerPattern(markers.end, markers.endPattern);
  const hasStart = startRe.test(content);
  const hasEnd = endRe.test(content);
  const region = renderRegion(markers, body);

  if (hasStart && hasEnd) {
    const replaced = content.replace(spanningPattern(startRe, endRe, flags), region);
    return { content: replaced, status: 'injected' };
  }

  if (hasStart || hasEnd) {
    // Mismatched markers — do not modify
    return { content, status: 'skipped', reason: 'mismatched-markers' };
  }

  // No markers — append at end of file
  const trimmed = content.trimEnd();
  const appended = trimmed.length > 0 ? `${trimmed}\n\n${region}\n` : `${region}\n`;
  return { content: appended, status: 'appended' };
}

/**
 * Remove a marked region, markers included, from a content string.
 *
 * @param {string} content
 * @param {RegionMarkers} markers
 * @returns {string}
 */
export function removeRegion(content, markers) {
  const flags = `g${regionFlags(markers)}`;
  const startRe = markerPattern(markers.start, markers.startPattern);
  const endRe = markerPattern(markers.end, markers.endPattern);
  const pattern = new RegExp(
    `${spanningPattern(startRe, endRe, '').source}\\n?`,
    flags,
  );
  return content.replace(pattern, '');
}

function blockMarkers(blockId) {
  return { start: `<!-- ${blockId}:START -->`, end: `<!-- ${blockId}:END -->` };
}

/**
 * Inject (or refresh) a single block into a content string.
 *
 * @param {string} content - The current file content.
 * @param {string} blockId - The block identifier (e.g. 'SECURITY').
 * @param {string} blockContent - The content to inject between the markers.
 * @returns {{ content: string, status: 'injected'|'appended'|'skipped', reason?: string }}
 */
export function injectBlock(content, blockId, blockContent) {
  return upsertRegion(content, blockMarkers(blockId), blockContent);
}

/**
 * A block directive marks where a block belongs in an author-owned AGENTS.md:
 *
 *   <!-- FLEET:BLOCK SECURITY -->
 *
 * The directive occupies a whole line. Muster never writes the file it appears
 * in; it renders a sibling AGENTS.<hostname>.md with the directives expanded.
 */
// The trailing \r matters: renderBlocks splits on \n alone to reproduce the
// file byte-for-byte, so on a CRLF file every line still ends with \r.
const DIRECTIVE_LINE = /^[ \t]*<!--[ \t]*FLEET:BLOCK[ \t]+([A-Za-z0-9_-]+)[ \t]*-->[ \t\r]*$/;

export function buildDirective(blockId) {
  return `<!-- FLEET:BLOCK ${blockId} -->`;
}

/**
 * List the block ids marked by a directive, in document order.
 *
 * @param {string} content
 * @returns {string[]}
 */
export function findDirectives(content) {
  const ids = [];
  for (const line of content.split(/\r?\n/)) {
    const match = DIRECTIVE_LINE.exec(line);
    if (match) {
      ids.push(match[1]);
    }
  }
  return ids;
}

/**
 * List the block ids that appear as a legacy expanded `START`/`END` pair.
 *
 * @param {string} content
 * @returns {string[]}
 */
export function findExpandedBlocks(content) {
  const ids = [];
  const pattern = /<!--\s*([A-Za-z0-9_-]+):START\s*-->/g;
  let match = pattern.exec(content);
  while (match) {
    const id = match[1];
    // Match the END marker as loosely as the START one, so a hand-written pair
    // with unusual spacing is recognised as a pair rather than half of one.
    const endMarker = new RegExp(`<!--\\s*${escapeRegex(id)}:END\\s*-->`);
    if (endMarker.test(content) && !ids.includes(id)) {
      ids.push(id);
    }
    match = pattern.exec(content);
  }
  return ids;
}

/**
 * List block ids with exactly one of the two markers.
 *
 * A half-pair is not a placement, so its block is still appended — but the
 * orphan marker stays in the render and needs reporting, the way the older
 * marker-injection path reported `mismatched-markers`.
 *
 * @param {string} content
 * @returns {string[]}
 */
export function findMalformedBlocks(content) {
  const ids = new Set();
  const complete = new Set(findExpandedBlocks(content));
  for (const marker of ['START', 'END']) {
    const pattern = new RegExp(`<!--\\s*([A-Za-z0-9_-]+):${marker}\\s*-->`, 'g');
    let match = pattern.exec(content);
    while (match) {
      if (!complete.has(match[1])) {
        ids.add(match[1]);
      }
      match = pattern.exec(content);
    }
  }
  return [...ids];
}

/**
 * Render an author-owned AGENTS.md into its host variant.
 *
 * The result is the input verbatim, with every known directive line replaced by
 * the expanded block. Prose, whitespace, unknown directives and legacy expanded
 * pairs all pass through untouched — the only edits are the substitutions and
 * the append of any configured block that the file places nowhere at all.
 *
 * @param {string} content - The versioned file's content.
 * @param {Array<{id: string, content: string}>} blocks - Configured blocks, in order.
 * @returns {{content: string, expanded: string[], unknown: string[], missing: string[], legacy: string[], malformed: string[], duplicated: string[]}}
 */
export function renderBlocks(content, blocks) {
  const blockById = new Map(blocks.map((block) => [block.id, block.content]));
  const legacy = findExpandedBlocks(content);
  const expanded = [];
  const unknown = [];

  const rendered = content
    .split('\n')
    .map((line) => {
      const match = DIRECTIVE_LINE.exec(line);
      if (!match) {
        return line;
      }
      const id = match[1];
      if (!blockById.has(id)) {
        unknown.push(id);
        return line;
      }
      expanded.push(id);
      return `<!-- ${id}:START -->\n${blockById.get(id)}\n<!-- ${id}:END -->`;
    })
    .join('\n');

  // A configured block with no placement still has to reach the vessel: append
  // it to the render (never to the author's file) so a forgotten directive
  // cannot silently drop a guardrail. A legacy expanded pair counts as a
  // placement — appending alongside it would render the block twice.
  const missing = blocks
    .filter((block) => !expanded.includes(block.id) && !legacy.includes(block.id))
    .map((block) => block.id);
  let result = rendered;
  for (const id of missing) {
    const block = `<!-- ${id}:START -->\n${blockById.get(id)}\n<!-- ${id}:END -->`;
    const trimmed = result.trimEnd();
    result = trimmed.length > 0 ? `${trimmed}\n\n${block}\n` : `${block}\n`;
  }

  return {
    content: result,
    expanded,
    unknown,
    missing,
    legacy,
    malformed: findMalformedBlocks(content),
    duplicated: legacy.filter((id) => expanded.includes(id)),
  };
}

/**
 * Build a stub AGENTS.md for a new vessel.
 *
 * The stub carries a directive per configured block, not expanded bodies: the
 * versioned file stays author-owned and the blocks are filled in at render time.
 *
 * @param {string} vesselName - The vessel name.
 * @param {Array<{id: string}>} blocks - Blocks to mark with a directive.
 * @returns {string}
 */
export function buildStub(vesselName, blocks) {
  const lines = [
    `# Agent Instructions for \`${vesselName}\``,
    '',
    '<!-- Add vessel-specific instructions here. -->',
  ];

  if (blocks.length > 0) {
    lines.push('');
    for (const { id } of blocks) {
      lines.push(buildDirective(id));
    }
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Strip a block's markers and content from a content string.
 *
 * @param {string} content - The current file content.
 * @param {string} blockId - The block identifier to strip.
 * @returns {string} Content with the block removed.
 */
export function stripBlock(content, blockId) {
  return removeRegion(content, blockMarkers(blockId));
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
