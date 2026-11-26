const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
function setup(status = 'ready', deviceState = 'off', entity = 'light.test') {
  const routes = new Map(), sent = [], records = [], presence = [];
  const state = { status, deviceState, duringRead: null };
  const app = { use() {}, get(p, fn) { routes.set(p, fn); }, post(p, fn) { routes.set(p, fn); }, listen() {} };
  const express = Object.assign(() => app, { json: () => () => {} });
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'server.cjs'), 'utf8'), {
    __dirname, process: { env: {}, exit() { throw new Error('exit'); } }, console: { log() {}, error() {} }, setInterval() { return { unref() {} }; }, setTimeout,
    require(name) {
      if (name === 'dotenv') return { config() {} };
      if (name === 'path') return path;
      if (name === './room_conversation.cjs') return require(name);
      if (name === './holiday_calendar.cjs') return { createHolidayCalendar: () => ({ refresh: async () => {}, context: () => ({ dayType: 'weekday' }) }) };
      if (name === './presence_history.cjs') return {
        parsePresenceClient: require('./presence_history.cjs').parsePresenceClient,
        createPresenceHistory: () => ({
          record: (...args) => presence.push(args),
          snapshot: () => ({ atHome: presence.at(-1)?.[0] ?? null, observedAt: Date.now(), expiresAt: Date.now()+3600000 }),
          history: () => [],
        }),
      };
      if (name === './routines.cjs') return { createRoutineService: () => ({
        match: message => message === 'saved routine' ? { id: 'saved-id' } : undefined,
        run: async id => { sent.push({ routine: id }); return { ok: true, speech: 'routine ready' }; },
      }) };
      if (name === 'express') return express;
      if (name === 'cors') return () => () => {};
      if (name === './behavior_analyzer.cjs') return {
        getDecisions: () => [{ entity_id: entity, status: state.status, paused_until: state.pausedUntil, label: 'Test', reason: 'evidence' }],
        getSummary: () => [], record: e => records.push(e),
      };
      if (['./automation_plan.cjs', './room_environment.cjs', './upcoming_automation.cjs', './fan_intent.cjs', './activity_intent.cjs'].includes(name)) return require(name);
      if (name === './server_helpers.cjs') return { HA_URL: 'http://test.invalid', TOKEN: 'test', getDevices: async () => [{ id: 'switch.fan', name: 'พัดลมห้องนอน' }] };
      if (name === './transcribe.cjs') return { createTranscribeRouter() {} };
      if (name === './auth.cjs') return { createAuthRouter() {} };
      if (name === './light_control.cjs') return {};
      if (name === 'axios') return {
        async get() { if (state.duringRead) state.duringRead(); return { data: { state: state.deviceState } }; },
        async post(url, body) { sent.push({ url, body }); },
      };
      throw new Error(name);
    },
  });
  async function call(route, body = {}) { let result; await routes.get(route)({ body }, { status() { return this; }, json(data) { result = data; } }); return result; }
  return { call, state, sent, records, presence };
}
test('arrival executes displayed eligibility, records automatic source and shares cooldown', async () => {
  const h = setup();
  assert.equal((await h.call('/logs/analyze')).automation[0].status, 'away');
  const arrival = await h.call('/trigger/phone-home');
  assert.equal(arrival.executed.length, 1);
  assert.equal(h.sent.length, 1);
  assert.equal(h.records[0].source, 'automatic');
  assert.equal((await h.call('/logs/analyze')).automation[0].status, 'cooldown');
  await h.call('/trigger/phone-home');
  assert.equal(h.sent.length, 1);
});
test('insufficient or paused evidence never sends device commands', async () => {
  for (const status of ['insufficient', 'paused']) {
    const h = setup(status);
    await h.call('/trigger/phone-home');
    assert.equal(h.sent.length, 0);
  }
});
test('living-room Wi-Fi reconnection bypasses pause and cooldown, but home heartbeats do not', async () => {
  const h = setup('paused', 'off', 'light.a60_rgb_w_wifi');
  h.state.pausedUntil = '2026-11-23T12:00:00Z';
  await h.call('/trigger/phone-home');
  assert.equal(h.sent.length, 1);
  await h.call('/trigger/phone-home');
  assert.equal(h.sent.length, 1);
  await h.call('/trigger/phone-left');
  await h.call('/trigger/phone-home');
  assert.equal(h.sent.length, 2);
  await h.call('/trigger/phone-unknown');
  await h.call('/trigger/phone-home');
  assert.equal(h.sent.length, 3);
});
test('living-room arrival works outside learned hours and cancels if presence or manual pause changes during I/O', async () => {
  const h = setup('waiting', 'off', 'light.a60_rgb_w_wifi');
  await h.call('/trigger/phone-home');
  assert.equal(h.sent.length, 1);
  const paused = setup('waiting', 'off', 'light.a60_rgb_w_wifi');
  paused.state.duringRead = () => { paused.state.status = 'paused'; paused.state.pausedUntil = 'new-stop'; };
  await paused.call('/trigger/phone-home');
  assert.equal(paused.sent.length, 0);
  const away = setup('waiting', 'off', 'light.a60_rgb_w_wifi');
  away.state.duringRead = () => { void away.call('/trigger/phone-left'); };
  await away.call('/trigger/phone-home');
  assert.equal(away.sent.length, 0);
});
test('already on, unknown and unavailable devices are skipped', async () => {
  for (const state of ['on', 'unknown', 'unavailable']) {
    const h = setup('ready', state);
    await h.call('/trigger/phone-home');
    assert.equal(h.sent.length, 0);
  }
});
test('manual pause received during state read cancels pending automatic command', async () => {
  const h = setup();
  h.state.duringRead = () => { h.state.status = 'paused'; };
  await h.call('/trigger/phone-home');
  assert.equal(h.sent.length, 0);
});
test('saved routine voice command reaches routine execution without AI parsing', async () => {
  const h = setup();
  const result = await h.call('/ai/command', { message: 'saved routine', source: 'voice' });
  assert.equal(result.ok, true);
  assert.equal(result.speech, 'routine ready');
  assert.equal(h.sent[0].routine, 'saved-id');
});

