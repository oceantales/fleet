import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { injectBlock, buildStub } from '../src/lib/blocks.js';

describe('injectBlock', () => {
  it('replaces content when both markers are present', () => {
    const content = '# File\n\n<!-- SECURITY:START -->\nOld content.\n<!-- SECURITY:END -->\n\nAfter.\n';
    const result = injectBlock(content, 'SECURITY', 'New security rules.');
    assert.equal(result.status, 'injected');
    assert.ok(result.content.includes('New security rules.'), 'New content should be present');
    assert.ok(!result.content.includes('Old content.'), 'Old content should be removed');
    assert.ok(result.content.includes('<!-- SECURITY:START -->'), 'START marker retained');
    assert.ok(result.content.includes('<!-- SECURITY:END -->'), 'END marker retained');
    assert.ok(result.content.includes('After.'), 'Content after block should be preserved');
  });

  it('returns skipped with mismatched-markers reason when only START is present', () => {
    const content = '# File\n\n<!-- SECURITY:START -->\nNo end marker.\n';
    const result = injectBlock(content, 'SECURITY', 'New content.');
    assert.equal(result.status, 'skipped');
    assert.equal(result.reason, 'mismatched-markers');
    assert.equal(result.content, content, 'Content should be unchanged');
  });

  it('returns skipped with mismatched-markers reason when only END is present', () => {
    const content = '# File\n\nNo start marker.\n<!-- SECURITY:END -->\n';
    const result = injectBlock(content, 'SECURITY', 'New content.');
    assert.equal(result.status, 'skipped');
    assert.equal(result.reason, 'mismatched-markers');
    assert.equal(result.content, content, 'Content should be unchanged');
  });

  it('appends block at end when no markers are present', () => {
    const content = '# File\n\nExisting content.\n';
    const result = injectBlock(content, 'SECURITY', 'Security rules.');
    assert.equal(result.status, 'appended');
    assert.ok(result.content.startsWith('# File\n'), 'Original content preserved at start');
    assert.ok(result.content.includes('<!-- SECURITY:START -->'), 'START marker appended');
    assert.ok(result.content.includes('Security rules.'), 'Block content appended');
    assert.ok(result.content.includes('<!-- SECURITY:END -->'), 'END marker appended');
    assert.ok(result.content.endsWith('\n'), 'File ends with newline');
  });

  it('appends block to empty content', () => {
    const result = injectBlock('', 'SECURITY', 'Rules.');
    assert.equal(result.status, 'appended');
    assert.ok(result.content.includes('<!-- SECURITY:START -->'));
    assert.ok(result.content.includes('Rules.'));
    assert.ok(result.content.includes('<!-- SECURITY:END -->'));
  });

  it('handles trailing newlines in block content consistently', () => {
    const content = '# File\n\n<!-- FOO:START -->\nOld.\n<!-- FOO:END -->\n';
    const blockContent = 'New line 1.\nNew line 2.\n';
    const result = injectBlock(content, 'FOO', blockContent);
    assert.equal(result.status, 'injected');
    assert.ok(result.content.includes('New line 1.'));
    assert.ok(result.content.includes('New line 2.'));
    assert.ok(!result.content.includes('Old.'));
  });

  it('injection is idempotent when run twice', () => {
    const content = '# File\n\nBefore.\n';
    const blockContent = 'Block content.';

    const first = injectBlock(content, 'TEST', blockContent);
    assert.equal(first.status, 'appended');

    const second = injectBlock(first.content, 'TEST', blockContent);
    assert.equal(second.status, 'injected');
    assert.equal(second.content, first.content, 'Running twice should produce same result');
  });
});

describe('buildStub', () => {
  it('includes vessel name header', () => {
    const result = buildStub('myapp', []);
    assert.ok(result.includes('# Agent Instructions for `myapp`'));
  });

  it('includes placeholder comment', () => {
    const result = buildStub('myapp', []);
    assert.ok(result.includes('<!-- Add vessel-specific instructions here. -->'));
  });

  it('includes all injected blocks', () => {
    const blocks = [
      { id: 'SECURITY', content: 'Security rules.' },
      { id: 'ORG_CONTEXT', content: 'Org context.' },
    ];
    const result = buildStub('myapp', blocks);
    assert.ok(result.includes('<!-- SECURITY:START -->'));
    assert.ok(result.includes('Security rules.'));
    assert.ok(result.includes('<!-- SECURITY:END -->'));
    assert.ok(result.includes('<!-- ORG_CONTEXT:START -->'));
    assert.ok(result.includes('Org context.'));
    assert.ok(result.includes('<!-- ORG_CONTEXT:END -->'));
  });

  it('ends with a newline', () => {
    const result = buildStub('myapp', [{ id: 'TEST', content: 'content' }]);
    assert.ok(result.endsWith('\n'));
  });

  it('builds empty stub when no blocks provided', () => {
    const result = buildStub('myapp', []);
    assert.ok(result.includes('# Agent Instructions for `myapp`'));
    assert.ok(!result.includes(':START -->'));
  });
});
