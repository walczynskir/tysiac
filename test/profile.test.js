import assert from 'node:assert/strict';
import test from 'node:test';
import { backupSchema, matchResult, mergeProgress, progressCounts } from '../dist/profile.js';
import { rewardProgress } from '../dist/themes.js';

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
