import { applyAction, computerAction, legalActions, marriages, startMatch, suitOf } from './engine.js?v=0.20.0';
import { createAvatarEditor } from './shared-player-editor.js?v=0.3.2';
import { bindSettingsDialog } from './shared-settings.js';

const copy = {
  title: ['Tysiąc', 'Thousand'], contrast: ['Kontrast', 'Contrast'], large: ['Większy tekst', 'Larger text'],
  language: ['Język', 'Language'], theme: ['Motyw', 'Theme'], classic: ['Klasyczny', 'Classic'],
  garden: ['Ogród', 'Garden'], tropic: ['Tropiki', 'Tropics'], beach: ['Plaża', 'Beach'], ukraine: ['Ukraina', 'Ukraine'],
  controls: ['Sterowanie grą', 'Game controls'], new: ['Nowa gra', 'New game'], fullscreen: ['Pełny ekran', 'Full screen'],
  exitFullscreen: ['Wyjdź z pełnego ekranu', 'Exit full screen'], help: ['Jak grać?', 'How to play'],
  settings: ['Opcje', 'Settings'], table: ['Stół', 'Table'], hand: ['Twoje karty', 'Your hand'], score: ['Punktacja', 'Scores'],
  players: ['Liczba graczy', 'Number of players'], close: ['Zamknij', 'Close'], cancel: ['Anuluj', 'Cancel'], start: ['Rozpocznij', 'Start'],
  twoPlayers: ['2 graczy', '2 players'], threePlayers: ['3 graczy', '3 players'],
  pagatVariant: ['2 graczy · wariant Pagat', '2 players · Pagat variant'],
  helpPagat: ['Wariant Pagat: po 9 kart i dwa musiki po 3. Licytacja od 85 co 5. Rozgrywający odkłada jedną kartę, a drugą przekazuje rywalowi. Karty poza grą nie punktują. W tym wariancie nie ma bomb ani progu punktacji.',
    'Pagat variant: nine cards each and two three-card kitties. Bidding starts at 85 in steps of five. The declarer discards one card and passes one to the opponent. Unplayed cards do not score. This variant has no bombs or scoring threshold.'],
  newOptions: ['Wybierz liczbę graczy', 'Choose the number of players'],
  restart: ['Rozpoczęcie nowej gry zastąpi bieżącą partię.', 'Starting a new game replaces your current match.'],
  threshold: ['Próg punktów tylko dla rozgrywającego', 'Declarer-only scoring threshold'],
  nextMatch: ['Od nowej partii', 'Applies to the next match'], info: ['Informacje o opcji', 'About this setting'],
  computer: ['Komputer', 'Computer'], rules: ['Zasady partii', 'Match rules'],
  display: ['Wygląd i informacje', 'Display and information'],
  newestScores: ['Punktacja od najnowszego rozdania', 'Show latest scores first'],
  helpNewestScores: ['Domyślnie suma jest u góry, a wyniki rozdań zaczynają się od najnowszego. Podsumowanie „Ostatnie rozdanie” jest pod tabelą.',
    'By default, the totals appear at the top and the newest deals come first. The last deal summary is below the table.'],
  settingsSaved: ['Zmiany zapisują się automatycznie.', 'Changes are saved automatically.'],
  saveError: ['Nie udało się zapisać ustawienia.', 'Could not save this setting.'],
  difficulty: ['Poziom trudności', 'Difficulty'], easy: ['Łatwy', 'Easy'], medium: ['Średni', 'Medium'], hard: ['Trudny', 'Hard'],
  activeDifficulty: ['W tej partii: {level}', 'Current match: {level}'],
  helpDifficulty: ['Łatwy licytuje ostrożnie i gra według prostych reguł. Średni ocenia karty i meldunki. We dwoje ostrożnie sprawdza wyższą deklarację przy mocnych rękach z dwoma meldunkami. Trudny symuluje ręce rywali także przy wyborze zagrań.',
    'Easy bids conservatively and follows simple rules. Medium weighs cards and marriages. In two-player games it cautiously tests higher contracts with strong two-marriage hands. Hard also simulates opponent hands when choosing cards to play.'],
  undo: ['Cofnij', 'Undo'], redo: ['Przywróć', 'Redo'],
  undoRedo: ['Cofnij i Przywróć', 'Undo and Redo'], immediate: ['Działa od razu', 'Applies immediately'],
  helpUndo: ['Cofnij ostatnią swoją akcję wraz z późniejszymi ruchami komputerów. Przywróć odtwarza cofnięty przebieg. Historia obejmuje do 40 akcji bieżącej partii.',
    'Undo your last action and any computer moves that followed. Redo restores the moves you undid. History holds up to 40 actions from the current match.'],
  bomb: ['Bomba', 'Bomb'], useBomb: ['Rzuć bombę', 'Use bomb'],
  bombFirstFree: ['Pierwsza bezkarna', 'First one free'],
  bombSinglePaid: ['Jedna karna', 'One with penalty'],
  bombOff: ['Wyłączona', 'Off'],
  bombsUsed: ['Użyte bomby', 'Bombs used'],
  bombThrown: ['Bomba', 'Bomb'],
  firstBomb: ['Rozdanie się zakończy. Pierwsza bomba w partii jest bezkarna.', 'The deal will end. Your first bomb in a match has no penalty.'],
  repeatedBomb: ['Rozdanie się zakończy. Każdy przeciwnik poniżej progu punktacji dostanie 60 pkt.', 'The deal will end. Each opponent below the scoring threshold gains 60 points.'],
  helpBomb: ['Rozgrywający może rzucić bombę po obejrzeniu musiku, przed oddaniem lub odłożeniem pierwszej karty. W ustawieniu „Pierwsza bezkarna” każdy gracz ma jedną bezkarną bombę w partii i może rzucać kolejne, karne. W ustawieniu „Jedna karna” każdy ma tylko jedną bombę i od razu obowiązuje kara. Za karną bombę każdy przeciwnik poniżej progu punktacji dostaje 60 pkt.',
    'The declarer can use a bomb after looking at the kitty, before passing or discarding the first card. With “First one free”, each player’s first bomb is free and subsequent bombs carry a penalty. With “One with penalty”, each player can only use one bomb in a match and it carries the penalty. A penalized bomb gives 60 points to each opponent below the scoring threshold.'],
  helpBid: ['Cel to 1000 punktów. Licytacja startuje od 100, a przebija się wielokrotnościami 10. Domyślny limit to 120 plus suma meldunków w ręce. Możesz go wyłączyć w Opcjach. Zwycięzca licytacji bierze musik i ustala deklarację co najmniej równą wylicytowanej kwocie.',
    'The goal is 1,000 points. Bidding starts at 100 and rises in multiples of 10. By default, the limit is 120 plus the total value of marriages in your hand. You can turn it off in Settings. The highest bidder takes the kitty and declares at least their winning bid.'],
  limitBidding: ['Limit licytacji według meldunków', 'Limit bids by marriages'],
  helpLimitBidding: ['Domyślnie możesz licytować do 120 plus suma meldunków w ręce. Dama i król karo dają limit 200. Po musiku limit liczy się z nowej ręki, a wygrana stawka pozostaje minimum deklaracji. Po wyłączeniu opcji możesz licytować do 400 niezależnie od kart.',
    'By default, you can bid up to 120 plus the total value of marriages in your hand. The diamond queen and king allow a bid of 200. After the kitty, the limit uses your new hand, with the winning bid as the minimum contract. Turn this off to allow bids up to 400 regardless of your cards.'],
  helpMusik: ['We troje musik ma trzy karty. Rozgrywający bierze je i daje każdemu przeciwnikowi po jednej karcie. We dwoje wybiera jeden z dwóch musików po dwie karty, zaznacza dwie karty z ręki i potwierdza ich odłożenie. W tym wariancie karty poza rękami punktują dla zwycięzcy ostatniej lewy.',
    'With three players the declarer takes the three-card kitty and gives one card to each opponent. With two players the declarer chooses one of two two-card kitties, selects two cards from their hand, and confirms the discard. The last trick winner collects the points from the cards left out of play.'],
  helpTrick: ['Dokładaj do koloru. Obowiązek zagrania atu i przebijania zależy od ustawień partii. Zaczynając lewę damą lub królem, możesz zameldować parę tego samego koloru. Meldunek daje punkty i zmienia atut: ♠ 40, ♣ 60, ♦ 80, ♥ 100.',
    'Follow suit. Whether you must trump or head the trick depends on the match settings. When leading a queen or king, you may declare a marriage if you hold its partner. A marriage sets trump and is worth ♠ 40, ♣ 60, ♦ 80 or ♥ 100.'],
  mustTrump: ['Obowiązek zagrania atu', 'Must play trump'],
  helpMustTrump: ['Domyślnie, jeśli nie masz koloru wyjścia, musisz zagrać atu, gdy je masz. Po wyłączeniu możesz w tej sytuacji zagrać dowolną kartę.',
    'By default, you must trump if you cannot follow suit and hold a trump. Turn this off to play any card when you cannot follow suit.'],
  mustOvertake: ['Obowiązek przebijania', 'Must head the trick'],
  helpMustOvertake: ['Domyślnie musisz przebić, jeśli pozwalają na to zasady dokładania. Po wyłączeniu możesz zagrać również niższą kartę w wymaganym kolorze, także niższe atu.',
    'By default, you must head the trick if the following rules allow it. Turn this off to also play a lower card in the required suit, including a lower trump.'],
  helpPoints: ['As to 11, dziesiątka 10, król 4, dama 3, walet 2, dziewiątka 0. Udana deklaracja dopisuje jej wartość. Nieudana ją odejmuje. Wyniki obrońców zaokrągla się do dziesiątek.',
    'Ace scores 11, ten 10, king 4, queen 3, jack 2 and nine 0. The declarer gains the contract value on success and loses it on failure. Defenders round their scores to the nearest ten.'],
  helpThreshold: ['Od wybranego progu włącznie punkty można dopisać tylko jako rozgrywający po udanej deklaracji. Nieudana deklaracja nadal obniża wynik.',
    'At or above the chosen threshold, only a successful contract adds to your score. A failed contract still deducts points.'],
  you: ['Ty', 'You'], north: ['Północ', 'North'], west: ['Zachód', 'West'], east: ['Wschód', 'East'],
  tricks: ['Lewy', 'Tricks'], round: ['Rozdanie', 'Deal'], dealer: ['Rozdaje', 'Dealer'],
  trick: ['Lewa', 'Trick'],
  trickHistory: ['Historia lew', 'Trick history'],
  emptyTrickHistory: ['Brak zapisanych lew w tej partii.', 'No recorded tricks in this match.'],
  helpTrickHistory: ['Pokazuje pod punktacją zebrane lewy z bieżącej partii, pogrupowane według rozdań.',
    'Shows collected tricks from the current match below the scores, grouped by deal.'],
  bid: ['Prowadzi', 'Leading bid'], winningBid: ['Wygrana licytacja', 'Winning bid'],
  contract: ['Deklaracja', 'Contract'], trump: ['Atut', 'Trump'],
  pass: ['Pas', 'Pass'], bidAction: ['Licytuj', 'Bid'], confirm: ['Zatwierdź', 'Confirm'],
  musik: ['Odkryj musik', 'Reveal kitty'],
  wonAuction: ['Wygrywasz licytację.', 'You won the auction.'],
  takeMusik: ['Odkryj musik.', 'Reveal the kitty.'],
  collectMusik: ['Kliknij stół, aby wziąć musik', 'Tap the table to take the kitty'],
  continueAfterMusik: ['Kliknij stół, aby kontynuować rozdanie', 'Tap the table to continue the deal'],
  pickMusik: ['Wybierz jeden z dwóch musików.', 'Choose one of the two kitties.'],
  receivedCard: ['Karta od {player}', 'Card from {player}'],
  acknowledgeCard: ['Kliknij stół, aby potwierdzić otrzymanie karty', 'Tap the table to acknowledge the card'],
  startPlay: ['Kliknij stół, aby rozpocząć pierwszą lewę', 'Tap the table to start the first trick'],
  confirmedContract: ['{player} gra za {amount} pkt', '{player} plays for {amount} points'],
  opponentMusik: ['{player} wygrywa licytację i odkrywa musik.', '{player} won the auction and reveals the kitty.'],
  exchange: ['Wybierz kartę dla gracza', 'Choose a card for'], bury: ['Wybierz kartę do odłożenia.', 'Choose a card to discard.'],
  chooseDiscards: ['Zaznacz dwie karty do odłożenia.', 'Select two cards to discard.'],
  buryPair: ['Odłóż 2 karty', 'Discard 2 cards'],
  declare: ['Ustal deklarację.', 'Set your contract.'], yourBid: ['Twoja kolej w licytacji.', 'Your turn to bid.'],
  bidOrPass: ['Podbij stawkę albo spasuj.', 'Raise the bid or pass.'], mustPass: ['Spasuj.', 'Pass.'],
  auctionLog: ['Przebieg licytacji', 'Auction history'],
  bidderTurn: ['Licytuje {player}', '{player} to bid'],
  yourTurn: ['Twój ruch', 'Your turn'],
  nextDealHint: ['Kliknij stół, aby przejść do następnego rozdania', 'Tap the table to start the next deal'],
  yourPlay: ['Wybierz kartę poniżej stołu.', 'Choose a card below the table.'], thinking: ['Gra', 'Playing'],
  takeTrick: ['Kliknij stół, aby wziąć lewę', 'Tap the table to collect the trick'],
  giveTrick: ['Kliknij stół, aby przekazać lewę', 'Tap the table to give the trick to its winner'],
  trickWinner: ['Lewę bierze', 'Trick goes to'],
  youWinTrick: ['Bierzesz lewę', 'You win the trick'],
  endRound: ['Rozdanie zakończone.', 'Deal complete.'], endMatch: ['Wygrywa', 'Winner'], draw: ['Remis', 'Draw'],
  youWinMatch: ['Wygrywasz partię!', 'You win the match!'], nextMatchButton: ['Następna gra', 'Next game'],
  plain: ['Zagraj', 'Play'], meld: ['Melduję', 'Declare marriage'], roundPoints: ['Punkty w rozdaniu', 'Deal points'],
  lastDeal: ['Ostatnie rozdanie', 'Last deal'], declaredPoints: ['Zadeklarował', 'Declared'],
  earnedPoints: ['Ugrał', 'Earned'],
  total: ['Razem', 'Total'], shown: ['Odkryty musik', 'Revealed kitty'], amount: ['Kwota', 'Amount'],
  decrease: ['Zmniejsz o {step} punktów', 'Decrease by {step} points'], increase: ['Zwiększ o {step} punktów', 'Increase by {step} points'],
  noTrump: ['Bez atu', 'No trump'], '♠': ['Piki', 'Spades'], '♣': ['Trefle', 'Clubs'],
  '♦': ['Kara', 'Diamonds'], '♥': ['Kiery', 'Hearts'],
  'Zmień awatar': ['Zmień awatar', 'Change avatar'], 'Zmień imię gracza': ['Zmień imię gracza', 'Edit player name'],
  'Zapisz': ['Zapisz', 'Save'], 'Anuluj': ['Anuluj', 'Cancel']
};
const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};
const prefsKey = 'games-chest-tysiac.prefs.v1';
const gameKey = 'games-chest-tysiac.match.v1';
const { bombEnabled, ...storedPrefs } = load(prefsKey, {});
const prefs = { language: 'pl', theme: 'classic', contrast: false, large: false, threshold: 900, undoRedo: false, mustTrump: true, mustOvertake: true, limitBidding: true, difficulty: 'medium',
  bombMode: bombEnabled === false ? 'off' : 'first-free', trickHistory: false, newestScores: true,
  names: ['', '', ''], ...storedPrefs };
