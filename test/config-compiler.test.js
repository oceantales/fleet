import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compileToClaude,
  compileToOpencode,
  mergeAgentsJson,
  resetAnchorWarnings,
} from '../src/lib/config-compiler.js';
import { captureOutput } from './helpers/test-helpers.js';

test('compileToOpencode wraps object permissions under permission', () => {
  const compiled = compileToOpencode({
    read: { '*.env': 'deny' },
    edit: { '*.env': 'deny' },
    bash: { 'git status*': 'allow' },
    external_directory: { '../core/**': 'allow' },
  });

  assert.equal(compiled.$schema, 'https://opencode.ai/config.json');
  assert.deepEqual(compiled.permission.read, { '*.env': 'deny' });
  assert.deepEqual(compiled.permission.edit, { '*.env': 'deny' });
  assert.deepEqual(compiled.permission.bash, { 'git status*': 'allow' });
  assert.deepEqual(compiled.permission.external_directory, { '../core/**': 'allow' });
});

test('compileToOpencode preserves scalar entries', () => {
  const compiled = compileToOpencode({
    webfetch: 'allow',
    doom_loop: 'ask',
  });

  assert.equal(compiled.permission.webfetch, 'allow');
  assert.equal(compiled.permission.doom_loop, 'ask');
});

test('compileToClaude translates bash rules to Bash(cmd:*) format', () => {
  const compiled = compileToClaude({
    bash: {
      '*': 'allow',
      'git status*': 'allow',
      'npm test*': 'ask',
      'rm -rf*': 'deny',
    },
  });

  assert.ok(compiled.permissions.allow.includes('Bash(git status:*)'));
  assert.ok(compiled.permissions.ask.includes('Bash(npm test:*)'));
  assert.ok(compiled.permissions.deny.includes('Bash(rm -rf:*)'));
  assert.equal(compiled.permissions.allow.some((entry) => entry === 'Bash(*)'), false);
});

test('compileToClaude translates read rules to Read(./**/*.ext)', () => {
  const compiled = compileToClaude({
    read: {
      '*': 'allow',
      '*.env': 'deny',
      '*.md': 'allow',
    },
  });

  assert.ok(compiled.permissions.deny.includes('Read(./**/*.env)'));
  assert.ok(compiled.permissions.allow.includes('Read(./**/*.md)'));
  assert.equal(compiled.permissions.allow.some((entry) => entry === 'Read(./**/*)'), false);
});

test('compileToClaude translates edit rules to Edit rules alone', () => {
  const compiled = compileToClaude({
    edit: {
      '*': 'allow',
      '*.env': 'deny',
    },
  });

  assert.ok(compiled.permissions.deny.includes('Edit(./**/*.env)'));
  // Claude consults Edit(path) and Read(path) only; a Write or MultiEdit path
  // rule is accepted, never applied, and reported as unmatched at startup.
  assert.equal(compiled.permissions.deny.some((entry) => entry.startsWith('Write(')), false);
  assert.equal(compiled.permissions.deny.some((entry) => entry.startsWith('MultiEdit(')), false);
});

test('mergeAgentsJson merges object entries with addon winning conflicts', () => {
  const merged = mergeAgentsJson(
    {
      bash: { 'git status*': 'allow', 'curl*': 'ask' },
    },
    {
      bash: { 'curl*': 'allow' },
    },
  );

  assert.deepEqual(merged.bash, {
    'git status*': 'allow',
    'curl*': 'allow',
  });
});

test('mergeAgentsJson replaces scalar entries', () => {
  const merged = mergeAgentsJson(
    { webfetch: 'deny' },
    { webfetch: 'allow' },
  );

  assert.equal(merged.webfetch, 'allow');
});

test('mergeAgentsJson preserves base keys omitted by addon', () => {
  const merged = mergeAgentsJson(
    {
      read: { '*.md': 'allow' },
      bash: { 'git status*': 'allow' },
    },
    {
      bash: { 'npm test*': 'allow' },
    },
  );

  assert.deepEqual(merged.read, { '*.md': 'allow' });
  assert.deepEqual(merged.bash, { 'git status*': 'allow', 'npm test*': 'allow' });
});

test('mergeAgentsJson handles empty or missing addon gracefully', () => {
  const base = {
    read: { '*.md': 'allow' },
  };

  assert.deepEqual(mergeAgentsJson(base), base);
  assert.deepEqual(mergeAgentsJson(base, {}), base);
});

// lsp passthrough — OpenCode top-level key

test('compileToOpencode places lsp block at root, not under permission', () => {
  const lspConfig = {
    'german-lint': {
      command: 'uv',
      args: ['run', '--with', 'pygls>=2.0', 'skills/german/scripts/german_lint.py', '--lsp'],
    },
  };
  const compiled = compileToOpencode({
    read: { '*.env': 'deny' },
    lsp: lspConfig,
  });

  assert.deepEqual(compiled.lsp, lspConfig);
  assert.equal(Object.prototype.hasOwnProperty.call(compiled.permission, 'lsp'), false);
});

