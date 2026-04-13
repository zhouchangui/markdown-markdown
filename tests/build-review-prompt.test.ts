import assert from 'node:assert/strict';
import test from 'node:test';

import { buildReviewPrompt } from '../src/lib/review.ts';

test('buildReviewPrompt keeps anchors short and type-aware', () => {
  const prompt = buildReviewPrompt({
    rootPath: '/workspace',
    files: [
      {
        relativePath: 'docs/spec.md',
        id: 'docs/spec.md',
        name: 'spec.md',
        absolutePath: '/workspace/docs/spec.md',
        content: '# Spec',
        lineCount: 1,
      },
    ],
    annotations: [
      {
        filePath: 'docs/spec.md',
        selection: { startLine: 1, endLine: 1 },
        selectedText: '# A Very Long Heading That Should Be Trimmed For Fast AI Lookup',
        note: 'Tighten the title so the document sounds more specific.',
      },
      {
        filePath: 'docs/spec.md',
        selection: { startLine: 3, endLine: 5 },
        selectedText:
          'This is a long paragraph that keeps going across multiple words and should not be copied in full.\n' +
          'It has another sentence that helps the AI locate the block without wasting tokens.\n' +
          'A final line makes the selection feel realistic.',
        note: 'Shorten this paragraph and keep only the useful points.',
      },
      {
        filePath: 'docs/spec.md',
        selection: { startLine: 8, endLine: 10 },
        selectedText:
          '```ts\n' +
          'export function renderThing() {\n' +
          '  return "ok";\n' +
          '}\n' +
          '```',
        note: 'Keep the example but reduce the extra commentary around it.',
      },
    ],
  });

  assert.match(prompt, /Review notes for \/workspace/);
  assert.match(prompt, /Use the file path, line range, and short anchor text/);
  assert.match(prompt, /## docs\/spec\.md \(3 notes\)/);
  assert.match(prompt, /L1-L1 · heading · anchor: "# A Very Long Heading That.*Fast AI Lookup"/);
  assert.match(prompt, /L3-L5 · paragraph · anchor: "This is a long parag.*realistic\."/);
  assert.match(prompt, /L8-L10 · code block · anchor: "export function renderThing\(\) \{ … \}"/);
  assert.doesNotMatch(prompt, /copied in full/);
  assert.doesNotMatch(prompt, /another sentence that helps the AI locate the block without wasting tokens/);
});

test('buildReviewPrompt includes the optional extra instructions', () => {
  const prompt = buildReviewPrompt({
    rootPath: '/workspace',
    files: [
      {
        relativePath: 'docs/spec.md',
        id: 'docs/spec.md',
        name: 'spec.md',
        absolutePath: '/workspace/docs/spec.md',
        content: '# Spec',
        lineCount: 1,
      },
    ],
    annotations: [
      {
        filePath: 'docs/spec.md',
        selection: { startLine: 1, endLine: 1 },
        selectedText: '# Title',
        note: 'Make the title more specific.',
      },
    ],
    extraInstructions: 'Keep the wording aligned with the product name.',
  });

  assert.match(prompt, /Make the title more specific\./);
  assert.match(prompt, /Additional instructions for the reviewer:/);
  assert.match(prompt, /Keep the wording aligned with the product name\./);
});
