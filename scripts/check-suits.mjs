import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { applyAction, legalActions, startMatch, suitOf, suits } from '../dist/engine.js';
import { profileKey } from '../dist/profile.js';

// Reach a real meld or a received card, so the test exercises the saved game as well.
function deal(symbol, players, pagat, received = false) {
  let seed = 7521;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let attempt = 0; attempt < 200; attempt++) {
    const previousDealer = players - (received ? 1 : 2);
    let game = startMatch(players, 900, random, true, true, 'easy', previousDealer, pagat);
    for (let step = 0; step < 16; step++) {
      const actions = legalActions(game, 'off');
      let action = actions[0];
      if (game.phase === 'play' && !game.trick.length) {
        action = actions.find(a => a.meld && suitOf(a.card) === symbol);
      } else if (received && game.phase === 'exchange' && game.exchanged === 1) {
        action = actions.find(a => suitOf(a.card) === symbol);
      }
      if (!action) break;
      game = applyAction(game, action, random, 'off');
      if (game.phase === 'received-card') {
        if (received && suitOf(game.receivedCard) === symbol) return game;
        break;
      }
      if (game.phase === 'trick') return game;
    }
  }
  throw Error('No deal for ' + symbol);
}

const engine = process.argv[2] ?? 'chromium';
const site = fileURLToPath(new URL('../dist/', import.meta.url));
const origin = 'http://127.0.0.1';
const browser = await ({ chromium, webkit })[engine].launch(
  engine === 'chromium' ? { channel: process.env.GC_BROWSER_CHANNEL || undefined } : {}
);
async function checkInk(node, symbol, dark) {
  const [r, g, b] = await node.evaluate(el => getComputedStyle(el).color.match(/\d+/g).map(Number));
  assert.equal(r > Math.max(g, b) + 60, '♥♦'.includes(symbol), symbol + ' · red');
  assert.equal(r > 200, dark, symbol + ' · dark surface');
}

try {
  const page = await browser.newPage({ isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    return route.fulfill({ path: site + (url.pathname.slice(1) || 'index.html') });
  });
  await page.goto(origin + '/version.json');
  for (const [theme, palette, language] of [['classic', 'classic', 'pl'], ['night-sky', 'navy', 'ar'],
    ['starry-sky', 'starry-sky', 'ar'], ['night-sky', 'contrast', 'ar']]) {
    const dark = palette === 'navy' || palette === 'starry-sky';
    const prefs = { theme, contrast: palette === 'contrast', language, large: true };
    for (const symbol of suits) {
      for (const [players, pagat, received] of [[2, false], [2, true], [3, false], [3, false, true]]) {
        const game = deal(symbol, players, pagat, received);
        await page.setViewportSize(players === 2 ? { width: 320, height: 640 } : { width: 568, height: 310 });
        await page.evaluate(({ profileKey, prefs, game }) => {
          localStorage.clear();
          localStorage.setItem(profileKey, JSON.stringify({ prefs, progress: { results: {}, unlocked: ['starry-sky'] } }));
          localStorage.setItem('games-chest-tysiac.match.v1', JSON.stringify({
            ...game, matchId: 'suits', started: true, matchBombMode: 'off'
          }));
          localStorage.setItem('games-chest-tysiac-hide-welcome', 'true');
        }, { profileKey, prefs, game });
        await page.goto(origin);
        assert.equal(await page.locator('html').getAttribute('data-gc-palette'), palette);
        assert.ok(await page.locator('#large').isChecked());
        assert.equal(await page.evaluate(() => getComputedStyle(document.body).direction), language === 'ar' ? 'rtl' : 'ltr');
        const mark = page.locator((received ? '#received-card' : '.round-trump') + ' [data-gc-suit]');
        assert.equal(await mark.getAttribute('data-gc-suit'), symbol);
        assert.ok((await mark.textContent()).endsWith(symbol));
        await checkInk(mark, symbol, dark);
        if (received) assert.equal(await page.locator('.round-trump [data-gc-suit]').count(), 0);
        else await checkInk(page.locator('#trick .gc-playing-card[data-note]').first(), symbol, false);
      }
    }
    console.log(engine, palette, language, 'A+ · meldunki i otrzymane karty OK');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
