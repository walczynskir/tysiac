const translations = {
  en: {
    rules: 'The classic variants follow the rules described by {kurnik}. The additional two-player variant is based on the rules published by {pagat}.',
    shared: 'Shared interface components, color palettes and victory effects come from Games Chest UI.',
    icon: 'The “1000” logo used in the header, browser tab and app icons was created for this edition of Thousand.'
  },
  de: {
    rules: 'Die klassischen Varianten beruhen auf den bei {kurnik} beschriebenen Regeln. Die Regeln für die zusätzliche Variante für zwei Personen stammen von {pagat}.',
    shared: 'Gemeinsame Bedienelemente, Farbpaletten und Siegereffekte stammen aus Games Chest UI.',
    icon: 'Das „1000“-Logo im Spielkopf, im Browser-Tab und in den App-Symbolen wurde für diese Ausgabe von Tausend erstellt.'
  },
  es: {
    rules: 'Las variantes clásicas se basan en las reglas descritas en {kurnik}. La variante adicional para dos jugadores se basa en las reglas publicadas en {pagat}.',
    shared: 'Los elementos de interfaz, las paletas de colores y los efectos de victoria compartidos proceden de Games Chest UI.',
    icon: 'El logotipo «1000», que aparece en el encabezado, en la pestaña del navegador y en los iconos de la aplicación, se creó para esta edición de Mil.'
  },
  fr: {
    rules: 'Les variantes classiques s’appuient sur les règles décrites par {kurnik}. La variante supplémentaire à deux joueurs s’appuie sur les règles publiées par {pagat}.',
    shared: 'Les composants d’interface, les palettes de couleurs et les effets de victoire communs proviennent de Games Chest UI.',
    icon: 'Le logo « 1000 », utilisé dans l’en-tête, l’onglet du navigateur et les icônes de l’application, a été créé pour cette édition de Mille.'
  },
  it: {
    rules: 'Le varianti classiche si basano sulle regole descritte da {kurnik}. La variante aggiuntiva per due giocatori si basa sulle regole pubblicate da {pagat}.',
    shared: 'I componenti dell’interfaccia, le palette e gli effetti di vittoria condivisi provengono da Games Chest UI.',
    icon: 'Il logo «1000», presente nell’intestazione, nella scheda del browser e nelle icone dell’app, è stato creato per questa edizione di Mille.'
  },
  uk: {
    rules: 'Класичні варіанти спираються на правила, описані на сайті {kurnik}. Правила додаткового варіанта для двох гравців опубліковано на сайті {pagat}.',
    shared: 'Спільні елементи інтерфейсу, палітри й ефекти перемоги походять із Games Chest UI.',
    icon: 'Логотип «1000» у заголовку, на вкладці браузера та на піктограмах застосунку створено для цього видання гри «Тисяча».'
  },
  ar: {
    rules: 'تستند الصيغ الكلاسيكية إلى القواعد الموضّحة في موقع {kurnik}. وتستند الصيغة الإضافية للاعبين إلى القواعد المنشورة في موقع {pagat}.',
    shared: 'عناصر الواجهة المشتركة ولوحات الألوان وتأثيرات الفوز من Games Chest UI.',
    icon: 'صُمم شعار «1000» لهذا الإصدار من اللعبة، ويظهر في الترويسة وعلامة تبويب المتصفح وأيقونات التطبيق.'
  },
  hi: {
    rules: 'पारंपरिक रूप {kurnik} पर बताए गए नियमों पर आधारित हैं। दो खिलाड़ियों का अतिरिक्त रूप {pagat} पर प्रकाशित नियमों पर आधारित है।',
    shared: 'इंटरफ़ेस के साझा घटक, रंग-संयोजन और जीत के प्रभाव Games Chest UI से लिए गए हैं।',
    icon: 'हेडर, ब्राउज़र टैब और ऐप आइकन में दिखने वाला “1000” लोगो इस संस्करण के लिए बनाया गया है।'
  },
  'zh-Hans': {
    rules: '经典玩法以 {kurnik} 介绍的规则为基础。额外的双人玩法以 {pagat} 发布的规则为基础。',
    shared: '共用的界面组件、配色和胜利特效来自 Games Chest UI。',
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
      return part;
    }));
  }
}
