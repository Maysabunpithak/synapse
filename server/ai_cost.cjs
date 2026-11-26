// Legacy logs used a fixed estimate of 35 THB/USD. Never reprice them when
// changing the configured rate for new requests.
const LEGACY_THB_PER_USD = 35;

function exchangeRate(env = process.env) {
  const value = env.AI_THB_PER_USD?.trim();
  const rate = value ? Number(value) : LEGACY_THB_PER_USD;
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('AI_THB_PER_USD must be a positive number');
  return rate;
}

function costInBaht(entry) {
  if (entry.cost_usd == null) return null;
  const rate = entry.thb_per_usd ?? LEGACY_THB_PER_USD;
  return Number((entry.cost_usd * rate).toFixed(8));
}

function deviceContext(commands, devices) {
  const known = new Map(devices.map(device => [device.id, device.name || device.id]));
  const ids = [...new Set((Array.isArray(commands) ? commands : [])
    .filter(command => command && ['on', 'off', 'adjust_brightness'].includes(command.action))
    .map(command => command.entity_id).filter(id => known.has(id)))];
  return { device_ids: ids, device_names: ids.map(id => known.get(id)) };
}

module.exports = { exchangeRate, costInBaht, deviceContext };
