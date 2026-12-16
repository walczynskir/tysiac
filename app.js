import { withPlayerTurnIndicator } from './vendor/games-chest-ui/player-avatar.js';
import { applyAction, computerAction, legalActions, marriages, startMatch, suitOf } from './engine.js?v=1.13.2';
import { avatarEditingText, createAvatarEditor } from './vendor/games-chest-ui/shared-player-editor.js';
import { mountScorecard } from './vendor/games-chest-ui/scorecard.js?v=0.79.1';
import { mountHistoryPanel } from './vendor/games-chest-ui/history-panel.js?v=0.78.2';
import { mountSettingsDialog } from './vendor/games-chest-ui/shared-settings.js?v=0.58.2';

import { languages, translate } from './locale.js?v=1.9.8';
import { applyTheme, rewards, themes } from './themes.js?v=1.4.5';
import { bindCollection } from './collection-ui.js?v=1.9.19';
import { backupSchema, matchResult, matchVariant, mergeProgress, profileKey } from './profile.js?v=1.7.0';

const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};
const gameKey = 'games-chest-tysiac.match.v1';
const legacyPrefs = load('games-chest-tysiac.prefs.v1', {});
const { prefs: storedPrefs = legacyPrefs, progress: storedProgress } = load(profileKey, {});
const { bombEnabled, ...settings } = storedPrefs;
const prefs = { language: 'pl', theme: 'classic', contrast: false, large: false, threshold: 900, undoRedo: false, mustTrump: true, mustOvertake: true, limitBidding: true, difficulty: 'medium',
  bombMode: bombEnabled === false ? 'off' : 'first-free', bombBidLimit: null, trickHistory: false, newestScores: true, avatarEditingLocked: false,
  names: ['', '', ''], ...settings };
if (!languages.includes(prefs.language)) prefs.language = 'pl';
if (!themes.includes(prefs.theme)) prefs.theme = 'classic';
if (!backupSchema.options.bombBidLimit(prefs.bombBidLimit)) prefs.bombBidLimit = null;
const inheritedThemes = !storedProgress && Object.hasOwn(rewards, prefs.theme) ? [prefs.theme] : [];
let progress = backupSchema.validProgress(storedProgress) ? storedProgress : { results: {}, unlocked: inheritedThemes };
const t = key => translate(key, prefs.language);
const $ = id => document.getElementById(id);
const scorecard = mountScorecard($('match-scores'));
const breakdownTable = $('score-breakdown');
const breakdownCard = mountScorecard(breakdownTable);
const historyPanel = mountHistoryPanel($('game-history'), { layout: document.documentElement });
const installControl = document.querySelector('.game-install');
if (installControl) document.querySelector('main').after(installControl);
const updateNewGame = GamesChestNewGame.mount($('new-game-controls'), {
  startId: 'new', dialog: $('new-dialog'), optionsId: 'new-options'
});
const refreshToolbar = GamesChestToolbar.mount(document.querySelector('.game-toolbar'));
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const button = (label, click, className) => {
  const node = make('button', label, className);
  node.type = 'button';
  node.onclick = click;
  return node;
};
const defaultName = player => t((game.players === 2 ? ['you', 'north'] : ['you', 'west', 'east'])[player]);
const name = player => prefs.names[player] || defaultName(player);
const newId = () => crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint32Array(4)), word => word.toString(16).padStart(8, '0')).join('-');
const { past: savedPast = [], future: savedFuture = [], matchId = newId(),
  started, matchBombMode, ...savedGame } = load(gameKey, null) ?? {};
let id = matchId;
let hasStarted = started ?? Boolean(savedGame.hands && (savedGame.phase !== 'bid' ||
  savedGame.round > 1 || savedGame.passed?.length || savedGame.bidLog?.length > 1 || savedPast.length || savedFuture.length));
let bombMode = matchBombMode ?? prefs.bombMode;
let game = savedGame.hands ? savedGame : startMatch(3, prefs.threshold, Math.random,
  prefs.mustTrump, prefs.mustOvertake, prefs.difficulty, undefined, false, prefs.limitBidding, prefs.bombBidLimit);
const past = savedPast;
const future = savedFuture;
const historyLimit = 40;
let matchSaveFailed = false;
let progressSaveFailed = false;
function saveMatch() {
  const match = { ...game, matchId: id, started: hasStarted, matchBombMode: bombMode };
  matchSaveFailed = !save(gameKey, { ...match, past, future }) && !save(gameKey, match);
  return !matchSaveFailed;
}

function saveProfile(settings = prefs, nextProgress = progress) {
  const saved = load(profileKey, {}).progress;
  const merged = mergeProgress(backupSchema.validProgress(saved) ? saved : progress, nextProgress);
  if (!save(profileKey, { prefs: settings, progress: merged })) return false;
  Object.assign(prefs, settings);
  progress = merged;
  return true;
}

