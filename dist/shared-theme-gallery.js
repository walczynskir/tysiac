/* Games supply their theme catalogue, eligibility and previews. */
(() => {
  const copy = {
    pl: ['Motywy', 'Więcej motywów…', 'Za osiągnięcia', 'Zamknij', 'Aktywny', 'Zablokowany', 'Odblokowany', 'Ukończone partie'],
    en: ['Themes', 'More themes…', 'Achievement rewards', 'Close', 'Active', 'Locked', 'Unlocked', 'Completed games'],
    de: ['Designs', 'Weitere Designs…', 'Belohnungen', 'Schließen', 'Aktiv', 'Gesperrt', 'Freigeschaltet', 'Abgeschlossene Partien'],
    es: ['Temas', 'Más temas…', 'Recompensas por logros', 'Cerrar', 'Activo', 'Bloqueado', 'Desbloqueado', 'Partidas completadas'],
    fr: ['Thèmes', 'Plus de thèmes…', 'Récompenses', 'Fermer', 'Actif', 'Verrouillé', 'Débloqué', 'Parties terminées'],
    it: ['Temi', 'Altri temi…', 'Premi per obiettivi', 'Chiudi', 'Attivo', 'Bloccato', 'Sbloccato', 'Partite completate'],
    uk: ['Теми', 'Більше тем…', 'Нагороди за досягнення', 'Закрити', 'Активна', 'Заблокована', 'Розблокована', 'Завершені партії'],
    ar: ['السمات', 'المزيد من السمات…', 'مكافآت الإنجازات', 'إغلاق', 'نشطة', 'مقفلة', 'مفتوحة', 'المباريات المكتملة'],
    hi: ['थीम', 'और थीम…', 'उपलब्धियों के इनाम', 'बंद करें', 'सक्रिय', 'बंद', 'खुली', 'पूरे हुए खेल'],
    zh: ['主题', '更多主题…', '成就奖励', '关闭', '使用中', '未解锁', '已解锁', '已完成的对局']
  };
  const labels = () => copy[document.documentElement.lang.split('-')[0]] ?? copy.en;
  const text = (tag, value, className) => {
    const element = document.createElement(tag);
    if (value) element.textContent = value;
    if (className) element.className = className;
    return element;
  };
  const mounted = new WeakMap();

  function mount(dialog) {
    dialog.classList.add('gc-theme-gallery');
    dialog.translate = false;
    const title = text('h2');
    title.id = dialog.id + '-title';
    dialog.setAttribute('aria-labelledby', title.id);
    const close = text('button', '×');
    close.autofocus = true;
    const form = text('form', '', 'gc-gallery-header');
    form.method = 'dialog';
    form.append(title, close);
    const ordinary = text('ul', '', 'gc-gallery-grid');
    const heading = text('h3');
    const rewards = text('ul', '', 'gc-gallery-grid');
    heading.id = dialog.id + '-reward-title';
    rewards.setAttribute('aria-labelledby', heading.id);
    dialog.replaceChildren(form, ordinary, heading, rewards);
    const view = { title, close, ordinary, heading, rewards };
    dialog.addEventListener('close', () => {
      view.ordinary.replaceChildren();
      view.rewards.replaceChildren();
      view.trigger?.focus({ preventScroll: true });
      view.onClose?.();
    });
    mounted.set(dialog, view);
    return view;
  }

  function open(dialog, { entries, featured = [], current, trigger, preview, choose, onClose }) {
    if (dialog.open) return;
    const view = mounted.get(dialog) ?? mount(dialog);
    Object.assign(view, { trigger, onClose });
    const [title, , rewardTitle, close, active, locked, unlocked] = labels();
    const number = new Intl.NumberFormat(document.documentElement.lang || 'en');
    view.title.textContent = title;
    view.heading.textContent = rewardTitle;
    view.close.setAttribute('aria-label', close);
    const ordinary = new Map(entries.filter(entry => !entry.reward).map(entry => [entry.id, entry]));
    const ordered = [...new Set([...featured, ...ordinary.keys()])].filter(id => ordinary.has(id));
    const rewards = entries.filter(entry => entry.reward).sort((a, b) => a.reward.goal - b.reward.goal);
    const tile = entry => {
      const row = text('li');
      const button = text('button', '', 'gc-gallery-tile');
      button.type = 'button';
      button.dataset.themeChoice = entry.id;
      button.setAttribute('aria-pressed', String(entry.id === current));
      if (entry.available === false) button.setAttribute('aria-disabled', 'true');
      const miniature = text('span', '', 'gc-gallery-preview');
      miniature.setAttribute('aria-hidden', 'true');
      miniature.append(preview(entry));
      button.append(miniature, text('strong', entry.label));
      if (entry.reward) {
        const { count, goal, description, extra } = entry.reward;
        const detail = text('small', entry.available === false ? locked : unlocked, 'gc-gallery-details');
        if (description) detail.append(text('span', description));
        if (Number.isFinite(count)) {
          detail.append(text('span', number.format(Math.min(count, goal)) + '/' + number.format(goal)));
          const progress = text('progress');
          progress.max = goal;
          progress.value = count;
          progress.setAttribute('aria-hidden', 'true');
          detail.append(progress);
        }
        if (extra) detail.append(text('span', extra));
        button.append(detail);
      } else if (entry.id === current) {
        button.append(text('small', active, 'gc-gallery-details'));
      }
      button.onclick = () => {
        if (entry.available === false) return;
        dialog.close();
        choose(entry.id);
      };
      row.append(button);
      return row;
    };
    view.ordinary.replaceChildren(...ordered.map(id => tile(ordinary.get(id))));
    view.rewards.replaceChildren(...rewards.map(tile));
    view.heading.hidden = view.rewards.hidden = !rewards.length;
    dialog.showModal();
  }

  function frame(src, title, sandbox = false) {
    const iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.title = title;
    iframe.tabIndex = -1;
    iframe.loading = 'lazy';
    iframe.inert = true;
    if (sandbox) iframe.setAttribute('sandbox', 'allow-scripts');
    return iframe;
  }

  function scene({ palette, image, layout, items, columns }) {
    const sample = text('span', '', 'gc-gallery-sample gc-gallery-' + layout);
    const sheet = [...document.styleSheets].find(sheet => sheet.href?.includes('/shared-palettes.css'));
    try {
      const rule = [...(sheet?.cssRules ?? [])].find(rule => rule.selectorText === ':root[data-theme="' + palette + '"]');
      if (rule) sample.style.cssText = rule.style.cssText;
    } catch { /* Local file previews can still display the sample. */ }
    if (image) sample.style.backgroundImage = 'url("' + image + '")';
    if (columns) sample.style.setProperty('--columns', columns);
    for (const value of items) {
      const item = text('span', typeof value === 'string' ? value : '');
      if (typeof value !== 'string') item.append(value);
      if (typeof value === 'string' && /[♦♥]/.test(value)) item.classList.add('red');
      sample.append(item);
    }
    return sample;
  }

  globalThis.GamesChestThemeGallery = { open, frame, scene, get more() { return labels()[1]; }, get completed() { return labels()[7]; } };
})();
