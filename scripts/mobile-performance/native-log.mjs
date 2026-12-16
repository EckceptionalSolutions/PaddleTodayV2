import { createInterface } from 'node:readline';
import { reportPerformance } from './report.mjs';

const [platform, device, build] = process.argv.slice(2);
if (!['ios', 'android'].includes(platform) || ![device, build].every(v => v && /^[\w.-]+$/.test(v))) {
  throw Error('Supply platform, non-identifying device profile and build label.');
}
const samples = { home: [], detail: [], access: [], scrollFrameMean: [], scrollFrameMax: [] };
for await (const line of createInterface({ input: process.stdin })) {
  const marker = line.match(/\[paddle-timing\][^{]*(\{[^}]+\})/);
  if (!marker) continue;
  const row = JSON.parse(marker[1]);
  if (row.platform !== platform || !Object.hasOwn(samples, row.metric) || !(row.ms > 0 && Number.isFinite(row.ms))) {
    throw Error('Unexpected native timing. Use one device and build per capture.');
  }
  samples[row.metric].push(row.ms);
}
for (const [name, values] of Object.entries(samples)) {
  if (values.length < 5) throw Error('Require at least five samples of ' + name);
}
reportPerformance({
  suite: 'native-v1-' + platform + '-' + device, metadata: { platform, device, build }, samples,
  limits: { home: [1.3, 300], detail: [1.3, 150], access: [1.3, 150], scrollFrameMean: [1.2, 4], scrollFrameMax: [1.3, 12] },
  output: '.local/mobile-performance/' + platform + '-' + device + '-' + build + '.json',
});
