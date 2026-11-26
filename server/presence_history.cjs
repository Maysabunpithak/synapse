const fs = require('node:fs');
const path = require('node:path');
const MAX_AGE = 65 * 60 * 1000;
function parsePresenceClient(body) {
 const { client_device_id: id, client_device_name: name } = body || {};
 if (id === undefined && name === undefined) return {}; // Older app versions.
 if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
  throw new Error('Invalid client device ID');
 if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.length > 100 || /[\u0000-\u001f\u007f]/.test(name)))
  throw new Error('Invalid client device name');
 return { client_device_id: id.toLowerCase(), ...(name === undefined ? {} : { client_device_name: name.trim() }) };
}
function createPresenceHistory(file = path.join(__dirname, 'presence_history.json')) {
 const sync = require('./supabase_logs.cjs').createLogSync({ kind: 'presence', directory: path.dirname(file),
   env: file === path.join(__dirname, 'presence_history.json') ? process.env : {} });
 let rows = [];
 if (fs.existsSync(file)) rows = JSON.parse(fs.readFileSync(file, 'utf8'));
 function snapshot(now = Date.now(), clientId) {
  const last = clientId === undefined ? rows.at(-1)
   : rows.findLast(row => (row.client_device_id || null) === clientId);
  const valid = last && now >= last.time && now - last.time < MAX_AGE;
  return { atHome: valid ? last.atHome : null, observedAt: last?.time || 0, expiresAt: last ? last.time + MAX_AGE : 0 };
 }
 function record(atHome, source = 'phone-wifi', now = Date.now(), client = {}) {
  if (atHome !== true && atHome !== false && atHome !== null) throw Error('Invalid presence');
  const identity = parsePresenceClient(client);
  const before = snapshot(now, identity.client_device_id || null).atHome;
  const row = { time: now, timestamp: new Date(now).toISOString(), atHome, source, ...identity,
   event: before === atHome ? 'confirmation' : atHome === true ? 'home-observed' : atHome === false ? 'away-observed' : 'unknown' };
  const next = [...rows, row];
  fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2));
  fs.renameSync(file + '.tmp', file);
  rows = next;
  sync.schedule();
  return row;
 }
 return { record, snapshot, history: () => rows.map(row => ({ ...row })) };
}
module.exports = { createPresenceHistory, MAX_AGE, parsePresenceClient };
