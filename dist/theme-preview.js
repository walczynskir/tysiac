import { applyTheme, themes } from './themes.js?v=0.21.1';

const theme = new URLSearchParams(location.search).get('theme');
applyTheme(document.documentElement, themes.includes(theme) ? theme : 'classic');

for (const fan of document.querySelectorAll('.hand-fan')) {
  Array.from(fan.children).forEach((card, index) => {
    card.style.setProperty('--angle', (index - 2) * 7 + 'deg');
  });
}
