const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRoomConversation } = require('./room_conversation.cjs');
const a = 'client-a-1234567890', b = 'client-b-1234567890';
const devices = [{ id: 'switch.bed', name: 'ไฟห้องนอน' }, { id: 'switch.fan', name: 'พัดลมห้องนอน' }, { id: 'light.living', name: 'ไฟห้องนั่งเล่น' }];
test('going opens only bedroom immediately; arrival never repeats the command', () => {
  const resolve = createRoomConversation();
  for (const phrase of ['จะไปห้องนอนนะ', 'จะไปห้องนอนแล้วนะ', 'ฉันจะไปห้องนอนแล้วนะ']) {
    const commands = resolve(phrase, a, devices).commands;
    assert.deepEqual(commands.map(c => c.entity_id), ['switch.bed', 'switch.fan']);
    assert.ok(commands.every(c => c.action === 'on' && c.delay === 0));
  }
  assert.equal(resolve('ถึงแล้ว', b, devices).no_action, true);
  assert.deepEqual(resolve('ถึงแล้ว', a, devices).commands, []);
  assert.equal(resolve('ถึงแล้ว', a, devices).no_action, true);
});
test('expiry, missing identity, cancellation and departure never reuse stale context', () => {
  let time = 0;
  const resolve = createRoomConversation({ now: () => time });
  resolve('จะไปห้องนอนนะ', a, devices);
  time = 300000;
  assert.equal(resolve('ถึงแล้ว', a, devices).no_action, true);
  assert.equal(resolve('จะไปห้องนอนนะ', undefined, devices).commands.length, 2);
  assert.equal(resolve('ถึงแล้ว', undefined, devices).no_action, true);
  for (const phrase of ['ไม่ไปแล้ว', 'ยกเลิก', 'ออกไปซื้อของ']) {
    resolve('จะไปห้องนอนนะ', a, devices);
    resolve(phrase, a, devices);
    assert.equal(resolve('ถึงแล้ว', a, devices).no_action, true);
  }
});
test('missing devices and unrelated messages do not actuate', () => {
  const resolve = createRoomConversation();
  resolve('จะไปห้องนอนนะ', a, devices);
  assert.equal(resolve('ร้อน', a, devices), null);
  assert.equal(resolve('ถึงแล้ว', a, []).no_action, true);
  assert.equal(resolve('เข้ามาแล้ว', a, devices).commands.length, 0);
  assert.equal(resolve('จะไปห้องนอนนะ', a, []).no_action, true);
  assert.equal(resolve('ยังไม่ไปห้องนอนนะ', a, devices).no_action, true);
});
