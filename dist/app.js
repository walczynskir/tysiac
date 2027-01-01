import { bindGamePageFullscreen, bindGamePageOrientation } from './vendor/games-chest-ui/game-page.js?v=1.51.1-7352a0d09184';
import { createCardTableSeat } from './vendor/games-chest-ui/card-table.js?v=1.51.1-7352a0d09184';
import { applyAction, computerAction, legalActions, marriages, startMatch, suitOf } from './engine.js?v=1.16.0';
import { avatarEditingText, createAvatarEditor } from './vendor/games-chest-ui/shared-player-editor.js?v=1.51.1-7352a0d09184';
import { mountScorecard } from './vendor/games-chest-ui/scorecard.js?v=1.51.1-7352a0d09184';
import { createTrickHistoryCards, mountHistoryPanel } from './vendor/games-chest-ui/history-panel.js?v=1.51.1-7352a0d09184';
import { bindSettingsInfo, mountCardSettings, mountSeatSettings, mountSettingsDialog } from './vendor/games-chest-ui/shared-settings.js?v=1.51.1-7352a0d09184';

import { languages, translate } from './locale.js?v=1.30.0';
import { applyTheme, rewards, themes } from './themes.js?v=1.4.5';
import { bindCollection } from './collection-ui.js?v=1.33.0';
import { backupSchema, matchResult, matchVariant, mergeProgress, profileKey } from './profile.js?v=1.21.0';

const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};
const gameKey = 'games-chest-tysiac.match.v1';
const legacyPrefs = load('games-chest-tysiac.prefs.v1', {});
const { prefs: storedPrefs = legacyPrefs, progress: storedProgress } = load(profileKey, {});
const { bombEnabled, avatarEditingLocked, ...settings } = storedPrefs;
const prefs = { language: 'pl', theme: 'classic', contrast: false, large: false, threshold: 900, undoRedo: false, mustTrump: true, mustOvertake: true, limitBidding: true, difficulty: 'medium',
  bombMode: bombEnabled === false ? 'off' : 'first-free', bombBidLimit: null, trickHistory: false, newestScores: true, handLayout: 'fan', pace: 'normal', showAvatars: true, avatarEditingLocked: false,
  names: ['', '', ''], ...settings };
if (!backupSchema.options.difficulty(prefs.difficulty)) prefs.difficulty = 'medium';
if (!backupSchema.options.pace(prefs.pace)) prefs.pace = 'normal';
if (!backupSchema.options.handLayout(prefs.handLayout)) prefs.handLayout = 'fan';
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
// The engine used medium for old matches without a recorded level.
if (!backupSchema.options.difficulty(game.difficulty)) game.difficulty = 'medium';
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

function recordResult(outcome, nextSettings) {
  const previous = progress.results[id];
  if (!outcome || previous && (previous !== outcome || progress.variants?.[id])) {
    return nextSettings ? saveProfile(nextSettings) : true;
  }
  progressSaveFailed = !saveProfile(nextSettings ?? prefs, {
    results: { ...progress.results, [id]: outcome },
    variants: { ...progress.variants, [id]: matchVariant(game) },
    unlocked: progress.unlocked
  });
  return !progressSaveFailed;
}
let chosen = null;
const discardSelection = new Set();
let timer;
let computerWorker;
const tableAction = $('table-action');
let revealingTrick = null;
let tablePress = null;
const avatar = createAvatarEditor({
  defaultPortraits: true,
  storageKey: 'games-chest-tysiac.avatar.v1', playerName: name, defaultName,
  language: () => prefs.language, translate: t, getName: player => prefs.names[player] ?? '',
  saveName(player, name) {
    const names = prefs.names.slice();
    names[player] = Array.from(name.trim()).slice(0, 16).join('');
    return saveProfile({ ...prefs, names });
  },
  onOpen: stopComputer, onSave: render, onClose: schedule
});

document.addEventListener('gc-welcome-open', stopComputer);
document.addEventListener('gc-welcome-close', schedule);
window.addEventListener('pagehide', stopComputer);
window.addEventListener('pageshow', event => { if (event.persisted) schedule(); });

