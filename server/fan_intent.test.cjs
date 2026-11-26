const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fanIntent } = require('./fan_intent.cjs');
const devices = [{ id: 'switch.fan', name: 'พัดลมห้องนอน' }];
test('temperature phrases respect negation and explicit fan instructions', () => {
  for (const text of ['ร้อน', 'ร้อนจัง', 'อยู่ ๆ ฉันก็ร้อนอีกแล้ว', 'อากาศร้อนอ่ะ', 'ไม่ร้อนแล้วแต่เปิดพัดลมให้หน่อย']) {
    assert.equal(fanIntent(text, devices).commands[0].action, 'on', text);
  }
  for (const text of ['หนาว', 'หนาวแล้ว', 'เย็นไป', 'ร้อนแต่ปิดพัดลมก่อน', 'ไม่ร้อนแล้วปิดพัดลมเลย']) {
    assert.equal(fanIntent(text, devices).commands[0].action, 'off', text);
  }
  for (const text of ['ไม่ร้อนแล้ว', 'ไม่ค่อยร้อน', 'ไม่รู้สึกร้อน', 'ไม่หนาวแล้ว', 'ไม่ต้องเปิดพัดลม', 'ร้อนแต่ไม่ต้องเปิดพัดลม', 'หนาวแต่อย่าปิดพัดลม', 'ไม่ร้อนและไม่หนาว', 'ร้อนและหนาว', 'เปิดพัดลมแล้วปิดพัดลม']) {
    assert.equal(fanIntent(text, devices).no_action, true, text);
    assert.deepEqual(fanIntent(text, devices).commands, [], text);
  }
});
test('unrelated and conditional requests continue to the existing parser', () => {
  for (const text of ['ง่วงแล้ว', 'เปิดไฟห้องนอน', 'ถ้าร้อนเปิดพัดลม', 'อีกห้านาทีเปิดพัดลม']) assert.equal(fanIntent(text, devices), null, text);
});
test('missing and ambiguous fans do not invent targets', () => {
  assert.equal(fanIntent('ร้อน', []).no_action, true);
  assert.equal(fanIntent('ร้อน', [...devices, { id: 'fan.two', name: 'พัดลมห้องนั่งเล่น' }]).no_action, true);
});

test('observed wind complaints and narrow transcription error resolve without reversing negations', () => {
  for (const text of ['ลมแรงไป', 'ลมแลงไป', 'โอ้ย พัดลมมันแรงไป', 'พัดลมแรงเกินไป', 'ลมมันแรงไป']) {
    assert.equal(fanIntent(text, devices).commands[0].action, 'off', text);
  }
  for (const text of ['ลมไม่ได้แรงไป', 'พัดลมมันไม่แรงไป', 'ไม่ลมแรงไป', 'ลมแรงไปแต่อย่าปิดพัดลม']) {
    assert.equal(fanIntent(text, devices).no_action, true, text);
    assert.deepEqual(fanIntent(text, devices).commands, [], text);
  }
  assert.equal(fanIntent('เพลงแรงไป', devices), null);
});
