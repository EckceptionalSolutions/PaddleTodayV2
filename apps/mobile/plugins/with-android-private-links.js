const { withAndroidManifest, withMainActivity } = require('@expo/config-plugins');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const receiver = '.PrivateLinkActivity';

function moveTripLinks(manifest) {
  const activities = manifest.manifest.application[0].activity;
  const main = activities.find(a => a.$['android:name'] === '.MainActivity');
  if (!main) throw new Error('Missing Android MainActivity');
  const previous = activities.find(a => a.$['android:name'] === receiver);
  const moved = [];
  let custom = false;
  let web = false;
  for (const filter of main['intent-filter']) {
    if (!filter.action?.some(a => a.$['android:name'] === 'android.intent.action.VIEW')) continue;
    const data = (filter.data || []).filter(({ $: item }) => {
      if (item['android:scheme'] === 'paddletoday') { custom = true; return true; }
      if (item['android:scheme'] === 'https' && item['android:host'] === 'paddletoday.com'
        && item['android:pathPrefix'] === '/trips') { web = true; return true; }
      return false;
    });
    if (!data.length) continue;
    moved.push({ ...filter, data });
    filter.data = filter.data.filter(item => !data.includes(item));
  }
  // Expo can recreate some or all generated filters on repeated prebuilds.
  if (previous) {
    for (const filter of previous['intent-filter']) {
      const scheme = filter.data[0].$['android:scheme'];
      if (scheme === 'paddletoday' && !custom) moved.unshift(filter);
      if (scheme === 'https' && !web) moved.push(filter);
    }
    activities.splice(activities.indexOf(previous), 1);
  } else if (!custom || !web) throw new Error('Expected PaddleToday scheme and verified trip links on Android');
  main['intent-filter'] = main['intent-filter'].filter(f => !f.data || f.data.length);
  activities.push({
    $: {
      'android:name': receiver,
      'android:theme': '@android:style/Theme.NoDisplay',
      'android:exported': 'true',
      'android:noHistory': 'true',
      'android:excludeFromRecents': 'true',
      'android:taskAffinity': '',
    },
    'intent-filter': moved,
  });
}

function withPrivateLinks(source) {
  const helper = readFileSync(path.join(__dirname, 'PrivateLinkActivity.kt'), 'utf8');
  const generated = source.indexOf('// Appended to MainActivity.kt');
  if (generated >= 0) return source.slice(0, generated) + helper;
  const marker = 'super.onCreate(null)';
  const activity = 'class MainActivity : ReactActivity() {';
  if (!source.includes(marker) || !source.includes(activity) || source.includes('override fun onNewIntent(')) {
    throw new Error('Review the Android link handoff against this MainActivity template');
  }
  return source.replace(marker, 'setIntent(PrivateLinkActivity.consume(this, intent))\n    ' + marker)
    .replace(activity, activity + `
  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(PrivateLinkActivity.consume(this, intent))
  }
`) + '\n' + helper;
}

module.exports = function withAndroidPrivateLinks(config) {
  withAndroidManifest(config, config => {
    moveTripLinks(config.modResults);
    return config;
  });
  return withMainActivity(config, config => {
    config.modResults.contents = withPrivateLinks(config.modResults.contents);
    return config;
  });
};
module.exports.moveTripLinks = moveTripLinks;
module.exports.withPrivateLinks = withPrivateLinks;
