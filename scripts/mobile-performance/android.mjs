// Use only an idle, unlocked QA device. Never stop an active recording.
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { reportPerformance } from './report.mjs';

const serial = process.argv[2];
const physical = serial === '--physical-qa';
if (!physical && !/^emulator-\d+$/.test(serial)) throw new Error('Pass a QA emulator serial or --physical-qa');
const target = physical ? ['-d'] : ['-s', serial];
const app = 'com.paddletoday.mobile';
function shell(...args) {
  return execFileSync('adb', [...target, 'shell', ...args], { encoding: 'utf8', timeout: 60000 }).trim();
}
const sdk = shell('getprop', 'ro.build.version.sdk');
const model = shell('getprop', 'ro.product.model').replace(/[^a-zA-Z0-9_-]/g, '_');
const pkg = shell('dumpsys', 'package', app);
const version = pkg.match(/versionName=(\S+)/)?.[1];
const build = pkg.match(/versionCode=(\d+)/)?.[1];
if (!build || !version || shell('getprop', 'sys.boot_completed') !== '1') throw new Error('QA device or app unavailable');
const launch = [];
for (let i = 0; i < 6; i++) {
  if (physical) {
    if (!/^\s*inputRestricted=false\s*$/m.test(shell('dumpsys', 'window', 'policy'))) throw Error('Unlock the QA phone');
    if (/ServiceRecord\{/.test(shell('dumpsys', 'activity', 'services', app))) throw Error('App service running. Leave the phone untouched.');
    // Only retire a background process. Never force-stop a physical phone app.
    if (i) {
      const focus = shell('dumpsys', 'window').split('\n').find(line => line.includes('mCurrentFocus='));
      if (!focus?.includes(app + '/')) throw Error('App lost focus');
      shell('input', 'keyevent', 'KEYCODE_HOME');
      await sleep(1000);
      if (/ServiceRecord\{/.test(shell('dumpsys', 'activity', 'services', app))) throw Error('App service started');
      shell('am', 'kill', app);
      await sleep(500);
    }
    if (shell('pidof', app, '||', 'true')) throw Error('App is still running. Start with a cold launch.');
  }
  const output = shell('am', 'start', '-W', ...(physical ? [] : ['-S']), '-n', app + '/.MainActivity');
  await sleep(2000);
  const focus = shell('dumpsys', 'window').split('\n').find(line => line.includes('mCurrentFocus='));
  if (!focus || ![app + '/.MainActivity', app + '/' + app + '.MainActivity'].some(name => focus.includes(name)) || !output.includes('Status: ok') || !output.includes('LaunchState: COLD')) {
    throw new Error('Rejected launch. Check for a blocked, warm or unfocused device.');
  }
  if (i) launch.push(Number(output.match(/TotalTime: (\d+)/)?.[1]));
}
reportPerformance({
  suite: (physical ? 'android-phone-v1-' : 'android-launch-v1-') + sdk + '-' + model,
  metadata: { sdk, model, version, build }, samples: { launch }, limits: { launch: [1.35, 300] },
  output: '.local/mobile-performance/android-' + (physical ? 'phone-' + model + '-' : '') + build + '.json',
});
