export function bindSettingsDialog(dialog, opener) {
  dialog.querySelector('.settings-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => opener.focus({ preventScroll: true }));
  dialog.querySelectorAll('.setting-info').forEach(button => {
    const description = dialog.ownerDocument.getElementById(button.getAttribute('aria-controls'));
    button.addEventListener('click', () => {
      description.hidden = !description.hidden;
      button.setAttribute('aria-expanded', String(!description.hidden));
    });
  });
}
