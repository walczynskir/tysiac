import { featuredThemes, rewardProgress, rewards, themes } from './themes.js?v=1.4.5';
import { backupSchema, matchVariants, mergeProgress, parseBackup, progressCounts } from './profile.js?v=1.21.0';

const $ = id => document.getElementById(id);
const themeSlot = id => ({ herbal: 'sage', 'night-sky': 'navy' })[id] ?? id;

export function bindCollection({ prefs, t, getProgress, savedProgress, saveProfile, updateTheme, pause, resume, render }) {
  const selector = $('theme');
  const gallery = $('theme-gallery');
  const importDialog = $('confirm-import');
  const openImportConfirmation = GamesChestDialogWindow.mountConfirmation(importDialog);
  const paintProgressOverview = GamesChestProgressOverview.mount({
    trigger: $('my-progress'), dialog: $('progress-dialog'),
    metricsList: $('progress-metrics'),
    beforeOpen: pause, onClose: resume,
  });
  const reset = createStatisticsReset('games-chest-tysiac.statistics.v1', '#progress-dialog .gc-progress-overview__body',
    () => ({ ids: Object.keys(getProgress().results) }), renderProgress);
  const transfers = () => progressTransferStrings[prefs.language] ?? progressTransferStrings.en;
  const errors = () => preferencesTransferStrings[prefs.language] ?? preferencesTransferStrings.en;
  const themeAvailable = theme => themes.includes(theme) &&
    (!Object.hasOwn(rewards, theme) || getProgress().unlocked.includes(theme));
  const themeName = id => GamesChestThemeGallery.catalogue.name(themeSlot(id), prefs.language);
  window.GamesChestCoins?.configure({
    sky:()=>({available:themeAvailable('starry-sky'),reward:{...rewardProgress('starry-sky',getProgress().results),description:t('wins')}}),
    saved:()=>savedProgress()?.unlocked?.includes('starry-sky'),
    grant() {
      if (!themeAvailable('starry-sky')) { getProgress().unlocked.push('starry-sky'); saveProfile(); }
    },
    use:()=>updateTheme('starry-sky')
  });
  let pending;
  const updateThemeTrigger = GamesChestThemeGallery.mountTrigger(selector, { dialog: gallery, open: openGallery });

  function renderThemeControl() {
    updateThemeTrigger(themeName(prefs.theme), t('theme'));
  }

  function openGallery() {
    const { results } = getProgress();
    pause();
    GamesChestThemeGallery.open(gallery, {
      entries: themes.map(id => {
        const progress = Object.hasOwn(rewards, id) ? rewardProgress(id, results) : undefined;
        return {
          id, label: themeName(id), available: themeAvailable(id),
          reward: progress && { ...progress, description: t(progress.wins ? 'wins' : 'matches') }
        };
      }),
      featured: featuredThemes, current: prefs.theme, trigger: selector,
      preview: ({ id, label }) => GamesChestThemeGallery.frame('theme-preview.html?theme=' + id + '&v=1.16.2', label),
      choose: updateTheme, onClose: resume
    });
  }

  function renderProgress() {
    const { results, unlocked, variants = {} } = getProgress();
    const entries = reset.records(Object.entries(results));
    const counts = progressCounts(Object.fromEntries(entries));
    const rewardName = Object.keys(rewards).find(theme => !unlocked.includes(theme));
    const reward = rewardName && { ...rewardProgress(rewardName, results), name: themeName(rewardName) };
    const rewardIds = Object.keys(rewards);
    paintProgressOverview({
      language: prefs.language,
      primary: { kind: 'completed', count: counts.matches },
      rewards: {
        unlocked: rewardIds.filter(themeAvailable).length, total: rewardIds.length,
        next: reward && { ...reward, detail: t(reward.wins ? 'wins' : 'matches') }
      },
      metrics: () => {
        renderVariantStats(entries, variants);
        return Object.entries(counts).filter(([key, count]) => key !== 'abandoned' || count)
          .map(([key, count]) => [t(key), count]);
      }
    });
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
      ['import-note', labels[6]], ['restore', labels[8]]]) {
      $(id).textContent = label;
    }
  }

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
      const numbers = new Intl.NumberFormat(prefs.language);
      $('import-count').textContent = [
        t('matches') + ' ' + numbers.format(progressCounts(results).matches),
        transfers()[11] + ' ' + numbers.format(unlocked.length)
      ].join(' · ');
      pause();
      openImportConfirmation({ opener: $('import'), heading: transfers()[5], closeLabel: t('close') });
    } catch (error) {
      pending = undefined;
      report(errors()[{ game: 9, version: 10 }[error.code] ?? 8]);
    }
  };
  importDialog.addEventListener('close', () => {
    if (importDialog.returnValue === 'confirm' && pending) {
      const merged = mergeProgress(getProgress(), pending.progress);
      const { preferences, skipped } = GamesChestPreferences.resolveTheme(pending.preferences, prefs.theme,
        value => themes.includes(value), value => !Object.hasOwn(rewards, value) || merged.unlocked.includes(value));
      preferences.handLayout ??= prefs.handLayout;
      preferences.pace ??= prefs.pace;
      preferences.showAvatars ??= prefs.showAvatars;
      const saved = saveProfile(preferences, merged);
      if (saved) render();
      report(saved ? [transfers()[4], skipped && errors()[skipped === 'locked' ? 6 : 7]].filter(Boolean).join(' ')
        : errors()[12]);
    }
    pending = undefined;
    resume();
  });

  return { renderThemeControl, renderProgress, renderBackup };
}
