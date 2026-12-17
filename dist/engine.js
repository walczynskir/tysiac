export const suits = ['♠', '♣', '♦', '♥'];
export const ranks = ['9', 'J', 'Q', 'K', '10', 'A'];
export const points = { 9: 0, J: 2, Q: 3, K: 4, 10: 10, A: 11 };
export const marriages = { '♠': 40, '♣': 60, '♦': 80, '♥': 100 };
export const deck = suits.flatMap(suit => ranks.map(rank => rank + suit));
export const suitOf = card => card.at(-1);
const rankOf = card => card.slice(0, -1);
const strength = card => ranks.indexOf(rankOf(card));
const value = card => points[rankOf(card)];
export const sortHand = hand => hand.slice().sort((a, b) =>
  suits.indexOf(suitOf(a)) - suits.indexOf(suitOf(b)) || strength(a) - strength(b));
export const canMeld = (hand, card) => ['K', 'Q'].includes(rankOf(card)) &&
  hand.includes(card) &&
  hand.includes((rankOf(card) === 'K' ? 'Q' : 'K') + suitOf(card));
const baseBidCeiling = 120;
const bidCeiling = (hand, limitBidding) => baseBidCeiling + suits.reduce((sum, suit) =>
  sum + (limitBidding === false || canMeld(hand, 'K' + suit) ? marriages[suit] : 0), 0);

