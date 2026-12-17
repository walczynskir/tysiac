import { applyTheme, themes } from './themes.js?v=1.4.5';

const theme = new URLSearchParams(location.search).get('theme');
applyTheme(document.documentElement, themes.includes(theme) ? theme : 'classic');
document.querySelector('.gc-theme-preview-scene').dataset.gcPalette = document.documentElement.dataset.gcPalette;

for (const fan of document.querySelectorAll('.hand-fan')) {
  Array.from(fan.children).forEach((card, index) => {
    card.style.setProperty('--angle', (index - 2) * 7 + 'deg');
  });
}

const card = id => ({ id, rank: id.slice(0, -1), suit: id.at(-1) });
GamesChestCardTrick.render(document.querySelector('.trick'), [
  { place: 'west', card: card('Q♥') }, { place: 'east', card: card('A♥') },
  { place: 'south', card: card('K♥') }
], { seats: 3 });
GamesChestCardHand.render(document.querySelector('.hand'), ['9♣','10♦','J♠','K♣','A♥'].map(card));
