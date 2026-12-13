import { homedir } from 'node:os';
import { join } from 'node:path';
import { getRiverBySlug } from '../src/lib/rivers';
import { runDeviceCheck } from './lib/device-push-check';

async function main() {
  const args = process.argv.slice(2);
  if (process.env.GITHUB_ACTIONS && args.some(arg => arg.startsWith('--send-test'))) {
    throw new Error('Local device checks only');
  }
  const result = await runDeviceCheck(args, {
    directory: join(homedir(), '.paddletoday', 'device-checks'),
    token: process.env.MOCK_ALERT_EXPO_PUSH_TOKEN,
    validRoute: slug => !!getRiverBySlug(slug),
    fetchImpl: fetch,
  });
  console.log(JSON.stringify(result));
  if (!['preview', 'ticket_accepted', 'provider_confirmed'].includes(result.status)) process.exitCode = 1;
}

main().catch(() => {
  console.error('Device check unavailable. Verify options and existing evidence. Do not resend an uncertain attempt.');
  process.exitCode = 1;
});