function recordResult(outcome) {
  const previous = progress.results[id];
  if (!outcome || previous && (previous !== outcome || progress.variants?.[id])) return true;
  progressSaveFailed = !saveProfile(prefs, {
    results: { ...progress.results, [id]: outcome },
    variants: { ...progress.variants, [id]: matchVariant(game) },
    unlocked: progress.unlocked
  });
  return !progressSaveFailed;
}
let chosen = null;
const discardSelection = new Set();
let timer;
const cardFlightDuration = 290;
const tableAction = $('table-action');
let revealingTrick = null;
let tablePress = null;
const avatar = createAvatarEditor({
  storageKey: 'games-chest-tysiac.avatar.v1', playerName: name, defaultName,
  language: () => prefs.language, translate: t, getName: player => prefs.names[player] ?? '',
  editing: {
    isLocked: () => prefs.avatarEditingLocked,
    save(player, { name, locked }) {
      const names = prefs.names.slice();
      names[player] = Array.from(name.trim()).slice(0, 16).join('');
      return saveProfile({ ...prefs, names, avatarEditingLocked: locked });
    },
    focusWhenLocked: '#settings-button:not([data-gc-folded]), #gc-toolbar-more'
  },
  onOpen: () => clearTimeout(timer), onSave: render, onClose: schedule
});

document.addEventListener('gc-welcome-open', () => clearTimeout(timer));
document.addEventListener('gc-welcome-close', schedule);
function schedule() {
  clearTimeout(timer);
  if (game.turn !== 0 && ['bid', 'musik', 'exchange', 'contract', 'play'].includes(game.phase) && !document.querySelector('dialog[open]')) {
    const position = game;
    const delay = inAuction() ? 1250 : 550;
    timer = setTimeout(() => {
      if (game === position) act(computerAction(position, Math.random, bombMode, position.difficulty), false);
    }, delay);
  }
}

function act(action, human = true) {
  const player = game.turn;
  const previousCards = [...$('trick').querySelectorAll('.played')];
  const source = action.type === 'play' && (player === 0
    ? [...$('hand').children].find(node => node.dataset.card === action.card)
    : $('opponents').children[player - 1]?.querySelector('.hand-fan'));
  const origin = source && source.getBoundingClientRect();
  const next = applyAction(game, action, Math.random, bombMode);
  if (human) {
    past.push(game);
    if (past.length > historyLimit) past.shift();
    future.length = 0;
  }
  game = next;
  hasStarted = true;
  if (action.type === 'play' && game.phase === 'trick') {
    // Keep the table inert while the last card arrives, even if a tap lands
    // on the newly exposed table action as the layout changes.
    revealingTrick = next;
    setTimeout(() => {
      if (revealingTrick !== next) return;
      revealingTrick = null;
      if (game === next) tableAction.disabled = false;
    }, cardFlightDuration);
  }
  chosen = null;
  discardSelection.clear();
  if (saveMatch() && game.phase === 'finished') recordResult(matchResult(game, hasStarted));
  // Keep the old positions before render replaces the current trick.
  const collected = action.type === 'collect' ? previousCards.map(node =>
    ({ node, origin: node.getBoundingClientRect() })) : [];
  render();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) return;
  if (origin) {
    const card = $('trick').lastElementChild.querySelector('.card');
    flyCard(card, origin, card.getBoundingClientRect());
  }
  if (collected.length) {
    const target = (player === 0 ? $('human').firstElementChild : $('opponents').children[player - 1])
      .querySelector('.trick-stack').getBoundingClientRect();
    for (const { node, origin: start } of collected) {
      node.classList.add('flying-card');
      node.setAttribute('aria-hidden', 'true');
      Object.assign(node.style, { left: start.left + 'px', top: start.top + 'px', width: start.width + 'px', height: start.height + 'px' });
      document.body.append(node);
      flyCard(node, start, target, true);
    }
  }
}

function flyCard(node, start, end, collecting = false) {
  const x = end.left + end.width / 2 - start.left - start.width / 2;
  const y = end.top + end.height / 2 - start.top - start.height / 2;
  const frames = collecting
    ? [{ transform: 'none' }, { transform: `translate(${x}px,${y}px) scale(.38)`, opacity: .2 }]
    : [{ transform: `translate(${-x}px,${-y}px) scale(.55)` }, { transform: 'none' }];
  const animation = node.animate(frames, { duration: cardFlightDuration, easing: 'cubic-bezier(.2,.75,.3,1)' });
  if (collecting) animation.finished.then(() => node.remove(), () => node.remove());
}

function restore(from, to) {
  if (!prefs.undoRedo || !from.length || game.phase === 'finished') return;
  clearTimeout(timer);
  to.push(game);
  game = from.pop();
  chosen = null;
  discardSelection.clear();
  saveMatch();
  render();
}

function inAuction() {
  return ['bid', 'musik'].includes(game.phase);
}

