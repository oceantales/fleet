import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildStowageRules,
  classifyTarget,
  escapeIgnorePath,
  legacyExcludeLines,
  renderStowageRegion,
  stowedCollectionDirs,
} from '../src/lib/stowage.js';

test('escapeIgnorePath anchors a generated path to the repository root', () => {
  assert.equal(escapeIgnorePath('AGENTS.md'), '/AGENTS.md');
  assert.equal(escapeIgnorePath('.claude/settings.local.json'), '/.claude/settings.local.json');
});

test('escapeIgnorePath escapes gitignore metacharacters and a trailing space', () => {
  assert.equal(escapeIgnorePath('cargo/a*b.json'), '/cargo/a\\*b.json');
  assert.equal(escapeIgnorePath('cargo/a?b.json'), '/cargo/a\\?b.json');
  assert.equal(escapeIgnorePath('cargo/[draft].md'), '/cargo/\\[draft\\].md');
  assert.equal(escapeIgnorePath('cargo/back\\slash'), '/cargo/back\\\\slash');
  assert.equal(escapeIgnorePath('notes '), '/notes\\ ');
});

test('escapeIgnorePath neutralizes a leading comment or negation character', () => {
  // The anchor does this on its own: `#` and `!` are only special at line start.
  assert.equal(escapeIgnorePath('#notes.md'), '/#notes.md');
  assert.equal(escapeIgnorePath('!notes.md'), '/!notes.md');
});

test('classifyTarget recognises fleet-owned collection members only', () => {
  assert.deepEqual(classifyTarget('.claude/skills/review'), {
    dir: '.claude/skills',
    entry: 'review',
  });
  assert.deepEqual(classifyTarget('.opencode/agents/coder.md'), {
    dir: '.opencode/agents',
    entry: 'coder.md',
  });
  assert.equal(classifyTarget('AGENTS.md'), null);
  assert.equal(classifyTarget('.claude/settings.local.json'), null);
  // `settings` is not a fleet-owned collection, and `docs/` is not an assistant.
  assert.equal(classifyTarget('.claude/settings/local.json'), null);
  assert.equal(classifyTarget('docs/skills/review'), null);
});

test('stowedCollectionDirs names only the directories fleet populated', () => {
  assert.deepEqual(
    stowedCollectionDirs(['.opencode/skills/a', '.claude/agents/b.md', 'AGENTS.md']),
    ['.claude/agents', '.opencode/skills'],
  );
  assert.deepEqual(stowedCollectionDirs(['AGENTS.md']), []);
});

test('buildStowageRules collapses collection assets to one rule per directory', () => {
  const rules = buildStowageRules({
    targets: Array.from({ length: 40 }, (_, i) => `.claude/skills/skill-${i}`),
  });

  assert.deepEqual(rules, ['/.claude/skills/*']);
});

test('buildStowageRules orders root files, then nested paths, then collections', () => {
  const rules = buildStowageRules({
    targets: [
      '.opencode/agents/reviewer.md',
      '.claude/settings.local.json',
      'CLAUDE.md',
      '.claude/agents/coder.md',
      'AGENTS.md',
      'opencode.json',
    ],
  });

  assert.deepEqual(rules, [
    '/AGENTS.md',
    '/CLAUDE.md',
    '/opencode.json',
    '/.claude/settings.local.json',
    '/.claude/agents/*',
    '/.opencode/agents/*',
  ]);
});

test('buildStowageRules globs collection contents so a negation can re-include', () => {
  const rules = buildStowageRules({
    targets: ['.claude/skills/review'],
    trackedEntries: [
      '.claude/skills/deploy-runbook/SKILL.md',
      '.claude/skills/deploy-runbook/references/notes.md',
      '.claude/skills/house-style.md',
      // Fleet created this one, so it needs no negation.
      '.claude/skills/review/SKILL.md',
    ],
  });

  assert.deepEqual(rules, [
    // Contents, not the directory: git cannot re-include a file whose parent
    // directory is excluded.
    '/.claude/skills/*',
    '!/.claude/skills/deploy-runbook/',
    '!/.claude/skills/house-style.md',
  ]);
});

test('buildStowageRules emits no negation for a directory fleet did not stow', () => {
  const rules = buildStowageRules({
    targets: ['.claude/agents/coder.md'],
    trackedEntries: ['.claude/skills/deploy-runbook/SKILL.md', '.claude/settings.json'],
  });

  assert.deepEqual(rules, ['/.claude/agents/*']);
});

test('buildStowageRules writes crew.excludes verbatim, in declared order', () => {
  const rules = buildStowageRules({
    targets: ['AGENTS.md'],
    excludes: ['tmp/*.log', '!tmp/keep.log', 'tmp/*.log'],
  });

  assert.deepEqual(rules, ['/AGENTS.md', 'tmp/*.log', '!tmp/keep.log']);
});

test('buildStowageRules is deterministic regardless of input order', () => {
  const targets = [
    'CLAUDE.md',
    '.opencode/commands/check.md',
    'AGENTS.md',
    '.claude/skills/review',
    '.claude/agents/coder.md',
  ];
  const tracked = ['.claude/skills/z-native/SKILL.md', '.claude/skills/a-native/SKILL.md'];

  const forward = buildStowageRules({ targets, trackedEntries: tracked });
  const reversed = buildStowageRules({
    targets: [...targets].reverse(),
    trackedEntries: [...tracked].reverse(),
  });

  assert.deepEqual(reversed, forward);
  assert.deepEqual(forward, [
    '/AGENTS.md',
    '/CLAUDE.md',
    '/.claude/agents/*',
    '/.claude/skills/*',
    '!/.claude/skills/a-native/',
    '!/.claude/skills/z-native/',
    '/.opencode/commands/*',
  ]);
});

test('renderStowageRegion joins rules one per line', () => {
  assert.equal(renderStowageRegion(['/AGENTS.md', '/CLAUDE.md']), '/AGENTS.md\n/CLAUDE.md');
  assert.equal(renderStowageRegion([]), '');
});

test('legacyExcludeLines covers both the anchored and the unanchored form', () => {
  const lines = legacyExcludeLines(['AGENTS.md', '.claude/agents/coder.md'], ['tmp/*.log']);

  assert.ok(lines.has('AGENTS.md'));
  assert.ok(lines.has('/AGENTS.md'));
  assert.ok(lines.has('.claude/agents/coder.md'));
  assert.ok(lines.has('/.claude/agents/coder.md'));
  assert.ok(lines.has('tmp/*.log'));
  assert.ok(!lines.has('notes-to-self.md'));
});
