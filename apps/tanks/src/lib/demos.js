/**
 * The built-in demos and the default setup of a new match. Each demo is a game config (see game.js DEFAULT_CONFIG).
 */
import {PLAYER_COLORS} from "../game/tank.js";

/** Pure function. A human player entry. @example human("Pip", "ice") // {name: "Pip", color: "ice", ai: null} */
export const human = (name, color) => ({name, color, ai: null});

/** Pure function. A computer player entry. @example bot("Pop", "ember", "ace") // {name: "Pop", color: "ember", ai: "ace"} */
export const bot = (name, color, ai) => ({name, color, ai});

/** The settings a New match dialog starts from. */
export const DEFAULT_SETUP = {
  mode: "match", seed: "penguin", theme: "hills", rounds: 3, weaponsPer: 6, draft: true, unique: true, hp: 100, fuel: 120, timer: 30,
  wind: "normal", walls: "open", hint: true,
  players: [human("Pip", "ice"), bot("Pop", "ember", "veteran")],
};

/** The demos, in the order of the Demos menu and the start screen. `icon` is an mdi name; `label` is the tile word. */
export const DEMOS = [
  {
    id: "quick", label: "Quick match", icon: "mdi:flash",
    cfg: {...DEFAULT_SETUP, seed: "quick", rounds: 2, weaponsPer: 4, draft: false, timer: 0, players: [human("You", "ice"), bot("Cadet", "ember", "cadet")]},
  },
  {
    id: "four", label: "Four players", icon: "mdi:account-group",
    cfg: {...DEFAULT_SETUP, seed: "four", theme: "ruins", rounds: 2, weaponsPer: 4, draft: true, timer: 45, players: [human("Pip", "ice"), human("Pop", "ember"), human("Pep", "moss"), human("Pup", "gold")]},
  },
  {
    id: "sandbox", label: "Sandbox", icon: "mdi:test-tube",
    cfg: {...DEFAULT_SETUP, mode: "sandbox", seed: "sandbox", theme: "hills", timer: 0, draft: false, dummies: 2, players: [human("You", "ice")]},
  },
  {id: "puzzles", label: "Puzzles", icon: "mdi:puzzle", cfg: null},
  {
    id: "cave", label: "Cave duel", icon: "mdi:mountain",
    cfg: {...DEFAULT_SETUP, seed: "cave", theme: "caves", rounds: 3, weaponsPer: 5, draft: true, timer: 40, players: [human("You", "ice"), bot("Ace", "plum", "ace")]},
  },
  {
    id: "attract", label: "Watch two AIs", icon: "mdi:robot", hidden: true,
    cfg: {...DEFAULT_SETUP, seed: "attract", theme: "hills", rounds: 99, weaponsPer: 6, draft: false, timer: 0, players: [bot("Cadet", "ice", "cadet"), bot("Veteran", "ember", "veteran")]},
  },
];

/** AI choices for the player type dropdown: Human first, then the five levels. */
export const PLAYER_TYPES = [{value: "human", label: "Human"}, ...["rookie", "cadet", "veteran", "ace", "sniper"].map((value) => ({value, label: "AI " + value[0].toUpperCase() + value.slice(1)}))];

/** Wind setting choices. */
export const WIND_CHOICES = [{value: "none", label: "No wind"}, {value: "low", label: "Light wind"}, {value: "normal", label: "Normal wind"}, {value: "gale", label: "Gale"}];

/** Wall choices. */
export const WALL_CHOICES = [{value: "open", label: "Open edges"}, {value: "bounce", label: "Bouncy edges"}];

/**
 * Pure function. The first colour id not used by any player.
 *
 * @example freeColor([{color: "ice"}]) // "ember"
 */
export function freeColor(players) {
  return (PLAYER_COLORS.find((c) => !players.some((p) => p.color === c.id)) ?? PLAYER_COLORS[0]).id;
}
