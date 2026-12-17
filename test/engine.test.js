import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyAction, computerAction, deck, legalActions, legalCards, startMatch } from '../dist/engine.js';

test('classic two-player game buries two distinct cards together and can resume a legacy partial discard', () => {
  let game = startMatch(2, 900, () => .5);
  for (const action of [{ type: 'pass' }, { type: 'musik', index: 0 }, { type: 'take-musik' }]) {
    game = applyAction(game, action);
  }
  const { turn } = game;
  const [first, second] = game.hands[turn];
  assert.equal(legalActions(game).filter(action => action.type === 'bury-pair').length, 66);
  assert.throws(() => applyAction(game, { type: 'bury-pair', first, second: first }), /Illegal action/);
  assert.throws(() => applyAction(game, { type: 'bury-pair', first, second: game.hands[1 - turn][0] }), /Illegal action/);
  const discarded = applyAction(game, { type: 'bury-pair', first, second });
  assert.equal(discarded.phase, 'contract');
  assert.equal(discarded.exchanged, 2);
  assert.deepEqual(discarded.buried, [first, second]);
  assert.deepEqual(discarded.hands[1 - turn], game.hands[1 - turn]);
  assert.equal(discarded.hands[turn].length, 10);
  assert.equal(game.hands[turn].length, 12);
  assert.equal(applyAction(game, computerAction(game)).phase, 'contract');

  const legacy = structuredClone(game);
  legacy.hands[turn].shift();
  legacy.buried.push(first);
  legacy.exchanged = 1;
  assert.deepEqual(applyAction(legacy, { type: 'exchange', card: second }), discarded);
});

test('Pagat uses nine-card hands, five-point bids and a discard followed by a transfer', () => {
  let game = startMatch(2, 900, () => .9, true, true, 'medium', undefined, true);
  assert.deepEqual(game.hands.map(hand => hand.length), [9, 9]);
  assert.deepEqual(game.musiks.map(pile => pile.length), [3, 3]);
  assert.equal(legalActions(game)[1].amount, 90);
  for (const action of [{ type: 'pass' }, { type: 'musik', index: 0 }, { type: 'take-musik' }]) {
    game = applyAction(game, action);
  }
  assert.equal(game.bid, 85);
  assert.ok(!legalActions(game).some(action => action.type === 'bomb'));
  game = applyAction(game, legalActions(game)[0]);
  assert.equal(game.buried.length, 1);
  game = applyAction(game, legalActions(game)[0]);
  assert.deepEqual(game.hands.map(hand => hand.length), [10, 10]);
  const excluded = [...game.buried, ...game.musiks[0]];
  while (game.phase !== 'round') game = applyAction(game, computerAction(game));
  assert.equal(game.tricks.length, 10);
  assert.ok(game.tricks.every(trick => trick.cards.every(({ card }) => !excluded.includes(card))));
  const points = { 9: 0, J: 2, Q: 3, K: 4, 10: 10, A: 11 };
  const captured = game.tricks.flatMap(trick => trick.cards);
  const meldPoints = { '♥': 100, '♦': 80, '♣': 60, '♠': 40 };
  assert.equal(game.roundPoints.reduce((a, b) => a + b, 0), captured.reduce((total, { card, meld }) =>
    total + points[card.slice(0, -1)] + (meld ? meldPoints[card.at(-1)] : 0), 0));
});

test('opening ace can draw the opposing ten before the diamond marriage', () => {
  let game = { ...startMatch(3), phase: 'play', contract: 100, turn: 1, bidder: 1,
    hands: [['10♦', 'A♥'], ['A♦', 'K♦', 'Q♦', '9♦'], ['J♣', 'K♥']] };
  const ace = { type: 'play', card: 'A♦', meld: false };
  assert.deepEqual(computerAction(game), ace);
  assert.deepEqual(computerAction(game, Math.random, 'off', 'hard'), ace);
  game = applyAction(game, ace);
  for (let i = 0; i < 3; i++) game = applyAction(game, legalActions(game)[0]);
  assert.equal(game.roundPoints[1], 23);
  assert.equal(computerAction(game).meld, true);
});