const t = key => copy[key]?.[prefs.language === 'en' ? 1 : 0] ?? key;
const $ = id => document.getElementById(id);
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
const { past: savedPast = [], future: savedFuture = [], ...savedGame } = load(gameKey, null) ?? {};
let game = savedGame.hands ? savedGame : startMatch(3, prefs.threshold, Math.random,
  prefs.mustTrump, prefs.mustOvertake, prefs.difficulty, undefined, false, prefs.limitBidding);
const past = savedPast;
const future = savedFuture;
const historyLimit = 40;
function saveMatch() {
  if (!save(gameKey, { ...game, past, future })) save(gameKey, game);
}
saveMatch();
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
  saveName(player, value) {
    const names = prefs.names.slice();
    names[player] = Array.from(value.trim()).slice(0, 16).join('');
    if (!save(prefsKey, { ...prefs, names })) return false;
    prefs.names = names;
    return true;
  },
  onOpen: () => clearTimeout(timer), onSave: render, onClose: schedule
});

function schedule() {
  clearTimeout(timer);
  if (game.turn !== 0 && ['bid', 'musik', 'exchange', 'contract', 'play'].includes(game.phase) && !document.querySelector('dialog[open]')) {
    const position = game;
    const delay = inAuction() ? 1250 : 550;
    timer = setTimeout(() => {
      if (game === position) act(computerAction(position, Math.random, prefs.bombMode, position.difficulty), false);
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
  const next = applyAction(game, action, Math.random, prefs.bombMode);
  if (human) {
    past.push(game);
    if (past.length > historyLimit) past.shift();
    future.length = 0;
  }
  game = next;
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
  saveMatch();
  if (game.phase === 'round' || game.phase === 'finished') $('score').open = true;
  if (action.type === 'next') $('score').open = false;
  // Keep the old positions before render replaces the current trick.
  const collected = action.type === 'collect' ? previousCards.map(node =>
    ({ node, origin: node.getBoundingClientRect() })) : [];
  render();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (action.type === 'bomb') {
    $('score').scrollIntoView({ block: 'start', behavior: reduceMotion ? 'instant' : 'smooth' });
  }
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
  $('score').open = ['round', 'finished'].includes(game.phase);
  saveMatch();
  render();
}

function inAuction() {
  return ['bid', 'musik'].includes(game.phase);
}

function seat(player) {
  const node = make('div', null, 'seat');
  if (game.turn === player) {
    if (game.phase === 'trick') node.classList.add('winner');
    else if (!['round', 'finished'].includes(game.phase)) node.classList.add('current');
  }
  const data = make('div', null, 'seat-data');
  const heading = make('strong', name(player));
  heading.dir = 'auto';
  data.append(heading);
  if (inAuction()) {
    const last = game.bidLog?.findLast(entry => entry.player === player);
    const label = game.passed.includes(player) ? t('pass') : last?.amount ?? (player === game.bidder ? game.bid : '–');
    data.append(make('span', label, 'seat-bid'));
  }
  const avatarSlot = make('div', null, 'seat-avatar gc-theme-panel');
  avatarSlot.append(avatar.button(player));
  const bombs = game.bombs?.[player] ?? 0;
  if (bombs) {
    const bombBadge = make('span', '💣 ' + bombs, 'bomb-badge');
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
    stack.append(make('span', won, 'trick-count'));
  }
  const cards = make('div', null, 'seat-cards');
  cards.append(fan, stack);
  node.append(avatarSlot, data, cards);
  return node;
}

function cardLabel(card) {
  return (prefs.language === 'pl' ? card.replace(/^J/, 'W').replace(/^Q/, 'D') : card);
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
    const next = button(t('nextMatchButton'), () => openNewGame(true), 'primary gc-theme-action');
    next.setAttribute('aria-haspopup', 'dialog');
    next.setAttribute('aria-controls', 'new-dialog');
    area.append(next);
  }
  const actions = game.turn === 0 || ['trick', 'round'].includes(game.phase) ? legalActions(game, prefs.bombMode) : [];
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
    for (const action of actions) {
      const label = { pass: t('pass'), musik: `${t('musik')}${game.musiks.length === 2 ? ' ' + (action.index + 1) : ''}` }[action.type];
      if (label) area.append(button(label, () => act(action), 'primary gc-theme-action'));
    }
  }
  if (actions.some(action => action.type === 'bomb')) {
    area.append(button(t('bomb'), () => {
      $('bomb-warning').textContent = t(prefs.bombMode === 'single-paid' || game.bombs?.[0] ? 'repeatedBomb' : 'firstBomb');
      $('bomb-dialog').returnValue = '';
      $('bomb-dialog').showModal();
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
  list.hidden = !inAuction();
  if (list.hidden) return;
  const entries = game.bidLog ?? [{ player: game.bidder, amount: game.bid }];
  list.replaceChildren(...entries.map(({ player, amount }) => {
    const row = make('li');
    row.append(make('bdi', name(player)), make('strong', amount ?? t('pass')));
    return row;
  }));
  list.scrollTop = list.scrollHeight;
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
  const table = make('table');
  const heading = table.createTHead().insertRow();
  const roundHeading = make('th', t('round'));
  roundHeading.scope = 'col';
  heading.append(roundHeading, ...game.scores.map((_, player) => {
    const cell = make('th');
    cell.scope = 'col';
    cell.append(make('bdi', name(player), 'score-name'));
    return cell;
  }));
  const body = table.createTBody();
  const total = (prefs.newestScores ? body : table.createTFoot()).insertRow();
  total.className = 'score-total';
  total.append(make('th', t('total')), ...game.scores.map(score => make('td', score)));
  const entries = [...game.history.entries()];
  if (prefs.newestScores) entries.reverse();
  for (const [index, record] of entries) body.insertRow().append(
    make('th', `${index + 1} · ${name(record.bidder)} ${record.bomb ? t('bomb') : record.contract}`),
    ...record.changes.map(change => make('td', change > 0 ? '+' + change : change))
  );
  $('scores').replaceChildren(table);
  const last = game.history.at(-1);
  if (last?.points && !last.bomb) {
    const breakdown = make('table', null, 'score-breakdown');
    breakdown.createCaption().textContent = `${t('lastDeal')} · ${game.history.length}`;
    breakdown.append(table.tHead.cloneNode(true));
    breakdown.tHead.rows[0].cells[0].textContent = t('roundPoints');
    const rows = breakdown.createTBody();
    for (const [label, values] of [
      [t('declaredPoints'), game.scores.map((_, player) => player === last.bidder ? last.contract : '—')],
      [t('earnedPoints'), last.points]
    ]) {
      const header = make('th', label);
      header.scope = 'row';
      rows.insertRow().append(header, ...values.map(value => make('td', value)));
    }
    $('scores').append(breakdown);
  }
}

function renderHistoryTricks(tricks) {
  const list = make('ol', null, 'history-tricks');
  for (const [index, trick] of [...tricks.entries()].reverse()) {
    const row = make('li');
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

function renderTrickHistory() {
  $('trick-history').hidden = !prefs.trickHistory;
  if (!prefs.trickHistory) return;
  const container = $('trick-history-list');
  const previousLatest = container.firstElementChild?.dataset.deal;
  const open = new Map([...container.children].map(section => [section.dataset.deal, section.open]));
  const deals = new Map(game.history.map((entry, index) => [index + 1, entry.tricks]));
  deals.set(game.round, game.tricks);
  const recorded = [...deals].filter(([, tricks]) => tricks?.length).reverse();
  container.replaceChildren(...recorded.map(([number, tricks], index) => {
    const section = make('details');
    section.dataset.deal = number;
    section.open = previousLatest === String(recorded[0][0]) ? open.get(String(number)) ?? false : index === 0;
    section.append(make('summary', `${t('round')} ${number}`));
    const fill = () => {
      if (section.open && !section.querySelector('ol')) section.append(renderHistoryTricks(tricks));
    };
    section.addEventListener('toggle', fill);
    fill();
    return section;
  }));
  $('trick-history-empty').hidden = recorded.length > 0;
}

function render() {
  const root = document.documentElement;
  root.lang = prefs.language;
  root.dataset.theme = prefs.contrast ? 'contrast' : prefs.theme;
  document.title = t('title');
  document.body.classList.toggle('large', prefs.large);
  for (const node of document.querySelectorAll('[data-copy]')) node.textContent = t(node.dataset.copy);
  for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', t(node.dataset.label));
  $('contrast').setAttribute('aria-pressed', prefs.contrast);
  $('large').checked = prefs.large;
  $('language').value = prefs.language;
  $('theme').value = prefs.theme;
  $('threshold').value = prefs.threshold;
  $('difficulty').value = prefs.difficulty;
  const activeDifficulty = t('activeDifficulty').replace('{level}', t(game.difficulty ?? 'medium'));
  if ($('active-difficulty').textContent !== activeDifficulty) $('active-difficulty').textContent = activeDifficulty;
  $('must-trump').checked = prefs.mustTrump;
  $('must-overtake').checked = prefs.mustOvertake;
  $('limit-bidding').checked = prefs.limitBidding;
  $('history-enabled').checked = prefs.undoRedo;
  $('bomb-mode').value = prefs.bombMode;
  $('trick-history-enabled').checked = prefs.trickHistory;
  $('newest-scores').checked = prefs.newestScores;
  $('undo').hidden = $('redo').hidden = !prefs.undoRedo;
  $('undo').disabled = !past.length || game.phase === 'finished';
  $('redo').disabled = !future.length || game.phase === 'finished';
  $('opponents').replaceChildren(...game.hands.slice(1).map((_, i) => seat(i + 1)));
  $('human').replaceChildren(seat(0));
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
  if (game.phase === 'musik-revealed') {
    $('trick').setAttribute('aria-label', t('shown'));
    $('trick').append(...game.shownMusik.map(card => cardNode(card)));
  } else $('trick').removeAttribute('aria-label');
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
    window.GameVictory(true, t('youWinMatch'), $('table'));
    game.celebrated = true;
    saveMatch();
  }
  schedule();
}

function updatePref(key, value) {
  const saved = save(prefsKey, { ...prefs, [key]: value });
  if (saved) prefs[key] = value;
  $('settings-save-error').hidden = saved;
  render();
}
$('contrast').onclick = () => updatePref('contrast', !prefs.contrast);
$('large').onchange = event => updatePref('large', event.target.checked);
$('language').onchange = event => updatePref('language', event.target.value);
$('theme').onchange = event => updatePref('theme', event.target.value);
$('threshold').onchange = event => updatePref('threshold', Number(event.target.value));
$('difficulty').onchange = event => updatePref('difficulty', event.target.value);
$('must-trump').onchange = event => updatePref('mustTrump', event.target.checked);
$('must-overtake').onchange = event => updatePref('mustOvertake', event.target.checked);
$('limit-bidding').onchange = event => updatePref('limitBidding', event.target.checked);
$('history-enabled').onchange = event => updatePref('undoRedo', event.target.checked);
$('bomb-mode').onchange = event => updatePref('bombMode', event.target.value);
$('trick-history-enabled').onchange = event => updatePref('trickHistory', event.target.checked);
$('newest-scores').onchange = event => updatePref('newestScores', event.target.checked);
$('bomb-dialog').addEventListener('close', () => {
  if ($('bomb-dialog').returnValue === 'bomb') act({ type: 'bomb' });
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
  $('fullscreen').setAttribute('aria-label', t(active ? 'exitFullscreen' : 'fullscreen'));
}
$('fullscreen').onclick = () => {
  document.body.classList.toggle('focus-game');
  if (document.body.classList.contains('focus-game')) window.scrollTo(0, 0);
  renderFullscreen();
};
for (const [trigger, dialog] of [['help-button', 'help'], ['settings-button', 'settings']]) {
  $(trigger).onclick = () => {
    clearTimeout(timer);
    $(dialog).showModal();
  };
  $(dialog).addEventListener('close', schedule);
}
bindSettingsDialog($('settings'), $('settings-button'));

function openNewGame(choosePlayers) {
  clearTimeout(timer);
  $('new-form').elements.players.value = game.pagat ? 'pagat' : String(game.players);
  $('new-form').querySelector('.player-options').hidden = !choosePlayers;
  $('new-dialog').returnValue = '';
  $('restart-note').hidden = game.phase === 'finished';
  $('new-dialog').showModal();
}

function beginMatch(variant) {
  clearTimeout(timer);
  const pagat = variant === 'pagat';
  game = startMatch(pagat ? 2 : Number(variant), prefs.threshold, Math.random,
    prefs.mustTrump, prefs.mustOvertake, prefs.difficulty, game.dealer, pagat, prefs.limitBidding);
  chosen = null;
  discardSelection.clear();
  past.length = future.length = 0;
  $('trick-history').open = false;
  $('trick-history-list').replaceChildren();
  saveMatch();
  $('score').open = false;
  render();
}
$('new').onclick = () => game.phase === 'finished' ? beginMatch(game.pagat ? 'pagat' : game.players) : openNewGame(false);
$('new-options').onclick = () => openNewGame(true);
$('new-dialog').addEventListener('close', schedule);
$('new-form').addEventListener('submit', event => {
  if (event.submitter?.value !== 'start') return;
  const variant = event.currentTarget.elements.players.value;
  $('new-dialog').addEventListener('close', () => beginMatch(variant), { once: true });
});
$('game-picker').addEventListener('close', schedule);
$('game-picker-button').addEventListener('click', () => clearTimeout(timer));
$('score').open = ['round', 'finished'].includes(game.phase);
render();
