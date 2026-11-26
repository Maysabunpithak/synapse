require('dotenv').config({ quiet: true });
const path = require('node:path');
const { LOGS, configuration, records, readLog, upload } = require('./supabase_logs.cjs');

async function main() {
  const apply = process.argv.includes('--apply');
  const config = apply ? configuration() : null;
  if (apply && !config) throw new Error('Configure Supabase in the root .env first');
  const source = config?.source || process.env.SYNAPSE_LOG_SOURCE || 'synapse-home';
  // Validate every input before sending the first batch. CSV files duplicate JSON.
  const collections = Object.entries(LOGS).map(([kind, value]) => ({
    kind, rows: records(kind, readLog(path.join(__dirname, value.file)), source),
  }));
  for (const { kind, rows } of collections) {
    if (apply) for (let offset = 0; offset < rows.length; offset += 200)
      await upload(config, kind, rows.slice(offset, offset + 200));
    console.log(`${LOGS[kind].table}: ${rows.length} rows ${apply ? 'submitted (existing IDs skipped)' : 'ready (dry run)'}`);
  }
  if (!apply) console.log('No data sent. After creating the SQL tables, run npm run logs:migrate -- --apply');
}
if (require.main === module) main().catch(error => {
  console.error(error.message.startsWith('Supabase') || error.message.startsWith('Configure')
    ? error.message : 'Migration failed. Check configuration and JSON log files; originals were not changed.');
  process.exitCode = 1;
});
