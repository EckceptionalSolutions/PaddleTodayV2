// Use only a dedicated, unlocked QA emulator. Each launch stops the installed app.
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { reportPerformance } from './report.mjs';

const serial = process.argv[2];
if (!/^emulator-\d+$/.test(serial)) throw new Error('Pass an explicit QA emulator serial');
const app = 'com.paddletoday.mobile';
function shell(...args) {
  return execFileSync('adb', ['-s', serial, 'shell', ...args], { encoding: 'utf8', timeout: 60000 }).trim();
}
const sdk = shell('getprop', 'ro.build.version.sdk');
const model = shell('getprop', 'ro.product.model');
const pkg = shell('dumpsys', 'package', app);
const version = pkg.match(/versionName=(\S+)/)?.[1];
const build = pkg.match(/versionCode=(\d+)/)?.[1];
if (!build || !version || shell('getprop', 'sys.boot_completed') !== '1') throw new Error('QA emulator or app unavailable');
const launch = [];
for (let i = 0; i < 6; i++) {
  const output = shell('am', 'start', '-W', '-S', '-n', app + '/.MainActivity');
  await sleep(2000);
  const focus = shell('dumpsys', 'window').split('\n').find(line => line.includes('mCurrentFocus='));
  if (!focus || ![app + '/.MainActivity', app + '/' + app + '.MainActivity'].some(name => focus.includes(name)) || !output.includes('Status: ok') || !output.includes('LaunchState: COLD')) {
    throw new Error('Rejected launch. Check for a blocked, warm or unfocused emulator.');
  }
  if (i) launch.push(Number(output.match(/TotalTime: (\d+)/)?.[1]));
}
reportPerformance({
  suite: 'android-launch-v1-' + sdk + '-' + model,
  metadata: { sdk, model, version, build }, samples: { launch }, limits: { launch: [1.35, 300] },
  output: '.local/mobile-performance/android-' + build + '.json',
});
