const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { withAppDelegate, withInfoPlist, withPodfile } = require('@expo/config-plugins');

// Remove this backport when the Expo template provides its own scene delegate.
const delegate = '$(PRODUCT_MODULE_NAME).PaddleSceneDelegate';

function withIosScenes(config) {
  withInfoPlist(config, config => {
    const plist = config.modResults;
    const existing = plist.UIApplicationSceneManifest;
    if (existing && existing.UISceneConfigurations?.UIWindowSceneSessionRoleApplication?.[0]?.UISceneDelegateClassName !== delegate) {
      throw new Error('Review the new Expo scene manifest before applying the SDK 54 backport.');
    }
    plist.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [{
          UISceneConfigurationName: 'Default Configuration',
          UISceneDelegateClassName: delegate,
        }],
      },
    };
    return config;
  });

  withAppDelegate(config, config => {
    const mod = config.modResults;
    const source = mod.contents.replaceAll('\r\n', '\n');
    if (source.includes('final class PaddleSceneDelegate:')) return config;

    // Firebase inserts its initialization between these two statements.
    const createWindow = '    window = UIWindow(frame: UIScreen.main.bounds)\n';
    const start = `    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)`;
    const property = '  var window: UIWindow?';
    if (mod.language !== 'swift' || ![property, createWindow, start].every(block => source.split(block).length === 2)) {
      throw new Error('Unexpected Expo AppDelegate template. Review iOS scene startup before building.');
    }

    // Compile in the same source file so the Xcode target needs no new file references.
    mod.contents = source
      .replace(property, property + '\n  var pendingLaunchOptions: [UIApplication.LaunchOptionsKey: Any]?')
      .replace(createWindow, '')
      .replace(start, '    pendingLaunchOptions = launchOptions')
      + '\n' + readFileSync(join(__dirname, 'PaddleSceneDelegate.swift'), 'utf8');
    return config;
  });

  return withPodfile(config, config => {
    // CocoaPods resource bundles can retain a deployment target too old for Xcode 27.
    const podfile = config.modResults;
    const hook = '  post_install do |installer|';
    const fix = `    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |configuration|
        version = configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if version && Gem::Version.correct?(version) && Gem::Version.new(version) < Gem::Version.new('15.0')
          configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0'
        end
      end
    end`;
    if (!podfile.contents.includes(hook)) throw new Error('Missing Expo Podfile post_install hook');
    if (!podfile.contents.includes(fix)) {
      podfile.contents = podfile.contents.replace(hook, hook + '\n' + fix);
    }
    return config;
  });
}

module.exports = withIosScenes;
