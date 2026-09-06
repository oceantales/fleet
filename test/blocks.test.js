import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStub,
  findDirectives,
  findExpandedBlocks,
  findMalformedBlocks,
  injectBlock,
  removeRegion,
  renderBlocks,
  upsertRegion,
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
    const result = renderBlocks('<!-- FLEET:BLOCK COMMON -->\n<!-- FLEET:BLOCK SECURITY -->\n', blocks);
    assert.equal(
      result.content,
      [
        '<!-- COMMON:START -->',
        'Org context.',
        '<!-- COMMON:END -->',
        '<!-- SECURITY:START -->',
        'Security rules.',
        '<!-- SECURITY:END -->',
        '',
      ].join('\n'),
    );
    assert.deepEqual(result.expanded, ['COMMON', 'SECURITY']);
  });

  it('leaves an unknown directive in place and reports it', () => {
    const result = renderBlocks('<!-- FLEET:BLOCK TYPO -->\n', []);
    assert.equal(result.content, '<!-- FLEET:BLOCK TYPO -->\n');
    assert.deepEqual(result.unknown, ['TYPO']);
  });

  it('appends a configured block that has no directive and reports it', () => {
    const result = renderBlocks('# api\n\n<!-- FLEET:BLOCK SECURITY -->\n', blocks);
    assert.equal(
      result.content,
      [
        '# api',
        '',
        '<!-- SECURITY:START -->',
        'Security rules.',
        '<!-- SECURITY:END -->',
        '',
        '<!-- COMMON:START -->',
        'Org context.',
        '<!-- COMMON:END -->',
        '',
      ].join('\n'),
      'the unplaced block is appended last, and nothing else moves',
    );
    assert.deepEqual(result.expanded, ['SECURITY']);
    assert.deepEqual(result.missing, ['COMMON']);
  });

  it('passes a legacy expanded pair through verbatim and appends nothing', () => {
    const source = '# api\n\n<!-- SECURITY:START -->\nStale body.\n<!-- SECURITY:END -->\n';
    const result = renderBlocks(source, [blocks[0]]);
    assert.equal(
      result.content,
      source,
      'a legacy pair is the placement: the file renders back byte-for-byte',
    );
    assert.deepEqual(result.legacy, ['SECURITY']);
    assert.deepEqual(result.missing, [], 'legacy placement suppresses the append');
    assert.deepEqual(result.duplicated, []);
  });

  it('reports a block placed both as a directive and as a legacy pair', () => {
    const source = '<!-- FLEET:BLOCK SECURITY -->\n\n<!-- SECURITY:START -->\nStale.\n<!-- SECURITY:END -->\n';
    const result = renderBlocks(source, [blocks[0]]);
    assert.equal(
      result.content,
      [
        '<!-- SECURITY:START -->',
        'Security rules.',
        '<!-- SECURITY:END -->',
        '',
        '<!-- SECURITY:START -->',
        'Stale.',
        '<!-- SECURITY:END -->',
        '',
      ].join('\n'),
      'the duplicate is rendered as authored — reported, not silently repaired',
    );
    assert.deepEqual(result.duplicated, ['SECURITY']);
  });

  it('ignores a directive that is not alone on its line', () => {
    const result = renderBlocks('text <!-- FLEET:BLOCK SECURITY --> more\n', [blocks[0]]);
    assert.equal(
      result.content,
      [
        'text <!-- FLEET:BLOCK SECURITY --> more',
        '',
        '<!-- SECURITY:START -->',
        'Security rules.',
        '<!-- SECURITY:END -->',
        '',
      ].join('\n'),
    );
    assert.deepEqual(result.expanded, []);
    assert.deepEqual(result.missing, ['SECURITY']);
  });

  it('tolerates leading whitespace around a directive', () => {
    const result = renderBlocks('  <!--  FLEET:BLOCK SECURITY  -->  \n', [blocks[0]]);
    assert.equal(
      result.content,
      '<!-- SECURITY:START -->\nSecurity rules.\n<!-- SECURITY:END -->\n',
    );
    assert.deepEqual(result.expanded, ['SECURITY']);
  });

  it('expands directives in a CRLF file', () => {
    const result = renderBlocks('# api\r\n\r\n<!-- FLEET:BLOCK SECURITY -->\r\n', [blocks[0]]);
    assert.equal(
      result.content,
      '# api\r\n\r\n<!-- SECURITY:START -->\nSecurity rules.\n<!-- SECURITY:END -->\n',
      'a trailing \\r must not defeat the match',
    );
    assert.deepEqual(result.expanded, ['SECURITY']);
    assert.deepEqual(result.missing, [], 'the block must not also be appended');
  });

  it('renders an empty file as the appended blocks alone', () => {
    const result = renderBlocks('', [blocks[0]]);
    assert.equal(
      result.content,
      '<!-- SECURITY:START -->\nSecurity rules.\n<!-- SECURITY:END -->\n',
    );
    assert.deepEqual(result.missing, ['SECURITY']);
  });
});

