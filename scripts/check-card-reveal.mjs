import { applyAction, startMatch } from '../dist/engine.js';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { verifyCardReveal } from '@games-chest/ui/bin/verify-card-reveal.mjs';
import { profileKey } from '../dist/profile.js';

const site = fileURLToPath(new URL('../dist/', import.meta.url));
await verifyCardReveal({ site, profileKey, engine: process.argv[2] }, async ({
  page, cards, open, check, width, height, language
}) => {
  for (const [players, pagat] of [[2, false], [2, true], [3, false]]) {
    let seed = 7521;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    let game = startMatch(players, 900, random, true, true, 'easy', players - 2, pagat);
    while (game.phase === 'bid') game = applyAction(game, { type: 'pass' }, random, 'off');
    await open({ ...game, matchId: 'musik', started: true, matchBombMode: 'off' }, language, width, height);
    const n = game.musiks.flat().length;
    await check(n);
    const geometry = () => page.locator('.gc-card-table__felt, #hand, #musiks .gc-playing-card')
      .evaluateAll(items => items.map(el => {
        const {x, y, width, height} = el.getBoundingClientRect();
        return [x, y, width, height].map(Math.round);
      }));
    const before = await geometry();
    const piles = page.locator('#musiks button');
    assert.equal(await piles.count(), game.musiks.length);
    assert.ok(await piles.evaluateAll(nodes => nodes.every(node =>
      node.offsetWidth >= 44 && node.offsetHeight >= 44)));
    const index = width === 320 ? 0 : game.musiks.length - 1;
    await piles.nth(index).tap();
    await page.locator('#musiks .gc-pc-trick').first().waitFor();
    assert.equal(await page.locator('#musiks .gc-pc-trick').count(), game.musiks[index].length);
    await check(n);
    assert.deepEqual(await geometry(), before);
    await page.setViewportSize({ width: height, height: width });
    await check(n);
    await page.locator('#table-action').tap();
    assert.equal(await cards.count(), 0);
  }
});