function seat(player) {
  const node = make('div', null, 'seat');
  node.classList.toggle('winner', game.turn === player && game.phase === 'trick');
  const data = make('div', null, 'seat-data');
  const heading = make('strong', name(player), 'gc-player-name');
  heading.dir = 'auto';
  data.append(heading);
  if (inAuction()) {
    const last = game.bidLog?.findLast(entry => entry.player === player);
    const label = game.passed.includes(player) ? t('pass') : last?.amount ?? (player === game.bidder ? game.bid : '–');
    data.append(make('span', label, 'seat-bid gc-player-value'));
  }
  const avatarSlot = make('div', null, 'seat-avatar gc-theme-panel');
  if (game.turn === player && !['trick', 'round', 'finished'].includes(game.phase)) {
    avatarSlot.setAttribute('aria-current', 'true');
  }
  avatarSlot.append(withPlayerTurnIndicator(avatar.avatar(player), { minTouchTarget: true }));
  const bombs = game.bombs?.[player] ?? 0;
  if (bombs) {
    const bombBadge = make('span', '💣 ' + bombs, 'bomb-badge gc-player-value');
    bombBadge.title = `${t('bombsUsed')}: ${bombs}`;
    bombBadge.setAttribute('role', 'img');
    bombBadge.setAttribute('aria-label', bombBadge.title);
    avatarSlot.append(bombBadge);
  }
  const fan = make('div', null, 'hand-fan');
  fan.setAttribute('aria-hidden', 'true');
  const visible = Math.min(game.hands[player].length, 8);
  for (let i = 0; i < visible; i++) {
    const card = make('span', player === 0 ? cardLabel(game.hands[player][i]) : null, player === 0 ? 'mini-face' : 'mini-back');
    if (player === 0 && ['♥', '♦'].includes(suitOf(game.hands[player][i]))) card.classList.add('red');
    card.style.setProperty('--angle', `${(i - (visible - 1) / 2) * 5}deg`);
    fan.append(card);
  }
  const stack = make('div', null, 'trick-stack');
  const won = game.tricksWon[player];
  if (won) {
    stack.setAttribute('role', 'img');
    stack.setAttribute('aria-label', `${t('tricks')}: ${won}`);
    stack.title = `${t('tricks')}: ${won}`;
    for (let i = 0; i < Math.min(won, 5); i++) {
      const back = make('span', null, 'mini-back');
      back.style.setProperty('--stack-offset', i * 2 + 'px');
      stack.append(back);
    }
    stack.append(make('span', won, 'trick-count gc-player-value'));
  }
  const cards = make('div', null, 'seat-cards');
  cards.append(fan, stack);
  node.append(avatarSlot, data, cards);
  return node;
}

function cardLabel(card) {
  const ranks = { pl: ['W', 'D', 'K', 'A'], de: ['B', 'D', 'K', 'A'], fr: ['V', 'D', 'R', 'A'],
    uk: ['В', 'Д', 'К', 'Т'] };
  const rank = ranks[prefs.language]?.['JQKA'.indexOf(card[0])];
  return rank ? rank + card.slice(1) : card;
}
function cardNode(card, handler) {
  const node = handler ? button(cardLabel(card), handler, 'card') : make('span', cardLabel(card), 'card played');
  if (['♥', '♦'].includes(suitOf(card))) node.classList.add('red');
  return node;
}

