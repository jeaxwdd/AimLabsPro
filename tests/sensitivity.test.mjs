// Run: node tests/sensitivity.test.mjs
import assert from 'node:assert/strict';
import { settingsManager as s } from '../src/core/SettingsManager.js';

Object.assign(s.settings, { dpi: 800, gameSource: 'cs2', inGameSens: 1.25, scopedSensMultiplier: 1 });
assert.equal(s.calculateCmPer360(), '41.6');            // well-known CS2 value
assert.equal(s.convertSens('cs2', 'valorant', 1.25), '0.393');
assert.equal(s.convertSens('cs2', 'apex', 1.25), '1.250'); // same Source yaw
assert.equal(s.convertSens('cs2', 'overwatch', 1.25), '4.167');

s.settings.gameSource = 'apex'; // was 0.0066 (Overwatch yaw) by mistake
assert.equal(s.calculateCmPer360(), '41.6');

s.settings.gameSource = 'valorant';
s.settings.inGameSens = 1.25 * 0.022 / 0.07; // exact Valorant equivalent
assert.equal(s.calculateCmPer360(), '41.6');
console.log('sensitivity: all checks passed');
