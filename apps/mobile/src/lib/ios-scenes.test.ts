import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const localRequire = createRequire(import.meta.url);
const withIosScenes = localRequire('../../plugins/with-ios-scenes.js');
const template = join(dirname(localRequire.resolve('expo/package.json')), 'template.tgz');
const { modifySwiftAppDelegate } = localRequire(join(
  dirname(localRequire.resolve('@react-native-firebase/app/package.json')), 'plugin/build/ios/appDelegate.js'
));

function iosTemplate(file: string) {
  return execFileSync('tar', ['-xOf', template, 'package/ios/' + file], { encoding: 'utf8' });
}

async function apply(mod: string, modResults: object) {
  const ios = withIosScenes({}).mods.ios;
  return (await ios[mod]({ modResults })).modResults;
}

describe('iOS 27 scene startup', () => {
  it('registers a single scene and refuses to overwrite another delegate', async () => {
    const plist = await apply('infoPlist', {});
    const manifest = plist.UIApplicationSceneManifest;
    expect(manifest.UIApplicationSupportsMultipleScenes).toBe(false);
    expect(manifest.UISceneConfigurations.UIWindowSceneSessionRoleApplication).toMatchObject([
      { UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).PaddleSceneDelegate' },
    ]);
    await expect(apply('infoPlist', { UIApplicationSceneManifest: {} })).rejects.toThrow(/manifest/);
  });

  it('keeps Firebase in app startup and starts React Native once from the connected window', async () => {
    const contents = modifySwiftAppDelegate(iosTemplate('HelloWorld/AppDelegate.swift'));
    const result = await apply('appDelegate', { language: 'swift', contents });
    const [app, scene] = result.contents.split('final class PaddleSceneDelegate:');
    expect(app).toContain('FirebaseApp.configure()');
    expect(app).not.toMatch(/UIWindow\(frame:|startReactNative/);
    expect(scene).toContain('UIWindow(windowScene: windowScene)');
    expect(scene.match(/startReactNative\(/g)).toHaveLength(1);
    expect(scene).toContain('app.application(UIApplication.shared, open:');
    expect(scene).toContain('app.application(UIApplication.shared, continue:');
    expect((await apply('appDelegate', { ...result })).contents).toBe(result.contents);
    await expect(apply('appDelegate', { language: 'swift', contents: '' })).rejects.toThrow(/template/);
  });

  it('raises old pod targets without replacing React Native post-install', async () => {
    const result = await apply('podfile', { contents: iosTemplate('Podfile') });
    expect(result.contents).toContain("Gem::Version.new(version) < Gem::Version.new('15.0')");
    expect(result.contents).toContain('react_native_post_install(');
    expect((await apply('podfile', { ...result })).contents).toBe(result.contents);
  });
});