/**
 * The bug this guards against shipped green: `SECURITY` was reported in both
 * `legacy` and `missing`, so the block rendered twice. Every configured id must
 * be accounted for exactly once across expanded/legacy/missing, whatever the
 * file looks like.
 */
describe('renderBlocks report invariants', () => {
  const blocks = [
    { id: 'SECURITY', content: 'Security rules.' },
    { id: 'COMMON', content: 'Org context.' },
  ];

  const fixtures = {
    'empty file': '',
    'prose only': '# api\n\nJust prose.\n',
    'one directive': '# api\n\n<!-- FLEET:BLOCK SECURITY -->\n',
    'both directives': '<!-- FLEET:BLOCK SECURITY -->\n<!-- FLEET:BLOCK COMMON -->\n',
    'one legacy pair': '<!-- SECURITY:START -->\nx\n<!-- SECURITY:END -->\n',
    'both legacy pairs':
      '<!-- SECURITY:START -->\nx\n<!-- SECURITY:END -->\n<!-- COMMON:START -->\ny\n<!-- COMMON:END -->\n',
    'directive plus legacy pair, same block':
      '<!-- FLEET:BLOCK SECURITY -->\n<!-- SECURITY:START -->\nx\n<!-- SECURITY:END -->\n',
    'directive for one, legacy for the other':
      '<!-- FLEET:BLOCK SECURITY -->\n<!-- COMMON:START -->\ny\n<!-- COMMON:END -->\n',
    'unknown directive': '<!-- FLEET:BLOCK TYPO -->\n',
    'unknown directive beside a known one':
      '<!-- FLEET:BLOCK TYPO -->\n<!-- FLEET:BLOCK SECURITY -->\n',
    'half a legacy pair': '<!-- SECURITY:START -->\nx\n',
    'CRLF directive': '# api\r\n<!-- FLEET:BLOCK SECURITY -->\r\n',
  };

  const blockSets = {
    'no blocks': [],
    'one block': [blocks[0]],
    'two blocks': blocks,
  };

  for (const [fixtureName, source] of Object.entries(fixtures)) {
    for (const [setName, configured] of Object.entries(blockSets)) {
      it(`accounts for every block exactly once — ${fixtureName} / ${setName}`, () => {
        const report = renderBlocks(source, configured);
        const ids = configured.map((block) => block.id);

        for (const id of ids) {
          const placements = [
            report.expanded.includes(id),
            report.legacy.includes(id),
            report.missing.includes(id),
          ].filter(Boolean).length;
          // A block authored twice — directive and legacy pair — is placed twice
          // on purpose and reported via `duplicated`; everything else is placed once.
          const allowed = report.duplicated.includes(id) ? 2 : 1;
          assert.equal(
            placements,
            allowed,
            `${id} must be reported in exactly ${allowed} of expanded/legacy/missing, got ${placements}`,
          );
        }

        assert.deepEqual(
          report.missing.filter((id) => report.legacy.includes(id)),
          [],
          'a legacy placement must never also be reported missing',
        );
        assert.deepEqual(
          report.missing.filter((id) => report.expanded.includes(id)),
          [],
          'an expanded block must never also be reported missing',
        );
        assert.deepEqual(
          report.duplicated,
          report.legacy.filter((id) => report.expanded.includes(id)),
          'duplicated is exactly the legacy/expanded overlap',
        );
        for (const id of report.unknown) {
          assert.ok(!ids.includes(id), 'a configured id must never be reported unknown');
        }
      });

      it(`renders every configured block exactly once — ${fixtureName} / ${setName}`, () => {
        const report = renderBlocks(source, configured);
        for (const { id } of configured) {
          if (report.duplicated.includes(id) || report.malformed.includes(id)) {
            // Authored twice, or left half-written: rendered as authored and
            // reported, not silently repaired.
            continue;
          }
          const starts = report.content.split(`<!-- ${id}:START -->`).length - 1;
          assert.equal(starts, 1, `${id} must appear exactly once in the render, got ${starts}`);
        }
      });
    }
  }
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

  it('reports an unpaired marker as malformed, not as a placement', () => {
    assert.deepEqual(findMalformedBlocks('<!-- A:START -->\nx\n'), ['A']);
    assert.deepEqual(findMalformedBlocks('x\n<!-- A:END -->\n'), ['A']);
    assert.deepEqual(findMalformedBlocks('<!-- A:START -->\nx\n<!-- A:END -->\n'), []);
  });

  it('a half-pair leaves the block unplaced so it is still appended', () => {
    const result = renderBlocks('<!-- SECURITY:START -->\nx\n', [
      { id: 'SECURITY', content: 'Security rules.' },
    ]);
    assert.deepEqual(result.malformed, ['SECURITY']);
    assert.deepEqual(result.legacy, [], 'a half-pair is not a legacy placement');
    assert.deepEqual(result.missing, ['SECURITY'], 'so the block must still reach the vessel');
  });
});

