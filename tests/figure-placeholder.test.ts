import assert from 'node:assert/strict';
import test from 'node:test';

import { getFigureLabelText, isFigureLabelPlaceholder } from '../src/lib/figure-placeholder.ts';

test('isFigureLabelPlaceholder matches fixture-style figure markers only', () => {
  assert.equal(isFigureLabelPlaceholder('assets/figure-placeholder.svg', 'Figure 4'), true);
  assert.equal(isFigureLabelPlaceholder('/nested/path/figure-placeholder.svg', 'Figure 12'), true);
  assert.equal(isFigureLabelPlaceholder('assets/diagram.svg', 'Figure 4'), false);
  assert.equal(isFigureLabelPlaceholder('assets/figure-placeholder.svg', 'Architecture diagram'), false);
});

test('getFigureLabelText falls back to a generic label when alt text is empty', () => {
  assert.equal(getFigureLabelText('Figure 4'), 'Figure 4');
  assert.equal(getFigureLabelText('   '), 'Figure');
});
