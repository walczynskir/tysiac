import { translate } from './locale.js';

const translations = {
  en: {
    title: 'Credits and licenses',
    author: 'The project was developed by {authorName}.',
    rules: 'The classic variants follow the rules described by {kurnik}. The additional two-player variant is based on the rules published by {pagat}.',
    shared: 'Shared interface components, color palettes and victory effects come from Games Chest UI. The theme artwork comes from Eight Aces. See the {eightAces} for its sources.',
    eightAces: 'Eight Aces credits and licenses',
    icon: 'The “1000” logo used in the header, browser tab and app icons was created for this edition of Thousand.'
  },
  de: {
    title: 'Mitwirkende und Lizenzen',
    author: '{authorName} hat das Projekt entwickelt.',
    rules: 'Die klassischen Varianten beruhen auf den bei {kurnik} beschriebenen Regeln. Die Regeln für die zusätzliche Variante für zwei Personen stammen von {pagat}.',
    shared: 'Gemeinsame Bedienelemente, Farbpaletten und Siegereffekte stammen aus Games Chest UI. Die Illustrationen der Designs wurden aus Acht Asse übernommen. Ihre Herkunft ist unter {eightAces} dokumentiert.',
    eightAces: '„Mitwirkende und Lizenzen“ von Acht Asse',
    icon: 'Das „1000“-Logo im Spielkopf, im Browser-Tab und in den App-Symbolen wurde für diese Ausgabe von Tausend erstellt.'
  },
  es: {
    title: 'Créditos y licencias',
    author: '{authorName} desarrolló el proyecto.',
    rules: 'Las variantes clásicas se basan en las reglas descritas en {kurnik}. La variante adicional para dos jugadores se basa en las reglas publicadas en {pagat}.',
    shared: 'Los elementos de interfaz, las paletas de colores y los efectos de victoria compartidos proceden de Games Chest UI. Las ilustraciones de los temas proceden de Ocho ases. Sus fuentes figuran en los {eightAces}.',
    eightAces: 'créditos y licencias de Ocho ases',
    icon: 'El logotipo «1000», que aparece en el encabezado, en la pestaña del navegador y en los iconos de la aplicación, se creó para esta edición de Mil.'
  },
  fr: {
    title: 'Crédits et licences',
    author: '{authorName} a développé le projet.',
    rules: 'Les variantes classiques s’appuient sur les règles décrites par {kurnik}. La variante supplémentaire à deux joueurs s’appuie sur les règles publiées par {pagat}.',
    shared: 'Les composants d’interface, les palettes de couleurs et les effets de victoire communs proviennent de Games Chest UI. Les illustrations des thèmes proviennent de Huit as. Leurs sources figurent dans les {eightAces}.',
    eightAces: 'crédits et licences de Huit as',
    icon: 'Le logo « 1000 », utilisé dans l’en-tête, l’onglet du navigateur et les icônes de l’application, a été créé pour cette édition de Mille.'
  },
  it: {
    title: 'Crediti e licenze',
    author: '{authorName} ha sviluppato il progetto.',
    rules: 'Le varianti classiche si basano sulle regole descritte da {kurnik}. La variante aggiuntiva per due giocatori si basa sulle regole pubblicate da {pagat}.',
    shared: 'I componenti dell’interfaccia, le palette e gli effetti di vittoria condivisi provengono da Games Chest UI. Le illustrazioni dei temi provengono da Otto assi. Le fonti sono indicate nei {eightAces}.',
    eightAces: 'crediti e licenze di Otto assi',
    icon: 'Il logo «1000», presente nell’intestazione, nella scheda del browser e nelle icone dell’app, è stato creato per questa edizione di Mille.'
  },
  uk: {
    title: 'Автори й ліцензії',
    author: 'Проєкт розробив {authorName}.',
    rules: 'Класичні варіанти спираються на правила, описані на сайті {kurnik}. Правила додаткового варіанта для двох гравців опубліковано на сайті {pagat}.',
    shared: 'Спільні елементи інтерфейсу, палітри й ефекти перемоги походять із Games Chest UI. Ілюстрації тем запозичено з гри «Вісім тузів». Їхні джерела наведено на сторінці {eightAces}.',
    eightAces: '«Автори й ліцензії» гри «Вісім тузів»',
    icon: 'Логотип «1000» у заголовку, на вкладці браузера та на піктограмах застосунку створено для цього видання гри «Тисяча».'
  },
  ar: {
    title: 'المساهمون والتراخيص',
    author: 'طوّر المشروع {authorName}.',
    rules: 'تستند الصيغ الكلاسيكية إلى القواعد الموضّحة في موقع {kurnik}. وتستند الصيغة الإضافية للاعبين إلى القواعد المنشورة في موقع {pagat}.',
    shared: 'عناصر الواجهة المشتركة ولوحات الألوان وتأثيرات الفوز من Games Chest UI. ورسوم المظاهر مأخوذة من لعبة «ثمانية آسات». ترد مصادرها في صفحة {eightAces}.',
    eightAces: 'المساهمين والتراخيص للعبة «ثمانية آسات»',
    icon: 'صُمم شعار «1000» لهذا الإصدار من اللعبة، ويظهر في الترويسة وعلامة تبويب المتصفح وأيقونات التطبيق.'
  },
  hi: {
    title: 'श्रेय और लाइसेंस',
    author: 'यह परियोजना {authorName} ने विकसित की।',
    rules: 'पारंपरिक रूप {kurnik} पर बताए गए नियमों पर आधारित हैं। दो खिलाड़ियों का अतिरिक्त रूप {pagat} पर प्रकाशित नियमों पर आधारित है।',
    shared: 'इंटरफ़ेस के साझा घटक, रंग-संयोजन और जीत के प्रभाव Games Chest UI से लिए गए हैं। थीम के चित्र आठ इक्के से लिए गए हैं। उनके स्रोत {eightAces} पेज पर दिए गए हैं।',
    eightAces: 'आठ इक्के के श्रेय और लाइसेंस',
    icon: 'हेडर, ब्राउज़र टैब और ऐप आइकन में दिखने वाला “1000” लोगो इस संस्करण के लिए बनाया गया है।'
  },
  'zh-Hans': {
    title: '制作人员与许可',
    author: '本项目由 {authorName} 开发。',
    rules: '经典玩法以 {kurnik} 介绍的规则为基础。额外的双人玩法以 {pagat} 发布的规则为基础。',
    shared: '共用的界面组件、配色和胜利特效来自 Games Chest UI。主题插画来自《八张王牌》，来源详见{eightAces}。',
    eightAces: '《八张王牌》的制作人员与许可页面',
    icon: '页眉、浏览器标签页和应用图标上的“1000”标志专为此版本设计。'
  }
};

const language = document.documentElement.lang;
const copy = translations[language];
if (copy) {
  for (const node of document.querySelectorAll('[data-credits]')) {
    const parts = new Map([...node.querySelectorAll('[data-credit-part]')]
      .map(part => [part.dataset.creditPart, part]));
    const translation = copy[node.dataset.credits].split(/\{(\w+)\}/);
    node.replaceChildren(...translation.map((text, index) => {
      if (index % 2 === 0) return text;
      const part = parts.get(text);
      if (copy[text]) part.textContent = copy[text];
      return part;
    }));
  }
  document.title = `${translate('title', language)} · ${copy.title}`;
}
