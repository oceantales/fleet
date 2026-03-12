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
