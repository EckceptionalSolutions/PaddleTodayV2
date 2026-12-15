const { withAppBuildGradle, withProjectBuildGradle } = require('@expo/config-plugins');

// SDK 54 uses a non-optimizing rules file and resolves AGP 8.11.0, whose R8
// statistics Play ignores. Recheck both defaults on the next Expo upgrade.
// https://developer.android.com/google/play/vitals/code-optimization
function replaceDefault(source, original, replacement) {
  if (source.includes(original)) return source.replace(original, replacement);
  if (source.includes(replacement)) return source;
  throw new Error(`Review Android R8 settings against the new Gradle template. Expected ${original}`);
}

module.exports = function withAndroidR8(config) {
  withProjectBuildGradle(config, mod => {
    mod.modResults.contents = replaceDefault(
      mod.modResults.contents,
      "classpath('com.android.tools.build:gradle')",
      "classpath('com.android.tools.build:gradle:8.11.2')"
    );
    return mod;
  });
  return withAppBuildGradle(config, mod => {
    mod.modResults.contents = replaceDefault(
      mod.modResults.contents,
      'getDefaultProguardFile("proguard-android.txt")',
      'getDefaultProguardFile("proguard-android-optimize.txt")'
    );
    return mod;
  });
};