test('negated temperature is acknowledged without calling AI or changing a device', async () => {
  const h = setup();
  for (const message of ['ไม่ร้อนแล้ว', 'ร้อนแต่ไม่ต้องเปิดพัดลม', 'หนาวแต่อย่าปิดพัดลม']) {
    const result = await h.call('/ai/command', { message, source: 'voice' });
    assert.equal(result.ok, true);
    assert.equal(result.no_action, true);
    assert.equal(result.commands.length, 0);
  }
  assert.equal(h.sent.length, 0);
  assert.equal(h.records.length, 0);
});

test('hot and cold phrases execute through the API once without an AI round trip', async () => {
  const h = setup();
  for (const message of ['อยู่ ๆ ฉันก็ร้อนอีกแล้ว', 'หนาวแล้ว']) {
    const result = await h.call('/ai/command', { message, source: 'voice' });
    assert.equal(result.ok, true);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.equal(h.sent.length, 2);
  assert.match(h.sent[0].url, /switch\/turn_on$/);
  assert.match(h.sent[1].url, /switch\/turn_off$/);
});

test('going to bedroom executes immediately and later arrival never repeats it', async () => {
  const h = setup();
  const conversation_id = 'room-client-1234567890';
  const going = await h.call('/ai/command', { message: 'จะไปห้องนอนนะ', conversation_id });
  assert.equal(going.ok, true);
  assert.notEqual(going.no_action, true);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(h.sent.length, 1);
  const other = await h.call('/ai/command', { message: 'ถึงแล้ว', conversation_id: 'other-client-1234567890' });
  assert.equal(other.no_action, true);
  const arrival = await h.call('/ai/command', { message: 'ถึงแล้ว', conversation_id });
  assert.equal(arrival.ok, true);
  assert.equal(arrival.no_action, true);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(h.sent.length, 1);
  assert.match(h.sent[0].url, /switch\/turn_on$/);
});

test('all phone-presence routes persist device identity and reject malformed IDs before Auto', async () => {
  const identity={client_device_id:'8de45adb-4ab3-4d49-9ccf-7404a5cc2582',client_device_name:'Test phone'};
  for(const [route,value] of [['/trigger/phone-home',true],['/trigger/phone-left',false],['/trigger/phone-unknown',null]]) {
    const h=setup('insufficient');
    assert.equal((await h.call(route,identity)).ok,true);
    assert.equal(h.presence[0][0],value);
    assert.deepEqual(h.presence[0][3],identity);
    const invalid=setup();
    assert.equal((await invalid.call(route,{client_device_id:'bad'})).ok,false);
    assert.equal(invalid.presence.length,0);
    assert.equal(invalid.sent.length,0);
  }
});