test('compileToOpencode without lsp produces no lsp key at root', () => {
  const compiled = compileToOpencode({ read: { '*': 'allow' } });
  assert.equal(Object.prototype.hasOwnProperty.call(compiled, 'lsp'), false);
});

test('compileToClaude ignores lsp key (no LSP concept in Claude)', () => {
  const compiled = compileToClaude({
    lsp: { 'my-lsp': { command: 'lsp-server' } },
    bash: { 'git status*': 'allow' },
  });

  assert.ok(compiled.permissions.allow.includes('Bash(git status:*)'));
  assert.equal(compiled.permissions.allow.some((e) => e.includes('lsp')), false);
  assert.equal(compiled.permissions.deny.some((e) => e.includes('lsp')), false);
});

// toClaudePathPattern — tested via compileToClaude read rules

test('toClaudePathPattern: ./ prefix is kept as-is', () => {
  const compiled = compileToClaude({ read: { './src/**': 'allow' } });
  assert.ok(compiled.permissions.allow.includes('Read(./src/**)'));
});

test('toClaudePathPattern: ../ prefix is kept as-is', () => {
  const compiled = compileToClaude({ read: { '../core/**': 'deny' } });
  assert.ok(compiled.permissions.deny.includes('Read(../core/**)'));
});

test('toClaudePathPattern: / absolute prefix becomes Claude // absolute prefix', () => {
  const compiled = compileToClaude({
    read: { '/tmp/**': 'deny' },
    edit: { '/tmp/**': 'deny' },
  });

  assert.ok(compiled.permissions.deny.includes('Read(//tmp/**)'));
  assert.ok(compiled.permissions.deny.includes('Edit(//tmp/**)'));
  assert.equal(compiled.permissions.deny.some((entry) => entry.includes('(./tmp/**)')), false);
});

test('toClaudePathPattern: **/ prefix becomes ./**/<pattern>', () => {
  const compiled = compileToClaude({ read: { '**/*.md': 'allow' } });
  assert.ok(compiled.permissions.allow.includes('Read(./**/*.md)'));
});

test('toClaudePathPattern: bare glob becomes ./**/<pattern>', () => {
  const compiled = compileToClaude({ read: { '*.env': 'deny' } });
  assert.ok(compiled.permissions.deny.includes('Read(./**/*.env)'));
});

// Prototype-pollution guard

test('mergeAgentsJson: __proto__ keys are silently dropped', () => {
  const malicious = JSON.parse('{"__proto__": {"evil": true}, "read": {"*.md": "allow"}}');
  const merged = mergeAgentsJson({}, malicious);
  assert.equal(merged.__proto__, Object.prototype); // prototype unchanged
  assert.equal(({}).evil, undefined);
  assert.deepEqual(merged.read, { '*.md': 'allow' });
});

