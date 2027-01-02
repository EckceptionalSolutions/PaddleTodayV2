import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { applyMarkerSnapshotFix } from './apply-react-native-maps-android-marker-fix.mjs';
import { applyExplorePreviewFix, applyMarkerAccessibilityFix, applyMarkerManagerAccessibilityFix } from './apply-react-native-maps-android-accessibility-fix.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const mobileRoot = join(root, 'apps/mobile');
const checks = [];
const requireFromScript = createRequire(import.meta.url);

check('apps/mobile/app.config.base.json parses', () => readJson(join(mobileRoot, 'app.config.base.json')));
check('apps/mobile/eas.json parses', () => readJson(join(mobileRoot, 'eas.json')));

const appConfig = readJson(join(mobileRoot, 'app.config.base.json')).expo;
const easConfig = readJson(join(mobileRoot, 'eas.json'));
const mobilePackage = readJson(join(mobileRoot, 'package.json'));

check('Expo app name is set', () => Boolean(appConfig.name));
check('Expo slug is set', () => Boolean(appConfig.slug));
check('iOS bundle identifier is set', () => Boolean(appConfig.ios?.bundleIdentifier));
check('iOS builds use Xcode 27 or newer (ITMS-90725)', () =>
  ['development', 'preview', 'production'].every(profile => {
    const image = easConfig.build?.[profile]?.ios?.image;
    return Number(image?.match(/-xcode-([0-9]+)(?:[.][0-9]+)*$/)?.[1]) >= 27;
  })
);
check('Android package is set', () => Boolean(appConfig.android?.package));
check('iOS buildNumber is set', () => Boolean(appConfig.ios?.buildNumber));
check('Android versionCode is set', () => Number.isInteger(appConfig.android?.versionCode));
check('Location permission copy is configured', () => pluginText('expo-location', 'locationWhenInUsePermission').length > 20);
check('Photo permission copy is configured', () => pluginText('expo-image-picker', 'photosPermission').length > 20);
check('Firebase app dependency is installed', () => hasDependency('@react-native-firebase/app'));
check('Firebase analytics dependency is installed', () => hasDependency('@react-native-firebase/analytics'));
check('Firebase crashlytics dependency is installed', () => hasDependency('@react-native-firebase/crashlytics'));

