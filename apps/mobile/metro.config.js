const { getDefaultConfig } = require('expo/metro-config');

const path = require('node:path');

const config = getDefaultConfig(__dirname);
// Keep offline route decisions in sync with the catalog, even on a cold start.
// Only the two imported lists from this directory are included in .easignore.
config.watchFolders.push(path.resolve(__dirname, '../../src/data'));
module.exports = config;
