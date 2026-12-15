import assert from 'node:assert/strict';
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { applyAction, legalActions, startMatch } from '../dist/engine.js';
import { profileKey } from '../dist/profile.js';

const browserName = process.argv[2] ?? 'chromium';
const engines = { chromium, webkit };
assert.ok(Object.hasOwn(engines, browserName), 'Use chromium or webkit');
const site = fileURLToPath(new URL('../dist/', import.meta.url));
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((request, response) => {
  const name = new URL(request.url, 'http://localhost').pathname;
  const file = join(site, name === '/' ? 'index.html' : name);
  if (!file.startsWith(site) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  createReadStream(file).pipe(response);
});

const gameKey = 'games-chest-tysiac.match.v1';
let seed = 7521;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
let match = startMatch(2, 900, random);
for (let i = 0; i < 500; i++) {
  if (match.round >= 3 && match.phase === 'play' && match.turn === 0 &&
      match.tricks.length >= 2 && match.trick.length === 1) break;
  match = applyAction(match, legalActions(match, 'off')[0], random, 'off');
}
assert.ok(match.round >= 3);
assert.equal(match.phase, 'play');
assert.ok(match.history[0].tricks.length >= 8);
assert.equal(match.turn, 0);
assert.equal(match.trick.length, 1);

async function toolbarAction(page, id) {
  const button = page.locator('#' + id);
  if (await button.isVisible()) return button.tap();
  const label = await button.getAttribute('aria-label');
  await page.locator('#gc-toolbar-more').tap();
  return page.getByRole('button', { name: label, exact: true }).tap();
}

async function check(browser, origin, language) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, serviceWorkers: 'block'
  });
  const errors = [];
  try {
    await context.addInitScript(({ match, gameKey, profileKey, language }) => {
      if (localStorage.getItem(gameKey)) return;
      localStorage.setItem(gameKey, JSON.stringify({ ...match, matchId: 'history-pilot', started: true, matchBombMode: 'off' }));
      localStorage.setItem(profileKey, JSON.stringify({ prefs: { language, large: true, trickHistory: true } }));
      localStorage.setItem('games-chest-tysiac-hide-welcome', 'true');
    }, { match, gameKey, profileKey, language });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.waitForFunction(() => document.querySelector('#large').checked);
    const history = page.locator('#trick-history');
    const historyButton = page.locator('#trick-history-title');
    const score = page.locator('#score');
    const scoreButton = page.locator('#score-title');
    const oldDeal = history.locator('details[data-deal="1"]');
    const scroll = history.locator('[data-gc-history-scroll]');
    const anchor = history.locator('[data-gc-history-anchor="trick-1-6"]');
    const pageWidth = () => page.evaluate(() => document.documentElement.clientWidth);
    const anchorOffset = () => anchor.evaluate(row => {
      const area = row.closest('[data-gc-history-scroll]');
      return row.getBoundingClientRect().top - area.getBoundingClientRect().top - area.clientTop;
    });
    const waitForAnchorOffset = offset => page.waitForFunction(expected => {
      const row = document.querySelector('[data-gc-history-anchor="trick-1-6"]');
      const area = row.closest('[data-gc-history-scroll]');
      return Math.abs(row.getBoundingClientRect().top - area.getBoundingClientRect().top - area.clientTop - expected) <= 2;
    }, offset);
    const tableGeometry = () => page.locator('#table').evaluate(table => {
      const { x, y, width, height } = table.getBoundingClientRect();
      return [x, y + window.scrollY, width, height];
    });

    assert.equal(await page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr');
    assert.ok(await page.locator('#large').isChecked());
    assert.equal(await pageWidth(), 320);
    const [first, second] = await Promise.all([scoreButton.boundingBox(), historyButton.boundingBox()]);
    assert.ok(Math.abs(first.width - second.width) <= 1);
    assert.ok(Math.abs(first.y - second.y) <= 1);
    assert.ok(first.height >= 44 && second.height >= 44);
    assert.equal(first.x > second.x, language === 'ar');
    if (language === 'pl') {
      assert.equal(await scoreButton.textContent(), 'Punktacja');
      assert.equal(await historyButton.textContent(), 'Historia lew');
    }
    await scoreButton.tap();
    assert.ok(await score.isVisible());
    assert.ok(await score.locator('tbody tr').count() >= 3);
    await historyButton.tap();
    assert.ok(await history.isVisible());
    assert.ok(await score.isHidden());
    const expanded = await history.boundingBox();
    assert.ok(expanded.y + expanded.height <= (await historyButton.boundingBox()).y + 1);
    await oldDeal.locator('summary').tap();
    await anchor.waitFor();
    await anchor.evaluate(row => {
      const area = row.closest('[data-gc-history-scroll]');
      area.scrollTop += row.getBoundingClientRect().top - area.getBoundingClientRect().top + 8;
    });
    const previousOffset = await anchorOffset();
    assert.ok(Math.abs(previousOffset + 8) <= 2);

    const card = legalActions(match, 'off')[0].card;
    const play = page.locator('#hand [data-card="' + card + '"]');
    const asksAboutMeld = await play.getAttribute('aria-expanded') !== null;
    await play.tap();
    if (asksAboutMeld) await page.locator('#actions button').last().tap();
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).phase === 'trick', gameKey);
    await page.locator('#table-action').tap();
    await page.waitForFunction(({ key, count }) => JSON.parse(localStorage.getItem(key)).tricks.length === count,
      { key: gameKey, count: match.tricks.length + 1 });
    assert.ok(await oldDeal.evaluate(deal => deal.open));
    assert.ok(Math.abs(await anchorOffset() - previousOffset) <= 2);

    await toolbarAction(page, 'fullscreen');
    await page.waitForFunction(() => document.body.hasAttribute('data-gc-page-fullscreen'));
    await page.setViewportSize({ width: 568, height: 310 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#trick-history')).position === 'fixed');
    await waitForAnchorOffset(previousOffset);
    assert.ok(await oldDeal.evaluate(deal => deal.open));
    const box = await history.boundingBox();
    assert.ok(language === 'ar' ? 568 - box.x - box.width < 10 : box.x < 10);
    assert.equal(await pageWidth(), 568);
    const table = await tableGeometry();
    await history.locator('[data-gc-history-close]').tap();
    assert.ok(await history.isHidden());
    assert.deepEqual(await tableGeometry(), table);
    assert.ok(await historyButton.evaluate(button => button === document.activeElement));
    await historyButton.tap();
    await waitForAnchorOffset(previousOffset);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#trick-history')).position !== 'fixed');
    await waitForAnchorOffset(previousOffset);
    assert.ok(await oldDeal.evaluate(deal => deal.open));
    await scroll.focus();
    await page.keyboard.press('Escape');
    assert.ok(await history.isHidden());
    assert.ok(await historyButton.evaluate(button => button === document.activeElement));

    await toolbarAction(page, 'settings-button');
    await page.locator('#trick-history-enabled').uncheck();
    await page.keyboard.press('Escape');
    assert.ok(await historyButton.isHidden());
    const single = await scoreButton.boundingBox();
    const row = await page.locator('.gc-history-panel__triggers').boundingBox();
    assert.ok(Math.abs(single.width - row.width) <= 1);
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), gameKey);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#large').checked);
    assert.ok(await historyButton.isHidden());
    const resumed = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), gameKey);
    assert.equal(resumed.matchId, saved.matchId);
    assert.equal(resumed.round, saved.round);
    assert.equal(resumed.tricks.length, saved.tricks.length);
    assert.deepEqual(errors, []);
    console.log(`Tysiąc · ${browserName} · ${language} · 320 × 640 / 568 × 310 · A+ · ruch, obrót, fokus i zapis OK`);
  } finally {
    await context.close();
  }
}

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const channel = browserName === 'chromium' ? process.env.GC_BROWSER_CHANNEL : undefined;
  const browser = await engines[browserName].launch({ channel });
  try {
    for (const language of ['pl', 'ar']) await check(browser, `http://127.0.0.1:${server.address().port}`, language);
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
