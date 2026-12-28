/**
 * App state shared by every component: which screen, the running game, the open panel, messages, and a once-per-frame snapshot of the player for the HUD.
 * The game itself is not reactive (typed arrays, hundreds of entities); `hud` is the reactive copy the UI reads, refreshed by `refreshHud`.
 */
import {ITEM} from "../game/data/items.js";
import {BUFFS} from "../game/data/buffs.js";
import {HOTBAR_SLOTS} from "../game/core/inventory.js";

export const app = $state({
  screen: "title",  // "title" | "loading" | "play"
  loading: {label: "", index: 0, count: 1, fraction: 0, title: ""},
  panel: null,  // null | "inventory" | "crafting" | "map" | "chest" | "shop" | "creative" | "talk"
  paused: false,
  chest: null,  // {idx} while a chest panel is open; its item array is `live.chestItems` (the world's own array: a $state proxy would edit a copy and the contents would be lost on close)
  npc: null,  // the NPC being talked to
  toasts: [],  // {id, text, color}
  fatal: "",  // a message shown in a dialog when something failed
  held: null,  // {id, n, from: {list: "pack" | "chest" | "armor" | "accessories", index}} item on the cursor while dragging
  rev: 0,  // bumped when the player's items change through the UI, so panels re-read
  creativeSearch: "",
  hover: null,  // item key under the pointer, for the info block
  trash: [null],  // the trash slot keeps the last thing thrown in it
  gameRev: 0,  // bumped when a new game starts so the play view re-attaches the engine
});

/** The game and engine are plain objects: reactive wrapping would slow them down and break typed arrays. */
export const live = {game: null, engine: null, chestItems: null};

export const hud = $state({
  hp: 0, maxHp: 1, mana: 0, maxMana: 1, coins: 0, selected: 0, hotbar: [], buffs: [], day: 1, hour: 8, depth: 0, biome: "", boss: null, event: null, dead: false, respawn: 0, death: null, defense: 0, creative: false,
  position: {x: 0, y: 0}, minions: 0, fps: 0,
});

/** Pure function. Split a coin total into gold, silver and copper (100 copper = 1 silver, 100 silver = 1 gold). @example splitCoins(123456) // {gold: 12, silver: 34, copper: 56} */
export function splitCoins(total) {
  return {gold: Math.floor(total / 10000), silver: Math.floor(total / 100) % 100, copper: total % 100};
}

/** Pure function. "12g 34s 56c" for a coin total, leaving out zero parts. @example coinText(123456) // "12g 34s 56c"; coinText(5) // "5c"; coinText(0) // "0c" */
export function coinText(total) {
  const {gold, silver, copper} = splitCoins(total);
  const parts = [gold && `${gold}g`, silver && `${silver}s`, (copper || total === 0) && `${copper}c`].filter(Boolean);
  return parts.join(" ");
}

/** Pure function. In-game clock text from an hour 0..24. @example clockText(13.5) // "1:30 PM"; clockText(0) // "12:00 AM" */
export function clockText(hour) {
  const h = Math.floor(hour), m = Math.floor((hour - h) * 60), h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Command. Copy the player's state into `hud`. Called about ten times a second while playing. */
export function refreshHud(game, fps = 0) {
  const p = game.player;
  Object.assign(hud, {
    hp: Math.ceil(p.hp), maxHp: p.stats.maxHpTotal, mana: Math.floor(p.mana), maxMana: p.stats.maxManaTotal, coins: p.coins, selected: p.selected, day: game.time.day, hour: game.time.hour,
    defense: p.stats.defense, creative: game.creative, dead: p.dead, respawn: p.respawn, death: p.dead ? game.lastDeath : null, fps: Math.round(fps), minions: game.minionSlotsUsed(),
    position: {x: Math.floor((p.x + p.w / 2) / 16), y: Math.floor((p.y + p.h) / 16)},
    hotbar: p.inv.slots.slice(0, HOTBAR_SLOTS).map(s => (s ? {...s} : null)),
    buffs: [...p.buffs.entries()].map(([key, b]) => ({key, name: BUFFS[key].name, debuff: !!BUFFS[key].debuff, left: b.t, max: b.max})),
    boss: game.bosses.hud?.() ?? null, event: game.events.hud?.() ?? null,
  });
}

let toastId = 0;
const TOAST_SECONDS = 3.5;

/** Command. Show a short message in the corner. */
export function toast(text, color = "") {
  const id = ++toastId;
  app.toasts.push({id, text, color});
  setTimeout(() => { app.toasts = app.toasts.filter(t => t.id !== id); }, TOAST_SECONDS * 1000);
}

/** Query. Display name for an item key. */
export const itemName = key => ITEM[key]?.name ?? key;
