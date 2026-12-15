import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { idiomDetector } from '../idiom.detector.js';
import { idiomDataset } from '../idiom.dataset.js';

describe('IdiomDetector', () => {
  it('should contain 50 idioms', () => {
    assert.equal(idiomDataset.length, 50);
  });

  it('should have unique idiom IDs', () => {
    const ids = idiomDataset.map((item) => item.id);

    assert.equal(new Set(ids).size, ids.length);
  });

  it('should detect an idiomatic expression', () => {
    const result = idiomDetector.detect('The exam was a piece of cake.');

    assert.equal(result.length, 1);
    assert.equal(result[0].id, 'IDIOM_001');
    assert.equal(result[0].context, 'idiomatic');
  });

  it('should identify a literal expression', () => {
    const result = idiomDetector.detect('I ate a piece of cake.');

    assert.equal(result.length, 1);
    assert.equal(result[0].context, 'literal');
  });

  it('should identify an ambiguous expression', () => {
    const result = idiomDetector.detect('It is a piece of cake.');

    assert.equal(result.length, 1);
    assert.equal(result[0].context, 'ambiguous');
    assert.equal(result[0].requiresContextValidation, true);
  });

  it('should detect multiple idioms', () => {
    const result = idiomDetector.detect('The exam was a piece of cake. Let us call it a day.');

    assert.equal(result.length, 2);
  });

  it('should support case-insensitive matching', () => {
    const result = idiomDetector.detect('THE EXAM WAS A PIECE OF CAKE.');

    assert.equal(result.length, 1);
    assert.equal(result[0].context, 'idiomatic');
  });

  it('should support verb variations', () => {
    const result = idiomDetector.detect('He spilled the beans about the secret.');

    assert.equal(result.length, 1);
    assert.equal(result[0].phrase, 'spill the beans');
  });

  it('should support pronoun variations', () => {
    const result = idiomDetector.detect('He lost his cool during the meeting.');

    assert.equal(result.length, 1);
    assert.equal(result[0].id, 'IDIOM_029');
  });

  it('should not detect an ordinary sentence', () => {
    const result = idiomDetector.detect('I am fixing a bug in the backend.');

    assert.equal(result.length, 0);
  });

  it('should preserve original character positions', () => {
    const text = 'The exam was A PIECE OF CAKE.';

    const result = idiomDetector.detect(text);

    const match = result[0];

    assert.equal(text.slice(match.startIndex, match.endIndex), 'A PIECE OF CAKE');
  });

  it('should detect every dictionary example', () => {
    for (const item of idiomDataset) {
      const result = idiomDetector.detect(item.example);

      assert.ok(
        result.some((match) => match.id === item.id),
        `Failed to detect ${item.phrase}`,
      );
    }
  });

  it('should detect repeated occurrences', () => {
    const result = idiomDetector.detect('The exam was a piece of cake. I ate a piece of cake.');

    assert.equal(result.length, 2);
    assert.equal(result[0].context, 'idiomatic');
    assert.equal(result[1].context, 'literal');
  });

  it('should not match inside a larger word', () => {
    const result = idiomDetector.detect('This is a piece of cakes.');

    assert.equal(result.length, 0);
  });
});