test('four top diamonds and ace-ten of hearts secure a contract of 130', () => {
  const hand = ['A♦', '10♦', 'K♦', 'Q♦', 'A♥', '10♥', 'Q♥', '10♣'];
  const unseen = deck.filter(card => !hand.includes(card));
  // Check layouts with the two enemy trumps together and split.
  for (const shift of [0, 5, 6, 8]) {
    const cards = [...unseen.slice(shift), ...unseen.slice(0, shift)];
    let game = { ...startMatch(3), phase: 'contract', turn: 1, bidder: 1, bid: 100,
      hands: [cards.slice(0, 8), hand, cards.slice(8)], musiks: [] };
    assert.deepEqual(computerAction(game, Math.random, 'off', 'hard'), { type: 'contract', amount: 130 });
    game = applyAction(game, computerAction(game));
    assert.equal(game.contract, 130);
    game = applyAction(game, { type: 'start-play' });
    const opening = computerAction(game);
    assert.equal(opening.meld, true);
    assert.ok(opening.card.endsWith('♦'));
    for (let step = 0; game.roundPoints[1] < 130 && step < 32; step++) {
      game = applyAction(game, game.turn === 1 ? computerAction(game) : legalActions(game)[0]);
    }
    assert.ok(game.roundPoints[1] >= 131);
  }
});

test('medium two-player declarer bids 130 with four top diamonds and two side aces', () => {
  const hand = ['A♦', '10♦', 'K♦', 'Q♦', 'A♥', 'Q♥', '9♥', 'A♠', 'J♠', 'J♣'];
  const unseen = deck.filter(card => !hand.includes(card) && card !== 'J♦' && card !== '9♦');
  // Neither missing trump is guaranteed to be in the opponent's hand.
  for (const pagat of [false, true]) {
    let game = { ...startMatch(2), pagat, phase: 'contract', turn: 1, bidder: 1, bid: 100,
      hands: [unseen.slice(0, 10), hand], buried: pagat ? ['J♦'] : ['J♦', '9♦'],
      musiks: [pagat ? ['9♦', ...unseen.slice(10)] : unseen.slice(10)] };
    const declaration = computerAction(game);
    assert.deepEqual(declaration, { type: 'contract', amount: 130 });
    let seed = 5;
    const random = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    assert.deepEqual(computerAction(game, random, 'off', 'hard'),
      { type: 'contract', amount: pagat ? 135 : 140 });
    assert.deepEqual(computerAction({ ...game, scores: [0, 875] }, random, 'off', 'hard'),
      { type: 'contract', amount: pagat ? 125 : 130 });
    game = applyAction(applyAction(game, declaration), { type: 'start-play' });
    for (let step = 0; step < 30 && game.roundPoints[1] < 130; step++) {
      game = applyAction(game, game.turn === 1 ? computerAction(game) : legalActions(game)[0]);
    }
    assert.ok(game.roundPoints[1] >= 130);
  }
});

test('medium counts a second marriage after cashing the spades and side aces', () => {
  const hand = ['A♦', 'Q♦', 'K♦', 'J♦', 'A♠', 'K♠', 'Q♠', 'J♠', '10♠', 'A♣'];
  const opponent = ['A♥', '10♥', 'K♥', 'J♥', '10♣', 'K♣', 'J♣', '9♠', '9♦', '10♦'];
  const missing = deck.filter(card => !hand.includes(card) && !opponent.includes(card));
  let game = { ...startMatch(2), phase: 'contract', turn: 1, bidder: 1, bid: 110,
    hands: [opponent, hand], buried: missing.slice(0, 2), musiks: [missing.slice(2)], scores: [0, 830] };
  const declaration = computerAction(game);
  assert.deepEqual(declaration, { type: 'contract', amount: 170 });
  game = applyAction(applyAction(game, declaration), { type: 'start-play' });
  while (game.phase !== 'finished' && game.phase !== 'round') {
    const options = legalActions(game);
    const action = game.turn === 1 ? computerAction(game) :
      options.find(option => option.card !== '10♦') ?? options[0];
    game = applyAction(game, action);
  }
  const melds = game.tricks.flatMap(trick => trick.cards).filter(play => play.meld);
  assert.deepEqual(melds.map(play => play.card.at(-1)), ['♠', '♦']);
  assert.ok(game.roundPoints[1] >= 170);
  assert.equal(game.history.at(-1).changes[1], 170);
});

