const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function isolatedParser(text, resolvedDevice = null, options = {}) {
  const routes = new Map();
  const sent = [];
  const writes = new Map();
  const app = {use(){}, get(route, fn){routes.set(route,fn);}, post(route, fn){routes.set(route,fn);}, listen(){}};
  const express = Object.assign(() => app, {json:()=>()=>{}});
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'ai.cjs'),'utf8'), {
    __dirname, process:{env:{HA_TOKEN:'test'},exit(){throw new Error('unexpected exit');}}, console:{log(){},error(){}},
    setTimeout,
    require(name) {
      if(name==='dotenv') return {config(){}};
      if(name==='express') return express;
      if(name==='path') return path;
      if(name==='./ai_cost.cjs') return { ...require('./ai_cost.cjs'), exchangeRate: () => options.rate ?? 35 };
      if(name==='./supabase_logs.cjs') return {createLogSync:()=>({schedule(){}})};
      if(name==='fs') return {readFileSync:file=> writes.get(file) || '[]',writeFileSync:(file,value)=>writes.set(file,value)};
      if(name==='./ai_provider.cjs') return {
        getAIConfig:()=>({provider:'gemini',fallbackProvider:'typhoon',apiKey:'test',model:'gemini-2.5-flash',priceInput:0.15,priceOutput:0.6}),
        generateText:options.generateText || (async()=>({text,provider:'typhoon',model:'test-typhoon',fallbackFrom:'gemini',priceInput:options.priceInput ?? null,priceOutput:options.priceOutput ?? null,inputTokens:4,outputTokens:5,totalTokens:9})),
      };
      if(name==='./ai_fallback.cjs') return {
        normalize:value=>value, resolveDevice:()=>resolvedDevice,
        sendToHA:async command=>sent.push(command),
        handleRules:options.handleRules || ((_t,_m,_d,res)=>res.json({fallback:true})),
        LIGHT_MODES:{}, MODE_TH:{}, luxToBrightness:value=>value,
      };
      throw new Error('Unexpected import '+name);
    },
  });
  return {routes,sent,writes};
}

test('normalized Typhoon response reaches the existing command route and records unknown cost',async()=>{
  const {routes,sent,writes}=isolatedParser('{"intent":"turn_on","entity_id":"switch.test","speech":"เปิดแล้วค่ะ"}');
  let response;
  await routes.get('/parse')({body:{message:'เปิดไฟ',devices:[{id:'switch.test',name:'ไฟห้องนอน'}]}},{json:value=>response=value});
  assert.equal(response.commands[0].entity_id,'switch.test');
  assert.equal(response.speech,'เปิดแล้วค่ะ');
  assert.equal(sent.length,1);
  const costs=JSON.parse(writes.get(path.join(__dirname,'ai_cost_log.json')));
  assert.equal(costs[0].provider,'typhoon');
  assert.equal(costs[0].cost_usd,null);
  assert.equal(costs[0].price_input,null);
  assert.equal(costs[0].fallback_from,'gemini');
  assert.deepEqual(costs[0].device_ids, ['switch.test']);
  assert.deepEqual(costs[0].device_names, ['ไฟห้องนอน']);
  assert.equal(costs[0].cost_thb, null);
  assert.equal(costs[0].thb_per_usd, 35);
});

test('malformed AI text falls back without executing a device',async()=>{
  const {routes,sent}=isolatedParser('not JSON');
  let response;
  await routes.get('/parse')({body:{message:'test',devices:[]}},{json:value=>response=value});
  assert.equal(response.fallback,true);
  assert.equal(sent.length,0);
});

test('a direct Thai on or off command skips the AI provider and reaches Home Assistant',async()=>{
  const device={id:'switch.bedroom',name:'ไฟห้องนอน'};
  const {routes,sent,writes}=isolatedParser('this must not be used',device);
  let response;
  await routes.get('/parse')({body:{message:'เปิดไฟห้องนอน',devices:[device]}},{json:value=>response=value});
  assert.equal(response.commands.length,1);
  assert.equal(response.commands[0].action,'on');
  assert.equal(response.commands[0].entity_id,'switch.bedroom');
  assert.equal(response.commands[0].delay,0);
  assert.equal(sent.length,1);
  assert.equal(writes.has(path.join(__dirname,'ai_cost_log.json')),false);
});

