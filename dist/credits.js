import { languages, translate } from './locale.js';

const labels = {
  pl: ['Autorzy i licencje', 'Zasady', 'Awatary', 'Ilustracje motywów'],
  en: ['Credits and licenses', 'Rules', 'Avatars', 'Theme artwork'],
  de: ['Mitwirkende und Lizenzen', 'Regeln', 'Avatare', 'Designillustrationen'],
  es: ['Créditos y licencias', 'Reglas', 'Avatares', 'Ilustraciones de temas'],
  fr: ['Crédits et licences', 'Règles', 'Avatars', 'Illustrations des thèmes'],
  it: ['Crediti e licenze', 'Regole', 'Avatar', 'Illustrazioni dei temi'],
  uk: ['Автори й ліцензії', 'Правила', 'Аватари', 'Ілюстрації тем'],
  ar: ['المساهمون والتراخيص', 'القواعد', 'الصور الرمزية', 'رسوم المظاهر'],
  hi: ['श्रेय और लाइसेंस', 'नियम', 'अवतार', 'थीम की चित्रकारी'],
  'zh-Hans': ['制作人员与许可', '规则', '头像', '主题插画']
};
const requested = new URLSearchParams(location.search).get('lang');
const language = languages.includes(requested) ? requested : 'pl';
document.documentElement.lang = language;
document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
const copy = labels[language];
for (const [index, node] of [...document.querySelectorAll('[data-credits]')].entries()) node.textContent = copy[index];
const name = translate('title', language);
document.title = name + ' · ' + copy[0];
document.getElementById('back').textContent = name;
