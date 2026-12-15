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
      match.tricks.length >= 2 && match.tricks.length < 9 && match.trick.length === 1) {
    const played = applyAction(match, legalActions(match, 'off')[0], random, 'off');
    if (played.turn === 1) break;
  }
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
  await page.evaluate(() => Promise.all(
    [...document.querySelectorAll('.gc-history-panel__section')]
      .flatMap(panel => panel.getAnimations({ subtree: true })).map(animation => animation.finished)
  ));
}

async function check(browser, origin, language, theme, palette = theme) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, serviceWorkers: 'block'
  });
  const errors = [];
  try {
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
    const checkTableClearance = async () => {
      const felt = await page.locator('.trick-felt').boundingBox();
      const player = await page.locator('#human .seat-avatar').boundingBox();
      const opponentsBottom = await page.locator('#opponents').evaluate(opponents => {
        const parts = opponents.querySelectorAll('.seat-avatar, .seat-data, .mini-back, .trick-count, .bomb-badge');
        return Math.max(...Array.from(parts, part => part.getBoundingClientRect().bottom));
      });
      assert.ok(felt.y > opponentsBottom, 'opponent portraits and cards clear the playing surface');
      assert.ok(player.y >= felt.y + felt.height + 4, 'the player portrait clears the playing surface');
    };
    await checkTableClearance();

    const handleStyle = target => target.evaluate(element => {
      const handle = getComputedStyle(element, '::after');
      return {
        visible: handle.content === '""',
        height: element.getBoundingClientRect().height,
        width: handle.inlineSize,
        lines: [handle.borderBlockStartWidth, handle.borderBlockEndWidth],
        gripHeight: handle.blockSize,
        inset: handle.insetBlockStart
      };
    });
    const checkHandle = async (target, visible) => {
      const handle = await handleStyle(target);
      assert.equal(handle.visible, visible);
      if (visible) {
        assert.equal(handle.width, '18px');
        assert.deepEqual(handle.lines, ['2px', '2px']);
        assert.equal(handle.gripHeight, '6px');
        assert.equal(handle.inset, '7px');
        assert.ok(handle.height >= 44);
      }
    };
    const shelfStyle = button => button.evaluate(element => {
      const rail = getComputedStyle(element);
      const bridge = getComputedStyle(element, '::before');
      const grip = getComputedStyle(element, '::after');
      const startInset = parseFloat(bridge.insetInlineStart);
      const endInset = parseFloat(bridge.insetInlineEnd);
      const label = element.ownerDocument.createRange();
      label.selectNodeContents(element);
      const bounds = element.getBoundingClientRect();
      const text = label.getBoundingClientRect();
      const direction = rail.direction === 'rtl' ? -1 : 1;
      const center = bounds.left + (bounds.width + direction * (startInset - endInset)) / 2;
      return {
        connection: parseFloat(bridge.insetBlockStart) < 0,
        apparentHeight: bounds.height - parseFloat(bridge.insetBlockStart) - parseFloat(bridge.insetBlockEnd),
        centerOffset: text.left + text.width / 2 - center,
        apparentWidth: bounds.width - startInset - endInset,
        gripInsets: [parseFloat(grip.insetInlineStart), parseFloat(grip.insetInlineEnd)],
        surface: bridge.backgroundColor,
        startInset,
        endInset,
        topBorder: bridge.borderBlockStartWidth,
        topRadius: rail.borderStartStartRadius,
        bottomRadius: rail.borderEndEndRadius,
        themeRadius: rail.getPropertyValue('--palette-control-radius').trim(),
        inlineBorder: rail.borderInlineStartWidth
      };
    });
    const checkConnection = async (button, section) => {
      const shelf = await shelfStyle(button);
      assert.ok(Math.abs(shelf.centerOffset) <= 1);
      await checkHandle(button, false);
      await checkHandle(section === score ? scoreHandle : historyHandle, true);
      assert.equal(shelf.connection, true);
      assert.equal(shelf.topRadius, '0px');
      assert.equal(shelf.topBorder, '0px');
      const panel = await section.evaluate(element => {
        const style = getComputedStyle(element);
        return {
          surface: getComputedStyle(element.querySelector('.gc-history-panel__surface')).backgroundColor,
          bottomStart: style.borderEndStartRadius,
          bottomEnd: style.borderEndEndRadius,
          top: style.borderStartStartRadius
        };
      });
      const bothVisible = await historyButton.isVisible();
      const bounds = await section.boundingBox();
      const rails = await page.locator('.gc-history-panel__triggers').boundingBox();
      const left = bounds.x - rails.x;
      const right = rails.x + rails.width - bounds.x - bounds.width;
      const start = language === 'ar' ? right : left;
      const end = language === 'ar' ? left : right;
      assert.ok(left >= 8 && right >= 8 && Math.abs(left - right) <= 1);
      assert.ok(Math.abs(shelf.startInset - (section === score || !bothVisible ? start : 0)) <= 1);
      assert.ok(Math.abs(shelf.endInset - (section === history || !bothVisible ? end : 0)) <= 1);
      assert.equal(shelf.surface, panel.surface);
      assert.equal(shelf.bottomRadius, shelf.themeRadius);
      assert.equal(panel.bottomStart, section === score || !bothVisible ? '0px' : panel.top);
      assert.equal(panel.bottomEnd, section === history || !bothVisible ? '0px' : panel.top);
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
    assert.ok(gap >= 4 && gap <= 10);
    const boardWidth = async () => (await page.locator('.game-panel').boundingBox()).width;
    const board = await page.locator('.game-panel').boundingBox();
    const boardToShelf = first.y - (board.y + board.height);
    assert.ok(boardToShelf >= 0 && boardToShelf <= 16);
    assert.ok(Math.abs(first.width + second.width + gap - board.width) <= 1);
    assert.ok(Math.abs(Math.min(first.x, second.x) - board.x) <= 1);
    assert.equal(await page.locator('html').getAttribute('data-gc-palette'), palette);
    const shelfColors = await scoreButton.evaluate(button => {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      return [getComputedStyle(button.parentElement), getComputedStyle(button, '::before')].map(style => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = style.backgroundColor;
        context.fillRect(0, 0, 1, 1);
        return Array.from(context.getImageData(0, 0, 1, 1).data);
      });
    });
    const [shelfColor, drawerColor] = shelfColors;
    assert.equal(shelfColor[3], 255, 'the surrounding shelf is opaque');
    assert.notDeepEqual(shelfColor, drawerColor, 'the shelf and drawer use distinct theme colors');
    const closedScore = await shelfStyle(scoreButton);
    const closedHistory = await shelfStyle(historyButton);
    assert.ok(closedScore.startInset >= 8 && closedHistory.endInset >= 8);
    assert.equal(closedScore.endInset, 0);
    assert.equal(closedHistory.startInset, 0);
    assert.ok(Math.abs(closedScore.apparentWidth - closedHistory.apparentWidth) <= 1);
    for (const button of [scoreButton, historyButton]) {
      const shelf = await shelfStyle(button);
      await checkHandle(button, true);
      assert.ok(Math.abs(shelf.centerOffset) <= 1);
      assert.deepEqual(shelf.gripInsets, [shelf.startInset, shelf.endInset]);
      assert.equal(shelf.inlineBorder, '0px');
      assert.equal(shelf.apparentHeight, 36);
      assert.equal(shelf.connection, false);
      assert.equal(shelf.topRadius, shelf.themeRadius);
      assert.equal(shelf.bottomRadius, shelf.themeRadius);
      assert.equal(parseFloat(shelf.themeRadius) > 0, theme !== 'classic');
    }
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
    assert.equal((await shelfStyle(scoreButton)).apparentWidth, closedScore.apparentWidth);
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
    assert.deepEqual(await outlines(scoreButton), ['none', 'solid']);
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
    await checkHandle(scoreButton, true);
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
    await oldDeal.locator('summary').tap();
    await anchor.waitFor();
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
    assert.ok(Math.abs(fullFelt.height - normalFelt.height) <= 1,
      'table felt has the same height in both portrait views');
    await checkTableClearance();
    assert.equal(await normalPosition(), 'fixed');
    const fullPortraitShelf = await historyButton.boundingBox();
    assert.ok(Math.abs(fullPortraitShelf.y + fullPortraitShelf.height - 640) <= 1);
    await historyButton.tap();
    await waitForAnchorOffset(previousOffset);
    await checkConnection(historyButton, history);
    await page.setViewportSize({ width: 568, height: 310 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#trick-history .gc-history-panel__header > span')).display === 'block');
    await checkTableClearance();
    await waitForAnchorOffset(previousOffset);
    assert.ok(await oldDeal.evaluate(deal => deal.open));
    const box = await history.boundingBox();
    const landscapeBoard = await page.locator('.game-panel').boundingBox();
    const sideOffset = language === 'ar' ? landscapeBoard.x + landscapeBoard.width - box.x - box.width : box.x - landscapeBoard.x;
    assert.ok(Math.abs(sideOffset) <= 1);
    assert.equal(await pageWidth(), 568);
    const fullLandscapeShelf = await historyButton.boundingBox();
    assert.ok(Math.abs(fullLandscapeShelf.y + fullLandscapeShelf.height - 310) <= 1);
    const landscapeShelf = await shelfStyle(historyButton);
    assert.equal(landscapeShelf.connection, false);
    assert.ok(landscapeShelf.endInset >= 8 && Math.abs(landscapeShelf.centerOffset) <= 1);
    await checkHandle(historyButton, false);
    await checkHandle(historyHandle, false);
    const table = await tableGeometry();
    await historyHandle.tap();
    assert.ok(await history.isHidden());
    await checkHandle(historyButton, true);
    assert.deepEqual(await tableGeometry(), table);
    assert.ok(await historyButton.evaluate(button => button === document.activeElement));
    await historyButton.tap();
    await waitForAnchorOffset(previousOffset);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#trick-history .gc-history-panel__header > span')).display === 'none');
    await waitForAnchorOffset(previousOffset);
    assert.ok(await oldDeal.evaluate(deal => deal.open));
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
    await page.locator('#table-action').tap();
    await historyButton.tap();
    await page.waitForFunction(({ key, count }) => {
      const current = JSON.parse(localStorage.getItem(key));
      return current.tricks.length === count && current.phase === 'play' && current.trick.length === 1 && current.turn === 0;
    },
      { key: gameKey, count: match.tricks.length + 1 });
    assert.ok(await history.isVisible());
    assert.ok(await oldDeal.evaluate(deal => deal.open));
    assert.ok(Math.abs(await anchorOffset() - previousOffset) <= 2);

    await toolbarAction(page, 'settings-button');
    await page.locator('#trick-history-enabled').uncheck();
    await page.keyboard.press('Escape');
    assert.ok(await historyButton.isHidden());
    const single = await scoreButton.boundingBox();
    const row = await page.locator('.gc-history-panel__triggers').boundingBox();
    assert.ok(Math.abs(single.width - row.width) <= 1);
    assert.ok(Math.abs(single.width - await boardWidth()) <= 1);
    const singleDrawer = await shelfStyle(scoreButton);
    assert.ok(singleDrawer.startInset >= 8 && singleDrawer.endInset >= 8);
    assert.ok(Math.abs(singleDrawer.startInset - singleDrawer.endInset) <= 1);
    assert.ok(Math.abs(singleDrawer.centerOffset) <= 1);
    assert.deepEqual(singleDrawer.gripInsets, [singleDrawer.startInset, singleDrawer.endInset]);
    await checkHandle(scoreButton, true);
    await scoreButton.tap();
    await checkConnection(scoreButton, score);
    const scoreHeight = (await score.boundingBox()).height;
    await drag(page, scoreHandle, 0, scoreHeight + 3, async () => {
      await page.waitForFunction(() => {
        const section = document.querySelector('#score');
        const offset = parseFloat(section.style.getPropertyValue('--gc-history-drag-offset'));
        return offset === section.offsetHeight;
      });
      const preview = await shelfStyle(scoreButton);
      assert.equal(preview.connection, false, 'a fully lowered panel shows the closed drawer before release');
      assert.equal(preview.topRadius, singleDrawer.topRadius);
      assert.equal(preview.bottomRadius, singleDrawer.bottomRadius);
      assert.equal(await score.locator('.gc-history-panel__surface').evaluate(surface => getComputedStyle(surface).opacity), '0');
      await checkHandle(scoreButton, true);
    });
    assert.ok(await score.isHidden());
    assert.equal((await shelfStyle(scoreButton)).connection, false);
    await checkHandle(scoreButton, true);
    assert.deepEqual(await outlines(scoreButton), ['none', 'none']);
    await toolbarAction(page, 'fullscreen');
    await page.waitForFunction(() => !document.body.hasAttribute('data-gc-page-fullscreen'));
    assert.equal(await normalPosition(), 'relative');
    const exitedBoard = await page.locator('.game-panel').boundingBox();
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
    const revealed = applyAction(wonBid, { type: 'musik', index: 0 }, random);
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
    assert.equal(await page.locator('#actions button').count(), 0);
    const beforeDeal = await panel.boundingBox();
    const beforeHand = await handPanel.boundingBox();
    await nextDeal.tap();
    await page.locator('#actions button:enabled').first().waitFor();
    assert.equal(await page.locator('#hand button').count(), 10);
    const afterDeal = await panel.boundingBox();
    const afterHand = await handPanel.boundingBox();
    assert.ok(Math.abs(afterHand.height - beforeHand.height) <= 1, 'bidding controls use the reserved space above the hand');
    assert.ok(afterDeal.height <= beforeDeal.height + 1, 'the game panel does not grow after dealing');
    await checkTableClearance();
    const auctionFelt = await page.locator('.trick-felt').boundingBox();
    assert.ok(auctionFelt.height >= 110, 'the playing surface retains its height during bidding');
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
