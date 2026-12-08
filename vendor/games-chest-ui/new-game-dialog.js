(() => {
  const labels = {
    pl: ['Zamknij', 'Anuluj'], en: ['Close', 'Cancel'], de: ['Schließen', 'Abbrechen'],
    es: ['Cerrar', 'Cancelar'], fr: ['Fermer', 'Annuler'], it: ['Chiudi', 'Annulla'],
    uk: ['Закрити', 'Скасувати'], ar: ['إغلاق', 'إلغاء'],
    hi: ['बंद करें', 'रद्द करें'], 'zh-Hans': ['关闭', '取消']
  };

  function mount(dialog) {
    const doc = dialog.ownerDocument;
    const header = dialog.querySelector('.gc-new-game-dialog__header');
    const title = header.querySelector('h2');
    if (!title.id) title.id = dialog.id + '-title';
    dialog.setAttribute('aria-labelledby', title.id);

    const dismiss = dialog.querySelector('[data-gc-dialog-cancel]');
    const actions = dialog.querySelector('.gc-new-game-dialog__actions');
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'gc-dialog-button gc-dialog-close gc-new-game-dialog__close';
    close.translate = false;
    header.append(close);
    const cancel = () => dialog.close('cancel');
    close.addEventListener('click', cancel);
    dismiss?.addEventListener('click', cancel);
    if (dismiss) dismiss.translate = false;

    function sizeActions() {
      if (!actions || !dialog.open) return;
      actions.style.removeProperty('--gc-new-dialog-action-width');
      actions.removeAttribute('data-gc-actions-compact');
      const buttons = actions.querySelectorAll(':scope > button:not([hidden])');
      const visibleButtons = [...buttons].filter(button => button.getBoundingClientRect().width);
      const measureWidth = () => Math.ceil(Math.max(0,
        ...visibleButtons.map(button => button.getBoundingClientRect().width)));
      const count = visibleButtons.length;
      const gap = parseFloat(getComputedStyle(actions).columnGap) || 0;
      const availableWidth = actions.getBoundingClientRect().width;
      const fitsRow = width => count * width + (count - 1) * gap <= availableWidth;
      let width = measureWidth();
      if (count > 1 && !fitsRow(width) &&
          visibleButtons.some(button => button.querySelector(':scope > [data-gc-action-compact]'))) {
        actions.setAttribute('data-gc-actions-compact', '');
        const compactWidth = measureWidth();
        if (fitsRow(compactWidth)) width = compactWidth;
        else actions.removeAttribute('data-gc-actions-compact');
      }
      actions.toggleAttribute('data-gc-actions-stacked', count > 1 && !fitsRow(width));
      if (width) actions.style.setProperty('--gc-new-dialog-action-width', width + 'px');
    }

    if (actions) {
      let frame;
      const refreshActions = () => {
        if (frame || !dialog.open) return;
        frame = requestAnimationFrame(() => { frame = undefined; sizeActions(); });
      };
      new ResizeObserver(refreshActions).observe(actions);
      new MutationObserver(refreshActions).observe(actions, {
        subtree: true, childList: true, characterData: true, attributeFilter: ['hidden']
      });
    }

    let trigger;
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      const previous = trigger;
      trigger = undefined;
      previous?.focus({ preventScroll: true });
    });

    return function open({ opener = doc.activeElement, initialFocus = dismiss ?? close } = {}) {
      if (dialog.open) return;
      trigger = opener;
      dialog.returnValue = 'cancel';
      const [closeLabel, cancelLabel] = labels[doc.documentElement.lang] ?? labels.en;
      close.setAttribute('aria-label', closeLabel);
      if (dismiss) dismiss.textContent = cancelLabel;
      const descriptions = [...dialog.querySelectorAll('[data-gc-dialog-description]:not([hidden])')]
        .map(element => element.id).filter(Boolean);
      if (descriptions.length) dialog.setAttribute('aria-describedby', descriptions.join(' '));
      else dialog.removeAttribute('aria-describedby');

      dialog.querySelector('[autofocus]')?.removeAttribute('autofocus');
      initialFocus.autofocus = true;
      dialog.showModal();
      sizeActions();
      doc.fonts?.ready.then(sizeActions);
      initialFocus.focus({ preventScroll: true });
    };
  }

  globalThis.GamesChestNewGameDialog = Object.freeze({ mount });
})();