function renderActions() {
  const area = $('actions');
  const hand = $('hand');
  const cards = game.hands[0];
  hand.style.setProperty('--gaps', Math.max(1, cards.length - 1));
  area.replaceChildren();
  if (game.phase === 'finished') {
    const newGame = button(t('new'), event => openNewGame(true, event.currentTarget), 'primary gc-theme-action');
    newGame.setAttribute('aria-haspopup', 'dialog');
    newGame.setAttribute('aria-controls', 'new-dialog');
    area.append(newGame);
  }
  const actions = game.turn === 0 || ['trick', 'round'].includes(game.phase) ? legalActions(game, bombMode) : [];
  const discardPairs = actions.filter(action => action.type === 'bury-pair');
  const choosingDiscards = discardPairs.length > 0;
  hand.replaceChildren(...cards.map((card, index) => {
    const options = choosingDiscards ? [] : actions.filter(action => action.card === card);
    const node = cardNode(card, () => {
      if (choosingDiscards) {
        if (!discardSelection.delete(card) && discardSelection.size < 2) discardSelection.add(card);
        renderActions();
        hand.children[index].focus({ preventScroll: true });
      } else if (options.length === 1) act(options[0]);
      else {
        chosen = chosen === card ? null : card;
        renderActions();
        if (chosen) area.firstElementChild?.focus();
      }
    });
    const label = cardLabel(card);
    node.setAttribute('aria-label', label);
    node.replaceChildren(make('span', label.slice(0, -1)), make('span', label.at(-1)));
    const offset = cards.length > 1 ? 2 * index / (cards.length - 1) - 1 : 0;
    node.style.setProperty('--angle', offset * 8 + 'deg');
    node.style.setProperty('--drop', Math.abs(offset) ** 2 * 6 + 'px');
    node.dataset.card = card;
    node.classList.toggle('received-card', game.phase === 'received-card' && game.receivedCard === card);
    node.disabled = choosingDiscards ? discardSelection.size === 2 && !discardSelection.has(card) : !options.length;
    if (choosingDiscards) node.setAttribute('aria-pressed', String(discardSelection.has(card)));
    if (options.length > 1) node.setAttribute('aria-expanded', String(chosen === card));
    return node;
  }));
  if (choosingDiscards) {
    const pair = discardPairs.find(action => discardSelection.has(action.first) && discardSelection.has(action.second));
    const discard = button(t('buryPair'), () => act(pair), 'primary gc-theme-action');
    discard.disabled = !pair;
    area.append(discard);
  } else if (chosen) {
    area.append(...actions.filter(action => action.card === chosen)
      .map(action => button(action.meld ? `${t('meld')} ${marriages[suitOf(chosen)]}` : t('plain'),
        () => act(action), action.meld ? 'primary gc-theme-action' : '')));
  } else if (actions.some(action => action.amount != null)) {
    const amounts = actions.flatMap(action => action.amount == null ? [] : [action.amount]);
    const input = make('input');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = amounts[0];
    input.max = amounts.at(-1);
    input.step = game.pagat ? 5 : 10;
    input.value = input.min;
    input.setAttribute('aria-label', t('amount'));
    const decrease = button('−', () => { input.stepDown(); sync(); });
    const increase = button('+', () => { input.stepUp(); sync(); });
    decrease.setAttribute('aria-label', t('decrease').replace('{step}', input.step));
    increase.setAttribute('aria-label', t('increase').replace('{step}', input.step));
    const actionType = game.phase;
    const accept = button(t(actionType === 'bid' ? 'bidAction' : 'confirm'),
      () => act({ type: actionType, amount: input.valueAsNumber }), 'primary gc-theme-action');
    function sync() {
      decrease.disabled = input.valueAsNumber <= Number(input.min);
      increase.disabled = input.valueAsNumber >= Number(input.max);
      accept.disabled = !amounts.includes(input.valueAsNumber);
    }
    input.addEventListener('input', sync);
    sync();
    const spin = make('div', null, 'bid-spin');
    spin.append(decrease, input, increase);
    if (actionType === 'bid') area.append(button(t('pass'), () => act({ type: 'pass' })));
    area.append(spin, accept);
  } else {
    if (actions.some(action => action.type === 'pass')) {
      area.append(button(t('pass'), () => act({ type: 'pass' }), 'primary gc-theme-action'));
    }
  }
  if (actions.some(action => action.type === 'bomb')) {
    area.append(button(t('bomb'), event => {
      $('bomb-warning').textContent = t(bombMode === 'single-paid' || game.bombs?.[0] ? 'repeatedBomb' : 'firstBomb');
      openBombConfirmation({ opener: event.currentTarget, heading: t('bomb'), closeLabel: t('close') });
    }));
  }
}

function status() {
  if (game.phase === 'finished') return game.winners.length === 1 ?
    game.winners[0] === 0 ? t('youWinMatch') : `${t('endMatch')} · ${name(game.winners[0])}` : t('draw');
  if (game.phase === 'round') return game.history.at(-1)?.bomb ? `${t('bombThrown')} · ${name(game.bidder)}` : t('endRound');
  if (game.phase === 'trick') return game.turn === 0 ? t('youWinTrick') : `${t('trickWinner')} · ${name(game.turn)}`;
  if (game.phase === 'musik' || game.phase === 'musik-revealed') {
    if (game.bidder !== 0) return game.phase === 'musik-revealed' ? t('shown') :
      t('opponentMusik').replace('{player}', () => name(game.bidder));
    return t('wonAuction');
  }
  if (game.phase === 'bid') return game.turn === 0 ? t('yourBid') :
    t('bidderTurn').replace('{player}', () => name(game.turn));
  if (game.turn !== 0) return `${t('thinking')} · ${name(game.turn)}`;
  return t('yourTurn');
}

function renderAuction() {
  const list = $('bid-log');
  list.hidden = game.phase !== 'bid';
  if (list.hidden) return;
  const entries = game.bidLog ?? [{ player: game.bidder, amount: game.bid }];
  list.replaceChildren(...entries.map(({ player, amount }) => {
    const row = make('li');
    row.append(make('bdi', name(player)), make('strong', amount ?? t('pass')));
    return row;
  }));
  list.scrollTop = list.scrollHeight;
}

function musikBacks(count) {
  return Array.from({ length: count }, () => make('span', null, 'mini-back'));
}