test('hard can declare 140 with a diamond marriage and three aces after the kitty', () => {
  const hand = ['K♠', '10♣', 'K♣', 'A♣', 'J♦', 'Q♦', 'K♦', 'A♦', 'K♥', 'A♥'];
  const opponent = ['9♠', 'Q♠', 'A♠', '9♣', 'J♣', 'Q♣', '9♦', '10♦', 'Q♥', '10♥'];
  const missing = deck.filter(card => !hand.includes(card) && !opponent.includes(card));
  const game = { ...startMatch(2), phase: 'contract', turn: 1, bidder: 1, bid: 100,
    hands: [opponent, hand], buried: missing.slice(0, 2), musiks: [missing.slice(2)], scores: [440, 380] };
  let seed = 1;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  assert.deepEqual(computerAction(game, random, 'off', 'hard'), { type: 'contract', amount: 140 });
});

test('medium raises a promising two-marriage contract after conservative simulations', () => {
  const hand = ['10♠', 'K♠', 'Q♠', 'K♣', 'Q♦', 'A♦', 'J♥', 'Q♥', 'K♥', '10♥'];
  const opponent = ['9♠', 'J♠', 'A♠', 'Q♣', '10♣', 'A♣', '9♦', '10♦', '9♥', 'A♥'];
  const missing = deck.filter(card => !hand.includes(card) && !opponent.includes(card));
  let game = { ...startMatch(2), phase: 'contract', turn: 1, bidder: 1, bid: 100,
    hands: [opponent, hand], buried: missing.slice(0, 2), musiks: [missing.slice(2)], scores: [560, 600] };
  let seed = 1;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const declaration = computerAction(game, random);
  assert.deepEqual(declaration, { type: 'contract', amount: 170 });
  game = applyAction(applyAction(game, declaration), { type: 'start-play' });
  for (let step = 0; step < 30 && game.phase !== 'round'; step++) {
    game = applyAction(game, computerAction(game, random));
  }
  assert.equal(game.history.at(-1).changes[1], 170);
  assert.equal(game.tricks.flatMap(trick => trick.cards).filter(play => play.meld).length, 2);
});

test('medium secures 150 by cashing five winners before announcing hearts', () => {
  const hand = ['K♠', 'A♠', 'K♣', '10♣', 'A♣', 'Q♦', 'A♦', 'J♥', 'Q♥', 'K♥'];
  const opponent = ['J♠', 'Q♠', '10♠', 'J♣', 'Q♣', '9♦', 'J♦', '10♦', '10♥', 'A♥'];
  const missing = deck.filter(card => !hand.includes(card) && !opponent.includes(card));
  let game = { ...startMatch(2), phase: 'contract', turn: 1, bidder: 1, bid: 100,
    hands: [opponent, hand], buried: missing.slice(0, 2), musiks: [missing.slice(2)], scores: [500, 480] };
  const declaration = computerAction(game);
  assert.deepEqual(declaration, { type: 'contract', amount: 150 });
  game = applyAction(applyAction(game, declaration), { type: 'start-play' });
  for (const card of ['A♠', 'A♣', '10♣', 'K♣', 'A♦']) {
    const lead = computerAction(game);
    assert.deepEqual(lead, { type: 'play', card, meld: false });
    game = applyAction(game, lead);
    game = applyAction(game, legalActions(game)[0]);
    game = applyAction(game, { type: 'collect' });
    assert.equal(game.turn, 1);
  }
  const meld = computerAction(game);
  assert.equal(meld.meld, true);
  game = applyAction(game, meld);
  assert.equal(game.trump, '♥');
  assert.ok(game.roundPoints[1] >= 150);
});

test('computer can raise the contract by ten with a heart marriage, its ace and a side ten', () => {
  const game = { ...startMatch(3), phase: 'contract', turn: 0, bidder: 0, bid: 100,
    hands: [['A♥', 'K♥', 'Q♥', '10♣', 'J♣', 'J♠', '9♠', '9♦'], [], []] };
  assert.deepEqual(computerAction(game), { type: 'contract', amount: 110 });
  game.hands[0][0] = 'A♠';
  assert.deepEqual(computerAction(game), { type: 'contract', amount: 100 });
});