function stopComputer() {
  clearTimeout(timer);
  computerWorker?.terminate();
  computerWorker = null;
}

function schedule() {
  stopComputer();
  if (game.turn === 0 || !['bid', 'musik', 'exchange', 'contract', 'play'].includes(game.phase) ||
      document.querySelector('dialog[open]')) return;
  const position = game;
  const factor = { slow: 1.6, normal: 1, fast: 0.5 }[prefs.pace];
  const delay = Math.round((inAuction() ? 1250 : 550) * factor);
  const play = action => {
    if (game === position && !document.querySelector('dialog[open]')) act(action, false);
  };
  if (position.phase === 'play' && position.difficulty === 'hard') {
    searchComputerPlay(position, delay, play);
  } else {
    timer = setTimeout(() => play(computerAction(position, Math.random, bombMode, position.difficulty)), delay);
  }
}

function searchComputerPlay(position, delay, play) {
  const readyAt = performance.now() + delay;
  let worker;
  const finish = action => {
    if (worker && computerWorker !== worker) return;
    stopComputer();
    timer = setTimeout(() => play(action ?? computerAction(position)), Math.max(0, readyAt - performance.now()));
  };
  try {
    worker = new Worker(new URL('./computer-worker.js?v=1.16.0', import.meta.url), { type: 'module' });
    computerWorker = worker;
    worker.onmessage = ({ data }) => finish(data);
    worker.onmessageerror = () => finish();
    worker.onerror = event => {
      event.preventDefault();
      finish();
    };
    timer = setTimeout(() => finish(), 1200);
    worker.postMessage({ ...position, history: [] });
  } catch {
    finish();
  }
}

// The engine owns card identity and turn order. Only visible nodes are
// sampled by card-motion. Opponents and won tricks always use backs.
const motion = GamesChestCardMotion.mount(document.querySelector('.gc-card-panel'));
const playerSeat = player => document.querySelector('[data-gc-card-seat="' + placeFor(player) + '"]');

function musikPiles(state) {
  if (!['bid', 'musik', 'musik-revealed'].includes(state.phase)) return [];
  const piles = state.musiks.slice();
  if (state.phase === 'musik-revealed') piles.splice(state.shownMusikIndex ?? 0, 0, state.shownMusik);
  return piles;
}

function cardZones(state) {
  const zones = [];
  for (let i = 1; i <= state.players; i++) {
    const p = (state.dealer + i) % state.players;
    zones.push({
      id: 'hand-' + p, cards: state.hands[p], back: p !== 0,
      nodes: () => p ? playerSeat(p).querySelectorAll('.gc-card-table__back') : $('hand').querySelectorAll('.gc-hand-slot .gc-playing-card')
    });
  }
  const piles = musikPiles(state);
  piles.forEach((cards, index) => zones.push({
    id: 'musik-' + index, cards, back: cards !== state.shownMusik,
    nodes: () => $('musiks').querySelectorAll('.gc-card-reveal__group')[index].querySelectorAll('.gc-playing-card')
  }));
  if (!piles.length) zones.push({
    id: 'reserve', cards: [...state.musiks.flat(), ...state.buried], back: true, stack: true,
    nodes: () => $('musik-reserve').children
  });
  zones.push({ id: 'table', cards: state.trick.map(play => play.card), nodes: () => $('trick').children });
  state.tricks.forEach(({ winner, cards }, index) => zones.push({
    id: 'trick-' + index, cards: cards.map(play => play.card), back: true, stack: true,
    nodes: () => playerSeat(winner).querySelectorAll('.gc-player-value')
  }));
  return zones;
}

function renderChange(previous, mode) {
  const position = game;
  const deal = mode === 'deal' || (mode === 'redo' && previous.round < game.round);
  // A new shuffle assigns the same 24 identities to unrelated positions.
  if (!deal && previous.round !== game.round) return render();
  if (mode === 'move' && game.phase === 'trick') revealingTrick = position;
  const finished = motion.transition(deal ? [] : cardZones(previous), cardZones(game), paint, {
    mode: deal ? 'deal' : mode,
    dealer: deal ? () => playerSeat(position.dealer).querySelector('.gc-player-seat__player') : null
  });
  finished.finally(() => {
    if (game !== position) return;
    if (revealingTrick === position) {
      revealingTrick = null;
      tableAction.disabled = false;
    }
    schedule();
  });
}

