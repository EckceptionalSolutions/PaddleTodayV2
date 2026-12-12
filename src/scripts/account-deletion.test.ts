import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import ts from 'typescript';
import { accountDeletionMessage, createPaddleTodayApiClient } from '@paddletoday/api-client';

// Replay the actual handlers against the client with an injected transport.
// No React Native, Firebase or browser initialization is needed.
async function simulate(platform: 'mobile' | 'web', code: number, status: string, complete: boolean) {
  const source = readFileSync(platform === 'mobile' ? 'apps/mobile/src/screens/account-screen.tsx' : 'src/scripts/account-page.ts', 'utf8');
  const handler = platform === 'mobile'
    ? source.slice(source.indexOf('async function showDeletion('), source.indexOf('async function reauthenticateIfNeeded('))
    : source.slice(source.indexOf('async function deleteAccount('), source.indexOf('async function exportTrips('));
  const fetchImpl = vi.fn(async () => Response.json({ requestId: 'fixture', deletionRequested: true,
    deletionComplete: complete, deleted: complete, deletionStatus: status }, { status: code }));
  const api = createPaddleTodayApiClient({ baseUrl: 'https://example.invalid', fetchImpl });
  const events: string[] = [];
  const action = (name: string) => async () => { events.push(name); };
  const auth = { currentUser: { uid: 'local', providerData: [], getIdToken: async () => 'mock' } };
  const mocks = { accountDeletionMessage, api, apiClient: api, auth: platform === 'mobile' ? () => auth : auth,
    setBusy: vi.fn(), setMessage: (text: string) => events.push(text), setDeletionPending: vi.fn(),
    Alert: { alert: vi.fn() }, closingForDeletion: { current: false }, render: vi.fn(),
    pauseAccountBackup: action('pause'), resumeAccountBackup: action('resume'), reauthenticateIfNeeded: action('reauth'),
    deactivateAccountLocalData: action('deactivate'), clearAccountLocalData: action('clear'),
    signOut: action('sign-out'), tripBrowserStorage: { clearAccount: action('clear') } };
  const codeText = ts.transpileModule(handler, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const finish = platform === 'mobile' ? 'return confirmDelete()' : 'return deleteAccount().then(() => setMessage(notice))';
  await new Function(...Object.keys(mocks), 'let notice, failed, deletionReady, deletionComplete;\n' + codeText + finish)(...Object.values(mocks));
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  expect(events).toContain('clear');
  expect(events).toContain('sign-out');
  expect(events).not.toContain('resume');
  return events.at(-1);
}

it.each(['mobile', 'web'] as const)('reports the exact deletion state on %s and signs out promptly', async platform => {
  for (const state of ['requested', 'processing', 'retry-needed'] as const) {
    expect(await simulate(platform, 202, state, false)).toBe(accountDeletionMessage(state));
  }
  expect(await simulate(platform, 202, 'complete', true)).toBe(accountDeletionMessage('processing'));
  expect(await simulate(platform, 200, 'complete', true)).toBe('Your account was deleted.');
});
