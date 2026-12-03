import { languages } from './locale.js';
import { earnedThemes, rewards } from './themes.js';

const isBoolean = value => typeof value === 'boolean';
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const outcomes = ['win', 'loss', 'draw', 'abandoned'];

export const profileKey = 'games-chest-tysiac.profile.v1';
export const backupSchema = {
  game: 'tysiac',
  languages,
  options: {
    threshold: value => [800, 900].includes(value),
    undoRedo: isBoolean,
    mustTrump: isBoolean,
    mustOvertake: isBoolean,
    limitBidding: isBoolean,
    difficulty: value => ['easy', 'medium', 'hard'].includes(value),
    bombMode: value => ['off', 'first-free', 'single-paid'].includes(value),
    trickHistory: isBoolean,
    newestScores: isBoolean,
    names: value => Array.isArray(value) && value.length === 3 &&
      value.every(name => typeof name === 'string' && Array.from(name).length <= 16)
  },
  validProgress: value => isObject(value) && Object.keys(value).length === 2 &&
    isObject(value.results) && Object.entries(value.results).every(([id, outcome]) =>
      /^[a-z0-9][a-z0-9-]{15,63}$/.test(id) && outcomes.includes(outcome)) &&
    Array.isArray(value.unlocked) && value.unlocked.every(theme => Object.hasOwn(rewards, theme)) &&
    new Set(value.unlocked).size === value.unlocked.length
};

export function mergeProgress(current, incoming) {
  const results = { ...incoming.results, ...current.results };
  return { results, unlocked: earnedThemes(results, [...current.unlocked, ...incoming.unlocked]) };
}

export function matchResult(game, started) {
  if (game.phase === 'finished') {
    if (game.winners.length !== 1) return 'draw';
    return game.winners[0] === 0 ? 'win' : 'loss';
  }
  return started ? 'abandoned' : null;
}

export function progressCounts(results) {
  const played = Object.values(results);
  const count = outcome => played.filter(value => value === outcome).length;
  const abandoned = count('abandoned');
  return { matches: played.length - abandoned, wins: count('win'), losses: count('loss') + abandoned,
    draws: count('draw'), abandoned };
}
