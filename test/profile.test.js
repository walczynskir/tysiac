import assert from 'node:assert/strict';
import test from 'node:test';
import { backupSchema, matchResult, matchVariant, mergeProgress, parseBackup, progressCounts } from '../dist/profile.js';
import { rewardProgress } from '../dist/themes.js';
import '../dist/vendor/games-chest-ui/shared-preferences.js';
import '../dist/vendor/games-chest-ui/shared-progress-backup.js';

const win = '11111111-2222-3333-4444-555555555555';
const loss = '11111111-2222-3333-4444-555555555556';
const abandoned = '11111111-2222-3333-4444-555555555557';

test('abandonment counts as a loss in statistics but not towards completed-match rewards', () => {
  const results = { [win]: 'win', [loss]: 'loss', [abandoned]: 'abandoned' };
  assert.deepEqual(progressCounts(results), { matches: 2, wins: 1, losses: 2, draws: 0, abandoned: 1 });
  assert.equal(rewardProgress('beach', results).count, 2);
  assert.equal(matchResult({ phase: 'bid' }, false), null);
  assert.equal(matchResult({ phase: 'bid' }, true), 'abandoned');
  assert.equal(matchResult({ phase: 'finished', winners: [0, 1] }, true), 'draw');
});

test('backup merge deduplicates results and preserves both devices’ earned themes', () => {
  const local = { results: { [win]: 'win' }, unlocked: ['beach'] };
  const incoming = { results: { [win]: 'loss', [loss]: 'loss' }, unlocked: ['copper'] };
  assert.ok(backupSchema.validProgress(local));
  assert.ok(backupSchema.validProgress(incoming));
  const merged = mergeProgress(local, incoming);
  assert.deepEqual(merged.results, { [win]: 'win', [loss]: 'loss' });
  assert.deepEqual(merged.unlocked, ['garden', 'tropics', 'beach', 'copper']);
  assert.deepEqual(mergeProgress(merged, incoming), merged);
  assert.equal(backupSchema.validProgress({ results: { ['__proto__']: 'win' }, unlocked: [] }), false);
});

test('match variants distinguish both two-player versions from a three-player game', () => {
  assert.equal(matchVariant({ players: 2 }), 'two-player');
  assert.equal(matchVariant({ players: 2, pagat: true }), 'pagat');
  assert.equal(matchVariant({ players: 3 }), 'three-player');
});

test('variant metadata enriches old results without changing local outcomes or duplicating results', () => {
  const legacy = { results: { [win]: 'win', [loss]: 'loss' }, unlocked: [] };
  const backup = {
    results: { [win]: 'win', [loss]: 'win', [abandoned]: 'abandoned' },
    variants: { [win]: 'two-player', [loss]: 'pagat', [abandoned]: 'three-player' }, unlocked: []
  };
  assert.ok(backupSchema.validProgress(legacy));
  assert.ok(backupSchema.validProgress(backup));
  const merged = mergeProgress(legacy, backup);
  assert.deepEqual(merged.results, { ...legacy.results, [abandoned]: 'abandoned' });
  assert.deepEqual(merged.variants, { [win]: 'two-player', [abandoned]: 'three-player' });
  assert.deepEqual(mergeProgress(merged, backup), merged);
  assert.deepEqual(mergeProgress(merged, legacy), merged);
  assert.equal(backupSchema.validProgress({ ...legacy, variants: { [win]: 'other' } }), false);
  assert.equal(backupSchema.validProgress({ ...legacy, variants: { [abandoned]: 'pagat' } }), false);
});

test('backups without a bomb limit restore the default and new backups preserve the selected limit', () => {
  const backup = globalThis.GamesChestBackup;
  const exported = {
    format: backup.format, version: backup.version, game: 'tysiac',
    configuration: {
      preferences: { language: 'pl', theme: 'classic', large: false, contrast: false },
      options: {
        threshold: 900, undoRedo: true, mustTrump: true, mustOvertake: true, limitBidding: true,
        difficulty: 'hard', bombMode: 'single-paid', trickHistory: true, newestScores: true, names: ['', '', '']
      }
    },
    progress: { results: { [win]: 'win' }, unlocked: [] }
  };
  const restored = parseBackup(JSON.stringify(exported), backup);
  assert.equal(restored.preferences.bombBidLimit, null);
  assert.equal(restored.preferences.bombMode, 'single-paid');
  assert.deepEqual(restored.progress, exported.progress);
  const prefs = { ...restored.preferences, bombBidLimit: 120, avatarEditingLocked: true, handLayout: 'rows', pace: 'slow', showAvatars: false };
  const newBackup = backup.stringify(prefs, restored.progress, backupSchema);
  assert.equal(parseBackup(newBackup, backup).preferences.handLayout, 'rows');
  const previous = JSON.parse(newBackup);
  assert.equal(parseBackup(newBackup, backup).preferences.pace, 'slow');
  assert.equal(parseBackup(newBackup, backup).preferences.showAvatars, false);
  assert.ok(!Object.hasOwn(previous.configuration.options, 'avatarEditingLocked'));
  previous.configuration.options.avatarEditingLocked = true;
  assert.ok(!Object.hasOwn(parseBackup(JSON.stringify(previous), backup).preferences, 'avatarEditingLocked'));
  previous.configuration.options.showAvatars = 'invalid';
  assert.throws(() => parseBackup(JSON.stringify(previous), backup), { code: 'invalid' });
  delete previous.configuration.options.showAvatars;
  assert.equal(parseBackup(JSON.stringify(previous), backup).preferences.pace, 'slow');
  previous.configuration.options.pace = 'invalid';
  assert.throws(() => parseBackup(JSON.stringify(previous), backup), { code: 'invalid' });
  delete previous.configuration.options.pace;
  assert.equal(parseBackup(JSON.stringify(previous), backup).preferences.pace, undefined);
  assert.equal(parseBackup(JSON.stringify(previous), backup).preferences.handLayout, 'rows');
  delete previous.configuration.options.handLayout;
  assert.equal(parseBackup(JSON.stringify(previous), backup).preferences.handLayout, undefined);
  previous.configuration.options.handLayout = 'invalid';
  assert.throws(() => parseBackup(JSON.stringify(previous), backup), { code: 'invalid' });
  assert.equal(parseBackup(newBackup, backup).preferences.bombBidLimit, 120);
  exported.configuration.options.bombBidLimit = 110;
  assert.throws(() => parseBackup(JSON.stringify(exported), backup), { code: 'invalid' });
});
