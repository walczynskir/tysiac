import { createPlayerSeat } from './player-seat.js';

/** Physical places stay fixed in RTL. Provide either face nodes or a count of backs. */
export function createCardTableSeat({ place, cards = 0, pile, showCount = false, move, ...player }) {
  const seat = document.createElement('div');
  seat.dataset.gcCardSeat = place;
  if (showCount) seat.dataset.gcCount = '';
  if (move) {
    seat.dataset.gcMove = move.type;
    if (move.type === 'card' && ['♥', '♦', 'hearts', 'diamonds'].includes(move.suit)) seat.dataset.gcRed = '';
    player.status = move.label;
  }
  seat.append(createPlayerSeat({
    shortName: Array.from(player.name || '')[0],
    ...player, layout: 'grid', captionLayout: 'inline'
  }));
  if (move?.onInspect) {
    const status = seat.querySelector('.gc-player-seat__status');
    const caption = status.parentElement;
    caption.removeAttribute('aria-hidden');
    for (const child of caption.children) child.setAttribute('aria-hidden', 'true');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = status.className;
    button.textContent = move.label;
    button.setAttribute('aria-label', move.inspectLabel || move.label);
    button.setAttribute('aria-haspopup', 'dialog');
    button.onclick = move.onInspect;
    status.replaceWith(button);
  }
  const rack = document.createElement('div');
  rack.className = 'gc-card-table__rack';
  const fan = document.createElement('div');
  fan.className = 'gc-card-table__fan';
  fan.setAttribute('aria-hidden', 'true');
  const faces = Array.isArray(cards);
  const count = faces ? cards.length : cards;
  for (let i = 0; i < count; i++) {
    const card = faces ? cards[i] : document.createElement('span');
    if (!faces) card.className = 'gc-card-table__back';
    card.style.setProperty('--gc-fan-angle', (i - (count - 1) / 2) * 5 + 'deg');
    fan.append(card);
  }
  rack.append(fan);
  if (pile) rack.append(pile);
  if (!count && !pile) seat.dataset.gcEmptyRack = '';
  seat.append(rack);
  return seat;
}
