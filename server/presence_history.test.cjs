const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createPresenceHistory, MAX_AGE } = require('./presence_history.cjs');
const { parsePresenceClient } = require('./presence_history.cjs');
test('presence persists, confirmations do not invent arrivals, missing data becomes unknown', t => {
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'synapse-presence-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'history.json'), store=createPresenceHistory(file), now=100000;
 assert.equal(store.snapshot(now).atHome,null);
 store.record(true,'phone-wifi',now); store.record(true,'phone-wifi',now+1000);
 assert.equal(store.history()[1].event,'confirmation');
 const restored=createPresenceHistory(file);
 assert.equal(restored.snapshot(now+2000).atHome,true);
 assert.equal(restored.snapshot(now+1000+MAX_AGE).atHome,null);
 restored.record(null,'phone-wifi',now+3000);
 assert.equal(restored.snapshot(now+3000).atHome,null);
 restored.record(false,'phone-wifi',now+4000);
 assert.equal(restored.snapshot(now+4000).atHome,false);
 assert.equal(restored.history()[0].time,now);
});

test('device identity persists and confirmations are determined per reporting installation', t => {
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'synapse-presence-devices-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'history.json'), store=createPresenceHistory(file), now=100000;
 const a={client_device_id:'8de45adb-4ab3-4d49-9ccf-7404a5cc2582',client_device_name:'Samsung Test'};
 const b={client_device_id:'23b345b4-2af0-4b7a-8f9d-cb71bf023de9',client_device_name:'Google Test'};
 store.record(true,'phone-wifi',now,a);
 store.record(true,'phone-wifi',now+1,b);
 store.record(false,'phone-wifi',now+2,b);
 store.record(true,'phone-wifi',now+3,a);
 const restored=createPresenceHistory(file);
 assert.deepEqual(restored.history().map(r=>r.event),['home-observed','home-observed','away-observed','confirmation']);
 assert.equal(restored.history()[0].client_device_id,a.client_device_id);
 assert.equal(restored.history()[1].client_device_name,b.client_device_name);
 store.record(null,'phone-wifi',now+4);
 assert.equal(store.history().at(-1).client_device_id,undefined);
 assert.equal(store.snapshot(now+4).atHome,null);
});

test('invalid metadata is rejected, old callers stay supported, arbitrary fields are not stored', () => {
 assert.deepEqual(parsePresenceClient({}),{});
 for(const input of [{client_device_id:'fake'}, {client_device_name:'phone'},
  {client_device_id:'8de45adb-4ab3-4d49-9ccf-7404a5cc2582',client_device_name:'x'.repeat(101)}])
  assert.throws(()=>parsePresenceClient(input),/Invalid/);
 assert.deepEqual(parsePresenceClient({client_device_id:'8DE45ADB-4AB3-4D49-9CCF-7404A5CC2582',serial:'not stored'}),
  {client_device_id:'8de45adb-4ab3-4d49-9ccf-7404a5cc2582'});
});