test('computer uses a free bomb with a club marriage and little strength outside trump', () => {
  const game = { ...startMatch(3), phase: 'exchange', turn: 1, bidder: 1, exchanged: 0,
    hands: [[], ['K♣', 'Q♣', '10♣', 'J♣', 'K♠', 'Q♥', '10♦', 'J♦', '9♠', '9♦'], []] };
  assert.deepEqual(computerAction(game, Math.random, 'first-free'), { type: 'bomb' });
  assert.equal(computerAction(game, Math.random, 'single-paid').type, 'exchange');
  assert.equal(computerAction(game, Math.random, 'off').type, 'exchange');
  for (const difficulty of ['easy', 'medium', 'hard']) {
    assert.equal(computerAction({ ...game, bid: 110, bombBidLimit: 100 }, Math.random, 'first-free', difficulty).type, 'exchange');
    assert.equal(computerAction({ ...game, bid: 130, bombBidLimit: 120 }, Math.random, 'first-free', difficulty).type, 'exchange');
    assert.deepEqual(computerAction({ ...game, bid: 120, bombBidLimit: 120 }, Math.random, 'first-free', difficulty), { type: 'bomb' });
  }
});

test('hard can account for defense on the first lead without reading hidden cards', () => {
  const game = {
    ...startMatch(2), phase: 'play', turn: 1, bidder: 1, contract: 100,
    hands: [
      ['9♣', 'K♣', 'A♣', '9♦', 'J♦', 'Q♦', 'A♦', 'J♥', 'K♥', 'A♥'],
      ['J♠', 'Q♠', 'K♠', 'J♣', 'Q♣', '10♣', 'K♦', '10♦', 'Q♥', '10♥']
    ],
    buried: ['10♠', 'A♠'], musiks: [['9♠', '9♥']]
  };
  const pick = position => {
    let seed = 7;
    return computerAction(position, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    }, 'off', 'hard');
  };
  const meld = { type: 'play', card: 'Q♠', meld: true };
  assert.deepEqual(pick(game), meld);
  const differentHiddenCards = structuredClone(game);
  [differentHiddenCards.hands[0][0], differentHiddenCards.musiks[0][0]] =
    [differentHiddenCards.musiks[0][0], differentHiddenCards.hands[0][0]];
  assert.deepEqual(pick(differentHiddenCards), meld);
});

test('hard can announce the spade marriage after taking the first trick with the ace', () => {
  const game = {
    ...startMatch(2), phase: 'play', turn: 1, bidder: 1, bid: 100, contract: 100,
    hands: [
      ['10♠', 'K♣', '10♣', '9♦', 'K♦', '10♦', '9♥', 'Q♥', 'A♥'],
      ['Q♠', 'K♠', 'Q♣', 'A♣', 'J♦', 'Q♦', 'A♦', 'K♥', '10♥']
    ],
    buried: ['9♣', 'J♥'], musiks: [['9♠', 'J♣']], roundPoints: [0, 13],
    tricksWon: [0, 1],
    tricks: [{ winner: 1, cards: [
      { player: 1, card: 'A♠', meld: false }, { player: 0, card: 'J♠', meld: false }
    ] }]
  };
  const pick = position => {
    let seed = 3;
    return computerAction(position, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    }, 'first-free', 'hard');
  };
  const meld = { type: 'play', card: 'Q♠', meld: true };
  assert.deepEqual(pick(game), meld);
  const after = applyAction(game, meld);
  assert.equal(after.trump, '♠');
  assert.equal(after.roundPoints[1], 53);
  assert.deepEqual(legalActions(after), [{ type: 'play', card: '10♠', meld: false }]);

  const differentHiddenCards = structuredClone(game);
  differentHiddenCards.hands[0][8] = 'J♣';
  differentHiddenCards.musiks[0][1] = 'A♥';
  assert.deepEqual(pick(differentHiddenCards), meld);
});

test('declarer preserves three boss trumps to ruff when their card points cannot secure the contract', () => {
  const game = { ...startMatch(3), phase: 'play', turn: 1, bidder: 1, contract: 100, trump: '♣',
    roundPoints: [0, 60, 0], hands: [[], ['10♣', 'K♣', 'J♣', '9♦', 'K♦'], []],
    tricks: [{ cards: [{ card: 'A♣' }, { card: 'Q♣' }, { card: '9♣' }] }] };
  assert.deepEqual(computerAction(game), { type: 'play', card: '9♦', meld: false });
});

