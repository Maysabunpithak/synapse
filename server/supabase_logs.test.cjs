const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { configuration, records, upload, createLogSync } = require('./supabase_logs.cjs');
const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test', SYNAPSE_LOG_SOURCE: 'test-home' };
function fixture(t, rows, fetcher, extra = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'synapse-cloud-logs-'));
  const file = path.join(directory, 'behavior_history.json');
  fs.writeFileSync(file, JSON.stringify(rows));
  const sync = createLogSync({ kind: 'behavior', directory, env, fetcher, warn() {}, ...extra });
  t.after(() => { sync.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  return { directory, file, sync };
}
const row = { timestamp: '2026-11-19T09:00:00', entity_id: 'light.test', ai_action: 'on', success: true };

test('optional configuration stays local and rejects public keys or half-configured secrets', () => {
  assert.equal(configuration({}), null);
  assert.throws(() => configuration({ SUPABASE_URL: env.SUPABASE_URL }), /together/);
  assert.throws(() => configuration({ ...env, SUPABASE_SECRET_KEY: 'sb_publishable_test' }), /server secret/);
  assert.throws(() => configuration({ ...env, SUPABASE_URL: 'http://example.com' }), /HTTPS/);
  assert.deepEqual(createLogSync({ kind: 'behavior', env: {} }).status(), { enabled: false });
});

test('migration IDs are repeatable, preserve identical events and normalize Bangkok timestamps', () => {
  const a = records('behavior', [row, { ...row }], 'home');
  const b = records('behavior', [{ success: true, ai_action: 'on', entity_id: 'light.test', timestamp: row.timestamp }, row], 'home');
  assert.deepEqual(a.map(r => r.id), b.map(r => r.id));
  assert.notEqual(a[0].id, a[1].id);
  assert.equal(a[0].logged_at, '2026-11-19T02:00:00.000Z');
  assert.notEqual(a[0].id, records('behavior', [row], 'another-home')[0].id);
  const cost = { timestamp: '2026-11-19T02:00:00Z', cost_usd: null, price_input: null, provider: 'typhoon' };
  assert.deepEqual(records('ai_cost', [cost], 'home')[0].data, cost);
});

test('secret keys use apikey only, legacy service roles use JWT authorization, conflicts are ignored', async () => {
  for (const legacy of [false, true]) {
    const key = legacy ? 'header.' + Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url') + '.signature' : env.SUPABASE_SECRET_KEY;
    const config = configuration({ ...env, SUPABASE_SECRET_KEY: key });
    await upload(config, 'behavior', records('behavior', [row], config.source), async (url, options) => {
      assert.match(url, /synapse_behavior_logs\?on_conflict=id$/);
      assert.equal(options.headers.apikey, key);
      assert.equal(options.headers.Authorization, legacy ? 'Bearer ' + key : undefined);
      assert.match(options.headers.Prefer, /ignore-duplicates/);
      assert.equal(JSON.parse(options.body)[0].data.entity_id, row.entity_id);
      return { ok: true };
    });
  }
});

test('outage leaves originals untouched, retry sends pending rows, restart skips acknowledged IDs', async t => {
  let failing = true, calls = 0;
  const fetcher = async () => { calls++; return { ok: !failing, status: 503 }; };
  const h = fixture(t, [row], fetcher);
  const before = fs.readFileSync(h.file, 'utf8');
  await assert.rejects(h.sync.sync(), /503/);
  assert.equal(fs.readFileSync(h.file, 'utf8'), before);
  assert.equal(h.sync.status().acknowledged, 0);
  failing = false;
  await h.sync.sync();
  await h.sync.sync();
  assert.equal(calls, 2);
  h.sync.close();
  const restarted = createLogSync({ kind: 'behavior', directory: h.directory, env, fetcher });
  t.after(() => restarted.close());
  assert.equal((await restarted.sync()).uploaded, 0);
  fs.writeFileSync(h.file, JSON.stringify([row, { ...row, ai_action: 'off' }]));
  assert.equal((await restarted.sync()).uploaded, 1);
  assert.equal(calls, 3);
});

test('concurrent flushes share one upload, records appended during upload are sent next time', async t => {
  let release, calls = 0;
  const h = fixture(t, [row], async () => { calls++; if (calls === 1) await new Promise(resolve => { release = resolve; }); return { ok: true }; });
  const first = h.sync.sync(), second = h.sync.sync();
  assert.equal(first, second);
  fs.writeFileSync(h.file, JSON.stringify([row, row]));
  release();
  await first;
  assert.equal((await h.sync.sync()).uploaded, 1);
  assert.equal(calls, 2);
});

test('partial batch failure retries only unsaved batches, and moving projects resends all rows', async t => {
  let fail = true, calls = 0;
  const rows = Array.from({ length: 205 }, (_, i) => ({ ...row, index: i }));
  const h = fixture(t, rows, async () => { calls++; return { ok: !(fail && calls === 2), status: 500 }; });
  await assert.rejects(h.sync.sync());
  assert.equal(h.sync.status().acknowledged, 200);
  fail = false;
  assert.equal((await h.sync.sync()).uploaded, 5);
  h.sync.close();
  const moved = createLogSync({ kind: 'behavior', directory: h.directory,
    env: { ...env, SUPABASE_URL: 'https://other.supabase.co' }, fetcher: async () => ({ ok: true }) });
  t.after(() => moved.close());
  assert.equal((await moved.sync()).uploaded, 205);
});

test('corrupt logs are reported without uploading or overwriting data; errors do not expose secrets', async t => {
  let calls = 0;
  const h = fixture(t, [row], async () => { calls++; return { ok: true }; });
  fs.writeFileSync(h.file, 'broken private data');
  await assert.rejects(h.sync.sync(), /Unable to read logs/);
  assert.equal(calls, 0);
  assert.equal(fs.readFileSync(h.file, 'utf8'), 'broken private data');
  await assert.rejects(upload(configuration(env), 'behavior', [], async () => { throw new Error(env.SUPABASE_SECRET_KEY); }),
    error => !error.message.includes(env.SUPABASE_SECRET_KEY));
});
