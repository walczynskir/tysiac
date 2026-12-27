import assert from 'node:assert/strict';
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { applyAction, legalActions, marriages, startMatch, suitOf } from '../dist/engine.js';
import { translate } from '../dist/locale.js';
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
      match.tricks.length >= 2 && match.tricks.length < 9 && match.trick.length === 1) {
    const played = applyAction(match, legalActions(match, 'off')[0], random, 'off');
    if (played.turn === 1) break;
  }
  const actions = legalActions(match, 'off');
  const meld = match.round === 1 && actions.find(action => action.meld);
  match = applyAction(match, meld || actions[0], random, 'off');
}
assert.ok(match.round >= 3);
assert.equal(match.phase, 'play');
assert.ok(match.history[0].tricks.length >= 9);
assert.ok(match.history[0].tricks.some(trick => trick.cards.some(play => play.meld)));
assert.equal(match.turn, 0);
assert.equal(match.trick.length, 1);

async function toolbarAction(page, id) {
  // Rotation can move the action between the toolbar, its drawer and overflow.
  const button = page.locator('#' + id);
  const drawer = page.locator('.gc-toolbar-toggle[aria-expanded="false"]');
  const more = page.locator('#gc-toolbar-more');
  await page.waitForFunction(id => [document.getElementById(id),
    document.querySelector('.gc-toolbar-toggle[aria-expanded="false"]'),
    document.querySelector('#gc-toolbar-more')].some(el => el?.getClientRects().length), id);
  if (await drawer.isVisible()) await drawer.tap();
  if (await button.isVisible()) return button.tap();
  const label = await button.getAttribute('aria-label');
  await more.tap();
  return page.getByRole('button', { name: label, exact: true }).tap();
}

async function waitForPanel(page) {
  await page.evaluate(() => Promise.all(
    [...document.querySelectorAll('.gc-history-panel__section')]
      .flatMap(panel => panel.getAnimations({ subtree: true })).map(animation => animation.finished)
  ));
}

async function drag(page, control, dx, dy, beforeRelease) {
  const box = await control.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (browserName === 'chromium') {
    const input = await page.context().newCDPSession(page);
    try {
      await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let step = 1; step <= 5; step++) {
        await input.send('Input.dispatchTouchEvent', {
          type: 'touchMove', touchPoints: [{ x: x + dx * step / 5, y: y + dy * step / 5 }]
        });
      }
      await beforeRelease?.();
      await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await input.detach();
    }
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await beforeRelease?.();
    await page.mouse.up();
  }
  await waitForPanel(page);
}