test('hard saves the ace when a lower heart can be discarded into the opponent’s trump trick', () => {
  const game = { ...startMatch(2), phase: 'play', turn: 1, bidder: 0, trump: '♣', contract: 140,
    hands: [['9♠', 'Q♠', 'K♠', '10♠', 'K♥', '10♥'], ['J♠', 'A♠', '9♦', '9♥', 'J♥', 'Q♥', 'A♥']],
    tricks: [
      { winner: 1, cards: [{ player: 0, card: 'Q♣', meld: true }, { player: 1, card: 'A♣' }] },
      { winner: 0, cards: [{ player: 1, card: 'A♦' }, { player: 0, card: 'J♣' }] },
      { winner: 0, cards: [{ player: 0, card: '10♣' }, { player: 1, card: '9♣' }] }
    ],
    trick: [{ player: 0, card: 'K♣' }], buried: ['J♦', 'Q♦'], musiks: [['K♦', '10♦']],
    roundPoints: [83, 14], tricksWon: [2, 1], scores: [500, 500] };
  let seed = 2;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  assert.ok(legalActions(game).some(action => action.card === 'A♥'));
  const discard = computerAction(game, random, 'off', 'hard');
  assert.deepEqual(discard, { type: 'play', card: '9♥', meld: false });
  let next = applyAction(applyAction(game, discard), { type: 'collect' });
  next = applyAction(next, { type: 'play', card: '10♥', meld: false });
  assert.deepEqual(legalActions(next).map(action => action.card), ['A♥']);
});

test('hard can still feed a teammate who has already won the trick', () => {
  const game = { ...startMatch(3), phase: 'play', turn: 2, bidder: 0, trump: '♣', contract: 140,
    hands: [[], [], ['9♥', 'A♥']],
    trick: [{ player: 0, card: 'K♠' }, { player: 1, card: 'A♠' }] };
  assert.equal(computerAction(game, Math.random, 'off', 'hard').card, 'A♥');
});

test('optional overtaking permits lower cards while preserving suit and trump obligations', () => {
  const trick = [{ player: 1, card: 'K♣' }, { player: 2, card: 'J♥' }];
  assert.deepEqual(legalCards(['9♣', 'A♣', 'A♥'], trick, null, true, false), ['9♣', 'A♣']);
  assert.deepEqual(legalCards(['9♥', 'A♥', '9♠'], trick, '♥'), ['A♥']);
  assert.deepEqual(legalCards(['9♥', 'A♥', '9♠'], trick, '♥', true, false), ['9♥', 'A♥']);
  const game = { ...startMatch(3, 900, Math.random, true, false),
    phase: 'play', turn: 0, bidder: 0, hands: [['9♣', 'A♣'], [], []],
    trick: [{ player: 1, card: 'K♣' }] };
  assert.equal(computerAction(game).card, 'A♣');
});

test('a lone queen does not inflate the computer’s bid or legal bidding limit', () => {
  const game = { ...startMatch(3), phase: 'bid', turn: 0, bid: 100,
    hands: [['Q♥', 'A♣', 'A♠', '10♣', '9♠', '9♦', 'J♦'], [], []] };
  assert.deepEqual(computerAction(game), { type: 'pass' });
  assert.equal(legalActions({ ...game, bid: 120 }).length, 1);
});

test('bidding limit follows the hand, with an optional 400 point ceiling', () => {
  for (const [players, pagat, step] of [[2, false, 10], [3, false, 10], [2, true, 5]]) {
    const game = { ...startMatch(players, 900, () => .5, true, true, 'medium', undefined, pagat),
      phase: 'bid', turn: 0, bidder: 1, bid: 110 };
    game.hands[0] = ['K♦', 'Q♦'];
    assert.deepEqual(legalActions(game).at(-1), { type: 'bid', amount: 200 });
    assert.throws(() => applyAction(game, { type: 'bid', amount: 200 + step }), /Illegal action/);
    game.hands[0].push('K♠', 'Q♠');
    assert.equal(legalActions(game).at(-1).amount, 240);
    game.hands[0] = ['Q♦'];
    assert.equal(legalActions(game).at(-1).amount, 120);
    const open = { ...game, limitBidding: false };
    assert.equal(legalActions(open)[1].amount, 110 + step);
    assert.equal(legalActions(open).at(-1).amount, 400);
    assert.equal(applyAction(open, { type: 'bid', amount: 400 }).bid, 400);
    assert.throws(() => applyAction(open, { type: 'bid', amount: 400 + step }), /Illegal action/);
    assert.equal(legalActions({ ...open, phase: 'contract' }).at(-1).amount, 400);
    assert.deepEqual(legalActions({ ...game, phase: 'contract', bid: 200 }), [{ type: 'contract', amount: 200 }]);
  }
  const legacy = startMatch(2);
  delete legacy.limitBidding;
  assert.equal(legalActions({ ...legacy, phase: 'bid', turn: 0, hands: [['Q♦'], []], bid: 110 }).at(-1).amount, 120);
  const unlimited = startMatch(2, 900, () => .5, true, true, 'medium', undefined, false, false);
  assert.equal(applyAction({ ...unlimited, phase: 'round' }, { type: 'next' }).limitBidding, false);
});

