import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const withAndroidR8 = createRequire(import.meta.url)('../../plugins/with-android-r8.js');

async function apply(mod: string, contents: string) {
  const android = withAndroidR8({}).mods.android;
  const result = await android[mod]({ modResults: { contents } });
  return result.modResults.contents;
}

describe('Android release optimization', () => {
  it.each([
    ['projectBuildGradle', "classpath('com.android.tools.build:gradle')", "classpath('com.android.tools.build:gradle:8.11.2')"],
    ['appBuildGradle',
      'proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"',
      'proguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"'],
  ])('updates %s once and flags unknown templates', async (mod, before, after) => {
    expect(await apply(mod, before)).toBe(after);
    expect(await apply(mod, after)).toBe(after);
    await expect(apply(mod, 'unexpected template')).rejects.toThrow(/Review Android R8/);
  });
});