async function check(browser, origin, language, theme, palette = theme) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, serviceWorkers: 'block'
  });
  const errors = [];
  try {
    // Use the bundled catalogue. Remote icon CORS failures are unrelated to the table.
    await context.route('https://games-chest.com/games.json*', route => route.fulfill({
      status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, body: ''
    }));
    await context.addInitScript(({ match, gameKey, profileKey, language, theme }) => {
      if (localStorage.getItem(gameKey)) return;
      localStorage.setItem(gameKey, JSON.stringify({ ...match, matchId: 'history-pilot', started: true, matchBombMode: 'off' }));
      localStorage.setItem(profileKey, JSON.stringify({ prefs: { language, large: true, trickHistory: true, theme } }));
      localStorage.setItem('games-chest-tysiac-hide-welcome', 'true');
    }, { match, gameKey, profileKey, language, theme });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.waitForFunction(() => document.querySelector('#large').checked);
    const history = page.locator('#trick-history');
    const historyButton = page.locator('#trick-history-title');
    const score = page.locator('#score');
    const scoreButton = page.locator('#score-title');
    const historyHandle = history.locator('[data-gc-history-close]');
    const scoreHandle = score.locator('[data-gc-history-close]');
    const oldDeal = history.locator('details[data-deal="1"]');
    const scroll = history.locator('[data-gc-history-scroll]');
    // Compact mini cards fit more tricks on screen. Leave enough rows below the
    // anchor to exercise a full scroll gesture after rotating back to portrait.
    const anchor = history.locator('[data-gc-history-anchor="trick-1-9"]');
    const pageWidth = () => page.evaluate(() => document.documentElement.clientWidth);
    const anchorOffset = () => anchor.evaluate(row => {
      const area = row.closest('[data-gc-history-scroll]');
      return row.getBoundingClientRect().top - area.getBoundingClientRect().top - area.clientTop;
    });
    const waitForAnchorOffset = offset => page.waitForFunction(expected => {
      const row = document.querySelector('[data-gc-history-anchor="trick-1-9"]');
      const area = row.closest('[data-gc-history-scroll]');
      return Math.abs(row.getBoundingClientRect().top - area.getBoundingClientRect().top - area.clientTop - expected) <= 2;
    }, offset);
    const tableGeometry = () => page.locator('#table').evaluate(table => {
      const { x, y, width, height } = table.getBoundingClientRect();
      return [x, y + window.scrollY, width, height];
    });
    const checkTableClearance = async () => {
      const hint = await page.locator('.gc-game-prompt[role=status]').boundingBox();
      const portrait = await page.locator('#human .player-avatar-thumbnail').boundingBox();
      const { width, height } = page.viewportSize();
      const clearance = width > height && height <= 520 ? 6 : 8;
      assert.ok(hint.y - (portrait.y + portrait.height + 4) >= clearance - .5,
        'prompt clears the active portrait ring');
      assert.ok(hint.x >= 0 && hint.x + hint.width <= width + 1);
      const felt = await page.locator('.trick-felt').boundingBox();
      const player = await page.locator('#human .player-avatar-thumbnail').boundingBox();
      assert.ok(Math.abs(felt.width - felt.height) <= 1 && felt.width > 0, 'square felt');
      const places = await page.locator('[data-gc-card-seat]').evaluateAll(seats => seats.map(seat => {
        const parts = seat.querySelectorAll('.player-avatar-thumbnail, .gc-player-name, .gc-player-value, .gc-card-table__back, .gc-player-seat__badge');
        const rects = Array.from(parts, part => part.getBoundingClientRect()).filter(rect => rect.width);
        return [seat.dataset.gcCardSeat, ...rects.map(({ left, top, bottom, right }) => ({ left, top, bottom, right }))];
      }));
      assert.deepEqual(places.map(([position]) => position).sort(),
        places.length === 2 ? ['north', 'south'] : ['east', 'south', 'west']);
      for (const [position, ...rects] of places) {
        for (const rect of rects) {
          // Compact seats can cover the rim, but the centre 87% is for cards.
          const rim = felt.width * .065 + 1;
          const clear = { north: rect.bottom <= felt.y, south: rect.top >= felt.y + felt.height,
            west: rect.right <= felt.x + rim, east: rect.left >= felt.x + felt.width - rim };
          assert.ok(clear[position], position + ' player and cards clear the playing area');
        }
      }
      assert.ok(player.y >= felt.y + felt.height + 4, 'the player portrait clears the playing surface');
    };
    await checkTableClearance();

    const checkConnection = async (button, section, side = false) => {
      await waitForPanel(page);
      const rail = await page.locator('.gc-history-panel__triggers').boundingBox();
      const bounds = await section.boundingBox();
      assert.equal(await button.getAttribute('aria-expanded'), 'true');
      assert.ok(Math.abs(bounds.y + bounds.height - rail.y) <= 1);
      assert.ok(side ? bounds.width < rail.width : Math.abs(bounds.width - rail.width) <= 1);
      assert.ok(bounds.y >= 0 && bounds.height <= page.viewportSize().height * .82 + 1);
      const handle = section.locator('[data-gc-history-close]');
      const grip = await handle.boundingBox();
      assert.ok(grip.width >= 44 && grip.height >= 44);
      assert.ok(Math.abs(grip.x + grip.width / 2 - bounds.x - bounds.width / 2) <= 1);
      assert.ok(await handle.evaluate(element => {
        const style = getComputedStyle(element, '::after');
        return parseFloat(style.borderBlockStartWidth) > 0 && parseFloat(style.borderBlockEndWidth) > 0;
      }));
      assert.ok(await button.evaluate(element => parseFloat(getComputedStyle(element).borderBlockStartWidth) > 0));
    };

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
    const viewport = () => page.evaluate(() => [window.scrollY, document.documentElement.scrollHeight]);
    assert.equal((await viewport())[0], 0);
    const normalPosition = () => page.locator('#game-history').evaluate(element => getComputedStyle(element).position);
    assert.equal(await normalPosition(), 'relative');
    const gap = Math.max(first.x, second.x) - (Math.min(first.x, second.x) + first.width);
    assert.ok(Math.abs(gap) <= 1);
    const boardWidth = async () => (await page.locator('.game-panel').boundingBox()).width;
    const board = await page.locator('.game-panel').boundingBox();
    const boardToShelf = first.y - (board.y + board.height);
    assert.ok(Math.abs(boardToShelf) <= 1, 'the bar meets the board without a gap or overlap');
    const rail = page.locator('.gc-history-panel__triggers');
    const checkCorners = async () => {
      const shape = await rail.evaluate(row => {
        const panel = getComputedStyle(document.querySelector('[data-gc-page-part="board"]'));
        const bar = getComputedStyle(row);
        return [panel.borderStartStartRadius, panel.borderEndStartRadius, panel.borderEndEndRadius,
          bar.borderStartStartRadius, bar.borderStartEndRadius, bar.borderEndStartRadius, bar.borderEndEndRadius];
      });
      assert.deepEqual(shape.slice(1), ['0px', '0px', '0px', '0px', shape[0], shape[0]]);
      if (theme === 'classic') assert.equal(shape[0], '0px');
      if (theme === 'energy') assert.ok(parseFloat(shape[0]) > 0);
    };
    await checkCorners();
    const footer = await page.locator('[data-gc-footer]').boundingBox();
    assert.ok(footer.y - first.y - first.height >= 23, 'at least 24px before the footer, allowing rounding');
    assert.ok(Math.abs(first.width + second.width + gap - board.width) <= 1);
    assert.ok(Math.abs(Math.min(first.x, second.x) - board.x) <= 1);
    assert.equal(await page.locator('html').getAttribute('data-gc-palette'), palette);
    const icons = await page.locator('#game-history [data-gc-history-trigger]').evaluateAll(buttons =>
      buttons.map(button => {
        const icon = getComputedStyle(button, '::before');
        return [button.dataset.gcHistoryTrigger, icon.backgroundImage, parseFloat(icon.width), button.scrollWidth - button.clientWidth];
      }));
    assert.deepEqual(icons.map(([type]) => type), ['score', 'history']);
    assert.notEqual(icons[0][1], icons[1][1]);
    assert.ok(icons.every(([, image, width, overflow]) => image !== 'none' && width > 0 && overflow <= 1));
    assert.equal(await page.locator('#game-history .gc-history-panel__header > :not([data-gc-history-close])').count(), 0);
    assert.ok((await page.locator('#hand').boundingBox()).y +
      (await page.locator('#hand').boundingBox()).height <= first.y + 1, 'hand fits above the dock');
    const initialTable = await tableGeometry();
    const scrollPage = async top => {
      await page.evaluate(y => window.scrollTo(0, y), top);
      await page.waitForFunction(y => window.scrollY === y, top);
    };
    const dockScroll = Math.max(0, Math.ceil(first.y + first.height + 24 - page.viewportSize().height));
    await scrollPage(dockScroll);
    const initialViewport = await viewport();
    assert.ok(Math.abs((await scoreButton.boundingBox()).y - first.y + dockScroll) <= 1);
    assert.ok(Math.abs((await page.locator('.game-panel').boundingBox()).y - board.y + dockScroll) <= 1);
    await scoreButton.tap();
    assert.ok(await score.isVisible());
    await checkConnection(scoreButton, score);
    assert.equal((await scoreButton.boundingBox()).width, first.width);
    assert.ok(await score.locator('tbody tr').count() >= 3);
    await scoreHandle.tap();
    assert.ok(await score.isHidden());
    assert.ok(await scoreButton.evaluate(button => button === document.activeElement));
    const outlines = target => target.evaluate(element => [
      getComputedStyle(element).outlineStyle,
      getComputedStyle(element, '::before').outlineStyle
    ]);
    assert.deepEqual(await outlines(scoreButton), ['none', 'none']);
    await page.keyboard.press('Enter');
    assert.ok(await score.isVisible());
    await page.keyboard.press('Escape');
    assert.ok(await score.isHidden());
    assert.ok(await scoreButton.evaluate(button => button === document.activeElement));
    assert.deepEqual(await outlines(scoreButton), ['solid', 'none']);
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    await drag(page, historyButton, language === 'ar' ? 45 : -45, -4);
    assert.ok(await history.isHidden(), 'a horizontal drag is not an opening');
    const assertDragPreview = async (direction, distance) => {
      await page.waitForFunction(({ direction, distance }) => {
        const section = document.querySelector('#trick-history');
        if (!section.hasAttribute('data-gc-history-dragging')) return false;
        const surface = section.querySelector('.gc-history-panel__surface');
        const { transform, clipPath } = getComputedStyle(surface);
        const offset = new DOMMatrixReadOnly(transform).f;
        const expected = direction === 'up' ? surface.offsetHeight - distance : distance;
        return Math.abs(offset - expected) <= 2 && clipPath === 'none' &&
          getComputedStyle(section).clipPath !== 'none';
      }, { direction, distance });
    };
    await drag(page, historyButton, 0, -20, () => assertDragPreview('up', 20));
    assert.ok(await history.isHidden(), 'a short drag previews and then closes the section');
    await drag(page, historyButton, 0, -72, () => assertDragPreview('up', 72));
    assert.ok(await history.isVisible(), 'an upward drag opens the section once');
    assert.equal(await historyHandle.evaluate(element => getComputedStyle(element).touchAction), 'none');
    assert.equal(await scroll.evaluate(element => getComputedStyle(element).touchAction), 'auto');
    await drag(page, historyHandle, 0, 72, () => assertDragPreview('down', 72));
    assert.ok(await history.isHidden(), 'a downward drag on the handle closes the section');
    assert.ok(await historyButton.evaluate(button => button === document.activeElement));
    assert.deepEqual(await outlines(historyButton), ['none', 'none']);
    assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin);
    await drag(page, historyButton, 0, -72);
    assert.ok(await history.isVisible());
    assert.ok(await score.isHidden());
    await checkConnection(historyButton, history);
    const expanded = await history.boundingBox();
    assert.ok(Math.abs(expanded.y + expanded.height - (await historyButton.boundingBox()).y) <= 1);
    assert.ok(expanded.y < (await page.locator('#table').boundingBox()).y +
      initialTable[3], 'history covers part of the table');
    assert.deepEqual(await tableGeometry(), initialTable);
    assert.deepEqual(await viewport(), initialViewport);
    await scrollPage(dockScroll + 24);
    assert.ok(Math.abs((await history.boundingBox()).y - expanded.y + 24) <= 1);
    assert.ok(Math.abs((await historyButton.boundingBox()).y - second.y + dockScroll + 24) <= 1);
    await scrollPage(dockScroll);
    const savedTricks = match.history[0].tricks.slice().reverse();
    const checkPlayOrder = async () => {
      const plays = await oldDeal.locator('.gc-history-trick').evaluateAll(rows => rows.map(row =>
        Array.from(row.children, item => {
          const card = item.querySelector('.gc-pc-mini');
          const rect = card.getBoundingClientRect();
          const cell = item.getBoundingClientRect();
          return {
            player: Number(item.dataset.player), won: card.dataset.state === 'winner',
            x: rect.x, fits: rect.left >= cell.left - 1 && rect.right <= cell.right + 1,
            bonus: item.children[2]?.textContent
          };
        })));
      assert.equal(plays.length, savedTricks.length);
      for (const [i, trick] of savedTricks.entries()) {
        assert.deepEqual(plays[i].map(play => play.player), trick.cards.map(play => play.player));
        assert.deepEqual(plays[i].filter(play => play.won).map(play => play.player), [trick.winner]);
        assert.ok(plays[i].every((play, j) => play.fits &&
          (!j || (language === 'ar' ? play.x < plays[i][j - 1].x : play.x > plays[i][j - 1].x))), JSON.stringify(plays[i]));
        assert.deepEqual(plays[i].map(play => play.bonus), trick.cards.map(play =>
          play.meld ? '+' + marriages[suitOf(play.card)] : undefined));
      }
    };
    await oldDeal.locator('summary').tap();
    await anchor.waitFor();
    await checkPlayOrder();
    await anchor.evaluate(async row => {
      const area = row.closest('[data-gc-history-scroll]');
      area.scrollTop += row.getBoundingClientRect().top - area.getBoundingClientRect().top + 8;
      await new Promise(resolve => requestAnimationFrame(resolve));
    });
    const previousOffset = await anchorOffset();
    assert.ok(Math.abs(previousOffset + 8) <= 2);

    await page.setViewportSize({ width: 568, height: 310 });
    await waitForAnchorOffset(previousOffset);
    assert.ok(await oldDeal.evaluate(deal => deal.open));
    const landscapeButton = await historyButton.boundingBox();
    const normalLandscapeBoard = await page.locator('.game-panel').boundingBox();
    assert.ok(Math.abs(landscapeButton.y - normalLandscapeBoard.y - normalLandscapeBoard.height - boardToShelf) <= 1);
    await page.setViewportSize({ width: 320, height: 640 });
    await waitForAnchorOffset(previousOffset);
    await historyButton.tap();
    assert.ok(await history.isHidden());

    const portraitFelt = page.locator('.trick-felt');
    const normalFelt = await portraitFelt.boundingBox();
    await toolbarAction(page, 'fullscreen');
    await page.waitForFunction(() => document.body.hasAttribute('data-gc-page-fullscreen'));
    const fullFelt = await portraitFelt.boundingBox();
    const available = await page.locator('.gc-card-table__seats').evaluate(el =>
      el.clientHeight - 2 * parseFloat(getComputedStyle(el).getPropertyValue('--gc-end-space')));
    assert.ok(Math.abs(fullFelt.height - Math.min(normalFelt.height, available)) <= 1,
      'preserve the square unless the two portraits need the space in full screen');
    await checkTableClearance();
    assert.equal(await normalPosition(), 'fixed');
    assert.ok(await page.locator('[data-gc-footer]').isHidden());
    const fullPortraitShelf = await historyButton.boundingBox();
    assert.ok(Math.abs(fullPortraitShelf.y + fullPortraitShelf.height - 640) <= 1);
    await historyButton.tap();
    await waitForAnchorOffset(previousOffset);
    await checkConnection(historyButton, history);
    await page.setViewportSize({ width: 568, height: 310 });
    await page.waitForFunction(() => document.querySelector('#trick-history').clientWidth < document.querySelector('.gc-history-panel__triggers').clientWidth);
    await checkTableClearance();
    await waitForAnchorOffset(previousOffset);
    assert.ok(await oldDeal.evaluate(deal => deal.open));
    await checkPlayOrder();
    const box = await history.boundingBox();
    const landscapeBoard = await page.locator('.game-panel').boundingBox();
    const sideOffset = language === 'ar' ? landscapeBoard.x + landscapeBoard.width - box.x - box.width : box.x - landscapeBoard.x;
    assert.ok(Math.abs(sideOffset) <= 1);
    assert.equal(await pageWidth(), 568);
    const checkShortScreen = async () => {
      const rail = await scoreButton.boundingBox();
      for (const selector of ['#hand', '#table-hint', '#human .seat']) {
        const area = await page.locator(selector).boundingBox();
        assert.ok(area.y + area.height <= rail.y + 1, selector + ' clears the bar');
      }
      assert.deepEqual(await viewport(), [0, 310], 'only the contents of the panel scroll');
    };
    await checkShortScreen();
    const fullLandscapeShelf = await historyButton.boundingBox();
    assert.ok(Math.abs(fullLandscapeShelf.y + fullLandscapeShelf.height - 310) <= 1);
    await checkConnection(historyButton, history, true);
    const table = await tableGeometry();
    await historyHandle.tap();
    assert.ok(await history.isHidden());
    assert.deepEqual(await tableGeometry(), table);
    assert.ok(await historyButton.evaluate(button => button === document.activeElement));
    await historyButton.tap();
    await waitForAnchorOffset(previousOffset);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForFunction(() => document.querySelector('#trick-history').clientWidth === document.querySelector('.gc-history-panel__triggers').clientWidth);
    await waitForAnchorOffset(previousOffset);
    assert.ok(await oldDeal.evaluate(deal => deal.open));
    await waitForPanel(page);
    if (browserName === 'chromium') {
      const before = await scroll.evaluate(element => element.scrollTop);
      await drag(page, scroll, 0, -72);
      await page.waitForFunction(top => document.querySelector('#trick-history [data-gc-history-scroll]').scrollTop > top + 20, before);
      assert.ok(await history.isVisible(), 'scrolling the contents does not close the section');
      await scroll.evaluate((element, top) => { element.scrollTop = top; }, before);
    }
    await scroll.focus();
    await page.keyboard.press('Escape');
    assert.ok(await history.isHidden());
    assert.ok(await historyButton.evaluate(button => button === document.activeElement));

    const card = legalActions(match, 'off')[0].card;
    const play = page.locator('#hand [data-card="' + card + '"]');
    const asksAboutMeld = await play.getAttribute('aria-expanded') !== null;
    await play.tap();
    if (asksAboutMeld) await page.locator('#actions button').last().tap();
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).phase === 'trick', gameKey);
    assert.equal(await page.locator('.seat .gc-player-seat__caption[data-winner]').count(), 1);
    assert.equal(await page.locator('.seat [aria-current=true]').count(), 0);
    await page.locator('#table-action').tap();
    await historyButton.tap();
    await page.waitForFunction(({ key, count }) => {
      const current = JSON.parse(localStorage.getItem(key));
      return current.tricks.length === count && current.phase === 'play' && current.trick.length === 1 && current.turn === 0;
    },
      { key: gameKey, count: match.tricks.length + 1 });
    assert.ok(await history.isVisible());
    assert.ok(await oldDeal.evaluate(deal => deal.open));
    await waitForAnchorOffset(previousOffset);
    assert.ok(Math.abs(await anchorOffset() - previousOffset) <= 2);
    const latestTrick = history.locator(`[data-gc-history-anchor="trick-${match.round}-${match.tricks.length + 1}"]`);
    const openingCard = latestTrick.locator('.gc-history-trick > li').first();
    assert.equal(await openingCard.getAttribute('data-player'), String(match.trick[0].player));

    await toolbarAction(page, 'settings-button');
    await page.locator('#trick-history-enabled').uncheck();
    await page.keyboard.press('Escape');
    assert.ok(await historyButton.isHidden());
    const single = await scoreButton.boundingBox();
    const row = await page.locator('.gc-history-panel__triggers').boundingBox();
    assert.ok(Math.abs(single.width - row.width) <= 1);
    assert.ok(Math.abs(single.width - await boardWidth()) <= 1);
    await scoreButton.tap();
    await checkConnection(scoreButton, score);
    const scoreHeight = (await score.boundingBox()).height;
    await drag(page, scoreHandle, 0, scoreHeight + 3, async () => {
      await page.waitForFunction(() => {
        const section = document.querySelector('#score');
        const offset = parseFloat(section.style.getPropertyValue('--gc-history-drag-offset'));
        return offset === section.offsetHeight;
      });
      assert.ok(await scoreButton.evaluate(button => button.hasAttribute('data-gc-history-stowed')));
      assert.equal((await scoreButton.boundingBox()).height, single.height);
      assert.equal(await score.locator('.gc-history-panel__surface').evaluate(surface => getComputedStyle(surface).opacity), '0');
    });
    assert.ok(await score.isHidden());
    assert.equal(await scoreButton.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(await outlines(scoreButton), ['none', 'none']);
    await toolbarAction(page, 'fullscreen');
    await page.waitForFunction(() => !document.body.hasAttribute('data-gc-page-fullscreen'));
    assert.equal(await normalPosition(), 'relative');
    const exitedBoard = await page.locator('.game-panel').boundingBox();
    await checkCorners();
    assert.ok(Math.abs((await scoreButton.boundingBox()).y - exitedBoard.y - exitedBoard.height - boardToShelf) <= 1);
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), gameKey);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#large').checked);
    assert.ok(await historyButton.isHidden());
    const resumed = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), gameKey);
    assert.equal(resumed.matchId, saved.matchId);
    assert.equal(resumed.round, saved.round);
    assert.equal(resumed.tricks.length, saved.tricks.length);
    const auction = startMatch(2, 900, random, true, true, 'medium', 0);
    const wonBid = applyAction(auction, { type: 'pass' }, random);
    await page.evaluate(({ key, wonBid }) => {
      localStorage.setItem(key, JSON.stringify(wonBid));
      history.scrollRestoration = 'manual';
    }, { key: gameKey, wonBid });
    await page.reload();
    const musiks = page.locator('#musiks .gc-card-reveal__row');
    const stackGeometry = () => musiks.evaluateAll(stacks => stacks.map(stack => Array.from(stack.children, card => {
      const { x, y, width, height } = card.getBoundingClientRect();
      return [x, y + scrollY, width, height].map(Math.round);
    })));
    await musiks.nth(1).waitFor();
    assert.equal(await musiks.locator('.gc-pc-back').count(), 4);
    const covered = await stackGeometry();
    const [[firstBack, secondBack]] = covered;
    assert.ok(Math.abs(firstBack[0] - secondBack[0]) < firstBack[2], 'cards overlap within each musik');
    await musiks.nth(1).tap();
    assert.equal(await musiks.nth(0).locator('.gc-pc-back').count(), 2);
    assert.equal(await musiks.nth(1).locator('.gc-pc-trick').count(), 2);
    assert.deepEqual(await stackGeometry(), covered, 'the selected cards reveal in place and the second pile stays put');
    assert.ok(await page.locator('#table-action').evaluate(button => document.activeElement === button));
    await page.reload();
    await musiks.nth(1).locator('.gc-pc-trick').first().waitFor();
    assert.equal(await musiks.nth(0).locator('.gc-pc-back').count(), 2);
    const reserve = page.locator('#musik-reserve');
    assert.ok(await reserve.isHidden());
    await page.locator('#table-action').tap();
    assert.ok(await reserve.isVisible());
    assert.equal(await reserve.getAttribute('data-side'), 'start');
    assert.equal(await reserve.locator('.mini-back').count(), 2);
    await page.reload();
    await reserve.waitFor();
    assert.equal(await reserve.locator('.mini-back').count(), 2);
    const exchangeHand = page.locator('#hand button');
    assert.equal(await exchangeHand.count(), 12);
    for (const index of [0, 1]) {
      await exchangeHand.nth(index).locator('.gc-pc-index b').tap();
      assert.equal(await page.locator('#hand [aria-pressed=true]').count(), index + 1);
    }
    await page.locator('#actions .primary').tap();
    assert.equal(await exchangeHand.count(), 10);
    const declaredAmount = await page.locator('#actions .bid-spin input').inputValue();
    await page.locator('#actions .primary').tap();
    assert.match(await page.locator('.round-contract').textContent(), new RegExp(declaredAmount + ' ·'));
    assert.equal((await page.locator('#trick').textContent()).trim(), '');
    const startPlay = page.locator('#table-action');
    const continuePrompt = translate('continueDeal', language);
    assert.equal(await page.locator('#table-hint').textContent(), continuePrompt);
    assert.equal(await startPlay.getAttribute('aria-label'), continuePrompt);
    await startPlay.tap();
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).phase, gameKey), 'play');

    const computerAuction = startMatch(2, 900, () => .542, true, true, 'hard', 1);
    const computerWon = applyAction(computerAuction, { type: 'pass' }, random, 'off');
    const computerRevealed = applyAction(computerWon, { type: 'musik', index: 0 }, random, 'off');
    const computerTook = applyAction(computerRevealed, { type: 'take-musik' }, random, 'off');
    const computerExchanged = applyAction(computerTook, legalActions(computerTook, 'off')[0], random, 'off');
    const computerDeclared = applyAction(computerExchanged, { type: 'contract', amount: computerExchanged.bid }, random, 'off');
    await page.evaluate(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), { key: gameKey, state: computerDeclared });
    await page.reload();
    await startPlay.waitFor();
    const leaderName = await page.locator('#opponents .gc-player-name').getAttribute('title');
    assert.equal(await page.locator('#table-hint').textContent(), continuePrompt);
    assert.equal(await startPlay.getAttribute('aria-label'), continuePrompt);
    assert.ok(leaderName && (await page.locator('#status').textContent()).includes(leaderName));
    assert.equal(await page.locator('#hand button:enabled').count(), 0);
    const [worker] = await Promise.all([page.waitForEvent('worker'), startPlay.tap()]);
    assert.match(worker.url(), /\/computer-worker\.js\?/);
    await page.locator('#trick > [data-place="north"]').waitFor();
    const opening = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).trick[0], gameKey);
    assert.equal(opening.player, computerDeclared.bidder);

    const revealed = applyAction(wonBid, { type: 'musik', index: 1 }, random);
    const bombed = applyAction(revealed, { type: 'bomb' }, random);
    await page.evaluate(({ key, bombed }) => {
      localStorage.setItem(key, JSON.stringify(bombed));
      history.scrollRestoration = 'manual';
      window.scrollTo(0, 0);
    }, { key: gameKey, bombed });
    await page.reload();
    const panel = page.locator('.game-panel');
    const handPanel = page.locator('.hand-panel');
    const nextDeal = page.locator('#table-action');
    await nextDeal.waitFor();
    assert.ok(await page.locator('#human .gc-player-seat__badge').isVisible());
    assert.ok(await reserve.isHidden());
    assert.equal(await page.locator('#actions button').count(), 0);
    const beforeDeal = await panel.boundingBox();
    const beforeHand = await handPanel.boundingBox();
    // Playwright's locator.tap() scrolls the entire seat area into view first.
    const center = await page.locator('.trick-felt').boundingBox();
    assert.equal((await viewport())[0], 0);
    await page.touchscreen.tap(center.x + center.width / 2, center.y + center.height / 2);
    await page.locator('#actions button:enabled').first().waitFor();
    assert.equal(await page.locator('#hand button').count(), 10);
    const afterDeal = await panel.boundingBox();
    const afterHand = await handPanel.boundingBox();
    assert.ok(Math.abs(afterHand.height - beforeHand.height) <= 1, 'bidding controls use the reserved space above the hand');
    assert.ok(afterDeal.height <= beforeDeal.height + 1, 'the game panel does not grow after dealing');
    await checkTableClearance();
    const auctionFelt = await page.locator('.trick-felt').boundingBox();
    assert.ok(auctionFelt.height >= 110, 'the playing surface retains its height during bidding');
    assert.equal((await page.locator('.trick-felt').textContent()).trim(), '');
    const auctionSummary = await page.locator('.round-contract').evaluate((element, key) => {
      const { bid } = JSON.parse(localStorage.getItem(key));
      return { bid, displayed: Number(element.lastChild.textContent), alignment: getComputedStyle(element).textAlign };
    }, gameKey);
    assert.equal(auctionSummary.displayed, auctionSummary.bid);
    assert.equal(auctionSummary.alignment, 'end');
    const auctionCards = await page.locator('#hand').boundingBox();
    assert.ok(auctionCards.y + auctionCards.height <= (await scoreButton.boundingBox()).y + 1,
      'hand and bidding controls are above the history shelves');
    assert.equal((await viewport())[0], 0);
    const installButton = page.locator('.game-install > button');
    if (await installButton.isVisible()) {
      assert.ok((await installButton.boundingBox()).y > (await page.locator('main').boundingBox()).y + 100);
      await installButton.tap();
      assert.ok(await page.locator('#game-install-instructions').isVisible());
    }
    await toolbarAction(page, 'fullscreen');
    await page.setViewportSize({ width: 568, height: 310 });
    await page.waitForFunction(() => window.innerWidth === 568 && document.body.hasAttribute('data-gc-page-fullscreen'));
    await checkShortScreen();
    await checkTableClearance();
    assert.equal(await page.locator('#hand').getAttribute('data-layout'), 'fan');
    await toolbarAction(page, 'settings-button');
    await page.locator('#hand-layout input[value="rows"]').check();
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 568, height: 300 });
    await page.waitForFunction(() => window.innerHeight === 300);
    assert.equal(await page.locator('#hand .gc-hand-row').count(), 2);
    const railTop = (await scoreButton.boundingBox()).y;
    for (const card of await page.locator('#hand button').all()) {
      const area = await card.boundingBox();
      assert.ok(area.y + area.height <= railTop + 1, 'both rows clear the score rail');
    }
    await page.reload();
    await page.locator('#hand[data-layout=rows] button').first().waitFor();
    assert.deepEqual(errors, []);
    console.log(`Tysiąc · ${browserName} · ${language} · ${theme} · 320 × 640 / 568 × 310 · A+ · ruch, obrót, fokus i zapis OK`);
  } finally {
    await context.close();
  }
}

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const channel = browserName === 'chromium' ? process.env.GC_BROWSER_CHANNEL : undefined;
  const browser = await engines[browserName].launch({ channel });
  try {
    for (const [language, theme, palette] of [['pl', 'classic'], ['pl', 'tropics'], ['ar', 'porcelain'], ['ar', 'night-sky', 'navy'], ['pl', 'energy']]) {
      await check(browser, `http://127.0.0.1:${server.address().port}`, language, theme, palette);
    }
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