function act(action, human = true) {
  const previous = game;
  const next = applyAction(game, action, Math.random, bombMode);
  if (human) {
    past.push(game);
    if (past.length > historyLimit) past.shift();
    future.length = 0;
  }
  game = next;
  hasStarted = true;
  chosen = null;
  discardSelection.clear();
  if (game.phase === 'finished') window.GamesChestCoins?.submit(id,{result:'natural',won:matchResult(game,hasStarted)==='win'});
  if (saveMatch() && game.phase === 'finished') recordResult(matchResult(game, hasStarted));
  const mode = { next: 'deal', musik: 'flip', collect: 'collect' }[action.type] || 'move';
  renderChange(previous, mode);
}

function restore(from, to) {
  if (!prefs.undoRedo || !from.length || game.phase === 'finished') return;
  stopComputer();
  const previous = game;
  to.push(game);
  game = { ...from.pop(), difficulty: game.difficulty };
  chosen = null;
  discardSelection.clear();
  saveMatch();
  renderChange(previous, from === past ? 'undo' : 'redo');
}

function inAuction() {
  return ['bid', 'musik'].includes(game.phase);
}

function placeFor(player) {
  return player === 0 ? 'south' : game.players === 2 ? 'north' : player === 1 ? 'west' : 'east';
}

function seat(player) {
  const showCount = game.phase === 'play' || game.phase === 'trick' || game.tricks.length > 0;
  let value = showCount ? game.tricksWon[player] : undefined;
  if (inAuction()) {
    const last = game.bidLog?.findLast(entry => entry.player === player);
    value = game.passed.includes(player) ? t('pass') : last?.amount ?? (player === game.bidder ? game.bid : '–');
  }
  const bombs = game.bombs?.[player] ?? 0;
  let badge;
  if (bombs) {
    badge = make('span', '💣' + bombs);
    badge.title = `${t('bombsUsed')}: ${bombs}`;
    badge.setAttribute('role', 'img');
    badge.setAttribute('aria-label', badge.title);
  }
  const cards = player ? Math.min(game.hands[player].length, 8) : 0;
  const node = createCardTableSeat({
    avatar: avatar.thumbnail(player), name: name(player), value, badge,
    place: placeFor(player),
    cards, showCount,
    valueLabel: showCount ? `${t('tricks')}: ${value}` : undefined,
    active: game.turn === player && !['trick', 'round', 'finished'].includes(game.phase),
    winner: game.turn === player && game.phase === 'trick'
  });
  node.className = 'seat';
  return node;
}

function cardLabel(card) {
  const ranks = { pl: ['W', 'D', 'K', 'A'], de: ['B', 'D', 'K', 'A'], fr: ['V', 'D', 'R', 'A'],
    uk: ['В', 'Д', 'К', 'Т'] };
  const rank = ranks[prefs.language]?.['JQKA'.indexOf(card[0])];
  return rank ? rank + card.slice(1) : card;
}
function describeCard(card) {
  const label = cardLabel(card);
  return { id: card, rank: card.slice(0, -1), suit: suitOf(card), index: label.slice(0, -1), label };
}

