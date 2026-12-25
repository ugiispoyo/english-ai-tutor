import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPositionAwareGrammarPrompt } from '../grammar.position-prompt.js';

const prompt = buildPositionAwareGrammarPrompt();

test('requires independent clause evaluation', () => {
  assert.ok(prompt.includes('Evaluate every clause independently.'));
});

test('limits contextual protection to matching construction', () => {
  assert.ok(
    prompt.includes('Contextual grammar hints apply only to their matching source construction.'),
  );
});

test('preserves independent grammar errors', () => {
  assert.ok(
    prompt.includes('Preserve valid noun constructions while correcting independent verb errors.'),
  );
});

test('requires repeated correction entries', () => {
  assert.ok(
    prompt.includes(
      'Identical edit entries are allowed and required for identical repeated corrections.',
    ),
  );

  assert.ok(prompt.includes('Never deduplicate repeated correction entries.'));
});

test('requires complete correction reconstruction', () => {
  assert.ok(
    prompt.includes(
      'Applying all edits to the original sentence must reconstruct the complete fix.',
    ),
  );
});

test('preserves JSON response requirement', () => {
  assert.ok(prompt.includes('Return only the required JSON response.'));
});

test('position-aware prompt is deterministic', () => {
  assert.equal(buildPositionAwareGrammarPrompt(), buildPositionAwareGrammarPrompt());
});
