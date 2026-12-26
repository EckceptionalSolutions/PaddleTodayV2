const { getDefaultConfig } = require('expo/metro-config');

const path = require('node:path');

const config = getDefaultConfig(__dirname);
// Keep offline route decisions in sync with the catalog, even on a cold start.
// The release check verifies that .easignore includes the review dependencies.
config.watchFolders.push(path.resolve(__dirname, '../../src/data'));
module.exports = config;
