import { spawnSync } from 'node:child_process';

const keys = ['RIVER_HISTORY_CONTAINER_SAS_URL', 'RIVER_HISTORY_BLOB_PREFIX', 'HISTORY_TIME_ZONE', 'RIVER_HISTORY_DAILY_SUMMARY_MODE'];
const site = process.env.AZURE_WEBAPP_NAME;
if (!site || keys.some(key => !process.env[key])) throw new Error('Missing API history configuration.');

function settings(action, args) {
  // Never print CLI output or subprocess errors. Either can contain credentials.
  const result = spawnSync('az', ['webapp', 'config', 'appsettings', action,
    '--resource-group', 'paddletoday', '--name', site, ...args], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error('API history settings ' + action + ' failed.');
  return result.stdout;
}

// Inspect expiry during the existing read. This credential is never a write target.
const accountKey = 'ACCOUNT_DATA_CONTAINER_SAS_URL';
const filter = [...keys, accountKey].map(key => "name=='" + key + "'").join(' || ');
const output = settings('list', ['--query', '[?' + filter + '].{name:name,value:value}', '--output', 'json']);
let current;
try { current = JSON.parse(output); } catch { throw new Error('Unreadable API history settings.'); }
if (!Array.isArray(current)) throw new Error('Unexpected API history settings response.');

const accountUrl = current.find(item => item.name === accountKey)?.value;
const expiry = accountUrl && URL.canParse(accountUrl) ? new URL(accountUrl).searchParams.get('se') : null;
const expiresAt = Date.parse(expiry || '');
if (!Number.isFinite(expiresAt)) {
  console.warn('::warning::Cannot verify the account storage credential expiry. Check the App Service setting.');
} else if (expiresAt <= Date.now() + 30 * 86400000) {
  console.warn('::warning::Renew the private account storage credential. Expiry ' + new Date(expiresAt).toISOString());
}

// Even an unchanged settings write can interrupt the App Service warmup probe.
const changed = keys.filter(key => !current.some(item => item.name === key && item.value === process.env[key]));
if (changed.length) {
  settings('set', ['--settings', ...changed.map(key => key + '=' + process.env[key]), '--output', 'none']);
  console.log('Updated API history settings before deployment.');
} else {
  console.log('API history settings unchanged. Skipping configuration write.');
}
