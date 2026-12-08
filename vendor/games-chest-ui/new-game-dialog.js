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
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'gc-dialog-button gc-dialog-close gc-new-game-dialog__close';
    close.translate = false;
    header.append(close);
    const cancel = () => dialog.close('cancel');
    close.addEventListener('click', cancel);
    dismiss?.addEventListener('click', cancel);
    if (dismiss) dismiss.translate = false;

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
      initialFocus.focus({ preventScroll: true });
    };
  }

  globalThis.GamesChestNewGameDialog = Object.freeze({ mount });
})();