test('hard contests a match-winning bid at 120 even with a weak hand', () => {
  const game = { ...startMatch(2), phase: 'bid', turn: 1, bidder: 0, bid: 110,
    hands: [[], ['9♠', '10♠', 'K♠', '9♣', 'K♣', '9♦', 'J♦', 'K♦', '9♥', 'J♥']], scores: [890, 750] };
  assert.deepEqual(computerAction(game, Math.random, 'off', 'hard'), { type: 'bid', amount: 120 });
  assert.deepEqual(computerAction(game), { type: 'pass' });
  assert.deepEqual(computerAction({ ...game, scores: [880, 750] }, Math.random, 'off', 'hard'), { type: 'pass' });
  assert.deepEqual(computerAction({ ...game, bid: 120, limitBidding: false }, Math.random, 'off', 'hard'), { type: 'pass' });
  assert.deepEqual(computerAction({ ...game, bid: 110, pagat: true }, Math.random, 'off', 'hard'),
    { type: 'bid', amount: 115 });
});

for (const players of [2, 3]) {
  test(`${players} players complete a full deal and rotate the dealer`, () => {
    let game = startMatch(players, 900, () => .42);
    const dealer = game.dealer;
    assert.deepEqual(game.musiks.map(pile => pile.length), players === 2 ? [2, 2] : [3]);
    for (let steps = 0; game.phase !== 'round' && steps < 100; steps++) {
      game = applyAction(game, computerAction(game, () => .2));
    }
    assert.equal(game.phase, 'round');
    assert.ok(game.hands.every(hand => hand.length === 0));
    assert.equal(game.tricks.length, players === 2 ? 10 : 8);
    const meldPoints = game.tricks.flatMap(trick => trick.cards).filter(play => play.meld)
      .reduce((sum, play) => sum + ({ '♠': 40, '♣': 60, '♦': 80, '♥': 100 })[play.card.at(-1)], 0);
    assert.equal(game.roundPoints.reduce((a, b) => a + b, 0), 120 + meldPoints);
    assert.deepEqual(game.scores, game.history[0].changes);
    game = applyAction(game, { type: 'next' });
    assert.equal(game.dealer, (dealer + 1) % players);
    assert.equal(game.round, 2);
  });
}

test('follow suit before trump, and head the trick when possible', () => {
  const trick = [{ player: 0, card: 'K♠' }];
  assert.deepEqual(legalCards(['Q♠', '10♠', 'A♥'], trick, '♥'), ['10♠']);
  assert.deepEqual(legalCards(['K♣', '9♥'], trick, '♥'), ['9♥']);
  assert.deepEqual(legalCards(['Q♠', 'A♥'], trick, '♥'), ['Q♠']);
});

test('optional trumping allows discards only when void in the led suit', () => {
  const trick = [{ player: 1, card: 'K♠' }];
  const game = { ...startMatch(2, 900, Math.random, false),
    phase: 'play', turn: 0, trump: '♥', trick, hands: [['9♥', 'K♣'], []] };
  assert.deepEqual(legalActions(game).map(action => action.card), ['9♥', 'K♣']);
  assert.deepEqual(legalActions({ ...game, mustTrump: undefined }).map(action => action.card), ['9♥']);
  assert.deepEqual(legalCards(['Q♠', '10♠', 'A♥'], trick, '♥', false), ['10♠']);
});

test('threshold is inclusive for defenders and failed contracts still deduct points', () => {
  for (const threshold of [800, 900]) {
    const game = {
      ...startMatch(3, threshold, () => .1), phase: 'trick', turn: 1, bidder: 0, contract: 100,
      hands: [[], [], []], scores: [threshold, threshold, threshold - 10], musiks: [], buried: [],
      roundPoints: [70, 30, 0], trick: [{ player: 0, card: '9♣' }, { player: 1, card: 'A♣' }, { player: 2, card: 'J♣' }]
    };
    game.roundPoints[2] = 20;
    const played = applyAction(game, { type: 'collect' });
    assert.equal(played.scores[0], threshold - 100);
    assert.equal(played.scores[1], threshold);
    assert.equal(played.scores[2], threshold + 10);
  }
});

