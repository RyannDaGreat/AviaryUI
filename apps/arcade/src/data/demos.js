// Hand-picked collections (the Demos menu). Each filters the library and features one game that plays at once in the theatre.
import {GAMES} from "./catalog.js";

/**
 * Pure function. Picks the first catalogue game whose title contains one of the wanted fragments (in the order listed), else the first game that passes the filter.
 *
 * @example pickFeatured([{title: "Vector TD"}, {title: "Onslaught"}], ["onslaught"]).title // "Onslaught"
 * @example pickFeatured([{title: "A"}], ["zzz"]).title // "A"
 */
export function pickFeatured(games, fragments) {
  for (const fragment of fragments) {
    const hit = games.find(game => game.title.toLowerCase().includes(fragment));
    if (hit) return hit;
  }
  return games[0];
}

const QUICK_MINUTES = 5;  // a "quick" game is one a session of which takes about this long or less (catalogue field `quick`)
const EARLY_END = 2008;  // the first Flash game era: before the iPhone's App Store (2008) became the place to look for games

/** @type {{id: string, title: string, blurb: string, icon: string, filter: (game: object) => boolean, prefer: string[]}[]} */
export const COLLECTIONS = [
  {id: "tower-defense", title: "Tower defense hall of fame", icon: "mdi:castle", prefer: ["onslaught", "vector td", "gemcraft"],
    blurb: "Waves, mazes, upgrades: the genre Flash made huge.", filter: game => game.genre === "Tower defense"},
  {id: "physics-toys", title: "Physics toys", icon: "mdi:atom", prefer: ["interactive buddy", "line rider"],
    blurb: "Poke, ragdoll, draw and watch things fall.", filter: game => game.genre === "Physics" || (game.tags ?? []).includes("toy")},
  {id: "quick", title: "Quick 5-minute games", icon: "mdi:timer-outline", prefer: ["achievement unlocked", "bowman"],
    blurb: `One sitting, about ${QUICK_MINUTES} minutes or less.`, filter: game => game.quick},
  {id: "early-flash", title: "The early years, to 2008", icon: "mdi:history", prefer: ["bowman", "desktop tower"],
    blurb: "Games from before the app stores, when the browser was the console.", filter: game => game.year <= EARLY_END},
  {id: "stories", title: "Stories and puzzles", icon: "mdi:book-open-variant", prefer: ["samorost", "breaking the bank"],
    blurb: "Adventures, role-playing games and puzzle rooms.", filter: game => ["Adventure", "Puzzle"].includes(game.genre)},
];

export const COLLECTION_BY_ID = Object.fromEntries(COLLECTIONS.map(collection => [collection.id, collection]));

/** Pure function. The games of a collection, in catalogue order. */
export const gamesIn = collection => GAMES.filter(collection.filter);

/** Pure function. The game a collection plays first. */
export const featuredOf = collection => pickFeatured(gamesIn(collection), collection.prefer);