checkPng('mobile icon', join(mobileRoot, 'assets/images/icon.png'), 1024, 1024, 100_000);
checkPng('mobile adaptive icon', join(mobileRoot, 'assets/images/adaptive-icon.png'), 1024, 1024, 75_000);
checkPng('mobile splash icon', join(mobileRoot, 'assets/images/splash-icon.png'), 1024, 1024, 75_000);
checkPng('mobile favicon', join(mobileRoot, 'assets/images/favicon.png'), 48, 48, 1_000);
checkFile('mobile icon generation script', join(root, 'scripts/generate-mobile-icons.mjs'));
checkFile('source brand icon asset', join(root, 'public/brand/paddle-today-logo-transparent-512-clean.png'));
checkFile('mobile app config', join(mobileRoot, 'app.config.js'));
checkFile('Firebase diagnostics config', join(mobileRoot, 'firebase.json'));
checkFile('Firebase native config instructions', join(mobileRoot, 'firebase/README.md'));
check('Firebase Android config matches app package', () => {
  const firebaseConfig = readJson(join(mobileRoot, 'firebase/google-services.json'));
  return firebaseConfig.client?.some(
    (client) => client.client_info?.android_client_info?.package_name === appConfig.android?.package
  );
});
check('Firebase Android config includes a certificate-backed Google OAuth client', () => {
  const firebaseConfig = readJson(join(mobileRoot, 'firebase/google-services.json'));
  return firebaseConfig.client?.some((client) => client.oauth_client?.some(
    (oauthClient) => oauthClient.client_type === 1 && Boolean(oauthClient.android_info?.certificate_hash)
  ));
});
check('Firebase iOS config matches bundle identifier', () => {
  const plist = readFileSync(join(mobileRoot, 'firebase/GoogleService-Info.plist'), 'utf8');
  return plistValue(plist, 'BUNDLE_ID') === appConfig.ios?.bundleIdentifier;
});
checkFile('Metro config', join(mobileRoot, 'metro.config.js'));
checkFile(
  'React Native Android drawing-order fix installer',
  join(root, 'scripts/apply-react-native-android-drawing-order-fix.mjs')
);
checkFile(
  'React Native Maps iOS subview insertion fix installer',
  join(root, 'scripts/apply-react-native-maps-ios-subview-fix.mjs')
);
checkFile(
  'React Native Maps iOS onMapReady callback fix installer',
  join(root, 'scripts/apply-react-native-maps-ios-ready-callback-fix.mjs')
);
check('EAS archive includes React Native native fix installers', () =>
  fileIncludes(join(root, '.easignore'), [
    '/scripts/*',
    '!/scripts/apply-react-native-android-drawing-order-fix.mjs',
    '!/scripts/apply-react-native-maps-ios-subview-fix.mjs',
    '!/scripts/apply-react-native-maps-ios-ready-callback-fix.mjs',
    '!/scripts/apply-react-native-maps-android-marker-fix.mjs',
    '!/scripts/apply-react-native-maps-android-accessibility-fix.mjs',
  ])
);
const requireFromEas = createRequire(requireFromScript.resolve('eas-cli/package.json'));
const archiveRules = requireFromEas('ignore')().add(readFileSync(join(root, '.easignore'), 'utf8'));
function includedInArchive(file) {
  // EAS checks each parent without a trailing slash before descending into it.
  const parts = file.split('/');
  return parts.every((_, i) => !archiveRules.ignores(parts.slice(0, i + 1).join('/')));
}
check('iOS scene lifecycle plugin and delegate ship in the EAS archive', () =>
  appConfig.plugins.includes('./plugins/with-ios-scenes') &&
  ['with-ios-scenes.js', 'PaddleSceneDelegate.swift'].every(file =>
    existsSync(join(mobileRoot, 'plugins', file)) && includedInArchive('apps/mobile/plugins/' + file)
  )
);
check('EAS archive includes offline trip review and its local dependencies', () => {
  // Trace runtime imports so new review data cannot silently fall outside the archive.
  const { metafile } = buildSync({
    absWorkingDir: root,
    entryPoints: ['apps/mobile/src/lib/offline-trip-review.ts'],
    bundle: true,
    packages: 'external',
    metafile: true,
    write: false,
  });
  const missing = Object.keys(metafile.inputs).filter(file => !includedInArchive(file));
  if (missing.length) throw new Error(`Excluded by .easignore: ${missing.join(', ')}`);
  return true;
});
check('EAS archive excludes workspace attachments, Expo state and QA files', () =>
  ['.codex-remote-attachments/session/photo.jpg', '.expo/devices.json', '.expo/settings.json',
    '.tmp-m6.html', 'weekend-header-check.png', 'weekend-layout-check-populated.png', 'upload-cert.RSA']
    .every(file => !includedInArchive(file))
);
check('EAS archive excludes local signing files, service credentials and environment overrides', () =>
  ['auth.p8', 'team.p12', 'android.jks', 'android.keystore', 'developer.mobileprovision',
    'private.key', 'key.pem', 'credentials.json', 'service-account.json', 'project-firebase-adminsdk-qa.json',
    '.env.production', '.env.qa.local', 'build.ipa']
    .every(name => !includedInArchive(name) && !includedInArchive('apps/mobile/local/' + name))
  && !includedInArchive('apps/mobile/expo-env.d.ts')
);
check('EAS archive keeps the app and public Firebase client configurations', () =>
  ['apps/mobile/app.config.js', 'apps/mobile/firebase/google-services.json', 'apps/mobile/firebase/GoogleService-Info.plist']
    .every(file => existsSync(join(root, file)) && includedInArchive(file))
);
checkFile('Android marker snapshot fix installer', join(root, 'scripts/apply-react-native-maps-android-marker-fix.mjs'));
check('Android marker snapshot fix runs during install', () => readJson(join(root, 'package.json')).scripts?.postinstall?.includes('node scripts/apply-react-native-maps-android-marker-fix.mjs'));
check('Android marker snapshot fix is installed', () => {
  const source = readFileSync(join(root, 'node_modules/react-native-maps/android/src/main/java/com/rnmaps/maps/MapMarker.java'), 'utf8').replace(/\r\n/g, '\n');
  return applyMarkerSnapshotFix(source) === source;
});
checkFile('Android map accessibility fix installer', join(root, 'scripts/apply-react-native-maps-android-accessibility-fix.mjs'));
check('Android map accessibility fix runs during install', () => readJson(join(root, 'package.json')).scripts?.postinstall?.includes('node scripts/apply-react-native-maps-android-accessibility-fix.mjs'));
check('Android map accessibility bridge is installed', () => {
  const directory = join(root, 'node_modules/react-native-maps/android/src/main/java/com/rnmaps/maps');
  const marker = readFileSync(join(directory, 'MapMarker.java'), 'utf8').replace(/\r\n/g, '\n');
  const manager = readFileSync(join(directory, 'MapMarkerManager.java'), 'utf8').replace(/\r\n/g, '\n');
  const view = readFileSync(join(directory, 'MapView.java'), 'utf8').replace(/\r\n/g, '\n');
  return applyExplorePreviewFix(view) === view && applyMarkerAccessibilityFix(marker) === marker && applyMarkerManagerAccessibilityFix(manager) === manager;
});
check('React Native Android drawing-order fix is installed', () =>
  fileIncludes(
    join(
      root,
      'node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/uimanager/ViewGroupDrawingOrderHelper.kt'
    ),
    ['update()\n      currentDrawingOrderIndices = null']
  )
);
check('React Native Maps iOS subview insertion fix is installed', () =>
  fileIncludes(join(root, 'node_modules/react-native-maps/ios/AirMaps/AIRMap.m'), [
    'NSUInteger safeIndex = atIndex < 0 ? 0 : MIN((NSUInteger)atIndex, _reactSubviews.count);',
    'insertObject:(UIView *)subview atIndex:safeIndex',
    '[_reactSubviews removeObject:(UIView *)subview];',
    'if (subview != nil) {',
  ])
);
check('MapKit marker priority is independent of Fabric child order', () =>
  fileIncludes(join(root, 'node_modules/react-native-maps/ios/AirMaps/AIRMapMarkerManager.m'), [
    'RCT_REMAP_VIEW_PROPERTY(mapKitZIndex, zIndex, NSInteger)',
  ])
);
check('React Native Maps iOS onMapReady callback fix is installed', () =>
  fileIncludes(join(root, 'node_modules/react-native-maps/ios/AirMaps/AIRMapManager.m'), [
    'if (mapView.onMapReady) {',
    'mapView.onMapReady(@{});',
  ])
);