function musikStack(cards, index, revealed) {
  const label = game.musiks.length === 1 ? t('musik') : `${t('musik')} ${index + 1}`;
  if (revealed) {
    const stack = make('div', null, 'musik-stack');
    stack.setAttribute('role', 'group');
    stack.setAttribute('aria-label', t('shown'));
    stack.append(...cards.map(card => cardNode(card)));
    return stack;
  }
  const canChoose = game.phase === 'musik' && game.turn === 0;
  const stack = canChoose ? button(null, () => {
    act({ type: 'musik', index });
    tableAction.focus({ preventScroll: true });
  }, 'musik-stack') : make('div', null, 'musik-stack');
  if (canChoose) stack.setAttribute('aria-label', label);
  else stack.setAttribute('aria-hidden', 'true');
  stack.append(...musikBacks(cards.length));
  return stack;
}

function renderMusiks() {
  const { phase, players, musiks, shownMusik } = game;
  if (phase === 'musik' || phase === 'musik-revealed') {
    const revealedIndex = phase === 'musik-revealed' ? (game.shownMusikIndex ?? 0) : -1;
    const piles = musiks.slice();
    if (revealedIndex >= 0) piles.splice(revealedIndex, 0, shownMusik);
    $('trick').append(...piles.map((cards, index) => musikStack(cards, index, index === revealedIndex)));
  }
  const reserve = $('musik-reserve');
  const afterTaking = ['exchange', 'received-card', 'contract', 'contract-confirmed', 'play', 'trick'].includes(phase);
  const cards = players === 3 ? shownMusik : musiks[0];
  const count = afterTaking ? (cards?.length ?? 0) : 0;
  reserve.hidden = count === 0;
  reserve.dataset.side = players === 2 && game.shownMusikIndex === 1 ? 'start' : 'end';
  if (reserve.childElementCount !== count) reserve.replaceChildren(...musikBacks(count));
}

function tableHint() {
  if (game.phase === 'contract-confirmed') return t('startPlay');
  if (game.phase === 'received-card') return t('acknowledgeCard');
  if (game.phase === 'trick') return t(game.turn === 0 ? 'takeTrick' : 'giveTrick');
  if (game.phase === 'musik-revealed') return t(game.turn === 0 ? 'collectMusik' : 'continueAfterMusik');
  if (game.phase === 'round') return t('nextDealHint');
  if (game.turn !== 0) return '';
  if (game.phase === 'musik') return t(game.musiks.length === 1 ? 'takeMusik' : 'pickMusik');
  if (game.phase === 'bid') return t(legalActions(game).length > 1 ? 'bidOrPass' : 'mustPass');
  if (game.phase === 'exchange') {
    if (game.players === 2 && !game.pagat && game.exchanged === 0) return t('chooseDiscards');
    if (game.players === 2 && (!game.pagat || game.exchanged === 0)) return t('bury');
    return `${t('exchange')} · ${name(game.pagat ? 1 : (1 + game.exchanged) % game.players)}`;
  }
  return t({ contract: 'declare', play: 'yourPlay' }[game.phase]) ?? '';
}

function renderScores() {
  const columns = game.scores.map((_, player) => ({ label: name(player), truncateLabel: true }));
  const entries = [...game.history.entries()];
  if (prefs.newestScores) entries.reverse();
  scorecard.configure({
    categoryLabel: t('round'),
    columns,
    categories: entries.map(([id, record]) => ({
      id, label: `${id + 1} · ${name(record.bidder)} ${record.bomb ? t('bomb') : record.contract}`
    })),
    totalLabel: t('total'),
    totalPosition: prefs.newestScores ? 'top' : 'bottom'
  });
  scorecard.update({
    categories: entries.map(([id, record]) => ({
      id, cells: record.changes.map(change => ({ text: change > 0 ? '+' + change : String(change) }))
    })),
    totals: game.scores.map(String)
  });

  const last = game.history.at(-1);
  breakdownTable.hidden = !(last?.points && !last.bomb);
  if (breakdownTable.hidden) return;

  breakdownTable.caption.textContent = `${t('lastDeal')} · ${game.history.length}`;
  breakdownCard.configure({
    categoryLabel: t('roundPoints'),
    columns,
    categories: [
      { id: 'declared', label: t('declaredPoints') },
      { id: 'earned', label: t('earnedPoints') }
    ]
  });
  breakdownCard.update({ categories: [
    { id: 'declared', cells: columns.map((_, player) => ({ text: player === last.bidder ? String(last.contract) : '—' })) },
    { id: 'earned', cells: last.points.map(value => ({ text: String(value) })) }
  ] });
}

function renderHistoryTricks(number, tricks) {
  const list = make('ol', null, 'history-tricks');
  for (const [index, trick] of [...tricks.entries()].reverse()) {
    const row = make('li');
    row.dataset.gcHistoryAnchor = `trick-${number}-${index + 1}`;
    const heading = make('p', `${t('trick')} ${index + 1} · ${t('trickWinner')} ${name(trick.winner)}`);
    const cards = make('ul', null, 'history-trick-cards');
    cards.style.setProperty('--players', game.players);
    for (const { player, card, meld } of trick.cards.slice().sort((a, b) => a.player - b.player)) {
      const item = make('li', null, player === trick.winner ? 'took-trick' : '');
      const face = cardNode(card);
      if (player === trick.winner) {
        const mark = make('span', '✓', 'trick-mark');
        mark.setAttribute('aria-hidden', 'true');
        face.append(mark);
      }
      item.append(make('bdi', name(player)), face);
      if (meld) item.append(make('span', '+' + marriages[suitOf(card)]));
      cards.append(item);
    }
    row.append(heading, cards);
    list.append(row);
  }
  return list;
}

