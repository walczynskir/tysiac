const copy = {
  pl: ['Ustawienia', 'Zamknij', 'Cofnij i Przywróć', 'Działa od razu', 'Informacje o opcji', 'Konfiguracja i postępy', 'Eksportuj kopię', 'Importuj kopię', 'Nie udało się zapisać ustawień.'],
  en: ['Settings', 'Close', 'Undo and Redo', 'Applies immediately', 'About this setting', 'Configuration and progress', 'Export backup', 'Import backup', 'Could not save your settings.'],
  de: ['Einstellungen', 'Schließen', 'Rückgängig und Wiederholen', 'Gilt sofort', 'Info zur Einstellung', 'Konfiguration und Fortschritt', 'Sicherung exportieren', 'Sicherung importieren', 'Einstellungen konnten nicht gespeichert werden.'],
  es: ['Ajustes', 'Cerrar', 'Deshacer y rehacer', 'Se aplica al instante', 'Información de la opción', 'Configuración y progreso', 'Exportar copia', 'Importar copia', 'No se pudieron guardar los ajustes.'],
  fr: ['Paramètres', 'Fermer', 'Annuler et rétablir', 'S’applique immédiatement', 'À propos de ce réglage', 'Configuration et progression', 'Exporter une copie', 'Importer une copie', 'Impossible d’enregistrer les paramètres.'],
  it: ['Impostazioni', 'Chiudi', 'Annulla e ripristina', 'Si applica subito', 'Informazioni sull’opzione', 'Configurazione e progressi', 'Esporta copia', 'Importa copia', 'Impossibile salvare le impostazioni.'],
  uk: ['Налаштування', 'Закрити', 'Скасування й повтор ходу', 'Діє відразу', 'Про це налаштування', 'Конфігурація та прогрес', 'Експортувати копію', 'Імпортувати копію', 'Не вдалося зберегти налаштування.'],
  ar: ['الإعدادات', 'إغلاق', 'التراجع والإعادة', 'يُطبّق فورًا', 'حول هذا الإعداد', 'الإعدادات والتقدم', 'تصدير نسخة احتياطية', 'استيراد نسخة احتياطية', 'تعذّر حفظ الإعدادات.'],
  hi: ['सेटिंग', 'बंद करें', 'चाल वापस लें और फिर करें', 'तुरंत लागू होता है', 'इस सेटिंग के बारे में', 'कॉन्फ़िगरेशन और प्रगति', 'बैकअप निर्यात करें', 'बैकअप आयात करें', 'सेटिंग सहेजी नहीं जा सकीं।'],
  'zh-Hans': ['设置', '关闭', '撤销与重做', '立即生效', '关于此设置', '配置与进度', '导出备份', '导入备份', '无法保存设置。']
};

export function bindSettingsDialog(dialog, opener, {
  restoreFocus = () => opener.focus({ preventScroll: true })
} = {}) {
  dialog.querySelector('.settings-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', restoreFocus);
  dialog.querySelectorAll('.setting-info').forEach(button => {
    const description = dialog.ownerDocument.getElementById(button.getAttribute('aria-controls'));
    button.addEventListener('click', () => {
      description.hidden = !description.hidden;
      button.setAttribute('aria-expanded', String(!description.hidden));
    });
  });
}

export function mountSettingsDialog(dialog, { opener, onOpen, restoreFocus, undoRedo, backupScope }) {
  const body = dialog.querySelector('.settings-body');
  const undo = body.querySelector('[data-gc-settings-undo]');
  const backupSection = body.querySelector('[data-gc-settings-backup]');
  const get = selector => dialog.querySelector(selector);
  const saveError = dialog.ownerDocument.createElement('p');
  saveError.className = 'settings-save-error';
  saveError.setAttribute('role', 'alert');
  saveError.hidden = true;
  body.prepend(saveError);

  if (undo) {
    undo.classList.add('setting-item');
    undo.innerHTML = `<div class="setting-row">
      <label for="undo-redo"><input id="undo-redo" type="checkbox">
        <span class="setting-caption"><span data-gc-settings-undo-label></span><small class="setting-timing"></small></span>
      </label>
      <button type="button" class="setting-info gc-dialog-button" aria-controls="undo-redo-note" aria-expanded="false">ⓘ</button>
    </div>
    <p id="undo-redo-note" class="setting-description" hidden></p>`;
    get('#undo-redo').addEventListener('change', event => undoRedo.write(event.target.checked));
  }

  let backup;
  if (backupSection) {
    backupSection.classList.add('settings-section');
    backupSection.setAttribute('aria-labelledby', 'backup-title');
    backupSection.innerHTML = `<h3 id="backup-title"></h3>
    <p class="settings-file-scope"></p>
    <div class="settings-backup-actions">
      <button id="export-preferences" type="button" class="gc-dialog-button"></button>
      <button id="import-preferences" type="button" class="gc-dialog-button"></button>
    </div>
    <input id="preferences-file" type="file" accept=".json,application/json" hidden>
    <p id="preferences-status" role="status"></p>`;
    backup = {
      exportButton: get('#export-preferences'),
      importButton: get('#import-preferences'),
      file: get('#preferences-file'),
      status: get('#preferences-status')
    };
  }

  bindSettingsDialog(dialog, opener, { restoreFocus });
  opener.addEventListener('click', () => {
    if (dialog.open) return;
    onOpen?.();
    saveError.hidden = true;
    dialog.showModal();
  });

  return {
    backup,
    render(language) {
      const [title, close, undoLabel, timing, info, backupTitle, exportLabel, importLabel, error] = copy[language] ?? copy.en;
      get('.settings-heading h2').textContent = title;
      get('.settings-close').setAttribute('aria-label', close);
      opener.setAttribute('aria-label', title);
      saveError.textContent = error;
      if (undo) {
        get('#undo-redo').checked = undoRedo.read();
        undo.querySelector('[data-gc-settings-undo-label]').textContent = undoLabel;
        undo.querySelector('.setting-timing').textContent = timing;
        undo.querySelector('.setting-info').setAttribute('aria-label', info);
        get('#undo-redo-note').textContent = undoRedo.description(language);
      }
      if (backup) {
        get('#backup-title').textContent = backupTitle;
        backupSection.querySelector('.settings-file-scope').textContent = backupScope(language);
        backup.exportButton.textContent = exportLabel;
        backup.importButton.textContent = importLabel;
      }
      return title;
    },
    showSaveResult(saved) {
      saveError.hidden = saved;
      if (!saved) saveError.scrollIntoView({ block: 'nearest' });
    }
  };
}
