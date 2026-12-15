import test from 'node:test';
import assert from 'node:assert/strict';

import { tutorIntentDetector } from '../tutor.intent.js';

test('detects normal English conversation', () => {
  assert.equal(tutorIntentDetector.detect('I went to the office yesterday.'), 'conversation');
});

test('detects Indonesian vocabulary question', () => {
  assert.equal(tutorIntentDetector.detect('Apa arti kata reliable?'), 'language_question');
});

test('detects Indonesian grammar question', () => {
  assert.equal(tutorIntentDetector.detect('Kenapa harus menggunakan went?'), 'language_question');
});

test('detects translation request', () => {
  assert.equal(tutorIntentDetector.detect('Bagaimana cara mengatakan saya lapar?'), 'translation');
});

test('detects direct translation instruction', () => {
  assert.equal(
    tutorIntentDetector.detect('Tolong terjemahkan saya sedang bekerja.'),
    'translation',
  );
});

test('preserves unknown intent as conversation', () => {
  assert.equal(tutorIntentDetector.detect('What does accurate mean?'), 'conversation');
});