function renderActions(focusId) {
  const area = $('actions');
  const hand = $('hand');
  const cards = game.hands[0];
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
  const optionsFor = card => actions.filter(action => action.card === card);
  GamesChestCardHand.render(hand, cards.map(card => {
    const options = optionsFor(card);
    return {
      ...describeCard(card),
      disabled: choosingDiscards ? discardSelection.size === 2 && !discardSelection.has(card) : !options.length,
      selected: choosingDiscards ? discardSelection.has(card) : undefined,
      expanded: options.length > 1 ? chosen === card : undefined,
      highlight: game.phase === 'received-card' && game.receivedCard === card
    };
  }), {
    layout: prefs.handLayout, face: 'auto', focusId,
    onChoose(card) {
      const options = optionsFor(card);
      if (choosingDiscards) {
        if (!discardSelection.delete(card) && discardSelection.size < 2) discardSelection.add(card);
        renderActions(card);
      } else if (options.length === 1) act(options[0]);
      else {
        chosen = chosen === card ? null : card;
        renderActions(card);
        if (chosen) area.firstElementChild?.focus({ preventScroll: true });
      }
    }
  });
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
    if (actionType === 'bid') area.append(button(t('pass'), () => act({ type: 'pass' }), 'bid-pass'));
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

function reserveBacks(count) {
  return Array.from({ length: count }, () => make('span', null, 'mini-back'));
}

function renderMusiks() {
  const { phase, players, musiks, shownMusik } = game;
  const choosing = phase === 'musik' && game.turn === 0;
  const revealedIndex = phase === 'musik-revealed' ? (game.shownMusikIndex ?? 0) : -1;
  const piles = musikPiles(game);
  $('trick').hidden = piles.length > 0;
  GamesChestCardReveal.render($('musiks'), piles.map((cards, index) => {
    if (index === revealedIndex) return { cards: cards.map(describeCard), label: t('shown') };
    return {
      count: cards.length,
      label: piles.length === 1 ? t('musik') : t('musik') + ' ' + (index + 1),
      onChoose: choosing ? () => {
        act({ type: 'musik', index });
        tableAction.focus({ preventScroll: true });
      } : undefined
    };
  }), { seats: players });

  const reserve = $('musik-reserve');
  const afterTaking = ['exchange', 'received-card', 'contract', 'contract-confirmed', 'play', 'trick'].includes(phase);
  const cards = players === 3 ? shownMusik : musiks[0];
  const count = afterTaking ? (cards?.length ?? 0) : 0;
  reserve.hidden = count === 0;
  reserve.dataset.side = players === 2 && game.shownMusikIndex === 1 ? 'start' : 'end';
  if (reserve.childElementCount !== count) reserve.replaceChildren(...reserveBacks(count));
}

function tableHint() {
  if (game.phase === 'contract-confirmed') return t('continueDeal');
  if (game.phase === 'received-card') return t('acknowledgeCard');
  if (game.phase === 'trick') return t(game.turn === 0 ? 'takeTrick' : 'giveTrick');
  if (game.phase === 'musik-revealed') return t(game.turn === 0 ? 'collectMusik' : 'continueDeal');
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
    const plays = trick.cards.map(({ player, card, meld }) => ({
      player, name: name(player), card: describeCard(card),
      bonus: meld ? '+' + marriages[suitOf(card)] : undefined
    }));
    row.append(heading, createTrickHistoryCards(plays, trick.winner));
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
  motion.cancel();
  paint();
  schedule();
}

function paint() {
  gameSettings.render(prefs.language);
  cardSettings.render({
    language: prefs.language, handLayout: prefs.handLayout, pace: prefs.pace,
    handHelp: t('handLayoutDetail')
  });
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
  $('history-enabled').checked = prefs.undoRedo;
  $('trick-history-enabled').checked = prefs.trickHistory;
  $('newest-scores').checked = prefs.newestScores;
  seatSettings.render(prefs, game.hands.map((_, player) => player));
  $('undo').hidden = $('redo').hidden = !prefs.undoRedo;
  $('undo').disabled = !past.length || game.phase === 'finished';
  $('redo').disabled = !future.length || game.phase === 'finished';
  updateNewGame({
    label: t('new'), optionsLabel: [t('new'), t('rules')].join(' · '),
    confirmStart: matchResult(game, hasStarted) === 'abandoned'
  });
  $('opponents').replaceChildren(...game.hands.slice(1).map((_, i) => seat(i + 1)));
  $('human').replaceChildren(seat(0));
  const trump = make('span', game.trump ? null : t('noTrump'), 'round-trump');
  if (game.trump) {
    const symbol = make('strong', game.trump);
    symbol.dataset.gcSuit = game.trump;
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
  const heading = make('div', null, 'round-heading');
  heading.append(make('strong', `${t('round')} ${game.round}${game.pagat ? ' · Pagat' : ''}`), trump);
  $('round-info').replaceChildren(heading, dealer, contract);
  const trick = $('trick');
  if (game.trick.length) {
    GamesChestCardTrick.render(trick, game.trick.map(play => {
      const card = describeCard(play.card);
      const note = play.meld ? '+' + marriages[card.suit] : '';
      card.label = [name(play.player), card.label, note].filter(Boolean).join(' · ');
      return { place: placeFor(play.player), card, note, winner: game.phase === 'trick' && play.player === game.turn };
    }), { seats: game.players });
  } else {
    trick.replaceChildren();
    trick.classList.remove('gc-card-trick');
    delete trick.dataset.seats;
  }
  renderMusiks();
  const message = ['play', 'trick'].includes(game.phase)
    ? `${t('trick')} ${game.tricks.length + 1}/${game.players === 2 ? 10 : 8} · ${status()}`
    : status();
  if ($('status').textContent !== message) $('status').textContent = message;
  const received = $('received-card');
  $('status').hidden = game.phase === 'received-card';
  received.hidden = !game.receivedCard;
  if (game.receivedCard) {
    const label = t('receivedCard').replace('{player}', () => name(game.bidder));
    const card = cardLabel(game.receivedCard);
    if (received.textContent !== label + ' · ' + card) {
      const value = make('strong', card);
      value.dataset.gcSuit = suitOf(game.receivedCard);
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
}

function updatePref(key, value) {
  const saved = saveProfile({ ...prefs, [key]: value });
  gameSettings.showSaveResult(saved, { scroll: false });
  render();
}
$('contrast').onclick = () => updatePref('contrast', !prefs.contrast);
$('large').onchange = event => updatePref('large', event.target.checked);
$('language').onchange = event => updatePref('language', event.target.value);
$('history-enabled').onchange = event => updatePref('undoRedo', event.target.checked);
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
bindGamePageOrientation(document.body);
bindGamePageFullscreen(document.body, {
  useNative: () => false,
  onChange(active) {
    document.body.classList.toggle('focus-game', active);
    if (active) window.scrollTo(0, 0);
    renderFullscreen();
  },
});
const renderHelp = GamesChestHelpDialog.mount($('help'), {
  opener: $('help-button'),
  beforeOpen: () => {
    stopComputer();
    renderHelp({ heading: t('help'), closeLabel: t('close') });
  },
  restoreFocus: () => GamesChestToolbar.focus($('help-button')),
});
$('help').addEventListener('close', schedule);
const seatSettings = mountSeatSettings($('settings'), {
  table: document.querySelector('.gc-card-panel > .gc-card-table'), editor: avatar, avatarEditingText,
  onVisible: value => updatePref('showAvatars', value)
});
const cardSettings = mountCardSettings($('settings'), {
  onLayout: value => updatePref('handLayout', value),
  onPace: value => updatePref('pace', value)
});
const gameSettings = mountSettingsDialog($('settings'), {
  sharedWindow: true,
  opener: $('settings-button'),
  restoreFocus: () => GamesChestToolbar.focus($('settings-button')),
  onOpen: stopComputer,
});
$('settings').addEventListener('close', schedule);

const difficultySlider = GamesChestLevelSlider.mount($('difficulty-field'), { id: 'difficulty' });
const showNewGameDialog = GamesChestNewGameDialog.mount($('new-dialog'), { sharedWindow: true });
const fields = $('new-form').elements;
const bombOptions = fields.namedItem('bomb-mode');
const bombLimit = fields.namedItem('bomb-bid-limit');
function showBombRules() {
  const pagat = fields.players.value === 'pagat';
  $('bomb-mode-field').hidden = pagat;
  $('bomb-bid-limit-field').hidden = pagat || bombOptions.value === 'off';
}
$('new-form').addEventListener('change', showBombRules);
bindSettingsInfo($('new-dialog'));
function openNewGame(choosePlayers, opener) {
  stopComputer();
  $('new-form').elements.players.value = game.pagat ? 'pagat' : String(game.players);
  $('new-form').querySelector('.player-options').hidden = !choosePlayers;
  $('difficulty-field').hidden = !choosePlayers;
  $('match-rules').hidden = !choosePlayers;
  if (choosePlayers) {
    fields.threshold.value = String(prefs.threshold);
    $('must-trump').checked = prefs.mustTrump;
    $('must-overtake').checked = prefs.mustOvertake;
    $('limit-bidding').checked = prefs.limitBidding;
    bombOptions.value = prefs.bombMode;
    bombLimit.value = String(prefs.bombBidLimit ?? 'any');
    showBombRules();
  }
  if (choosePlayers) difficultySlider.set({
    label: t('difficulty'), value: prefs.difficulty, help: t('helpDifficulty'), helpLabel: t('info'),
    levels: ['easy', 'medium', 'hard'].map(value => ({ value, label: t(value) }))
  });
  $('restart-note').hidden = matchResult(game, hasStarted) !== 'abandoned';
  showNewGameDialog({
    opener,
    initialFocus: choosePlayers ? $('new-form').querySelector('input[name=players]:checked') : undefined
  });
}

function beginMatch(variant, next = prefs) {
  stopComputer();
  const pagat = variant === 'pagat';
  const nextId = newId();
  const nextGame = startMatch(pagat ? 2 : Number(variant), next.threshold, Math.random,
    next.mustTrump, next.mustOvertake, next.difficulty, game.dealer, pagat, next.limitBidding, next.bombBidLimit);
  // Save the old result and the new defaults in a single profile write.
  const previous = load(gameKey, null);
  const stored = save(gameKey, { ...nextGame, matchId: nextId, started: false,
    matchBombMode: next.bombMode, past: [], future: [] });
  if (!stored || !recordResult(matchResult(game, hasStarted), next)) {
    if (stored) {
      if (previous) save(gameKey, previous);
      else localStorage.removeItem(gameKey);
    }
    matchSaveFailed = true;
    render();
    schedule();
    return;
  }
  matchSaveFailed = progressSaveFailed = false;
  id = nextId;
  hasStarted = false;
  bombMode = next.bombMode;
  game = nextGame;
  chosen = null;
  discardSelection.clear();
  past.length = future.length = 0;
  historyPanel.reset();
  $('trick-history-list').replaceChildren();
  renderChange(null, 'deal');
}
$('new').onclick = () => matchResult(game, hasStarted) === 'abandoned' ? openNewGame(false, $('new'))
  : beginMatch(game.pagat ? 'pagat' : game.players);
$('new-options').onclick = () => openNewGame(true, $('new-options'));
$('new-dialog').addEventListener('close', schedule);
$('new-form').addEventListener('submit', event => {
  if (event.submitter?.value !== 'start') return;
  const variant = event.currentTarget.elements.players.value;
  const next = $('match-rules').hidden ? prefs : {
    ...prefs, difficulty: difficultySlider.value, threshold: Number(fields.threshold.value),
    mustTrump: $('must-trump').checked, mustOvertake: $('must-overtake').checked,
    limitBidding: $('limit-bidding').checked,
    bombMode: variant === 'pagat' ? prefs.bombMode : bombOptions.value,
    bombBidLimit: $('bomb-bid-limit-field').hidden ? prefs.bombBidLimit :
      bombLimit.value === 'any' ? null : Number(bombLimit.value)
  };
  $('new-dialog').addEventListener('close', () => beginMatch(variant, next), { once: true });
});
const { renderThemeControl, renderProgress, renderBackup } = bindCollection({
  prefs, t, getProgress: () => progress, savedProgress: () => load(profileKey,{}).progress, saveProfile, updateTheme: value => updatePref('theme', value),
  pause: stopComputer, resume: schedule, render
});
$('game-picker').addEventListener('close', schedule);
$('game-picker-button').addEventListener('click', stopComputer);
if (saveMatch() && game.phase === 'finished') recordResult(matchResult(game, hasStarted));
if (savedGame.hands || document.querySelector('dialog[open]')) render();
else renderChange(null, 'deal');
