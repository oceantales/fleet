import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStub,
  findDirectives,
  findExpandedBlocks,
  injectBlock,
  renderBlocks,
} from '../src/lib/blocks.js';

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

  it('marks each block with a directive rather than an expanded body', () => {
    const blocks = [
      { id: 'SECURITY', content: 'Security rules.' },
      { id: 'ORG_CONTEXT', content: 'Org context.' },
    ];
    const result = buildStub('myapp', blocks);
    assert.ok(result.includes('<!-- FLEET:BLOCK SECURITY -->'));
    assert.ok(result.includes('<!-- FLEET:BLOCK ORG_CONTEXT -->'));
    assert.ok(!result.includes(':START -->'), 'stub must carry no expanded body');
    assert.ok(!result.includes('Security rules.'));
  });

  it('ends with a newline', () => {
    const result = buildStub('myapp', [{ id: 'TEST', content: 'content' }]);
    assert.ok(result.endsWith('\n'));
  });

  it('builds empty stub when no blocks provided', () => {
    const result = buildStub('myapp', []);
    assert.ok(result.includes('# Agent Instructions for `myapp`'));
    assert.ok(!result.includes('FLEET:BLOCK'));
  });
});

describe('renderBlocks', () => {
  const blocks = [
    { id: 'SECURITY', content: 'Security rules.' },
    { id: 'COMMON', content: 'Org context.' },
  ];

  it('substitutes a directive in place and preserves surrounding prose', () => {
    const source = [
      '# Agent Instructions for `api`',
      '',
      'Prose above.',
      '',
      '<!-- FLEET:BLOCK SECURITY -->',
      '',
      'Prose below.',
      '',
    ].join('\n');

    const result = renderBlocks(source, [blocks[0]]);

    assert.equal(
      result.content,
      [
        '# Agent Instructions for `api`',
        '',
        'Prose above.',
        '',
        '<!-- SECURITY:START -->',
        'Security rules.',
        '<!-- SECURITY:END -->',
        '',
        'Prose below.',
        '',
      ].join('\n'),
    );
    assert.deepEqual(result.expanded, ['SECURITY']);
    assert.deepEqual(result.missing, []);
    assert.deepEqual(result.unknown, []);
  });

  it('expands directives in document order', () => {
    const source = '<!-- FLEET:BLOCK COMMON -->\n<!-- FLEET:BLOCK SECURITY -->\n';
    const result = renderBlocks(source, blocks);
    assert.ok(result.content.indexOf('Org context.') < result.content.indexOf('Security rules.'));
    assert.deepEqual(result.expanded, ['COMMON', 'SECURITY']);
  });

  it('leaves an unknown directive in place and reports it', () => {
    const result = renderBlocks('<!-- FLEET:BLOCK TYPO -->\n', blocks);
    assert.ok(result.content.includes('<!-- FLEET:BLOCK TYPO -->'));
    assert.deepEqual(result.unknown, ['TYPO']);
  });

  it('appends a configured block that has no directive and reports it', () => {
    const result = renderBlocks('# api\n\n<!-- FLEET:BLOCK SECURITY -->\n', blocks);
    assert.deepEqual(result.expanded, ['SECURITY']);
    assert.deepEqual(result.missing, ['COMMON']);
    assert.ok(result.content.includes('Org context.'));
    assert.ok(
      result.content.indexOf('Security rules.') < result.content.indexOf('Org context.'),
      'the appended block goes last',
    );
  });

  it('passes a legacy expanded pair through verbatim and reports it', () => {
    const source = '# api\n\n<!-- SECURITY:START -->\nStale body.\n<!-- SECURITY:END -->\n';
    const result = renderBlocks(source, [blocks[0]]);
    assert.ok(result.content.includes('Stale body.'), 'stale body must survive untouched');
    assert.deepEqual(result.legacy, ['SECURITY']);
    assert.deepEqual(result.duplicated, []);
  });

  it('treats a legacy pair as a placement so the block is not appended twice', () => {
    const source = '# api\n\n<!-- SECURITY:START -->\nStale body.\n<!-- SECURITY:END -->\n';
    const result = renderBlocks(source, [blocks[0]]);
    assert.deepEqual(result.missing, [], 'legacy placement suppresses the append');
    assert.equal(
      result.content.match(/<!-- SECURITY:START -->/g).length,
      1,
      'the block must appear exactly once',
    );
  });

  it('reports a block placed both as a directive and as a legacy pair', () => {
    const source = '<!-- FLEET:BLOCK SECURITY -->\n\n<!-- SECURITY:START -->\nStale.\n<!-- SECURITY:END -->\n';
    const result = renderBlocks(source, [blocks[0]]);
    assert.deepEqual(result.duplicated, ['SECURITY']);
  });

  it('ignores a directive that is not alone on its line', () => {
    const result = renderBlocks('text <!-- FLEET:BLOCK SECURITY --> more\n', [blocks[0]]);
    assert.deepEqual(result.expanded, []);
    assert.deepEqual(result.missing, ['SECURITY']);
    assert.ok(result.content.startsWith('text <!-- FLEET:BLOCK SECURITY --> more'));
  });

  it('tolerates leading whitespace around a directive', () => {
    const result = renderBlocks('  <!--  FLEET:BLOCK SECURITY  -->  \n', [blocks[0]]);
    assert.deepEqual(result.expanded, ['SECURITY']);
  });

  it('expands directives in a CRLF file', () => {
    const result = renderBlocks('# api\r\n\r\n<!-- FLEET:BLOCK SECURITY -->\r\n', [blocks[0]]);
    assert.deepEqual(result.expanded, ['SECURITY'], 'a trailing \\r must not defeat the match');
    assert.deepEqual(result.missing, [], 'the block must not also be appended');
    assert.ok(result.content.includes('Security rules.'));
  });
});

describe('findDirectives and findExpandedBlocks', () => {
  it('lists directive ids in document order', () => {
    assert.deepEqual(
      findDirectives('<!-- FLEET:BLOCK B -->\ntext\n<!-- FLEET:BLOCK A -->\n'),
      ['B', 'A'],
    );
  });

  it('lists only complete expanded pairs', () => {
    const content = '<!-- A:START -->\nx\n<!-- A:END -->\n<!-- B:START -->\n';
    assert.deepEqual(findExpandedBlocks(content), ['A']);
  });

  it('recognises a pair whose markers use unusual spacing', () => {
    assert.deepEqual(findExpandedBlocks('<!--A:START-->\nx\n<!--A:END-->\n'), ['A']);
  });
});
