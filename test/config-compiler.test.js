import test from 'node:test';
import assert from 'node:assert/strict';
import { compileToClaude, compileToOpencode, mergeAgentsJson } from '../src/lib/config-compiler.js';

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

test('compileToClaude translates edit rules to Edit/Write/MultiEdit triplets', () => {
  const compiled = compileToClaude({
    edit: {
      '*': 'allow',
      '*.env': 'deny',
    },
  });

  assert.ok(compiled.permissions.deny.includes('Edit(./**/*.env)'));
  assert.ok(compiled.permissions.deny.includes('Write(./**/*.env)'));
  assert.ok(compiled.permissions.deny.includes('MultiEdit(./**/*.env)'));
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
  assert.ok(compiled.permissions.deny.includes('Write(//tmp/**)'));
  assert.ok(compiled.permissions.deny.includes('MultiEdit(//tmp/**)'));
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

test('compileToClaude: ask level for edit rules routes Edit/Write/MultiEdit to ask array', () => {
  const compiled = compileToClaude({
    edit: { '*.env': 'ask' },
  });
  assert.ok(compiled.permissions.ask.includes('Edit(./**/*.env)'));
  assert.ok(compiled.permissions.ask.includes('Write(./**/*.env)'));
  assert.ok(compiled.permissions.ask.includes('MultiEdit(./**/*.env)'));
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
