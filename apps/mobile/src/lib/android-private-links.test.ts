import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { moveTripLinks, withPrivateLinks } = createRequire(import.meta.url)('../../plugins/with-android-private-links.js');
const item = (scheme: string, prefix?: string) => ({
  $: { 'android:scheme': scheme, ...(prefix ? { 'android:host': 'paddletoday.com', 'android:pathPrefix': prefix } : {}) },
});
function setup() {
  const action = [{ $: { 'android:name': 'android.intent.action.VIEW' } }];
  const main = {
    $: { 'android:name': '.MainActivity' },
    'intent-filter': [
      { action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }] },
      { action, data: [item('paddletoday'), item('exp+paddletoday-mobile')] },
      { action, $: { 'android:autoVerify': 'true' }, data: [item('https', '/rivers/'), item('https', '/trips')] },
      { action, data: [item('https', '/auth/callback')] },
    ],
  };
  const activity = [main];
  return { main, activity, manifest: { manifest: { application: [{ activity }] } } };
}

describe('private Android trip links', () => {
  it('isolates trip intents without moving the launcher, river, development or auth filters', () => {
    const { main, activity, manifest } = setup();
    moveTripLinks(manifest);
    expect(main['intent-filter'].flatMap(f => f.data ?? [])).toEqual([
      item('exp+paddletoday-mobile'), item('https', '/rivers/'), item('https', '/auth/callback'),
    ]);
    expect(main['intent-filter'][0].action[0].$['android:name']).toBe('android.intent.action.MAIN');
    expect(activity[1].$).toMatchObject({
      'android:name': '.PrivateLinkActivity', 'android:taskAffinity': '',
      'android:excludeFromRecents': 'true', 'android:noHistory': 'true',
    });
    expect(activity[1]['intent-filter'].flatMap(f => f.data ?? [])).toEqual([item('paddletoday'), item('https', '/trips')]);
    expect(activity[1]['intent-filter'][1].$).toEqual({ 'android:autoVerify': 'true' });
  });

  it('removes re-added links when Expo regenerates the manifest', () => {
    const { main, manifest } = setup();
    const original = structuredClone(main);
    moveTripLinks(manifest);
    const generated = structuredClone(manifest);
    moveTripLinks(manifest);
    expect(manifest).toEqual(generated);
    main['intent-filter'] = original['intent-filter'];
    moveTripLinks(manifest);
    expect(manifest).toEqual(generated);
  });

  it('guards template drift and handles cold and warm intents once', () => {
    expect(() => withPrivateLinks('class MainActivity')).toThrow(/template/);
    const result = withPrivateLinks('class MainActivity : ReactActivity() {\n  override fun onCreate(state: Bundle?) { super.onCreate(null) }\n}');
    expect(withPrivateLinks(result)).toBe(result);
    expect(result).toContain('setIntent(PrivateLinkActivity.consume(this, intent))');
    expect(result).toContain('super.onNewIntent(PrivateLinkActivity.consume(this, intent))');
    expect(result).toContain('putExtra(KEY, id)');
    expect(result).toContain('context.noBackupFilesDir');
    expect(result).toContain('cipher.iv + encrypted');
    expect(result).toContain('if (!file.delete()) return source');
    expect(result).not.toContain('putExtras(');
  });
});
