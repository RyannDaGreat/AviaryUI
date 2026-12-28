// The game catalogue: one JSON file per game in src/data/games/ (written from the Flashpoint archive's records and the game's own credits).
import {gameUrl} from "../lib/urls.js";

export const GENRES = ["Tower defense", "Strategy", "Puzzle", "Platformer", "Physics", "Arcade", "Action", "Adventure", "Idle"];
const DECADE_LENGTH = 10;  // years: a decade is 2000-2009, 2010-2019

/**
 * Pure function. The decade label of a year.
 *
 * @example decadeOf(2008) // "2000s"
 * @example decadeOf(2013) // "2010s"
 */
export const decadeOf = year => `${Math.floor(year / DECADE_LENGTH) * DECADE_LENGTH}s`;

const modules = import.meta.glob("./games/*.json", {eager: true, import: "default"});

/** Every game, with its derived fields: decade, absolute-able paths, and a lowercase search text. */
export const GAMES = Object.values(modules)
  .map(game => ({
    ...game,
    decade: decadeOf(game.year),
    search: [game.title, game.series, ...game.authors, game.publisher, game.portal, game.genre, ...(game.tags ?? []), game.description].join(" ").toLowerCase(),
  }))
  .sort((a, b) => a.title.localeCompare(b.title));

export const BY_ID = Object.fromEntries(GAMES.map(game => [game.id, game]));
export const DECADES = [...new Set(GAMES.map(game => game.decade))].sort();
export const coverUrl = game => game.cover ? gameUrl(game.cover) : null;
