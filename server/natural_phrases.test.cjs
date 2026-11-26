const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('all advertised feeling and activity phrases resolve with no live device calls', async () => {
  const sent = [];
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'ai_fallback.cjs'), 'utf8'), {
    module, process: { env: {} }, console: { log() {} },
    require(name) {
      assert.equal(name, 'axios');
      return { post: async (_url, data) => { sent.push(data); } };
    },
  });
  const { handleRules, normalize } = module.exports;
  const devices = [
    { id: 'light.living', name: 'ไฟห้องนั่งเล่น' },
    { id: 'switch.bed', name: 'ไฟห้องนอน' },
    { id: 'switch.fan', name: 'พัดลมห้องนอน' },
  ];
  const groups = [
    [['ร้อน', 'ร้อนจัง', 'อากาศร้อน', 'อากาศร้อนอ่ะ', 'อยู่ ๆ ฉันก็ร้อนอีกแล้ว', 'อยู่อยู่ฉันก็ร้อนอีกแล้ว', 'อยู่ๆ ฉันก็ร้อนอีกแล้ว'], 'switch.fan', 'on'],
    [['หนาว', 'หนาวแล้ว', 'เย็นไป'], 'switch.fan', 'off'],
    [['ง่วง', 'ง่วงแล้ว', 'จะนอนแล้ว', 'อยากพักผ่อน', 'พักผ่อน', 'จะงีบแล้ว'], 'light.living', 'on', 'relax'],
    [['จะทำงาน', 'ทำงาน', 'จะประชุม'], 'light.living', 'on', 'task'],
    [['ดูหนัง', 'จะดูหนัง', 'ดูทีวี', 'ดูจอ'], 'light.living', 'on', 'screen'],
  ];
  for (const [phrases, id, action, mode] of groups) {
    for (const phrase of phrases) {
      let result;
      const before = sent.length;
      await handleRules(normalize(phrase), phrase, devices, { json: value => { result = value; } }, {});
      assert.equal(result.commands.length, 1, phrase);
      assert.equal(result.commands[0].entity_id, id, phrase);
      assert.equal(result.commands[0].action, action, phrase);
      assert.equal(result.commands[0].mode, mode, phrase);
      assert.equal(sent.length, before + 1, phrase);
    }
  }
});
