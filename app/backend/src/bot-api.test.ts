import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeImage, normalizePhone, validBotKey } from './bot-api.js';

test('normalizes UAE mobile numbers', () => {
  for (const phone of ['0501234567', '971501234567', '+971 50 123 4567']) {
    assert.equal(normalizePhone(phone), '+971501234567');
  }
});

test('requires the exact bearer credentials', () => {
  const key = 'a'.repeat(32);
  assert.equal(validBotKey('Bearer ' + key, key), true);
  assert.equal(validBotKey('Bearer ' + key + 'a', key), false);
  assert.equal(validBotKey('Bearer short', 'short'), false);
});

test('rejects invalid and oversized images', () => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=';
  assert.equal(decodeImage(png).type, 'image/png');
  assert.throws(() => decodeImage('data:image/jpeg;base64,' + png), {code:'INVALID_IMAGE'});
  assert.throws(() => decodeImage(Buffer.alloc(2 * 1024 * 1024 + 1).toString('base64')), {code:'IMAGE_TOO_LARGE'});
});
