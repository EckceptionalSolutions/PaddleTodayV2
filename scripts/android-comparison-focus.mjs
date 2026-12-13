// Run with node scripts/android-comparison-focus.mjs emulator-PORT hub|saved.
// Use an isolated Android test emulator. Select two routes by touch and
// leave the second choice visible. This drives Tab, Enter and Escape only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

const [, , serial, screen] = process.argv;
assert.match(serial ?? '', /^emulator-\d+$/, 'Specify a test emulator serial');
assert.ok(['hub', 'saved'].includes(screen), 'Specify hub or saved');
const compare = screen === 'saved' ? 'Compare 2 selected saved routes' : 'Compare 2 selected routes';
const adb = (...args) => execFileSync('adb', ['-s', serial, ...args], { encoding: 'utf8', timeout: 15000 });
function hierarchy() {
  const xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty');
  assert.ok(xml.includes('</hierarchy>') && xml.includes('package="com.paddletoday.mobile"'), 'Open PaddleToday');
  return [...xml.matchAll(/<node\s+([^>]+)>/g)].map(([, attrs]) =>
    Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])));
}
async function press(key) {
  adb('shell', 'input', 'keyevent', 'KEYCODE_' + key);
  await wait(key === 'TAB' ? 300 : 800);
  return hierarchy();
}
function checkButton(nodes, tabbing = false) {
  const buttons = nodes.filter(node => node['content-desc'] === compare);
  // A short viewport can clip the inline actions until Tab scrolls them into view.
  if (tabbing && !buttons.length) return false;
  assert.equal(buttons.length, 1, 'Expected exactly one Compare action for two routes');
  assert.equal(buttons[0].enabled, 'true');
  return buttons[0].focused === 'true';
}
let nodes = hierarchy();
let reached = checkButton(nodes);
for (let i = 0; !reached && i < 12; i++) {
  nodes = await press('TAB');
  reached = checkButton(nodes, true);
}
assert.ok(reached, 'Tab skipped Compare');
nodes = await press('ENTER');
assert.ok(nodes.some(node => node.focused === 'true' && node['content-desc'] === 'Close comparison'),
  'The comparison should open with Close focused');
assert.ok(checkButton(await press('ESCAPE')), 'Escape should restore Compare with both selections');
console.log(screen + ' passed. Tab, Enter, Escape and focus restoration.');
