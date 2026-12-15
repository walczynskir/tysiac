import { applyTheme, themes } from './themes.js?v=1.4.5';

const theme = new URLSearchParams(location.search).get('theme');
applyTheme(document.documentElement, themes.includes(theme) ? theme : 'classic');
document.querySelector('.gc-theme-preview-scene').dataset.gcPalette = document.documentElement.dataset.gcPalette;

for (const fan of document.querySelectorAll('.hand-fan')) {
  Array.from(fan.children).forEach((card, index) => {
    card.style.setProperty('--angle', (index - 2) * 7 + 'deg');
  });
}
