import { createInterface } from 'node:readline';
import { reportPerformance } from './report.mjs';
import { collectNativeRuns } from './native-runs.mjs';

const [platform, device, build, cache = 'unspecified'] = process.argv.slice(2);
if (!['cold', 'warm', 'unspecified'].includes(cache) || !['ios', 'android'].includes(platform) || ![device, build].every(v => v && /^[\w.-]+$/.test(v))) {
  throw Error('Supply platform, non-identifying device profile and build label. Optional cache profile must be cold or warm.');
}
const samples = await collectNativeRuns(createInterface({ input: process.stdin }), platform);
reportPerformance({
  suite: (platform === 'android' ? 'native-v3-' : 'native-v2-') + platform + '-' + device + '-' + cache, metadata: { platform, device, build, cache }, samples,
  limits: { home: [1.3, 300], detail: [1.3, 150], access: [1.3, 150], scrollFrameMean: [1.2, 4], scrollFrameMax: [1.3, 12] },
  output: '.local/mobile-performance/' + platform + '-' + device + '-' + build + '-' + cache + '.json',
});
