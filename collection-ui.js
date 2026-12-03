import { featuredThemes, rewardProgress, rewards, standardThemes, themes } from './themes.js';
import { backupSchema, matchVariants, mergeProgress, parseBackup, progressCounts } from './profile.js?v=0.24.0';

const $ = id => document.getElementById(id);
const themeKey = theme => theme === 'tropics' ? 'tropic' : theme;

export function bindCollection({ prefs, t, getProgress, saveProfile, updateTheme, pause, resume, render }) {
  const selector = $('theme');
  const gallery = $('theme-gallery');
  const progressDialog = $('progress-dialog');
  const importDialog = $('confirm-import');
  const reset = createStatisticsReset('games-chest-tysiac.statistics.v1', '#progress-dialog',
    () => ({ ids: Object.keys(getProgress().results) }), renderProgress);
  const transfers = () => progressTransferStrings[prefs.language] ?? progressTransferStrings.en;
  const errors = () => preferencesTransferStrings[prefs.language] ?? preferencesTransferStrings.en;
  const format = number => new Intl.NumberFormat(prefs.language).format(number);
  const themeAvailable = theme => themes.includes(theme) &&
    (!Object.hasOwn(rewards, theme) || getProgress().unlocked.includes(theme));
  let pending;
  let selectorSignature;

  function renderThemeSelect() {
    const values = [...new Set([...featuredThemes, prefs.theme]), 'gallery'];
    const signature = JSON.stringify([prefs.language, values, getProgress().unlocked]);
    if (signature !== selectorSignature) {
      selector.replaceChildren(...values.map(value => {
        const option = new Option(t(themeKey(value)), value);
        option.disabled = value !== 'gallery' && !themeAvailable(value);
        return option;
      }));
      selectorSignature = signature;
    }
    selector.value = prefs.theme;
  }

  function openGallery() {
    const { results } = getProgress();
    const tile = value => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.disabled = !themeAvailable(value);
      if (value === prefs.theme) button.setAttribute('aria-current', 'true');
      const thumbnail = document.createElement('span');
      thumbnail.className = 'theme-thumbnail';
      thumbnail.setAttribute('aria-hidden', 'true');
      const preview = document.createElement('iframe');
      preview.tabIndex = -1;
      preview.loading = 'lazy';
      preview.title = t(themeKey(value));
      preview.src = 'theme-preview.html?theme=' + value;
      thumbnail.append(preview);
      const label = document.createElement('strong');
      label.textContent = t(themeKey(value));
      button.append(thumbnail, label);
      if (Object.hasOwn(rewards, value)) {
        const detail = document.createElement('small');
        const { count, goal, wins } = rewardProgress(value, results);
        detail.textContent = [format(count) + '/' + format(goal), t(wins ? 'wins' : 'matches'),
          t(button.disabled ? 'locked' : 'unlocked')].join(' · ');
        button.append(detail);
      }
      button.onclick = () => {
        updateTheme(value);
        gallery.close();
      };
      row.append(button);
      return row;
    };
    $('gallery-ordinary').replaceChildren(...standardThemes.map(tile));
    $('gallery-rewards').replaceChildren(...Object.keys(rewards).map(tile));
    pause();
    gallery.showModal();
  }

  function renderProgress() {
    const { results, unlocked, variants = {} } = getProgress();
    const entries = reset.records(Object.entries(results));
    const counts = progressCounts(Object.fromEntries(entries));
    const rewardName = Object.keys(rewards).find(theme => !unlocked.includes(theme));
    const reward = rewardName && { ...rewardProgress(rewardName, results), name: t(themeKey(rewardName)) };
    GamesChestProgressBar(prefs.language, counts.matches, reward,
      () => Object.entries(counts).filter(([key, count]) => key !== 'abandoned' || count)
        .map(([key, count]) => [t(key), count]), true);
    if (progressDialog.open) renderVariantStats(entries, variants);
  }

  function renderVariantStats(entries, variants) {
    const groups = new Map(Object.keys(matchVariants).map(variant => [variant, []]));
    const unassigned = [];
    for (const entry of entries) {
      const group = groups.get(variants[entry[0]]) ?? unassigned;
      group.push(entry);
    }

    const numbers = new Intl.NumberFormat(prefs.language);
    const cards = [];
    for (const [variant, outcomes] of groups) {
      cards.push(createVariantStatsCard(t(matchVariants[variant]), outcomes, numbers, variant === 'three-player'));
    }
    if (unassigned.length) {
      cards.push(createVariantStatsCard(t('unknownVariant'), unassigned, numbers));
    }
    $('variant-stats').replaceChildren(...cards);
    $('variant-stats-note').hidden = !unassigned.length;
  }

  function createVariantStatsCard(label, entries, numbers, showDraws = false) {
    const card = document.createElement('section');
    card.className = 'points-variant variant-stats-card';
    const heading = document.createElement('h4');
    heading.textContent = label;
    const list = document.createElement('dl');
    const counts = progressCounts(Object.fromEntries(entries));
    const metrics = ['matches', 'wins', 'losses'];
    if (showDraws || counts.draws) metrics.push('draws');
    if (counts.abandoned) metrics.push('abandoned');
    for (const key of metrics) {
      const metric = document.createElement('div');
      const term = document.createElement('dt');
      term.textContent = t(key);
      const value = document.createElement('dd');
      value.textContent = numbers.format(counts[key]);
      metric.append(term, value);
      list.append(metric);
    }
    card.append(heading, list);
    return card;
  }

  function renderBackup() {
    const labels = transfers();
    for (const [id, label] of [['backup-title', labels[0]], ['export', labels[1]], ['import', labels[2]],
      ['backup-note', prefs.language === 'pl' ? labels[3].replace('nowy pasjans', 'nową partię') : labels[3]],
      ['import-title', labels[5]], ['import-note', labels[6]], ['restore', labels[8]]]) {
      $(id).textContent = label;
    }
  }

  $('my-progress').addEventListener('click', () => {
    pause();
    renderProgress();
  });
  progressDialog.addEventListener('close', resume);
  gallery.addEventListener('close', () => { selector.focus(); resume(); });
  selector.onchange = event => {
    const { value } = event.target;
    if (value === 'gallery') {
      selector.value = prefs.theme;
      openGallery();
    } else if (themeAvailable(value)) updateTheme(value);
  };

  const report = message => { $('backup-status').textContent = message; };
  $('export').onclick = () => {
    try {
      const contents = GamesChestBackup.stringify(prefs, getProgress(), backupSchema);
      const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'tysiac-backup.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      report('');
    } catch { report(errors()[13]); }
  };
  $('import').onclick = () => $('backup-file').click();
  $('backup-file').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > GamesChestBackup.maxBytes) { report(errors()[8]); return; }
    let contents;
    try { contents = await file.text(); } catch { report(errors()[11]); return; }
    try {
      pending = parseBackup(contents, GamesChestBackup);
      const { results, unlocked } = pending.progress;
      $('import-count').textContent = [
        t('matches') + ' ' + format(progressCounts(results).matches),
        transfers()[11] + ' ' + format(unlocked.length)
      ].join(' · ');
      importDialog.returnValue = '';
      pause();
      importDialog.showModal();
    } catch (error) {
      pending = undefined;
      report(errors()[{ game: 9, version: 10 }[error.code] ?? 8]);
    }
  };
  importDialog.addEventListener('close', () => {
    if (importDialog.returnValue === 'restore' && pending) {
      const merged = mergeProgress(getProgress(), pending.progress);
      const { preferences, skipped } = GamesChestPreferences.resolveTheme(pending.preferences, prefs.theme,
        value => themes.includes(value), value => !Object.hasOwn(rewards, value) || merged.unlocked.includes(value));
      const saved = saveProfile(preferences, merged);
      if (saved) render();
      report(saved ? [transfers()[4], skipped && errors()[skipped === 'locked' ? 6 : 7]].filter(Boolean).join(' ')
        : errors()[12]);
    }
    pending = undefined;
    resume();
  });

  return { renderThemeSelect, renderProgress, renderBackup };
}