for (const profile of ['development', 'preview', 'production']) {
  const env = easConfig.build?.[profile]?.env ?? {};
  check(`${profile} build uses production API`, () => env.EXPO_PUBLIC_API_BASE_URL === 'https://paddletoday.com');
  check(`${profile} build declares app env`, () => env.EXPO_PUBLIC_APP_ENV === profile);
}

check('development account build applies the Crashlytics Gradle plugin', () => {
  const env = easConfig.build?.development?.env ?? {};
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  try {
    Object.assign(process.env, env);
    const configureApp = requireFromScript(join(mobileRoot, 'app.config.js'));
    const configured = configureApp({ config: appConfig }).expo;
    return env.EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED === '1'
      && configured.plugins?.includes('@react-native-firebase/crashlytics');
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

for (const [profile, abi] of [['preview-fast', 'arm64-v8a'], ['preview-emulator', 'x86_64']]) {
  const build = easConfig.build?.[profile];
  check(`Android ${profile} inherits preview and targets ${abi}`, () =>
    build?.extends === 'preview' &&
    build.android?.gradleCommand === `:app:assembleRelease -PreactNativeArchitectures=${abi}`
  );
}
check('Universal preview and production keep the default Android architectures', () =>
  ['preview', 'production'].every(profile => {
    const build = easConfig.build?.[profile];
    return build && !build.extends && !build.android?.gradleCommand;
  })
);
check('production Android build creates app bundle', () => easConfig.build?.production?.android?.buildType === 'app-bundle');
const androidBuild = appConfig.plugins?.find(plugin => Array.isArray(plugin) && plugin[0] === 'expo-build-properties')?.[1]?.android;
check('Android release builds enable R8 with optimized rules', () =>
  androidBuild?.enableMinifyInReleaseBuilds === true && appConfig.plugins.includes('./plugins/with-android-r8')
);
// Expo reads the class name from manifest metadata and invokes its constructor by reflection.
check('R8 preserves the Expo background task loader for paddle recording', () =>
  androidBuild?.extraProguardRules?.includes('-keep class expo.modules.adapters.react.apploader.RNHeadlessAppLoader { public <init>(android.content.Context); }')
);
// SDK 54 predates https://github.com/expo/expo/pull/51206. Location options need Field.key at runtime.
check('R8 preserves the Expo record annotation for native options', () =>
  androidBuild?.extraProguardRules?.includes('-keep @interface expo.modules.kotlin.records.Field { *; }')
);
check('production build uses explicit native versions', () => easConfig.build?.production?.autoIncrement !== true);
check('production native account sign-in is enabled', () => easConfig.build?.production?.env?.EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED === '1');
check('production Google sign-in client is configured', () => Boolean(easConfig.build?.production?.env?.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID));
check('production iOS Google sign-in includes Sign in with Apple', () => {
  const env = easConfig.build?.production?.env ?? {};
  return env.EXPO_PUBLIC_GOOGLE_IOS_SIGN_IN_ENABLED !== '1' || env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED === '1';
});
check('production Apple sign-in config includes the native plugin and entitlement', () => {
  const env = easConfig.build?.production?.env ?? {};
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  try {
    Object.assign(process.env, env);
    const configured = requireFromScript(join(mobileRoot, 'app.config.js'))({ config: appConfig }).expo;
    return env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED !== '1'
      || (configured.ios?.usesAppleSignIn === true && configured.plugins?.includes('expo-apple-authentication'));
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
check('production Google client matches Firebase native config', () => {
  const firebaseConfig = readJson(join(mobileRoot, 'firebase/google-services.json'));
  const webClientId = easConfig.build?.production?.env?.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  return firebaseConfig.client?.some((client) => client.oauth_client?.some(
    (oauthClient) => oauthClient.client_type === 3 && oauthClient.client_id === webClientId
  ));
});
check('production email-link domain is configured', () => Boolean(easConfig.build?.production?.env?.EXPO_PUBLIC_FIREBASE_AUTH_LINK_DOMAIN));

for (const file of [
  'docs/mobile-store-release-checklist.md',
  'docs/mobile-eas-internal-build-runbook.md',
  'docs/app-store-connect-ops.md',
  'docs/google-play-console-ops.md',
  'docs/mobile-native-qa-plan.md',
  'docs/mobile-store-listing-draft.md',
  'docs/mobile-store-category-content-rating.md',
  'docs/mobile-store-metadata-decisions.md',
  'docs/mobile-store-privacy-worksheet.md',
  'docs/mobile-store-screenshot-plan.md',
  'docs/firebase-diagnostics-ops.md',
  'docs/mobile-firebase-setup.md',
  'docs/mobile-saved-rivers-mvp-decision.md',
  'docs/mobile-support-triage.md',
  'src/pages/privacy.astro',
  'src/pages/terms.astro',
]) {
  checkFile(file, join(root, file));
}

check('privacy page mentions route reports/photos', () =>
  fileIncludes(join(root, 'src/pages/privacy.astro'), ['route reports', 'photos'])
);
check('terms page mentions route reports/photos', () =>
  fileIncludes(join(root, 'src/pages/terms.astro'), ['Route reports', 'photos'])
);

const failed = checks.filter((item) => !item.ok);
for (const item of checks) {
  const marker = item.ok ? 'ok' : 'fail';
  console.log(`${marker} - ${item.name}${item.detail ? ` (${item.detail})` : ''}`);
}

if (failed.length > 0) {
  console.error(`\n${failed.length} release readiness check${failed.length === 1 ? '' : 's'} failed.`);
  process.exit(1);
}

console.log(`\n${checks.length} release readiness checks passed.`);

function check(name, fn) {
  try {
    const result = fn();
    checks.push({
      name,
      ok: Boolean(result),
      detail: typeof result === 'string' ? result : '',
    });
  } catch (error) {
    checks.push({
      name,
      ok: false,
      detail: error instanceof Error ? error.message : 'unknown error',
    });
  }
}

function checkFile(name, path) {
  check(name, () => {
    if (!existsSync(path)) return false;
    return statSync(path).size > 0;
  });
}

function checkPng(name, path, expectedWidth, expectedHeight, minBytes) {
  check(name, () => {
    if (!existsSync(path)) return false;

    const buffer = readFileSync(path);
    const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (!isPng) return 'not a PNG';

    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    const size = statSync(path).size;
    const valid = width === expectedWidth && height === expectedHeight && size >= minBytes;

    return valid ? `${width}x${height}, ${Math.round(size / 1024)}KB` : `${width}x${height}, ${size} bytes`;
  });
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function pluginText(pluginName, key) {
  const plugin = appConfig.plugins?.find((candidate) => Array.isArray(candidate) && candidate[0] === pluginName);
  if (!Array.isArray(plugin)) return '';
  const options = plugin[1];
  return typeof options?.[key] === 'string' ? options[key] : '';
}

function hasDependency(packageName) {
  return Boolean(mobilePackage.dependencies?.[packageName] ?? mobilePackage.devDependencies?.[packageName]);
}

function fileIncludes(path, needles) {
  const text = readFileSync(path, 'utf8');
  return needles.every((needle) => text.includes(needle));
}

function plistValue(text, key) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(new RegExp(`<key>${escapedKey}</key>\\s*<string>([^<]+)</string>`));
  return match?.[1] ?? '';
}
