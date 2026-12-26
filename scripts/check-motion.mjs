import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { applyAction, legalActions, startMatch } from '../dist/engine.js';
import { profileKey } from '../dist/profile.js';

const site = fileURLToPath(new URL('../dist/', import.meta.url));
const origin = 'http://127.0.0.1';
const key = profileKey.replace('.profile.', '.match.');
const engine = process.argv[2] || 'chromium';
const browser = await ({ chromium, webkit })[engine].launch(
  engine === 'chromium' ? { channel: process.env.GC_BROWSER_CHANNEL || undefined } : {}
);
const page = await browser.newPage({ isMobile: true, hasTouch: true, serviceWorkers: 'block' });
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**/*', route => {
  const url = new URL(route.request().url());
  if (url.origin !== origin) return route.abort();
  return route.fulfill({ path: site + (url.pathname.slice(1) || 'index.html') });
});
await page.addInitScript(key => {
  window.batches = [];
  new MutationObserver(records => {
    for (const record of records) for (const layer of record.addedNodes) {
      if (!layer.classList?.contains('gc-card-motion')) continue;
      const cards = [...layer.querySelectorAll('.gc-card-flight')];
      const saved = JSON.parse(localStorage.getItem(key));
      let landed;
      if (layer.dataset.motion === 'collect') {
        const winner = saved.tricks.at(-1).winner;
        const place = (saved.players === 2 ? ['south', 'north'] : ['south', 'west', 'east'])[winner];
        const counter = document.querySelector(`[data-gc-card-seat="${place}"][data-gc-count] .gc-player-value`);
        const rect = counter?.getBoundingClientRect();
        // Flights are positioned at the destination and transformed from the source.
        landed = !!rect && cards.every(({ style }) =>
          Math.abs(parseFloat(style.left) + parseFloat(style.width) / 2 - rect.left - rect.width / 2) < 1 &&
          Math.abs(parseFloat(style.top) + parseFloat(style.height) / 2 - rect.top - rect.height / 2) < 1);
      }
      window.batches.push({
        landed,
        phase: saved.phase, mode: layer.dataset.motion, count: cards.length,
        faces: cards.filter(card => card.querySelector('.gc-playing-card:not(.gc-pc-back)')).length,
        animated: cards.every(card => card.getAnimations().length > 0),
        blocked: document.querySelector('#table-action').disabled,
        safe: layer.inert && layer.getAttribute('aria-hidden') === 'true'
      });
    }
  }).observe(document, { childList: true, subtree: true });
}, key);

const state = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const batches = () => page.evaluate(() => window.batches);
const settled = () => page.waitForFunction(() => !document.querySelector('.gc-card-motion,[data-gc-motion-pending]'));
const tap = selector => page.locator(selector).tap();
async function toolbarAction(selector) {
  const menu = page.locator('.gc-toolbar-toggle[aria-expanded="false"]');
  if (await menu.isVisible()) await menu.tap();
  await tap(selector);
}
const table = () => tap('#table-action');
async function open(game, language, width, height) {
  await page.setViewportSize({ width, height });
  await page.goto(origin + '/version.json');
  await page.evaluate(({ profileKey, key, game, language }) => {
    localStorage.clear();
    const prefs = { theme: language === 'ar' ? 'night-sky' : 'classic', large: true, language,
      undoRedo: true, pace: 'fast', handLayout: language === 'ar' ? 'rows' : 'fan' };
    localStorage.setItem(profileKey, JSON.stringify({ prefs }));
    localStorage.setItem(key, JSON.stringify({ ...game, matchId: 'motion', started: game.phase !== 'bid', matchBombMode: 'off' }));
    localStorage.setItem(profileKey.replace('.profile.v1', '-hide-welcome'), 'true');
  }, { profileKey, key, game, language });
  await page.goto(origin);
  await page.locator('body.large').waitFor();
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).direction), language === 'ar' ? 'rtl' : 'ltr');
  await page.locator('#fullscreen').evaluate(n => n.click());
  await page.locator('body[data-gc-page-fullscreen]').waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
  assert.deepEqual(await batches(), []);
}

async function expectFlight(mode, count, phase) {
  await settled();
  const last = (await batches()).at(-1);
  assert.ok(last?.animated && last.safe, JSON.stringify({ last, errors }));
  assert.deepEqual([last.mode, last.count, last.phase], [mode, count, phase]);
  if (mode === 'collect') assert.ok(last.landed, 'all cards land at the winner’s counter');
  return last;
}
async function checkCounters(game) {
  const places = game.players === 2 ? ['south', 'north'] : ['south', 'west', 'east'];
  for (const [i, place] of places.entries()) {
    const seat = page.locator(`[data-gc-card-seat="${place}"][data-gc-count]`);
    const value = seat.locator('.gc-player-seat__caption .gc-player-value');
    assert.equal(await value.textContent(), String(game.tricksWon[i]));
    assert.ok((await seat.locator('.gc-player-seat__player').getAttribute('aria-label')).endsWith(': ' + game.tricksWon[i]));
    assert.ok(await value.evaluate(node => {
      const r = node.getBoundingClientRect();
      const p = node.closest('.gc-player-seat__player').getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.left >= p.left - 1 && r.right <= p.right + 1 &&
        r.top >= p.top - 1 && r.bottom <= p.bottom + 1 && getComputedStyle(node, '::before').content !== 'none';
    }), 'visible counter inside ' + place);
  }
}
async function run(players, pagat, language, width, height) {
  console.log({ players, pagat, language, width, height });
  let seed = 7521;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  let game = startMatch(players, 900, random, true, true, 'easy', players - 2, pagat);
  await open(game, language, width, height);
  await toolbarAction('#new');
  const dealt = await state();
  const deal = await expectFlight('deal', 24, 'bid');
  assert.equal(await page.locator('[data-gc-count]').count(), 0, 'bids have no trick icon');
  assert.equal(deal.faces, dealt.hands[0].length);
  assert.deepEqual((await state()).hands, dealt.hands);

  while (game.phase === 'bid') game = applyAction(game, { type: 'pass' }, random, 'off');
  await open(game, language, width, height);
  await page.locator('#musiks button').last().tap();
  const n = game.musiks.at(-1).length;
  assert.equal((await expectFlight('flip', n, 'musik-revealed')).faces, n);
  await table();
  assert.equal((await expectFlight('move', game.musiks.flat().length, 'exchange')).faces, n);
  const choose = () => page.locator('#hand button:enabled').last().tap();
  if (players === 2 && !pagat) {
    await choose();
    await page.locator('#hand button:enabled:not([aria-pressed=true]) .gc-pc-index').last().tap();
    await tap('#actions .primary');
    await expectFlight('move', 2, 'contract');
  } else {
    await choose();
    await expectFlight('move', 1, 'exchange');
    await choose();
    await expectFlight('move', 1, 'contract');
  }
  await tap('#actions .primary');
  await table();
  const before = await state();
  assert.equal(before.phase, 'play');
  await checkCounters(before);
  const offset = (await batches()).length;
  await choose();
  if (await page.locator('#actions button').count()) await page.locator('#actions button').first().tap();
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).phase === 'trick', key);
  const trick = await state();
  await expectFlight('move', 1, 'trick');
  const plays = (await batches()).slice(offset);
  assert.equal(plays.length, players);
  assert.ok(plays.every(b => b.mode === 'move' && b.count === 1 && b.faces === 1));
  assert.ok(plays.at(-1).blocked);
  await toolbarAction('#undo');
  await expectFlight('undo', players, 'play');
  assert.deepEqual((await state()).hands, before.hands);
  await toolbarAction('#redo');
  await expectFlight('redo', players, 'trick');
  assert.deepEqual((await state()).trick, trick.trick);
  await table();
  await expectFlight('collect', players, 'play');
  assert.equal((await state()).tricks.length, 1);
  await checkCounters(await state());
  // Undo includes any leads the computer played after collection. Wait for
  // the human turn so opening a collapsed toolbar cannot race the computer.
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).turn === 0, key);
  await settled();
  const leads = (await state()).trick.length;
  await toolbarAction('#undo');
  await expectFlight('undo', players + leads, 'trick');
  assert.deepEqual((await state()).trick, trick.trick);
  await checkCounters(trick);
  assert.deepEqual(errors, []);
}
async function shortHands(language, width, height) {
  // The human closes each of the last four tricks in this deal.
  let seed = 14;
  const draw = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  let game = startMatch(3, 900, draw, true, true, 'easy', 2);
  for (const n of [4, 3, 2]) {
    while (game.phase !== 'play' || game.turn !== 0 || game.hands[0].length !== n) {
      assert.equal(game.round, 1);
      game = applyAction(game, legalActions(game, 'off')[0], draw, 'off');
    }
    assert.equal(game.trick.length, 2);
    await open(game, language, width, height);
    const faces = page.locator('#hand .gc-pc-full');
    assert.equal(await faces.count(), n === 4 ? 0 : n);
    await page.locator('#hand button:enabled').last().tap();
    assert.equal((await expectFlight('move', 1, 'trick')).faces, 1);
    assert.equal(await faces.count(), n === 2 ? 0 : n - 1);
    await toolbarAction('#undo');
    await expectFlight('undo', 1, 'play');
    assert.deepEqual((await state()).hands, game.hands);
    assert.equal(await faces.count(), n === 4 ? 0 : n);
  }
}

async function interrupts() {
  const random = () => .35;
  let game = startMatch(3, 900, random, true, true, 'easy', 2);
  await open(game, 'ar', 320, 640);
  await toolbarAction('#new');
  const dealt = await state();
  assert.equal((await batches())[0].mode, 'deal');
  await page.setViewportSize({ width: 640, height: 320 });
  await settled();
  assert.deepEqual((await state()).hands, dealt.hands);
  assert.equal(await page.locator('#hand button').count(), dealt.hands[0].length);
  await page.reload();
  await page.locator('#hand button').first().waitFor();
  assert.deepEqual(await batches(), []);
  assert.deepEqual((await state()).hands, dealt.hands);

  // Finish a round, including its last trick. Interrupt a fresh deal with Undo.
  for (let i = 0; i < 80 && !(game.phase === 'trick' && !game.hands[0].length); i++) {
    game = applyAction(game, legalActions(game, 'off')[0], random, 'off');
  }
  assert.equal(game.phase, 'trick');
  await open(game, 'pl', 394, 780);
  await table();
  await expectFlight('collect', 3, 'round');
  await checkCounters(await state());
  await table();
  const next = await state();
  assert.equal(next.round, game.round + 1);
  await toolbarAction('#undo');
  await settled();
  assert.equal((await state()).phase, 'round');
  await toolbarAction('#redo');
  await expectFlight('deal', 24, 'bid');
  assert.deepEqual((await state()).hands, next.hands);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(startMatch(2, 900, random), 'ar', 568, 300);
  await toolbarAction('#new');
  assert.deepEqual(await batches(), []);
  assert.equal((await state()).phase, 'bid');
  assert.deepEqual(errors, []);
}

try {
  await interrupts();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const [language, width, height] of [['pl',394,780], ['ar',568,300], ['ar',320,640], ['pl',852,394]]) {
    await shortHands(language, width, height);
    for (const [players, pagat] of [[2,false],[2,true],[3,false]]) await run(players, pagat, language, width, height);
  }
  console.log(engine, 'Tysiąc motion OK');
} catch (error) {
  console.log(errors, (await state())?.phase, await batches());
  throw error;
} finally {
  await browser.close();
}
