const { test } = require('node:test');
const assert = require('node:assert/strict');
const { activityIntent } = require('./activity_intent.cjs');
const { fanIntent } = require('./fan_intent.cjs');
const devices = [
  { id: 'light.living', name: 'ไฟห้องนั่งเล่น' },
  { id: 'switch.bed', name: 'ไฟห้องนอน' },
  { id: 'switch.fan', name: 'พัดลมห้องนอน' },
  { id: 'climate.other', name: 'แอร์' },
];
test('every requested activity alias generates the intended device plan', () => {
  for (const [mode, phrases] of Object.entries({
    relax: ['เหนื่อยแล้ว', 'อยากนอน', 'ขอพักหน่อย'],
    task: ['อ่านหนังสือ', 'ทำการบ้าน', 'ขอแสงทำงานหน่อย', 'จะทำงานที่บ้าน'],
    screen: ['ดูซีรีส์', 'ดูละคร', 'ดูบอล'],
  })) for (const phrase of phrases) {
    const result = activityIntent(phrase, devices);
    assert.equal(result.commands.length, 1, phrase);
    assert.equal(result.commands[0].entity_id, 'light.living', phrase);
    assert.equal(result.commands[0].mode, mode, phrase);
    assert.equal(result.commands[0].action, 'on', phrase);
  }
  assert.deepEqual(activityIntent('มาถึงบ้านแล้ว', devices).commands.map(c => c.entity_id), ['light.living']);
  assert.deepEqual(activityIntent('ไปนอนที่ห้องแล้ว', devices).commands.map(c => c.entity_id), ['switch.bed', 'switch.fan']);
  for (const phrase of ['ออกไปซื้อของ', 'ไปทำงานแล้ว', 'ออกไปทำงาน', 'ไม่อยู่บ้านแล้ว']) {
    const commands = activityIntent(phrase, devices).commands;
    assert.equal(commands.length, 3, phrase);
    assert.ok(commands.every(c => c.action === 'off'), phrase);
  }
});
test('negation, future and conflicting activities do not actuate devices', () => {
  for (const phrase of ['ยังไม่ออกไปซื้อของ', 'ยังไม่ออกไปทำงาน', 'ไม่อยากนอน', 'ไม่เหนื่อยแล้ว', 'ไม่ดูบอล', 'ไม่ต้องอ่านหนังสือ', 'ถ้าจะออกไปซื้อของ', 'พรุ่งนี้ไปทำงานแล้ว', 'กลับบ้านแล้วแต่ออกไปซื้อของ', 'ดูบอลแต่อย่าเปิดไฟ']) {
    assert.equal(activityIntent(phrase, devices).no_action, true, phrase);
    assert.deepEqual(activityIntent(phrase, devices).commands, [], phrase);
  }
  assert.equal(activityIntent('เปิดไฟห้องนอน', devices), null);
  assert.equal(activityIntent('ดูบอล', []).no_action, true);
});
test('added fan aliases and their negations are recognized', () => {
  for (const phrase of ['อบอ้าวจัง', 'เหงื่อออกแล้ว']) assert.equal(fanIntent(phrase, devices).commands[0].action, 'on', phrase);
  for (const phrase of ['เย็นพอแล้ว', 'ลมแรงไป']) assert.equal(fanIntent(phrase, devices).commands[0].action, 'off', phrase);
  for (const phrase of ['ไม่อบอ้าว', 'ไม่ได้เหงื่อออก', 'ไม่เย็นพอแล้ว']) {
    assert.equal(fanIntent(phrase, devices).no_action, true, phrase);
  }
});
