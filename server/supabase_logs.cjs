const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const LOGS = {
  behavior: { file: 'behavior_history.json', table: 'synapse_behavior_logs' },
  ai_cost: { file: 'ai_cost_log.json', table: 'synapse_ai_cost_logs' },
  presence: { file: 'presence_history.json', table: 'synapse_presence_logs' },
};

function configuration(env = process.env) {
  const url = (env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url && !key) return null;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY together');
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)))
    throw new Error('Supabase requires HTTPS (except local development)');
  if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/')
    throw new Error('SUPABASE_URL must be the project origin');
  if (!key.startsWith('sb_secret_')) {
    let role;
    try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role; } catch {}
    if (role !== 'service_role') throw new Error('Use a server secret key, not an anon/publishable key');
  }
  const source = (env.SYNAPSE_LOG_SOURCE || 'synapse-home').trim();
  if (!source || source.length > 100) throw new Error('SYNAPSE_LOG_SOURCE must contain 1–100 characters');
  return { url, key, source };
}

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort()
    .map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value);
}

// Stable across restarts/imports; the occurrence counter preserves identical events.
function records(kind, rows, source) {
  if (!LOGS[kind] || !Array.isArray(rows)) throw new Error('Invalid log collection');
  const occurrences = new Map();
  return rows.map(data => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid log row');
    const serialized = canonical(data);
    const occurrence = occurrences.get(serialized) || 0;
    occurrences.set(serialized, occurrence + 1);
    const id = createHash('sha256').update(canonical([source, kind, serialized, occurrence])).digest('hex');
    const stamp = data.timestamp;
    const milliseconds = typeof stamp === 'string'
      ? Date.parse(/(?:Z|[+-]\d\d:\d\d)$/i.test(stamp) ? stamp : stamp + '+07:00') : NaN;
    return { id, source, logged_at: Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : null, data };
  });
}

function readLog(file) {
  if (!fs.existsSync(file)) return [];
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(rows)) throw new Error('Log file must contain an array');
  return rows;
}

async function upload(config, kind, rows, fetcher = fetch) {
  const headers = { apikey: config.key, 'Content-Type': 'application/json',
    Prefer: 'resolution=ignore-duplicates,return=minimal' };
  // New secret keys are opaque, not JWTs. Legacy service_role JWTs use both headers.
  if (!config.key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + config.key;
  let response;
  try {
    response = await fetcher(`${config.url}/rest/v1/${LOGS[kind].table}?on_conflict=id`, {
      method: 'POST', headers, body: JSON.stringify(rows), signal: AbortSignal.timeout(15000),
    });
  } catch { throw new Error('Supabase connection failed; logs remain on disk'); }
  // Do not print provider response bodies: these can contain private event values.
  if (!response.ok) throw new Error(`Supabase log upload failed (HTTP ${response.status})`);
}

function createLogSync({ kind, directory = __dirname, env = process.env, fetcher = fetch,
  warn = message => console.error(message), intervalMs = 30000 } = {}) {
  if (!LOGS[kind]) throw new Error('Unknown log kind');
  const config = configuration(env);
  if (!config) return { sync: async () => ({ enabled: false }), schedule() {}, close() {}, status: () => ({ enabled: false }) };
  const file = path.join(directory, LOGS[kind].file);
  const stateFile = path.join(directory, 'data', 'supabase-sync', kind + '.json');
  const destination = createHash('sha256').update(config.url + '\n' + config.source).digest('hex');
  let acknowledged = new Set();
  if (fs.existsSync(stateFile)) {
    const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    if (saved.destination === destination) {
      if (!Array.isArray(saved.ids)) throw new Error('Invalid Supabase sync checkpoint');
      acknowledged = new Set(saved.ids);
    }
  }
  let running = null, scheduled = null, closed = false, lastError = null;
  async function drain() {
    const pending = records(kind, readLog(file), config.source).filter(row => !acknowledged.has(row.id));
    for (let offset = 0; offset < pending.length; offset += 200) {
      const batch = pending.slice(offset, offset + 200);
      await upload(config, kind, batch, fetcher);
      const next = new Set([...acknowledged, ...batch.map(row => row.id)]);
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      fs.writeFileSync(stateFile + '.tmp', JSON.stringify({ destination, ids: [...next] }), { mode: 0o600 });
      fs.renameSync(stateFile + '.tmp', stateFile);
      acknowledged = next;
    }
    lastError = null;
    return { enabled: true, uploaded: pending.length, acknowledged: acknowledged.size };
  }
  function sync() {
    if (running) return running;
    running = drain().catch(error => {
      lastError = error.message.startsWith('Supabase') ? error.message : 'Unable to read logs or save sync checkpoint';
      throw new Error(lastError);
    }).finally(() => { running = null; });
    return running;
  }
  function schedule() {
    if (closed || scheduled) return;
    scheduled = setTimeout(() => {
      scheduled = null;
      void sync().catch(error => warn(`[${kind}] ${error.message}`));
    }, 100);
    scheduled.unref?.();
  }
  const timer = setInterval(schedule, intervalMs);
  timer.unref?.();
  schedule();
  return { sync, schedule, close() { closed = true; clearInterval(timer); clearTimeout(scheduled); },
    status: () => ({ enabled: true, acknowledged: acknowledged.size, lastError }) };
}

module.exports = { LOGS, configuration, records, readLog, upload, createLogSync };
