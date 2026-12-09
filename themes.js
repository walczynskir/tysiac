export const standardThemes = ['classic', 'porcelain', 'ink', 'ukraine', 'herbal', 'studio', 'aurora',
  'forma', 'energy', 'tangerine', 'night-sky'];

export const rewards = {
  garden: { goal: 1, wins: false },
  tropics: { goal: 1, wins: true },
  beach: { goal: 3, wins: false },
  'orange-grove': { goal: 3, wins: true },
  copper: { goal: 5, wins: true },
  'starry-sky': { goal: 10, wins: true }
};
export const featuredThemes = ['classic', 'porcelain', 'ink', 'ukraine'];
export const themes = [...standardThemes, ...Object.keys(rewards)];

const palettes = { garden: 'sage', herbal: 'sage', 'orange-grove': 'tangerine', 'starry-sky': 'night-sky' };

export function applyTheme(root, value, contrast = false) {
  root.dataset.theme = contrast ? 'contrast' : palettes[value] ?? value;
  const scene = !contrast && Object.hasOwn(rewards, value);
  root.dataset.gcPalette = contrast ? 'contrast' : ({ herbal: 'sage', 'night-sky': 'navy' })[value] ?? value;
  root.dataset.scenery = contrast ? 'contrast' : value === 'night-sky' ? 'navy' : value;
  if (scene) root.dataset.scenicReward = value;
  else delete root.dataset.scenicReward;
}

export function rewardProgress(theme, results) {
  const { goal, wins } = rewards[theme];
  const count = Object.values(results).filter(outcome => wins ? outcome === 'win' : outcome !== 'abandoned').length;
  return { goal, wins, count: Math.min(count, goal) };
}

export function earnedThemes(results, unlocked) {
  return Object.keys(rewards).filter(theme => {
    const { count, goal } = rewardProgress(theme, results);
    return unlocked.includes(theme) || count >= goal;
  });
}
