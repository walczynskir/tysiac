document.addEventListener('DOMContentLoaded', () => {
  const introduction = {
    pl: "W menu obok „+” wybierz grę dla dwóch lub trzech osób. Licytuj wynik rozdania, potem zagrywaj karty spod stołu i zbieraj punkty za lewy oraz meldunki. Wygrywa gracz, który osiągnie 1000 punktów zgodnie z regułami progu.",
    en: "Use the menu next to “+” to choose a two- or three-player game. Bid on the deal, then play cards below the table and score for tricks and marriages. Reach 1,000 points under the threshold rules to win.",
    de: "Wähle im Menü neben „+“ ein Spiel zu zweit oder zu dritt. Reize um das Spiel, spiele Karten unter dem Tisch aus und sammle Punkte mit Stichen und König-Dame-Paaren. Wer nach den Schwellenregeln 1.000 Punkte erreicht, gewinnt.",
    es: "En el menú junto a «+» elige una partida de dos o tres jugadores. Puja por la mano, juega cartas debajo de la mesa y suma puntos por bazas y matrimonios. Gana quien llegue a 1000 puntos según las reglas del umbral.",
    fr: "Dans le menu à côté de « + », choisissez une partie à deux ou trois. Enchérissez, jouez les cartes sous la table et marquez des points grâce aux plis et aux mariages. Gagnez en atteignant 1 000 points selon la règle du seuil.",
    it: "Nel menu accanto a «+» scegli una partita a due o tre. Fai un’offerta, gioca le carte sotto il tavolo e segna punti con prese e matrimoni. Per vincere raggiungi 1.000 punti rispettando la regola della soglia.",
    uk: "У меню біля «+» виберіть гру на двох або трьох. Торгуйтеся за результат роздачі, грайте картами під столом і набирайте очки за взятки та мар’яжі. Для перемоги наберіть 1000 очок за правилами порога.",
    ar: "اختر من القائمة بجوار «+» لعبة لشخصين أو ثلاثة. زايد على نتيجة الجولة، ثم العب البطاقات أسفل الطاولة واجمع النقاط من اللمّات وأزواج الملك والملكة. للوصول إلى الفوز، اجمع 1000 نقطة وفق قاعدة العتبة.",
    hi: "«+» के पास वाले मेनू से दो या तीन खिलाड़ियों का खेल चुनें। बोली लगाएँ, फिर मेज़ के नीचे से पत्ते खेलें। ट्रिक जीतकर और एक ही सूट की रानी-बादशाह की जोड़ी घोषित करके अंक पाएँ। सीमा के नियम के अनुसार 1000 अंक पर जीत होती है।",
    "zh-Hans": "用“+”旁的菜单选择两人或三人游戏。先叫分，再点桌下的牌出牌，通过赢墩和宣告同花色 K、Q 组合得分。按门槛规则达到 1000 分即可获胜。",
  };

  window.GamesChestWelcome.mount({
    game: "tysiac",
    destination: document.querySelector("dialog.shared-settings .settings-body"),
    getContent: language => introduction[language] ?? introduction.en,
  });
});
