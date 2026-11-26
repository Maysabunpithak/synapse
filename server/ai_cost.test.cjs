const { test } = require('node:test');
const assert = require('node:assert/strict');
const { exchangeRate, costInBaht, deviceContext } = require('./ai_cost.cjs');

test('uses a valid configured estimate and preserves each historical rate', () => {
  assert.equal(exchangeRate({}), 35);
  assert.equal(exchangeRate({ AI_THB_PER_USD: ' 33.5 ' }), 33.5);
  for (const value of ['0', '-1', 'NaN', 'Infinity'])
    assert.throws(() => exchangeRate({ AI_THB_PER_USD: value }), /positive/);
  assert.equal(costInBaht({ cost_usd: 0.01 }), 0.35);
  assert.equal(costInBaht({ cost_usd: 0.01, thb_per_usd: 33.5 }), 0.335);
  assert.equal(costInBaht({ cost_usd: null, thb_per_usd: 35 }), null);
  assert.equal(costInBaht({ cost_usd: 0 }), 0);
  assert.equal(costInBaht({ cost_usd: 0.00000015 }), 0.00000525);
});

test('device names come from actual commands, not all available devices or invented IDs', () => {
  const devices = [{ id: 'light.a', name: 'ไฟห้องนอน' }, { id: 'fan.b', name: 'พัดลม' }, { id: 'light.c', name: 'ไฟอื่น' }];
  assert.deepEqual(deviceContext([{ entity_id: 'light.a', action: 'on' }, { entity_id: 'light.a', action: 'off' },
    { entity_id: 'fan.b', action: 'on' }, { entity_id: 'light.unknown', action: 'on' }], devices),
  { device_ids: ['light.a', 'fan.b'], device_names: ['ไฟห้องนอน', 'พัดลม'] });
  assert.deepEqual(deviceContext([], devices), { device_ids: [], device_names: [] });
});