test('melding is optional when leading and turns the suit into trump', () => {
  const game = { ...startMatch(2), phase: 'play', turn: 0, hands: [['Q♥', 'K♥'], ['A♣', '9♥']] };
  const action = { type: 'play', card: 'Q♥', meld: true };
  assert.ok(legalActions(game).some(a => a.card === action.card && a.meld));
  const played = applyAction(game, action);
  assert.equal(played.trump, '♥');
  assert.equal(played.roundPoints[0], 100);
  assert.throws(() => applyAction(played, { ...action, card: '9♥' }), RangeError);
});

test('a successful contract has priority when several players finish at once', () => {
  const game = { ...startMatch(2), phase: 'trick', turn: 0, bidder: 0, contract: 100,
    hands: [[], []], scores: [900, 870], roundPoints: [100, 130], musiks: [], buried: [],
    trick: [{ player: 0, card: 'A♠' }, { player: 1, card: '9♠' }] };
  const played = applyAction(game, { type: 'collect' });
  assert.equal(played.phase, 'finished');
  assert.deepEqual(played.winners, [0]);
});

test('computer discounts extra marriages when it has no aces to regain the lead', () => {
  const game = { ...startMatch(3), phase: 'bid', turn: 0, bid: 200,
    hands: [['Q♥', 'K♥', 'Q♦', 'K♦', 'Q♣', 'K♣', '9♠'], [], []] };
  assert.deepEqual(computerAction(game), { type: 'pass' });
  assert.deepEqual(computerAction({ ...game, phase: 'contract', bid: 100 }),
    { type: 'contract', amount: 100 });
});

test('computer bids with a usable marriage and preserves a winning minimum contract', () => {
  const game = { ...startMatch(2), phase: 'bid', turn: 0, bid: 110,
    hands: [['Q♥', 'K♥', 'A♣', '10♣', 'A♠', '9♠', '9♦', 'J♠', 'J♣', 'J♦'], []] };
  assert.deepEqual(computerAction(game), { type: 'bid', amount: 120 });
  assert.deepEqual(computerAction({ ...game, phase: 'contract', bid: 120, scores: [890, 0] }),
    { type: 'contract', amount: 120 });
});

test('three-player bidding is cautious before the kitty and can raise with secured aces afterwards', () => {
  const game = { ...startMatch(3), phase: 'bid', turn: 0, bid: 120,
    hands: [['Q♥', 'K♥', 'A♣', '10♣', 'A♠', '9♠', 'J♦'], [], []] };
  assert.deepEqual(computerAction(game), { type: 'pass' });
  assert.deepEqual(computerAction({ ...game, phase: 'contract', bid: 100 }),
    { type: 'contract', amount: 120 });
  const strong = { ...game, phase: 'contract', bid: 100,
    hands: [['Q♥', 'K♥', 'A♣', '10♣', 'A♠', '10♠', 'A♦', '10♦'], [], []] };
  assert.deepEqual(computerAction(strong), { type: 'contract', amount: 120 });
});

test('declarer cashes two aces before announcing hearts with a contract of 120', () => {
  let game = { ...startMatch(3), phase: 'contract', turn: 0, bidder: 0, bid: 100,
    hands: [['A♣', 'A♠', 'Q♥', 'K♥', '10♦'], ['9♣', '9♠', 'A♥'], ['J♣', 'J♠', '10♥']] };
  game = applyAction(game, computerAction(game));
  assert.equal(game.contract, 120);
  assert.equal(game.phase, 'contract-confirmed');
  game = applyAction(game, { type: 'start-play' });
  for (const card of ['A♣', 'A♠']) {
    const lead = computerAction(game);
    assert.deepEqual(lead, { type: 'play', card, meld: false });
    game = applyAction(game, lead);
    for (let i = 0; i < 3; i++) game = applyAction(game, legalActions(game)[0]);
  }
  assert.ok(game.roundPoints[0] >= 22);
  const meld = computerAction(game);
  assert.equal(meld.meld, true);
  assert.equal(applyAction(game, meld).trump, '♥');
});