const historyDeals = new WeakMap();
function fillHistoryDeal(section) {
  if (!section.open) return;
  const { number, tricks, labels } = historyDeals.get(section);
  const signature = JSON.stringify([tricks, labels]);
  const current = section.querySelector('ol');
  if (current?.dataset.signature === signature) return;
  const list = renderHistoryTricks(number, tricks);
  list.dataset.signature = signature;
  if (current) current.replaceWith(list);
  else section.append(list);
}

function renderTrickHistory() {
  historyPanel.setAvailable('trick-history', prefs.trickHistory);
  if (!prefs.trickHistory) return;
  const container = $('trick-history-list');
  const sections = new Map([...container.children].map(section => [Number(section.dataset.deal), section]));
  const keepOpen = [...sections.values()].some(section => section.open);
  const labels = [prefs.language, ...prefs.names];
  const deals = new Map(game.history.map((entry, index) => [index + 1, entry.tricks]));
  deals.set(game.round, game.tricks);
  const recorded = [...deals].filter(([, tricks]) => tricks?.length).reverse();
  historyPanel.update('trick-history', () => {
    for (const [index, [number, tricks]] of recorded.entries()) {
      let section = sections.get(number);
      if (section) sections.delete(number);
      else {
        section = make('details');
        section.dataset.deal = number;
        section.open = index === 0 && !keepOpen;
        const summary = make('summary');
        summary.dataset.gcHistoryAnchor = `deal-${number}`;
        section.append(summary);
        section.addEventListener('toggle', () => fillHistoryDeal(section));
      }
      const title = `${t('round')} ${number}`;
      if (section.firstElementChild.textContent !== title) section.firstElementChild.textContent = title;
      historyDeals.set(section, { number, tricks, labels });
      fillHistoryDeal(section);
      const current = container.children[index];
      if (current !== section) container.insertBefore(section, current ?? null);
    }
    for (const section of sections.values()) section.remove();
    $('trick-history-empty').hidden = recorded.length > 0;
  });
}

