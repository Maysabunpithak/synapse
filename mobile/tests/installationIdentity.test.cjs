const { test } = require('node:test');
const assert = require('node:assert/strict');
const { installationId } = require('../src/installationIdentity.ts');
const first = '8de45adb-4ab3-4d49-9ccf-7404a5cc2582';
const second = '23b345b4-2af0-4b7a-8f9d-cb71bf023de9';

test('one installation retains its ID across reloads and another installation gets another ID', () => {
  let saved = null, generated = 0;
  const storage = { read: () => saved, write: value => { saved = value; } };
  assert.equal(installationId(storage, () => { generated++; return first; }), first);
  assert.equal(installationId(storage, () => { generated++; return second; }), first);
  assert.equal(generated, 1);
  assert.equal(installationId({ read: () => null, write() {} }, () => second), second);
});

test('corrupt IDs and failed persistence are not silently replaced or reported as saved', () => {
  for (const text of ['invalid json', '{"version":1,"id":"invalid"}', '{"version":2,"id":"' + first + '"}'])
    assert.throws(() => installationId({ read: () => text, write() { assert.fail('must not overwrite'); } }, () => first));
  assert.throws(() => installationId({ read: () => null, write() { throw new Error('disk full'); } }, () => first), /disk full/);
});
