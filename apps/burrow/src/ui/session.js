/**
 * Session: creating, loading and saving games, and moving between the title, loading and play screens. Commands that talk to the app state and the files.
 */
import {app, live, toast} from "./app.svelte.js";
import {generateWorldInWorker} from "../game/world/genClient.js";
import {Game} from "../game/core/game.js";
import {saveWorld, loadWorld, restoreGame, saveCharacter, loadCharacter, applyPlayerJSON} from "../game/core/save.js";
import {DEMOS} from "../game/demos.js";
import {saveBytes, openBytes} from "./files.js";
import {hashString} from "../game/rng.js";

const WORLD_FILE = {description: "Penguin Burrow world", extension: ".pbw"};
const CHARACTER_FILE = {description: "Penguin Burrow character", extension: ".pbc"};
const RANDOM_SEED_RANGE = 1e9;

/** Command. Run a long async job behind the loading screen; any error shows in the fatal dialog and returns to the title. */
async function withLoading(title, job) {
  app.screen = "loading";
  app.loading = {title, label: "Starting", index: 0, count: 1, fraction: 0};
  try {
    await job();
  } catch (e) {
    console.error(e);
    app.fatal = `${title} failed: ${e.message}`;
    app.screen = "title";
  }
}

/** Command. Progress callback for worldgen: updates the loading screen. */
const onProgress = (index, count, label, fraction) => { Object.assign(app.loading, {index, count, label, fraction}); };

/** Command. Make `game` the running game and show the play screen. */
export function enterGame(game) {
  live.game = game;
  app.panel = null; app.paused = false; app.chest = null; app.npc = null; app.held = null;
  app.screen = "play";
  app.gameRev++;
}

/** Pure function. Seed number from what the user typed: digits are used as is, text is hashed, empty is random. @example seedFrom("42", () => 0) // 42; seedFrom("", () => 7) // 7 */
export function seedFrom(text, random = () => Math.floor(Math.random() * RANDOM_SEED_RANGE)) {
  const t = text.trim();
  if (t === "") return random();
  return /^\d+$/.test(t) ? Number(t) : hashString(t);
}

/** Command. Generate a world and start a new game in it. */
export function startNewWorld({name, seed, size, creative}) {
  return withLoading("Making the world", async () => {
    const world = await generateWorldInWorker({seed, size}, onProgress);
    if (name.trim()) world.meta.name = name.trim();
    enterGame(new Game(world, {name: "Digger", creative}));
  });
}

/** Command. Build and start a demo from the Demos menu. */
export function startDemo(key) {
  const demo = DEMOS.find(d => d.key === key);
  if (!demo) throw new Error(`unknown demo "${key}"`);
  return withLoading(demo.name, async () => enterGame(await demo.build({generate: o => generateWorldInWorker(o, onProgress), onProgress})));
}

/** Command. Save the running world (with its player) to a file on the user's computer. */
export async function saveWorldFile() {
  const game = live.game;
  const name = await saveBytes(await saveWorld(game), {suggestedName: `${game.world.meta.name}.pbw`, ...WORLD_FILE});
  if (name) toast(`Saved ${name}`);
}

/** Command. Open a world file and continue it. */
export async function loadWorldFile() {
  const file = await openBytes(WORLD_FILE);
  if (!file) return;
  await withLoading("Loading the world", async () => {
    const {world, state, dropped} = await loadWorld(file.bytes);
    const game = new Game(world, {empty: true});
    dropped.push(...restoreGame(game, state));
    enterGame(game);
    if (dropped.length) toast(`Removed what no longer exists: ${[...new Set(dropped)].join(", ")}`);
  });
}

/** Command. Save the player's character to a file. */
export async function saveCharacterFile() {
  const p = live.game.player;
  const name = await saveBytes(await saveCharacter(p), {suggestedName: `${p.name}.pbc`, ...CHARACTER_FILE});
  if (name) toast(`Saved ${name}`);
}

/** Command. Load a character file into the running game (replaces the player's pack, gear, hearts and coins). */
export async function loadCharacterFile() {
  const file = await openBytes(CHARACTER_FILE);
  if (!file) return;
  const {player} = await loadCharacter(file.bytes);
  const game = live.game, keep = {x: game.player.x, y: game.player.y};
  const dropped = applyPlayerJSON(game.player, {...player, ...keep});
  toast(dropped.length ? `Loaded; removed: ${dropped.join(", ")}` : `Loaded ${player.name}`);
}

/** Command. Back to the title screen (the running game is dropped). */
export function leaveToTitle() {
  live.game = null;
  app.screen = "title"; app.panel = null; app.paused = false;
}