describe('upsertRegion', () => {
  // Markers whose written form carries a note the detector must not require.
  const markers = {
    start: '# FLEET:STOWAGE:START — managed by fleet crew muster; do not edit',
    end: '# FLEET:STOWAGE:END',
    startPattern: /^[ \t]*# FLEET:STOWAGE:START\b.*$/m,
    endPattern: /^[ \t]*# FLEET:STOWAGE:END\b.*$/m,
  };

  it('appends a region to a file that has none, keeping existing content', () => {
    const result = upsertRegion('build/\n', markers, '/AGENTS.md');
    assert.equal(result.status, 'appended');
    assert.equal(
      result.content,
      `build/\n\n${markers.start}\n/AGENTS.md\n${markers.end}\n`,
    );
  });

  it('replaces the whole region, so a dropped rule needs no removal step', () => {
    const existing = `# keep\n${markers.start}\n/OLD.md\n/GONE.md\n${markers.end}\n# also keep\n`;
    const result = upsertRegion(existing, markers, '/NEW.md');
    assert.equal(result.status, 'injected');
    assert.equal(
      result.content,
      `# keep\n${markers.start}\n/NEW.md\n${markers.end}\n# also keep\n`,
    );
  });

  it('recognises a hand-trimmed marker as half of a pair and refuses to modify', () => {
    const existing = '# FLEET:STOWAGE:START\n/AGENTS.md\nbuild/\n';
    const result = upsertRegion(existing, markers, '/AGENTS.md');
    assert.equal(result.status, 'skipped');
    assert.equal(result.reason, 'mismatched-markers');
    assert.equal(result.content, existing);
  });

  it('writes a bare marker pair for an empty body', () => {
    const result = upsertRegion('', markers, '');
    assert.equal(result.content, `${markers.start}\n${markers.end}\n`);
  });

  it('removeRegion takes the markers with it and leaves the rest', () => {
    const existing = `# keep\n${markers.start}\n/AGENTS.md\n${markers.end}\nbuild/\n`;
    assert.equal(removeRegion(existing, markers), '# keep\nbuild/\n');
  });

  it('removeRegion leaves a file that carries no region untouched', () => {
    assert.equal(removeRegion('build/\n', markers), 'build/\n');
  });
});