test('multi-device request has one cost row with baht and a saved rate; API and CSV agree', async () => {
  const { routes, writes } = isolatedParser('{"intent":"turn_on","entity_id":"light.one,fan.two"}', null,
    { priceInput: 0.15, priceOutput: 0.6, rate: 33.5 });
  await routes.get('/parse')({ body: { message: 'เตรียมห้อง', devices: [
    { id: 'light.one', name: 'ไฟ' }, { id: 'fan.two', name: 'พัดลม' }, { id: 'light.other', name: 'ไฟอื่น' },
  ] } }, { json() {} });
  const costs = JSON.parse(writes.get(path.join(__dirname, 'ai_cost_log.json')));
  assert.equal(costs.length, 1);
  assert.deepEqual(costs[0].device_names, ['ไฟ', 'พัดลม']);
  assert.equal(costs[0].cost_usd, 0.0000036);
  assert.equal(costs[0].cost_thb, 0.0001206);
  assert.equal(costs[0].thb_per_usd, 33.5);
  let result;
  routes.get('/ai-cost')({}, { json: value => { result = value; } });
  assert.equal(result.summary.total_cost_thb, 0.0001206);
  const csv = writes.get(path.join(__dirname, 'ai_cost_log.csv'));
  assert.match(csv, /ไฟ \/ พัดลม/);
  assert.match(csv, /0\.0001206,33\.5/);
});

test('asynchronous rule fallback is awaited before recording targets and paid malformed responses', async () => {
  const { routes, writes } = isolatedParser('invalid AI JSON', null, {
    handleRules: async (_t, _m, _d, res) => {
      await new Promise(resolve => setTimeout(resolve, 5));
      return res.json({ commands: [{ entity_id: 'light.rule', action: 'on' }] });
    },
  });
  await routes.get('/parse')({ body: { message: 'ดูหนัง', devices: [{ id: 'light.rule', name: 'ไฟดูหนัง' }] } }, { json() {} });
  const rows = JSON.parse(writes.get(path.join(__dirname, 'ai_cost_log.json')));
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].device_names, ['ไฟดูหนัง']);
});

test('concurrent AI requests retain their own model, devices and usage', async () => {
  const { routes, writes } = isolatedParser('', null, {
    generateText: async prompt => {
      const first = prompt.includes('request-one');
      await new Promise(resolve => setTimeout(resolve, first ? 10 : 1));
      return { text: JSON.stringify({ intent: 'turn_on', entity_id: first ? 'light.one' : 'light.two' }),
        model: first ? 'model-one' : 'model-two', provider: 'test', priceInput: 1, priceOutput: 1,
        inputTokens: first ? 1 : 2, outputTokens: 1, totalTokens: first ? 2 : 3 };
    },
  });
  await Promise.all(['one', 'two'].map(name => routes.get('/parse')({ body: {
    message: 'request-' + name, devices: [{ id: 'light.' + name, name }],
  } }, { json() {} })));
  const rows = JSON.parse(writes.get(path.join(__dirname, 'ai_cost_log.json')));
  assert.equal(rows.length, 2);
  for (const name of ['one', 'two']) {
    const row = rows.find(entry => entry.model === 'model-' + name);
    assert.deepEqual(row.device_names, [name]);
    assert.deepEqual(row.device_ids, ['light.' + name]);
    assert.equal(row.input_tokens, name === 'one' ? 1 : 2);
  }
});

test('AI replies with no device command retain usage without inventing a device', async () => {
  const { routes, writes } = isolatedParser('{"intent":"query_location"}');
  await routes.get('/parse')({ body: { message: 'อยู่ไหน', devices: [{ id: 'light.one', name: 'ไฟ' }] } }, { json() {} });
  const rows = JSON.parse(writes.get(path.join(__dirname, 'ai_cost_log.json')));
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].device_names, []);
});