test('mergeAgentsJson: constructor and prototype keys are silently dropped', () => {
  const base = { read: { '*.md': 'allow' } };
  const addon = JSON.parse('{"constructor": "pwned", "prototype": "pwned"}');
  const merged = mergeAgentsJson(base, addon);
  assert.equal(Object.prototype.hasOwnProperty.call(merged, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(merged, 'prototype'), false);
  assert.deepEqual(merged.read, { '*.md': 'allow' });
});

// ask permission level tests

test('compileToClaude: ask level for read rules routes to ask array', () => {
  const compiled = compileToClaude({
    read: { '*.env': 'ask', '*.md': 'allow' },
  });
  assert.ok(compiled.permissions.ask.includes('Read(./**/*.env)'));
  assert.ok(compiled.permissions.allow.includes('Read(./**/*.md)'));
  assert.equal(compiled.permissions.ask.some((e) => e === 'Read(./**/*.md)'), false);
});

test('compileToClaude: ask level for edit rules routes Edit to ask array', () => {
  const compiled = compileToClaude({
    edit: { '*.env': 'ask' },
  });
  assert.ok(compiled.permissions.ask.includes('Edit(./**/*.env)'));
  assert.equal(compiled.permissions.ask.some((entry) => entry.startsWith('Write(')), false);
  assert.equal(compiled.permissions.ask.some((entry) => entry.startsWith('MultiEdit(')), false);
});

// toClaudeBashPattern — embedded wildcard support

test('toClaudeBashPattern: embedded wildcards are preserved for Claude', () => {
  const warns = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warns.push(args.join(' '));
  try {
    const compiled = compileToClaude({
      bash: {
        'git -C * status*': 'allow',
        '~/.config/opencode/skills/*/scripts/*': 'allow',
        'git * main': 'ask',
      },
    });
    assert.deepEqual(warns, []);
    assert.ok(compiled.permissions.allow.includes('Bash(git -C * status*)'));
    assert.ok(compiled.permissions.allow.includes('Bash(~/.config/opencode/skills/*/scripts/*)'));
    assert.ok(compiled.permissions.ask.includes('Bash(git * main)'));
  } finally {
    console.warn = originalWarn;
  }
});

// Path anchoring — every anchor Claude supports must be reachable from agents.json

test('toClaudePathPattern: ~/ home anchor is preserved', () => {
  const compiled = compileToClaude({
    read: { '~/.ssh/**': 'deny' },
    edit: { '~/.aws/**': 'deny' },
  });

  assert.ok(compiled.permissions.deny.includes('Read(~/.ssh/**)'));
  assert.ok(compiled.permissions.deny.includes('Edit(~/.aws/**)'));
  // The catch-all would produce `./**/~/.ssh/**`, a rule that matches no path.
  assert.equal(compiled.permissions.deny.some((entry) => entry.includes('./**/~/')), false);
});

test('toClaudePathPattern: $HOME/ is normalized to ~/ and reported', async () => {
  resetAnchorWarnings();
  let compiled;
  const { warns } = await captureOutput(() => {
    compiled = compileToClaude({ read: { '$HOME/.gnupg/**': 'deny' } });
  });

  assert.ok(compiled.permissions.deny.includes('Read(~/.gnupg/**)'));
  assert.equal(compiled.permissions.deny.some((entry) => entry.includes('$HOME')), false);
  assert.equal(warns.length, 1);
  assert.match(warns[0], /\$HOME\/\.gnupg\/\*\*/);
  assert.match(warns[0], /Use "~\/" for portability/);
});

test('$HOME warning is reported once per pattern, not once per vessel', async () => {
  resetAnchorWarnings();
  const source = { read: { '$HOME/.netrc': 'deny' } };
  const { warns } = await captureOutput(() => {
    // Compilation runs once per vessel over the same baseline.
    compileToClaude(source);
    compileToClaude(source);
    compileToClaude(source);
  });

  assert.equal(warns.length, 1);
});

test('toClaudePathPattern: other anchors are unchanged by the home cases', () => {
  const compiled = compileToClaude({
    read: {
      '/etc/**': 'deny',
      './local': 'deny',
      '../sibling/**': 'deny',
      '**/*.pem': 'deny',
      '*.key': 'deny',
    },
  });

  assert.ok(compiled.permissions.deny.includes('Read(//etc/**)'));
  assert.ok(compiled.permissions.deny.includes('Read(./local)'));
  assert.ok(compiled.permissions.deny.includes('Read(../sibling/**)'));
  assert.ok(compiled.permissions.deny.includes('Read(./**/*.pem)'));
  assert.ok(compiled.permissions.deny.includes('Read(./**/*.key)'));
});

test('compileToOpencode passes home patterns through verbatim', () => {
  const compiled = compileToOpencode({
    read: { '~/.ssh/**': 'deny', '$HOME/.aws/**': 'deny' },
  });

  assert.deepEqual(compiled.permission.read, {
    '~/.ssh/**': 'deny',
    '$HOME/.aws/**': 'deny',
  });
});

// Documentation keys — agents.json is JSON and cannot carry comments

test('underscore-prefixed top-level key reaches neither output', () => {
  const source = {
    _comment: 'single-slash paths compile to Claude root-anchored //paths',
    read: { '*.env': 'deny' },
  };

  const claude = compileToClaude(source);
  const opencode = compileToOpencode(source);

  assert.equal(Object.hasOwn(opencode, '_comment'), false);
  assert.equal(Object.hasOwn(opencode.permission, '_comment'), false);
  for (const level of ['allow', 'deny', 'ask']) {
    assert.equal(claude.permissions[level].some((entry) => entry.includes('_comment')), false);
  }
});

test('underscore-prefixed key inside a permission map emits no rule', () => {
  const source = {
    read: { _note: 'why these rules exist', '*.env': 'deny' },
    bash: { _note: 'and these', 'git status*': 'allow' },
  };

  const claude = compileToClaude(source);
  const opencode = compileToOpencode(source);

  assert.deepEqual(opencode.permission.read, { '*.env': 'deny' });
  assert.deepEqual(opencode.permission.bash, { 'git status*': 'allow' });
  assert.ok(claude.permissions.deny.includes('Read(./**/*.env)'));
  assert.ok(claude.permissions.allow.includes('Bash(git status:*)'));
  for (const level of ['allow', 'deny', 'ask']) {
    assert.equal(claude.permissions[level].some((entry) => entry.includes('_note')), false);
  }
});
