import { languages } from './locale.js';
import { earnedThemes, rewards } from './themes.js?v=1.4.5';

const isBoolean = value => typeof value === 'boolean';
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const outcomes = ['win', 'loss', 'draw', 'abandoned'];

export const profileKey = 'games-chest-tysiac.profile.v1';
export const matchVariants = { 'three-player': 'threePlayers', 'two-player': 'twoPlayers', pagat: 'pagatVariant' };

const lockedBackupSchema = {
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
    bombBidLimit: value => [null, 100, 120].includes(value),
    showAvatars: value => typeof value === 'boolean',
    pace: value => ['slow', 'normal', 'fast'].includes(value),
    handLayout: value => ['fan', 'rows'].includes(value),
    trickHistory: isBoolean,
    avatarEditingLocked: value => typeof value === 'boolean',
    newestScores: isBoolean,
    names: value => Array.isArray(value) && value.length === 3 &&
      value.every(name => typeof name === 'string' && Array.from(name).length <= 16)
  },
  validProgress: value => isObject(value) && Object.keys(value).length === (Object.hasOwn(value, 'variants') ? 3 : 2) &&
    isObject(value.results) && Object.entries(value.results).every(([id, outcome]) =>
      /^[a-z0-9][a-z0-9-]{15,63}$/.test(id) && outcomes.includes(outcome)) &&
    Array.isArray(value.unlocked) && value.unlocked.every(theme => Object.hasOwn(rewards, theme)) &&
    new Set(value.unlocked).size === value.unlocked.length &&
    (!Object.hasOwn(value, 'variants') || isObject(value.variants) &&
      Object.entries(value.variants).every(([id, variant]) => Object.hasOwn(value.results, id) &&
        typeof variant === 'string' && Object.hasOwn(matchVariants, variant)))
};

const { avatarEditingLocked, ...options } = lockedBackupSchema.options;
export const backupSchema = { ...lockedBackupSchema, options };
const { showAvatars, ...beforeAvatars } = lockedBackupSchema.options;
const { pace, ...beforePace } = beforeAvatars;
const { handLayout, ...beforeHandLayout } = beforePace;
const { avatarEditingLocked: ignored, ...previousOptions } = beforeHandLayout;
const { bombBidLimit, ...legacyOptions } = previousOptions;

export function parseBackup(text, backup) {
  for (const options of [backupSchema.options, lockedBackupSchema.options, beforeAvatars, beforePace, beforeHandLayout, previousOptions, legacyOptions]) {
    try {
      const restored = backup.parse(text, { ...backupSchema, options });
      delete restored.preferences.avatarEditingLocked;
      restored.preferences.bombBidLimit ??= null;
      return restored;
    } catch (error) {
      if (error.code !== 'invalid' || options === legacyOptions) throw error;
    }
  }
}

export function mergeProgress(current, incoming) {
  const results = { ...incoming.results, ...current.results };
  const variants = { ...current.variants };
  for (const [id, variant] of Object.entries(incoming.variants ?? {})) {
    if (!Object.hasOwn(variants, id) && results[id] === incoming.results[id]) variants[id] = variant;
  }
  const progress = { results, unlocked: earnedThemes(results, [...current.unlocked, ...incoming.unlocked]) };
  if (Object.keys(variants).length) progress.variants = variants;
  return progress;
}

export function matchVariant(game) {
  return game.pagat ? 'pagat' : game.players === 2 ? 'two-player' : 'three-player';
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