test('the highest bidder takes the kitty after the other players pass', () => {
  const start = startMatch(3, 900, () => .8);
  const eastLeads = applyAction(applyAction(start, { type: 'pass' }), { type: 'bid', amount: 110 });
  const eastWins = applyAction(eastLeads, { type: 'pass' });
  assert.equal(eastWins.phase, 'musik');
  assert.equal(eastWins.turn, 2);
  const humanWins = applyAction(applyAction(eastLeads, { type: 'bid', amount: 120 }), { type: 'pass' });
  assert.equal(humanWins.phase, 'musik');
  assert.equal(humanWins.turn, 0);
  assert.equal(humanWins.bid, 120);
});

test('bombs are tracked per player across deals, and repeated bombs award defenders below the threshold', () => {
  const game = { ...startMatch(3), phase: "exchange", exchanged: 0, turn: 0, bidder: 0, scores: [50, 890, 900] };
  assert.throws(() => applyAction(game, { type: 'bomb' }, Math.random, 'off'), RangeError);
  for (const state of [{ ...game, phase: 'musik' }, { ...game, exchanged: 1 }, { ...game, phase: 'contract' }]) {
    assert.throws(() => applyAction(state, { type: 'bomb' }), RangeError);
  }
  const first = applyAction(game, { type: 'bomb' });
  assert.deepEqual(first.scores, [50, 890, 900]);
  assert.deepEqual(first.bombs, [1, 0, 0]);
  assert.equal(first.history[0].bomb, true);
  const next = applyAction(first, { type: 'next' });
  assert.deepEqual(next.bombs, [1, 0, 0]);
  const repeated = applyAction({ ...next, phase: "exchange", exchanged: 0, turn: 0, bidder: 0 }, { type: 'bomb' });
  assert.deepEqual(repeated.bombs, [2, 0, 0]);
  assert.deepEqual(repeated.scores, [50, 950, 900]);
});

test('single paid bomb awards points immediately and is limited per player', () => {
  const game = { ...startMatch(3), phase: 'musik-revealed', turn: 0, bidder: 0, scores: [30, 60, 90] };
  const bomb = { type: 'bomb' };
  const first = applyAction(game, bomb, Math.random, 'single-paid');
  assert.deepEqual(first.scores, [30, 120, 150]);
  const next = { ...applyAction(first, { type: 'next' }), phase: 'musik-revealed' };
  assert.throws(() => applyAction({ ...next, turn: 0, bidder: 0 }, bomb, Math.random, 'single-paid'), RangeError);
  const secondPlayer = applyAction({ ...next, turn: 1, bidder: 1 }, bomb, Math.random, 'single-paid');
  assert.deepEqual(secondPlayer.bombs, [1, 1, 0]);
});

test('classic bomb limits use the winning bid both before and after taking the kitty', () => {
  const bomb = { type: 'bomb' };
  for (const players of [2, 3]) {
    for (const limit of [null, 100, 120]) {
      for (const bid of [100, 110, 120, 130]) {
        let game = startMatch(players, 900, () => .5, true, true, 'medium', 0, false, false, limit);
        if (bid > 100) game = applyAction(game, { type: 'bid', amount: bid });
        while (game.phase === 'bid') game = applyAction(game, { type: 'pass' });
        assert.equal(game.bid, bid);
        assert.equal(game.turn, game.bidder);
        assert.ok(!legalActions(game).some(action => action.type === 'bomb'));
        const revealed = applyAction(game, { type: 'musik', index: 0 });
        const taken = applyAction(revealed, { type: 'take-musik' });
        for (const state of [revealed, taken]) {
          const canBomb = limit === null || bid <= limit;
          assert.equal(legalActions(state).some(action => action.type === 'bomb'), canBomb);
          if (canBomb) {
            const ended = applyAction(state, bomb);
            assert.equal(ended.history.at(-1).bomb, true);
            assert.equal(applyAction(ended, { type: 'next' }).bombBidLimit, limit);
          } else assert.throws(() => applyAction(state, bomb), RangeError);
        }
      }
    }
  }
});

test('a saved match with no bomb limit keeps the unlimited rule', () => {
  const game = { ...startMatch(3), phase: 'exchange', exchanged: 0, turn: 0, bidder: 0, bid: 130 };
  delete game.bombBidLimit;
  assert.ok(legalActions(game).some(action => action.type === 'bomb'));
});