function shuffle(random) {
  const cards = deck.slice();
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function startMatch(players = 3, threshold = 900, random = Math.random,
  mustTrump = true, mustOvertake = true, difficulty = 'medium', previousDealer, pagat = false, limitBidding = true,
  bombBidLimit = null) {
  if (![2, 3].includes(players) || ![800, 900].includes(threshold)) throw new RangeError('Invalid variant');
  if (pagat && players !== 2) throw new RangeError('Pagat requires two players');
  const dealer = previousDealer == null ? Math.floor(random() * players) :
    previousDealer < players ? (previousDealer + 1) % players : 0;
  return deal({ players, pagat, threshold, mustTrump, mustOvertake, difficulty, limitBidding, bombBidLimit,
    scores: Array(players).fill(0), round: 0, history: [] },
    dealer, random);
}

function deal(match, dealer, random) {
  const cards = shuffle(random);
  const size = match.players === 3 ? 7 : match.pagat ? 9 : 10;
  const kittySize = match.pagat ? 3 : 2;
  const bid = match.pagat ? 85 : 100;
  const bidder = (dealer + 1) % match.players;
  const hands = Array.from({ length: match.players }, () => sortHand(cards.splice(0, size)));
  return { ...match, dealer, round: match.round + 1, phase: 'bid', turn: (bidder + 1) % match.players,
    hands, bid, bidder, passed: [], bidLog: [{ player: bidder, amount: bid }],
    musiks: match.players === 3 ? [cards] : [cards.slice(0, kittySize), cards.slice(kittySize)],
    shownMusik: [], shownMusikIndex: null, buried: [], trick: [], tricks: [], trump: null, contract: null, receivedCard: null,
    roundPoints: Array(match.players).fill(0), tricksWon: Array(match.players).fill(0), winners: [] };
}

export function winningPlay(trick, trump) {
  const lead = suitOf(trick[0].card);
  const power = card => (suitOf(card) === trump ? 20 : suitOf(card) === lead ? 10 : 0) + strength(card);
  return trick.reduce((best, play) => power(play.card) > power(best.card) ? play : best);
}

export function legalCards(hand, trick, trump, mustTrump = true, mustOvertake = true) {
  if (!trick.length) return hand.slice();
  const lead = suitOf(trick[0].card);
  const follow = hand.filter(card => suitOf(card) === lead);
  if (!follow.length && !mustTrump) return hand.slice();
  const trumps = hand.filter(card => suitOf(card) === trump);
  const allowed = follow.length ? follow : trumps.length ? trumps : hand;
  if (!mustOvertake) return allowed.slice();
  const best = winningPlay(trick, trump);
  const higher = allowed.filter(card => winningPlay([...trick, { card }], trump) !== best);
  return higher.length ? higher : allowed.slice();
}

export function legalActions(state, bombMode = 'first-free') {
  const { phase, turn, hands, bid } = state;
  const hand = hands[turn];
  const canBomb = !state.pagat && bid <= (state.bombBidLimit ?? Infinity) &&
    (bombMode === 'first-free' || (bombMode === 'single-paid' && !state.bombs?.[turn]));
  const step = state.pagat ? 5 : 10;
  switch (phase) {
    case 'bid': return [{ type: 'pass' }, ...bidOptions('bid', bid + step, bidCeiling(hand, state.limitBidding), step)];
    case 'musik': return state.musiks.map((_, index) => ({ type: 'musik', index }));
    case 'musik-revealed': return canBomb ? [{ type: 'take-musik' }, { type: 'bomb' }] : [{ type: 'take-musik' }];
    case 'received-card': return [{ type: 'acknowledge-card' }];
    case 'exchange': {
      const options = state.players === 2 && !state.pagat && state.exchanged === 0
        ? hand.flatMap((first, index) => hand.slice(index + 1).map(second => ({ type: 'bury-pair', first, second })))
        : hand.map(card => ({ type: 'exchange', card }));
      if (canBomb && state.exchanged === 0) options.push({ type: 'bomb' });
      return options;
    }
    case 'contract': return bidOptions('contract', bid, Math.max(bid, bidCeiling(hand, state.limitBidding)), step);
    case 'contract-confirmed': return [{ type: 'start-play' }];
    case 'play': return legalCards(hand, state.trick, state.trump, state.mustTrump, state.mustOvertake).flatMap(card => [
      { type: 'play', card, meld: false },
      ...(!state.trick.length && canMeld(hand, card) ? [{ type: 'play', card, meld: true }] : [])
    ]);
    case 'trick': return [{ type: 'collect' }];
    case 'round': return [{ type: 'next' }];
    default: return [];
  }
}

function bidOptions(type, min, max, step) {
  return Array.from({ length: Math.max(0, Math.floor((max - min) / step) + 1) },
    (_, index) => ({ type, amount: min + index * step }));
}

export function applyAction(state, action, random = Math.random, bombMode = 'first-free') {
  const legal = legalActions(state, bombMode).some(candidate =>
    Object.keys(candidate).every(key => candidate[key] === action?.[key]));
  if (!legal) throw new RangeError('Illegal action');
  const next = structuredClone(state);
  const { turn, players } = next;
  const after = player => (player + 1) % players;
  switch (action.type) {
    case 'pass':
    case 'bid': {
      next.bidLog ??= [{ player: next.bidder, amount: next.bid }];
      next.bidLog.push({ player: turn, amount: action.type === 'bid' ? action.amount : null });
      if (action.type === 'bid') {
        next.bid = action.amount;
        next.bidder = turn;
      } else next.passed.push(turn);
      if (next.passed.length === players - 1) {
        next.turn = next.bidder;
        next.phase = 'musik';
      } else {
        next.turn = after(turn);
        while (next.passed.includes(next.turn) || next.turn === next.bidder) next.turn = after(next.turn);
      }
      break;
    }
    case 'musik': {
      const [cards] = next.musiks.splice(action.index, 1);
      next.shownMusik = cards.slice();
      next.shownMusikIndex = action.index;
      next.phase = 'musik-revealed';
      break;
    }
    case 'take-musik': {
      next.hands[turn] = sortHand([...next.hands[turn], ...next.shownMusik]);
      next.exchanged = 0;
      next.phase = 'exchange';
      break;
    }
    case 'bury-pair':
      removeCard(next.hands[turn], action.first);
      removeCard(next.hands[turn], action.second);
      next.buried.push(action.first, action.second);
      next.exchanged = 2;
      next.phase = 'contract';
      break;
    case 'exchange': {
      removeCard(next.hands[turn], action.card);
      if (players === 2 && (!next.pagat || next.exchanged === 0)) next.buried.push(action.card);
      else {
        const recipient = players === 2 ? 1 - turn : (turn + 1 + next.exchanged) % players;
        next.hands[recipient] = sortHand([...next.hands[recipient], action.card]);
        if (recipient === 0) next.receivedCard = action.card;
      }
      next.exchanged++;
      if (next.receivedCard) next.phase = 'received-card';
      else if (next.exchanged === 2) next.phase = 'contract';
      break;
    }
    case 'acknowledge-card':
      next.receivedCard = null;
      next.phase = next.exchanged === 2 ? 'contract' : 'exchange';
      break;
    case 'contract':
      next.contract = action.amount;
      next.phase = 'contract-confirmed';
      break;
    case 'start-play':
      next.phase = 'play';
      break;
    case 'bomb': {
      const bombs = next.bombs ??= Array(players).fill(0);
      const penalized = bombMode === 'single-paid' || bombs[turn] > 0;
      bombs[turn]++;
      const changes = next.scores.map((score, player) =>
        penalized && player !== turn && score < next.threshold ? 60 : 0);
      next.hands = next.hands.map(() => []);
      recordRound(next, changes, true);
      break;
    }
    case 'play':
      removeCard(next.hands[turn], action.card);
      if (turn === 0) next.receivedCard = null;
      if (action.meld) {
        next.trump = suitOf(action.card);
        next.roundPoints[turn] += marriages[next.trump];
      }
      next.trick.push({ player: turn, card: action.card, meld: action.meld });
      next.phase = next.trick.length === players ? 'trick' : 'play';
      next.turn = next.phase === 'trick' ? winningPlay(next.trick, next.trump).player : after(turn);
      break;
    case 'collect': {
      next.roundPoints[turn] += next.trick.reduce((sum, play) => sum + value(play.card), 0);
      next.tricksWon[turn]++;
      next.tricks.push({ winner: turn, cards: next.trick });
      next.trick = [];
      next.phase = 'play';
      if (!next.hands[turn].length) {
        if (!next.pagat) {
          next.roundPoints[turn] += [...next.buried, ...next.musiks.flat()].reduce((sum, card) => sum + value(card), 0);
        }
        scoreRound(next);
      }
      break;
    }
    case 'next': return deal(next, after(next.dealer), random);
  }
  return next;
}

function removeCard(hand, card) {
  hand.splice(hand.indexOf(card), 1);
}

function scoreRound(state) {
  const changes = state.roundPoints.map((total, player) => {
    if (player === state.bidder) return total >= state.contract ? state.contract : -state.contract;
    if (state.pagat) return Math.round(total / 5) * 5;
    return state.scores[player] >= state.threshold ? 0 : Math.round(total / 10) * 10;
  });
  recordRound(state, changes);
}

function recordRound(state, changes, bomb = false) {
  state.scores = state.scores.map((total, i) => total + changes[i]);
  state.history.push({
    bidder: state.bidder, contract: state.contract ?? state.bid, points: state.roundPoints.slice(),
    changes, bomb, tricks: state.tricks
  });
  const reached = state.scores.flatMap((score, i) => score >= 1000 ? [i] : []);
  state.winners = reached.includes(state.bidder) ? [state.bidder] :
    reached.filter(i => state.scores[i] === Math.max(...reached.map(player => state.scores[player])));
  state.phase = reached.length ? 'finished' : 'round';
}

function estimateContract(hand, players) {
  const pairs = suits.filter(suit => canMeld(hand, 'K' + suit))
    .sort((a, b) => marriages[b] - marriages[a]);
  const aces = hand.filter(card => rankOf(card) === 'A').length;
  let cardPoints = 0;
  for (const suit of suits) {
    if (hand.includes('A' + suit)) cardPoints += players === 3 ? 16 : 14;
    if (hand.includes('10' + suit)) {
      cardPoints += hand.includes('A' + suit) ? 11 : hand.includes('K' + suit) ? 6 : 3;
    }
  }
  if (!pairs.length) return cardPoints;
  // The declarer opens and can announce one marriage immediately. More
  // marriages require another lead with both cards still in hand.
  const firstTrump = pairs[0];
  const spareTrumps = hand.filter(card => suitOf(card) === firstTrump &&
    ['J', '9'].includes(rankOf(card))).length;
  const laterMarriage = [0, .12, .24, .38, .50][aces];
  return cardPoints + marriages[firstTrump] + 4 * spareTrumps +
    pairs.slice(1).reduce((sum, suit, i) => sum + marriages[suit] * laterMarriage / (i + 1), 0);
}

function exchangeChoice(hand) {
  const cost = card => value(card) + (canMeld(hand, card) ? 30 : 0);
  return hand.reduce((best, card) => cost(card) < cost(best) ? card : best);
}

function controlledTrumpPlan(hand, players) {
  let best = null;
  for (const suit of suits) {
    if (!['A', '10', 'K', 'Q'].every(rank => hand.includes(rank + suit))) continue;
    const sidePoints = suits.reduce((total, side) => {
      if (side === suit || !hand.includes('A' + side)) return total;
      return total + 11 + (hand.includes('10' + side) ? 10 : 0);
    }, 0);
    // At a two-player table the missing trumps may be in the kitty or discards.
    const trumpPoints = ranks.reduce((total, rank) =>
      total + (players === 3 || hand.includes(rank + suit) ? value(rank + suit) : 0), 0);
    // Keep a second marriage intact until the first trump and the side winners
    // have been cashed. The last announcement scores even if it loses the lead.
    const laterMeld = suits.filter(side => side !== suit && canMeld(hand, 'K' + side))
      .sort((a, b) => marriages[b] - marriages[a])[0];
    const points = marriages[suit] + sidePoints + trumpPoints + (marriages[laterMeld] ?? 0);
    if (!best || points > best.points) best = { suit, points, laterMeld };
  }
  return best;
}

function openingMeldPlan(state) {
  const hand = new Set(state.hands[state.turn]);
  const unavailable = new Set([...state.buried, ...state.tricks.flatMap(trick => trick.cards.map(play => play.card))]);
  const opposingValues = deck.filter(card => !hand.has(card) && !unavailable.has(card)).map(value).sort((a, b) => a - b);
  let best = null;
  for (const meldSuit of suits) {
    if (!hand.has('K' + meldSuit) || !hand.has('Q' + meldSuit)) continue;
    const winners = [];
    for (const suit of suits) {
      for (let rank = ranks.length - 1; rank >= 0; rank--) {
        const card = ranks[rank] + suit;
        if (unavailable.has(card)) continue;
        // Before there is trump, each uninterrupted run from the top wins
        // on lead. Stop before spending either card of the planned marriage.
        if (!hand.has(card) || (suit === meldSuit && ['K', 'Q'].includes(ranks[rank]))) break;
        winners.push(card);
      }
    }
    const ownPoints = winners.reduce((sum, card) => sum + value(card), 0);
    // Every trick won before the marriage also captures one opposing card.
    const opposingPoints = opposingValues.slice(0, winners.length).reduce((sum, points) => sum + points, 0);
    const points = state.roundPoints[state.turn] + ownPoints + opposingPoints + marriages[meldSuit];
    if (!best || points > best.points) best = { suit: meldSuit, points, winners };
  }
  return best;
}

function mediumContract(state, actions, fallback, random) {
  if (state.players !== 2 || state.scores[state.turn] + fallback.amount >= 1000) return fallback;
  const hand = state.hands[state.turn];
  const pairs = suits.filter(suit => canMeld(hand, 'K' + suit));
  // A second marriage is promising when the first can be backed by a long
  // trump suit. Check the raise against possible defenses before committing.
  if (pairs.length < 2 || !pairs.some(suit => hand.filter(card => suitOf(card) === suit).length >= 4 &&
    (hand.includes('A' + suit) || hand.includes('10' + suit)))) return fallback;
  const raises = actions.filter(action => action.amount > fallback.amount);
  return raises.length ? sampleAction(state, raises, random, { fallback, margin: 15 }) : fallback;
}

function forcedLossDiscards(state, actions) {
  if (state.trick.length !== state.players - 1) return actions;
  const winner = winningPlay(state.trick, state.trump).player;
  if (state.turn !== state.bidder && winner !== state.bidder) return actions;
  if (actions.some(({ card }) => winningPlay([...state.trick, { card, player: state.turn }], state.trump).player === state.turn)) {
    return actions;
  }
  // On an opponent's certain trick, keep the higher card in a suit if we can
  // give a lower one without breaking a marriage or losing a chance to void it.
  const hand = state.hands[state.turn];
  return actions.filter(({ card }) => !actions.some(({ card: other }) =>
    suitOf(other) === suitOf(card) && strength(other) < strength(card) && !canMeld(hand, other)));
}

export function computerAction(state, random = Math.random, bombMode = 'off', difficulty = 'medium', { deadline = Infinity } = {}) {
  const actions = legalActions(state, bombMode);
  const hand = state.hands[state.turn];
  if (difficulty === 'easy') {
    if (state.phase === 'bid') {
      return actions[1]?.amount <= (state.pagat ? 85 : 100) + 10 * hand.filter(card => rankOf(card) === 'A').length
        ? actions[1] : actions[0];
    }
    if (state.phase === 'play') {
      return actions.find(action => action.meld) ?? actions.reduce((best, action) =>
        value(action.card) < value(best.card) ? action : best);
    }
    if (state.phase === 'contract') return actions[0];
  }
  if (state.turn === state.bidder) {
    if (state.phase === 'contract') {
      const plan = controlledTrumpPlan(hand, state.players);
      const opening = state.players === 2 ? openingMeldPlan(state) : null;
      const securePoints = Math.max(plan?.points ?? 0, opening?.points ?? 0);
      if (actions[0].amount <= securePoints) {
        const needed = 1000 - state.scores[state.turn];
        const safe = actions.filter(action => action.amount <= securePoints);
        const winning = safe.find(action => action.amount >= needed);
        if (winning) return winning;
        const guaranteed = safe.at(-1);
        if (state.players === 2 && difficulty === 'hard') {
          // Compare higher contracts against the best guaranteed declaration.
          const candidates = actions.slice(safe.length - 1);
          if (candidates.length > 1) return sampleAction(state, candidates, random, { deadline });
        }
        return difficulty === 'medium' ? mediumContract(state, actions, guaranteed, random) : guaranteed;
      }
    } else if (state.phase === 'play' && !state.trick.length && state.roundPoints[state.turn] < state.contract) {
      const played = state.tricks.flatMap(trick => trick.cards);
      const ownCards = [...hand, ...played.filter(play => play.player === state.turn).map(play => play.card)];
      const plan = controlledTrumpPlan(ownCards, state.players);
      if (plan && plan.points >= state.contract) {
        if (!state.trump && !played.length) {
          return actions.find(action => action.meld && suitOf(action.card) === plan.suit);
        }
        if (state.trump === plan.suit) {
          const ownTrump = actions.filter(action => suitOf(action.card) === plan.suit)
            .sort((a, b) => strength(b.card) - strength(a.card))[0];
          if (ownTrump) return ownTrump;
          const cash = actions.find(({ card }) => rankOf(card) === 'A' ||
            (rankOf(card) === '10' && played.some(play => play.card === 'A' + suitOf(card))));
          if (cash) return cash;
          const secondMeld = actions.find(action => action.meld && suitOf(action.card) === plan.laterMeld);
          if (secondMeld) return secondMeld;
        }
      }
      if (state.players === 2 && !state.trump) {
        const opening = openingMeldPlan(state);
        if (opening && opening.points >= state.contract) {
          const winner = opening.winners[0];
          return actions.find(action => winner ? action.card === winner && !action.meld :
            action.meld && suitOf(action.card) === opening.suit);
        }
      }
    }
  }
  if (state.phase === 'play' && state.turn === state.bidder &&
    !state.trump && !state.trick.length && !state.tricks.length) {
    const meld = actions.filter(action => action.meld)
      .sort((a, b) => marriages[suitOf(b.card)] - marriages[suitOf(a.card)])[0];
    if (meld) {
      const suit = suitOf(meld.card);
      // Take a sure ace trick while leaving the marriage intact, with a
      // chance to draw the opposing ten before leading the king or queen.
      const ace = actions.find(action => action.card === 'A' + suit);
      if (ace && !hand.includes('10' + suit)) return ace;
    }
  }
  if (difficulty === 'hard' && actions.length > 1 && ['play', 'contract'].includes(state.phase)) {
    const candidates = state.phase === 'play' ? forcedLossDiscards(state, actions) : actions;
    return candidates.length === 1 ? candidates[0] : sampleAction(state, candidates, random, { deadline });
  }
  if (state.phase === 'bid' || state.phase === 'contract') {
    const estimate = estimateContract(hand, state.players);
    const riskMargin = state.players === 3 ? 20 : 12;
    if (state.phase === 'bid') {
      const nextBid = actions[1];
      // When the leading bid can win the match, contest it at the base limit
      // even with a weak hand. Above that limit, require the normal estimate.
      if (difficulty === 'hard' && nextBid?.amount <= baseBidCeiling &&
        state.scores[state.bidder] + state.bid >= 1000) return nextBid;
      return nextBid?.amount <= estimate - riskMargin ? nextBid : actions[0];
    }
    // Preserve a contract that can already win the match. A voluntary
    // increase needs extra headroom and advances in a single step.
    const minimum = actions[0];
    const needed = 1000 - state.scores[state.turn];
    if (minimum.amount >= needed) return minimum;
    const safe = actions.filter(action => action.amount <= estimate - 25 - riskMargin);
    if (minimum.amount < 120 && canMeld(hand, 'K♥') &&
      hand.filter(card => rankOf(card) === 'A').length >= 2) {
      // With no trump yet, two aces led in succession secure at least 22.
      const target = Math.min(120, needed);
      return mediumContract(state, actions, actions.find(action => action.amount >= target), random);
    }
    // A marriage can be announced on the opening lead. Its own ace
    // provides a second route to the extra ten even if that lead loses.
    const supportedRaise = actions[1] && suits.some(suit =>
      marriages[suit] >= minimum.amount &&
      canMeld(hand, 'K' + suit) && hand.includes('A' + suit) &&
      hand.some(card => suitOf(card) !== suit && ['A', '10'].includes(rankOf(card))));
    const fallback = safe.find(action => action.amount >= needed) ?? safe[1] ?? (supportedRaise ? actions[1] : minimum);
    return mediumContract(state, actions, fallback, random);
  }
  if (state.phase === 'musik') return actions[Math.floor(random() * actions.length)];
  if (state.phase === 'exchange') {
    const bomb = actions.find(action => action.type === 'bomb');
    const discard = exchangeChoice(hand);
    const pair = actions[0]?.type === 'bury-pair';
    const considersBomb = bomb && !state.bombs?.[state.turn];
    const retained = hand.filter(card => card !== discard);
    const secondDiscard = pair || considersBomb ? exchangeChoice(retained) : null;
    if (considersBomb) {
      removeCard(retained, secondDiscard);
      const melds = suits.filter(suit => canMeld(retained, 'K' + suit));
      const reliesOnTrump = state.players === 3 && melds.length === 1 &&
        !retained.some(card => rankOf(card) === 'A') &&
        retained.filter(card => suitOf(card) === melds[0]).length <= 4;
      const margin = reliesOnTrump ? 10 : 35;
      const penalty = bombMode === 'single-paid' ? 60 : 0;
      if (estimateContract(retained, state.players) + margin + penalty < state.bid) return bomb;
    }
    if (pair) {
      const picks = [discard, secondDiscard];
      return actions.find(action => action.type === 'bury-pair' && picks.includes(action.first) && picks.includes(action.second));
    }
    return { type: 'exchange', card: discard };
  }
  if (state.phase === 'play') {
    const meld = actions.filter(action => action.meld).sort((a, b) => marriages[suitOf(b.card)] - marriages[suitOf(a.card)]);
    if (meld.length) {
      const openingAces = actions.filter(action => rankOf(action.card) === 'A');
      const alreadyLed = state.tricks.length;
      if (state.turn === state.bidder && !state.trump && state.contract >= 120 &&
        suitOf(meld[0].card) === '♥' && alreadyLed < 2 && openingAces.length + alreadyLed >= 2 &&
        state.tricks.every(trick => trick.winner === state.turn && rankOf(trick.cards[0].card) === 'A')) {
        return openingAces[0];
      }
      return meld[0];
    }
    if (!state.trick.length && state.turn === state.bidder) {
      const played = new Set(state.tricks.flatMap(trick => trick.cards.map(play => play.card)));
      const winners = actions.filter(({ card }) =>
        ranks.slice(strength(card) + 1).every(rank => {
          const higher = rank + suitOf(card);
          return played.has(higher) || hand.includes(higher);
        }));
      const trumpWinners = winners.filter(({ card }) => suitOf(card) === state.trump);
      const hasLiveVoid = suits.some(suit => suit !== state.trump &&
        !hand.some(card => suitOf(card) === suit) && ranks.some(rank => !played.has(rank + suit)));
      const trumpPoints = trumpWinners.reduce((sum, { card }) => sum + value(card), 0);
      if (state.players === 3 && state.trump && hasLiveVoid && winners.length === trumpWinners.length &&
        trumpWinners.length > 0 && trumpWinners.length <= 3 &&
        state.roundPoints[state.turn] + trumpPoints < state.contract) {
        const sideCards = actions.filter(({ card }) => suitOf(card) !== state.trump);
        if (sideCards.length) {
          return sideCards.reduce((best, action) => value(action.card) < value(best.card) ? action : best);
        }
      }
      if (winners.length) {
        return winners.reduce((best, action) => value(action.card) > value(best.card) ? action : best);
      }
    }
    const teammate = state.players === 3 && state.turn !== state.bidder && state.trick.length &&
      winningPlay(state.trick, state.trump).player !== state.bidder;
    let candidates = actions;
    if (state.mustOvertake === false && state.trick.length && !teammate) {
      const overtakes = actions.filter(action => winningPlay(
        [...state.trick, { player: state.turn, card: action.card }], state.trump).player === state.turn);
      if (overtakes.length) candidates = overtakes;
    }
    return candidates.reduce((best, action) => {
      const cost = card => value(card) + (canMeld(hand, card) ? 20 : 0);
      return (teammate ? value(action.card) > value(best.card) : cost(action.card) < cost(best.card)) ? action : best;
    });
  }
  return actions[0];
}

function sampleAction(state, actions, random, { fallback, margin, deadline = Infinity } = {}) {
  const { turn, bidder, phase } = state;
  const opening = !state.tricks.length && !state.trick.length;
  const duel = state.players === 2 && !state.pagat;
  const solveContract = phase === 'play' && turn === bidder && state.roundPoints[turn] < state.contract &&
    (opening || duel && state.hands[turn].length <= 9);
  const knownBuried = turn === bidder ? state.buried : [];
  const known = new Set([
    ...state.hands[turn], ...knownBuried, ...state.trick.map(play => play.card),
    ...state.tricks.flatMap(trick => trick.cards.map(play => play.card))
  ]);
  const missing = deck.filter(card => !known.has(card));
  const totals = actions.map(() => 0);
  const risky = new Set();
  let samples = 0;
  // Sample deals using only visible cards and the size of each hidden pile.
  for (let attempt = 0; samples < 12 && attempt < (solveContract ? 72 : 12); attempt++) {
    if (samples && performance.now() >= deadline) break;
    if (!missing.length && samples) break;
    const unknown = shuffle(random).filter(card => !known.has(card));
    const hands = state.hands.map((hand, player) => player === turn ? hand : unknown.splice(0, hand.length));
    const buried = turn === bidder ? knownBuried : unknown.splice(0, state.buried.length);
    const musiks = state.musiks.map(pile => unknown.splice(0, pile.length));
    if (unknown.length || hands.reduce((total, hand) => total + hand.length, 0) !==
      state.hands.reduce((total, hand) => total + hand.length, 0)) return fallback ?? computerAction(state, random);
    const deal = { ...state, hands, buried, musiks, history: [] };
    if (solveContract && !opening && !consistentDuelDefense(deal)) continue;
    // In Pagat a known kitty card the bidder no longer holds or has buried
    // was passed to the defender, so it cannot be in the unopened kitty.
    if (solveContract && state.pagat && musiks.some(pile => pile.some(card => state.shownMusik?.includes(card)))) continue;
    samples++;
    const solved = solveContract ? solveDefense(deal, actions, opening ? 200_000 : 10_000) : null;
    actions.forEach((action, index) => {
      if (risky.has(action)) return;
      let simulated = applyAction(deal, action);
      while (['contract-confirmed', 'play', 'trick'].includes(simulated.phase)) {
        simulated = applyAction(simulated, computerAction(simulated, random));
      }
      if (margin != null) {
        if (simulated.roundPoints[turn] < action.amount + margin) risky.add(action);
        return;
      }
      if (solveContract) {
        const earned = simulated.roundPoints[turn];
        // A completed search is stronger evidence than a single rollout.
        const success = solved ? Number(solved[index]) : Number(earned >= state.contract) * .5;
        totals[index] += success + earned / 10000;
        return;
      }
      const { changes } = simulated.history[0];
      totals[index] += changes[turn] - (turn === bidder
        ? Math.max(...changes.filter((_, player) => player !== turn))
        : changes[bidder]);
      if (phase === 'play') totals[index] += simulated.roundPoints[turn] / 1000;
    });
    if (risky.size === actions.length) return fallback;
  }
  if (!samples) return fallback ?? computerAction(state, random);
  if (margin != null) {
    const safe = actions.filter(action => !risky.has(action));
    return safe.find(action => action.amount + state.scores[turn] >= 1000) ?? safe.at(-1) ?? fallback;
  }
  return actions[totals.indexOf(Math.max(...totals))];
}

function consistentDuelDefense(state) {
  const defender = 1 - state.bidder;
  const tricks = [...state.tricks.map(trick => trick.cards), state.trick];
  const hand = [...state.hands[defender], ...tricks.flat()
    .filter(play => play.player === defender).map(play => play.card)];
  let trump = null;
  for (const trick of tricks) {
    for (const [index, play] of trick.entries()) {
      if (play.player === defender) {
        const legal = legalCards(hand, trick.slice(0, index), trump, state.mustTrump, state.mustOvertake);
        if (!legal.includes(play.card) || play.meld && !canMeld(hand, play.card)) return false;
        removeCard(hand, play.card);
      }
      if (play.meld) trump = suitOf(play.card);
    }
  }
  return true;
}

const cardIndex = new Map(deck.map((card, index) => [card, index]));
const cardPoints = deck.map(value);
const cardSuits = deck.map(card => suits.indexOf(suitOf(card)));
const suitMasks = suits.map((_, suit) => ((1 << ranks.length) - 1) << (suit * ranks.length));
const marriageMasks = suits.map((suit) => (1 << cardIndex.get('K' + suit)) | (1 << cardIndex.get('Q' + suit)));
const marriagePoints = suits.map(suit => marriages[suit]);
const winningReplies = [-1, 0, 1, 2, 3].map(trump => deck.map((_, card) =>
  (suitMasks[cardSuits[card]] & ~((1 << (card + 1)) - 1)) |
  (trump >= 0 && trump !== cardSuits[card] ? suitMasks[trump] : 0)));
const cardMask = card => 1 << cardIndex.get(card);

function solveDefense(state, actions, budget) {
  const { bidder, players, mustTrump = true, mustOvertake = true } = state;
  const talonPoints = state.pagat ? 0 : [...state.buried, ...state.musiks.flat()]
    .reduce((sum, card) => sum + value(card), 0);
  // Ownership stays fixed within one hypothetical deal. A 24-bit mask stores
  // all remaining cards without copying the hands at each search node.
  const owner = [];
  const handMasks = state.hands.map((hand, player) => hand.reduce((mask, card) => {
    owner[cardIndex.get(card)] = player;
    return mask | cardMask(card);
  }, 0));
  for (const { card, player } of state.trick) owner[cardIndex.get(card)] = player;
  const memo = new Map();

  function canMake(remaining, turn, trump, first, second, needed, pointsLeft) {
    if (needed <= 0) return true;
    const hand = remaining & handMasks[turn];
    if (!hand) return turn === bidder && talonPoints >= needed;
    const trickCode = (first + 1) * (deck.length + 1) + second + 1;
    const key = ((trickCode * (suits.length + 1) + trump + 1) * players + turn) * (1 << deck.length) + remaining;
    const bounds = memo.get(key);
    if (bounds) {
      if (needed <= bounds.made) return true;
      if (needed >= bounds.missed) return false;
    }
    if (pointsLeft < needed) {
      const bidderHand = remaining & handMasks[bidder];
      const availableMelds = marriageMasks.reduce((sum, pair, suit) =>
        sum + ((bidderHand & pair) === pair ? marriagePoints[suit] : 0), 0);
      if (pointsLeft + availableMelds < needed) return false;
    }
    if (budget-- <= 0) return null;

    let allowed = hand;
    let best = first;
    let higher;
    if (first >= 0) {
      if (second >= 0 && (winningReplies[trump + 1][first] & (1 << second))) best = second;
      higher = winningReplies[trump + 1][best];
      const follow = hand & suitMasks[cardSuits[first]];
      if (follow || mustTrump) {
        const trumps = trump >= 0 ? hand & suitMasks[trump] : 0;
        allowed = follow || trumps || hand;
        if (mustOvertake) allowed = (allowed & higher) || allowed;
      }
    }

    // Both defenders pursue the same goal: keep the declarer below contract.
    const attacking = turn === bidder;
    const nextTurn = (turn + 1) % players;
    let result = !attacking;
    while (allowed) {
      const bit = allowed & -allowed;
      allowed ^= bit;
      const card = 31 - Math.clz32(bit);
      const next = remaining ^ bit;
      let reply;
      if (first < 0) {
        const suit = cardSuits[card];
        const pair = marriageMasks[suit];
        if ((hand & pair) === pair && (bit & pair)) {
          reply = canMake(next, nextTurn, suit, card, -1,
            needed - (attacking ? marriagePoints[suit] : 0), pointsLeft);
        }
        if (reply !== null && reply !== attacking) {
          reply = canMake(next, nextTurn, trump, card, -1, needed, pointsLeft);
        }
      } else if (players === 3 && second < 0) {
        reply = canMake(next, nextTurn, trump, first, card, needed, pointsLeft);
      } else {
        const winner = higher & bit ? turn : owner[best];
        const trickPoints = cardPoints[first] + cardPoints[card] + (second < 0 ? 0 : cardPoints[second]);
        reply = canMake(next, winner, trump, -1, -1,
          needed - (winner === bidder ? trickPoints : 0), pointsLeft - trickPoints);
      }
      if (reply === null) return null;
      if (reply === attacking) {
        result = reply;
        break;
      }
    }

    const record = bounds ?? { made: 0, missed: Infinity };
    if (result) record.made = Math.max(record.made, needed);
    else record.missed = Math.min(record.missed, needed);
    memo.set(key, record);
    return result;
  }

  const results = [];
  for (const action of actions) {
    let game = applyAction(state, action);
    if (game.phase === 'trick') game = applyAction(game, { type: 'collect' });
    const needed = game.contract - game.roundPoints[bidder];
    if (game.phase !== 'play') {
      results.push(needed <= 0);
      continue;
    }
    const cards = game.hands.flat();
    const remaining = cards.reduce((mask, card) => mask | cardMask(card), 0);
    const outstanding = [...cards, ...game.trick.map(play => play.card)].reduce((sum, card) => sum + value(card), talonPoints);
    const first = cardIndex.get(game.trick[0]?.card) ?? -1;
    const second = cardIndex.get(game.trick[1]?.card) ?? -1;
    const makes = canMake(remaining, game.turn, suits.indexOf(game.trump), first, second, needed, outstanding);
    if (makes === null) return null;
    results.push(makes);
  }
  return results;
}
