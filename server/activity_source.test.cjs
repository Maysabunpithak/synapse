const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('history retains explicit voice/scene origins without changing legacy entries', () => {
  const writes = new Map();
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'behavior_analyzer.cjs'), 'utf8'), {
    module, __dirname, console,
    require(name) {
      if (name === 'fs') return { existsSync: () => false, writeFileSync: (file, data) => writes.set(file, data) };
      if (name === 'path') return path;
      if (name === './supabase_logs.cjs') return { createLogSync: () => ({ schedule() {} }) };
      if (name === './behavior_profile.cjs') return { profileHistory: rows => rows, seedEnabled: () => false, demoEnabled: () => false };
      if (name === './ai_provider.cjs') return {};
      if (name === './fallback.cjs') return {};
      throw new Error(name);
    },
  });
  const base = { entity_id: 'light.a60_rgb_w_wifi', voice_input: 'เปิดไฟ', ai_action: 'on', success: true };
  for (const source of ['voice', 'scene', undefined, 'arbitrary']) module.exports.record({ ...base, source });
  const history = JSON.parse(writes.get(path.join(__dirname, 'behavior_history.json')));
  assert.deepEqual(history.map(entry => entry.source), ['voice', 'scene', undefined, undefined]);
  assert(history.every(entry => entry.device_name === 'ไฟห้องนั่งเล่น'));
  const summary = module.exports.analyzeByEntity(base.entity_id);
  assert.equal(summary.on_count, 4);
  assert.equal(summary.hourly.reduce((sum, count) => sum + count, 0), 4);
  assert.equal(summary.hourly[summary.peak_hour], 4, 'same-hour repeated commands retain count units in history');
  module.exports.record({ ...base, entity_id: 'switch.smart_plug_socket_1' });
  module.exports.record({ ...base, entity_id: 'switch.smart_plug_2_socket_1' });
  const namedHistory = JSON.parse(writes.get(path.join(__dirname, 'behavior_history.json')));
  assert.deepEqual(namedHistory.slice(-2).map(entry => entry.device_name), ['ไฟห้องนอน', 'พัดลมห้องนอน']);
  for (let i = 0; i < 25; i++) module.exports.record({ ...base,
    entity_id: 'light.new_room', device_name: 'ไฟห้องทำงาน', success: i % 2 === 0 });
  const allHistory = JSON.parse(writes.get(path.join(__dirname, 'behavior_history.json')));
  assert.equal(allHistory.length, 31);
  assert.equal(module.exports.getHistory().length, 31);
  const newDeviceHistory = allHistory.filter(entry => entry.entity_id === 'light.new_room');
  assert.equal(newDeviceHistory.length, 25);
  assert(newDeviceHistory.every(entry => entry.device_name === 'ไฟห้องทำงาน'));
  assert.equal(newDeviceHistory.filter(entry => !entry.success).length, 12);
  assert.equal(module.exports.KNOWN_ENTITIES.length, 3);
  for (const entity_id of ['sensor.temperature', '', null, '../bad']) module.exports.record({ ...base, entity_id });
  assert.equal(module.exports.getHistory().length, 31);
});