function render() {
  const focusedAvatar = document.activeElement?.closest('.table .player-avatar-button');
  gameSettings.render(prefs.language);
  const root = document.documentElement;
  root.lang = prefs.language;
  root.dir = prefs.language === 'ar' ? 'rtl' : 'ltr';
  applyTheme(root, prefs.theme, prefs.contrast);
  document.title = t('title');
  document.body.classList.toggle('large', prefs.large);
  for (const node of document.querySelectorAll('[data-copy]')) node.textContent = t(node.dataset.copy);
  for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', t(node.dataset.label));
  $('contrast').setAttribute('aria-pressed', prefs.contrast);
  $('large').checked = prefs.large;
  $('language').value = prefs.language;
  renderThemeControl();
  renderProgress();
  renderBackup();
  $('credits-link').href = './credits.html?lang=' + prefs.language;
  $('save-note').textContent = matchSaveFailed || progressSaveFailed ? t('saveMatchError') : '';
  $('threshold').value = prefs.threshold;
  $('difficulty').value = prefs.difficulty;
  $('must-trump').checked = prefs.mustTrump;
  $('must-overtake').checked = prefs.mustOvertake;
  $('limit-bidding').checked = prefs.limitBidding;
  $('history-enabled').checked = prefs.undoRedo;
  $('bomb-mode').value = prefs.bombMode;
  $('bomb-bid-limit').value = prefs.bombBidLimit ?? '';
  $('trick-history-enabled').checked = prefs.trickHistory;
  $('newest-scores').checked = prefs.newestScores;
  $('lock-avatar-editing').checked = prefs.avatarEditingLocked === true;
  $('lock-avatar-editing-label').textContent = avatarEditingText('label', prefs.language);
  $('lock-avatar-editing-note').textContent = avatarEditingText('detail', prefs.language);
  $('undo').hidden = $('redo').hidden = !prefs.undoRedo;
  $('undo').disabled = !past.length || game.phase === 'finished';
  $('redo').disabled = !future.length || game.phase === 'finished';
  updateNewGame({
    label: t('new'), optionsLabel: t('newOptions'),
    confirmStart: matchResult(game, hasStarted) === 'abandoned'
  });
  $('opponents').replaceChildren(...game.hands.slice(1).map((_, i) => seat(i + 1)));
  $('human').replaceChildren(seat(0));
  if (focusedAvatar) $(focusedAvatar.id)?.focus({ preventScroll: true });
  renderAuction();
  const trump = make('span', game.trump ? null : t('noTrump'), 'round-trump');
  if (game.trump) {
    const symbol = make('span', game.trump, 'trump-symbol');
    symbol.classList.toggle('red', ['♥', '♦'].includes(game.trump));
    trump.append(t('trump') + ' · ', symbol, ' ' + t(game.trump));
  }
  const dealer = make('span', null, 'round-dealer');
  dealer.append(t('dealer') + ' · ', make('bdi', name(game.dealer)));
  const contract = make('span', null, 'round-contract');
  const bidder = make('bdi', name(game.bidder));
  if (game.contract == null) {
    contract.append(t(game.phase === 'bid' ? 'bid' : 'winningBid') + ' · ', bidder, ' ' + game.bid);
  } else {
    contract.append(t('contract') + ' ' + game.contract + ' · ', bidder);
  }
  $('round-info').replaceChildren(
    make('strong', `${t('round')} ${game.round}${game.pagat ? ' · Pagat' : ''}`), trump,
    dealer, contract
  );
  $('trick').classList.toggle('trick-wheel', game.trick.length > 0);
  $('trick').replaceChildren(...game.trick.map(play => {
    const figure = make('figure');
    figure.dataset.position = play.player === 0 ? 'south' : game.players === 2 ? 'north' : play.player === 1 ? 'west' : 'east';
    const card = cardNode(play.card);
    if (game.phase === 'trick' && play.player === game.turn) {
      figure.classList.add('winning-card');
      const mark = make('span', '✓', 'trick-mark');
      mark.setAttribute('aria-hidden', 'true');
      card.append(mark);
    }
    card.setAttribute('role', 'img');
    card.setAttribute('aria-label', `${name(play.player)} · ${cardLabel(play.card)}`);
    figure.append(card);
    if (play.meld) figure.append(make('figcaption', `+${marriages[suitOf(play.card)]}`));
    return figure;
  }));
  if (game.phase === 'contract-confirmed') {
    const label = t('confirmedContract')
      .replace(/\{(player|amount)\}/g, (_, field) => field === 'player' ? name(game.bidder) : game.contract);
    $('trick').append(make('strong', label, 'contract-announcement'));
  }
  renderMusiks();
  const message = ['play', 'trick'].includes(game.phase)
    ? `${t('trick')} ${game.tricks.length + 1}/${game.players === 2 ? 10 : 8} · ${status()}`
    : status();
  if ($('status').textContent !== message) $('status').textContent = message;
  const received = $('received-card');
  received.hidden = !game.receivedCard;
  if (game.receivedCard) {
    const label = t('receivedCard').replace('{player}', () => name(game.bidder));
    const card = cardLabel(game.receivedCard);
    if (received.textContent !== label + ' · ' + card) {
      const value = make('strong', card);
      if (['♥', '♦'].includes(suitOf(game.receivedCard))) value.classList.add('red');
      received.replaceChildren(label + ' · ', value);
    }
  } else received.textContent = '';
  const hint = tableHint();
  tableAction.hidden = !['musik-revealed', 'received-card', 'contract-confirmed', 'trick', 'round'].includes(game.phase);
  tableAction.disabled = game === revealingTrick;
  tableAction.setAttribute('aria-label', hint);
  if ($('table-hint').textContent !== hint) $('table-hint').textContent = hint;
  renderActions();
  renderScores();
  renderTrickHistory();
  renderFullscreen();
  const won = game.phase === 'finished' && game.winners.length === 1 && game.winners[0] === 0;
  if (!won) window.GameVictory?.(false);
  else if (!game.celebrated && window.GameVictory) {
    window.GameVictory(true, t('youWinMatch'), document.querySelector('.trick-felt'));
    game.celebrated = true;
    saveMatch();
  }
  schedule();
}

function updatePref(key, value) {
  const saved = saveProfile({ ...prefs, [key]: value });
  if (saved && key === 'bombMode') {
    bombMode = value;
    saveMatch();
  }
  gameSettings.showSaveResult(saved, { scroll: false });
  render();
}
$('contrast').onclick = () => updatePref('contrast', !prefs.contrast);
$('large').onchange = event => updatePref('large', event.target.checked);
$('language').onchange = event => updatePref('language', event.target.value);
$('threshold').onchange = event => updatePref('threshold', Number(event.target.value));
$('difficulty').onchange = event => updatePref('difficulty', event.target.value);
$('must-trump').onchange = event => updatePref('mustTrump', event.target.checked);
$('must-overtake').onchange = event => updatePref('mustOvertake', event.target.checked);
$('limit-bidding').onchange = event => updatePref('limitBidding', event.target.checked);
$('history-enabled').onchange = event => updatePref('undoRedo', event.target.checked);
$('lock-avatar-editing').onchange = event => updatePref('avatarEditingLocked', event.target.checked);
$('bomb-mode').onchange = event => updatePref('bombMode', event.target.value);
$('bomb-bid-limit').onchange = event => updatePref('bombBidLimit', event.target.value === '' ? null : Number(event.target.value));
$('trick-history-enabled').onchange = event => updatePref('trickHistory', event.target.checked);
$('newest-scores').onchange = event => updatePref('newestScores', event.target.checked);
const openBombConfirmation = GamesChestDialogWindow.mountConfirmation($('bomb-dialog'), {
  restoreFocus(opener) {
    const target = opener?.isConnected ? opener :
      document.querySelector('#table-action:not([hidden]):enabled, #actions button:enabled');
    target?.focus({ preventScroll: true });
  },
});
$('bomb-dialog').addEventListener('close', () => {
  if ($('bomb-dialog').returnValue === 'confirm') act({ type: 'bomb' });
});
$('undo').onclick = () => restore(past, future);
$('redo').onclick = () => restore(future, past);
tableAction.onpointerdown = () => {
  tablePress = tableAction.disabled ? null : game;
};
tableAction.onpointercancel = () => { tablePress = null; };
tableAction.onclick = event => {
  const freshPress = tablePress === game;
  tablePress = null;
  if (game.phase === 'musik-revealed') act({ type: 'take-musik' });
  else if (game.phase === 'received-card') act({ type: 'acknowledge-card' });
  else if (game.phase === 'contract-confirmed') act({ type: 'start-play' });
  else if (game.phase === 'trick' && !tableAction.disabled && (event.detail === 0 || freshPress)) act({ type: 'collect' });
  else if (game.phase === 'round') act({ type: 'next' });
};

function renderFullscreen() {
  const active = document.body.classList.contains('focus-game');
  $('fullscreen').setAttribute('aria-pressed', active);
  const label = t(active ? 'exitFullscreen' : 'fullscreen');
  $('fullscreen').setAttribute('aria-label', label);
  $('fullscreen-label').textContent = label;
  refreshToolbar();
}
$('fullscreen').onclick = () => {
  const fullscreen = document.body.classList.toggle('focus-game');
  document.body.toggleAttribute('data-gc-page-fullscreen', fullscreen);
  if (document.body.classList.contains('focus-game')) window.scrollTo(0, 0);
  renderFullscreen();
};
const renderHelp = GamesChestHelpDialog.mount($('help'), {
  opener: $('help-button'),
  beforeOpen: () => {
    clearTimeout(timer);
    renderHelp({ heading: t('help'), closeLabel: t('close') });
  },
  restoreFocus: () => GamesChestToolbar.focus($('help-button')),
});
$('help').addEventListener('close', schedule);
const gameSettings = mountSettingsDialog($('settings'), {
  sharedWindow: true,
  opener: $('settings-button'),
  restoreFocus: () => GamesChestToolbar.focus($('settings-button')),
  onOpen: () => clearTimeout(timer),
});
$('settings').addEventListener('close', schedule);

const showNewGameDialog = GamesChestNewGameDialog.mount($('new-dialog'), { sharedWindow: true });
function openNewGame(choosePlayers, opener) {
  clearTimeout(timer);
  $('new-form').elements.players.value = game.pagat ? 'pagat' : String(game.players);
  $('new-form').querySelector('.player-options').hidden = !choosePlayers;
  $('restart-note').hidden = matchResult(game, hasStarted) !== 'abandoned';
  showNewGameDialog({
    opener,
    initialFocus: choosePlayers ? $('new-form').querySelector('input[name=players]:checked') : undefined
  });
}

function beginMatch(variant) {
  clearTimeout(timer);
  if (!recordResult(matchResult(game, hasStarted))) {
    render();
    return;
  }
  const pagat = variant === 'pagat';
  id = newId();
  hasStarted = false;
  bombMode = prefs.bombMode;
  game = startMatch(pagat ? 2 : Number(variant), prefs.threshold, Math.random,
    prefs.mustTrump, prefs.mustOvertake, prefs.difficulty, game.dealer, pagat, prefs.limitBidding, prefs.bombBidLimit);
  chosen = null;
  discardSelection.clear();
  past.length = future.length = 0;
  historyPanel.reset();
  $('trick-history-list').replaceChildren();
  saveMatch();
  render();
}
$('new').onclick = () => matchResult(game, hasStarted) === 'abandoned' ? openNewGame(false, $('new'))
  : beginMatch(game.pagat ? 'pagat' : game.players);
$('new-options').onclick = () => openNewGame(true, $('new-options'));
$('new-dialog').addEventListener('close', schedule);
$('new-form').addEventListener('submit', event => {
  if (event.submitter?.value !== 'start') return;
  const variant = event.currentTarget.elements.players.value;
  $('new-dialog').addEventListener('close', () => beginMatch(variant), { once: true });
});
const { renderThemeControl, renderProgress, renderBackup } = bindCollection({
  prefs, t, getProgress: () => progress, saveProfile, updateTheme: value => updatePref('theme', value),
  pause: () => clearTimeout(timer), resume: schedule, render
});
$('game-picker').addEventListener('close', schedule);
$('game-picker-button').addEventListener('click', () => clearTimeout(timer));
if (saveMatch() && game.phase === 'finished') recordResult(matchResult(game, hasStarted));
render();
