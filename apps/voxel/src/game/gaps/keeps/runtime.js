/**
 * The keeps at play time. Storage blocks (Barrel, Mailbox) need nothing here: the game's `container` code opens, saves, spills and shares them.
 * This file answers the clicks that are not plain storage: the Trash Can bins what you hold, the Jukebox takes and gives back discs and plays
 * the one inside while you are near, the Armor Stand hangs and returns pieces, the Piggy Bank takes coins, the Sundial reads the time, and the
 * Backpack opens 27 extra slots.
 */
import {blocks, ID} from "../../blocks.js";
import {items, ITEM} from "../../items.js";
import {DISCS, discItemKey, KEEP_SLOTS, HEAR_RANGE, earshotGain, nearestJuke, sundialLine, standSlotOf, addToSlots, takeFromSlots, countIn} from "./rules.js";
import {DiscPlayer} from "./player.js";

/** Key of the backpack's slots in `game.containers` (positions are "x,y,z", so it cannot clash). Saved with the world like any container. */
export const BACKPACK_KEY = "backpack";
/** Layers of the jukebox search: blocks above and below the player. The search looks at one layer per step, so a frame costs one layer of cells,
 *  not the whole box; HEAR_RANGE sideways is the reach of the sound (rules.js), this is the reach up and down. */
const SCAN_UP_DOWN = 6;
/** Seconds between two layers of the search (a whole round takes about a second). */
const SCAN_STEP = 0.08;
/** The music of the place is turned down to this share while a disc is heard, and the time constant (s) and hold (s) of the duck. */
const DUCK_LEVEL = 0.12, DUCK_TAU = 0.4, DUCK_HOLD = 1.2, DUCK_PERIOD = 0.5;
/** Volume below which a far jukebox no longer turns the place's music down. */
const DUCK_ABOVE = 0.05;
/** Jukebox blocks that hold a disc: block id to its disc row. */
const LOADED = new Map(DISCS.map(d => [ID[`jukebox_${d.key}`], d]));
/** Block keys that answer to a click here. */
const KEEP_KEYS = new Set(["trash_can", "jukebox", "armor_stand", "piggy_bank", "sundial"]);

export class Keeps {
  /** @param {object} game - needs player, world, inventory, interact, sim, drops, containers, net, music, audio, timeOfDay, sound(), say(), emit() */
  constructor(game) {
    this.g = game; this.player = new DiscPlayer(game.audio);
    this.bin = new Map(); this.found = []; this.pending = []; this.layer = -SCAN_UP_DOWN; this.layerIn = 0; this.duckIn = 0; this.center = [0, 0, 0];
  }

  /** Command. Forgets what runs in the background (a new world): the disc, the search and the last thing in each trash can. */
  clear() { this.player.stop(); this.bin.clear(); this.found = []; this.pending = []; this.layer = -SCAN_UP_DOWN; }

  /**
   * Command. Right click with the aimed block and the item in hand. Returns true when it handled the click. Sneaking with something in hand
   * leaves the click to block placing, like the storage blocks do.
   *
   * @param {{x: number, y: number, z: number, id: number}|null} t - the aimed block
   * @param {object|null} held - item definition in hand
   */
  use(t, held) {
    const g = this.g, sneakingWithItem = g.player.sneaking && held;
    if (held?.key === "backpack" && !(t && (blocks[t.id].container || blocks[t.id].station))) return this.openBackpack();
    if (!t || sneakingWithItem) return false;
    const key = blocks[t.id].item ?? blocks[t.id].key;  // a loaded jukebox and a turned piggy bank are variants of their root: the item names the root
    if (!KEEP_KEYS.has(key)) return false;
    g.hand.swingNow();
    switch (key) {
      case "trash_can": return this.useBin(t, held);
      case "jukebox": return this.useJukebox(t, held);
      case "armor_stand": return this.useStand(t, held);
      case "piggy_bank": return this.useBank(t, held);
      default: g.say(sundialLine(g.timeOfDay)); g.sound("sundial_read", t.x + 0.5, t.y + 0.5, t.z + 0.5); return true;
    }
  }

  /** Command. Gives items to the player; what does not fit drops at the block. */
  give(id, n, at, dur) {
    const left = this.g.inventory.add(id, n, dur);
    if (left > 0) this.g.drops.spawn({id, n: left, ...(dur !== undefined ? {dur} : {})}, [at.x + 0.5, at.y + 1, at.z + 0.5]);
  }

  /** Command. Spends one of the held item (not in Creative). */
  spendHeld() { const g = this.g; if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected); }

  /** Command. Tells other players that a container changed (the crate message of net/online.js); nothing happens offline. */
  sync(t, slots) { const net = this.g.net; if (net?.online && net.transport) net.online.crateChanged({x: t.x, y: t.y, z: t.z, slots}); }

  /** Command. The Trash Can: what you hold goes in (the last stack stays in the can until something else is thrown in); an empty hand takes it back. */
  useBin(t, held) {
    const g = this.g, inv = g.inventory, key = `${t.x},${t.y},${t.z}`, at = [t.x + 0.5, t.y + 0.5, t.z + 0.5];
    if (held) {
      const stack = inv.held;
      this.bin.set(key, {...stack});
      inv.slots[inv.selected] = null;
      g.sound("trash_drop", ...at);
      g.say(`Binned ${items[stack.id].name} x${stack.n}`);
      return true;
    }
    const back = this.bin.get(key);
    if (!back) { g.say("Empty. Right click with an item to bin it."); return true; }
    const left = inv.add(back.id, back.n, back.dur);
    if (left > 0) this.bin.set(key, {...back, n: left}); else this.bin.delete(key);
    g.sound("trash_take", ...at);
    g.say(left > 0 ? "Your pack is full" : `Took back ${items[back.id].name} x${back.n}`);
    return true;
  }

  /** Command. The Jukebox: a disc in hand goes in (the old one comes out); anything else takes the disc out. */
  useJukebox(t, held) {
    const g = this.g, loaded = LOADED.get(t.id), disc = DISCS.find(d => discItemKey(d.key) === held?.key), at = [t.x + 0.5, t.y + 0.5, t.z + 0.5];
    if (!disc && !loaded) { g.say("Right click with a music disc"); return true; }
    if (loaded) this.give(ITEM[discItemKey(loaded.key)], 1, t);
    if (disc) {
      g.sim.set(t.x, t.y, t.z, ID[`jukebox_${disc.key}`]);
      this.spendHeld();
      g.sound("jukebox_insert", ...at);
      g.say(`Playing: ${disc.name}`);
    } else {
      g.sim.set(t.x, t.y, t.z, ID.jukebox);
      g.sound("jukebox_eject", ...at);
      g.say(`Took out the ${loaded.name} disc`);
    }
    return true;
  }

  /** Command. The Armor Stand: a piece of armor goes on its slot (a piece already there comes back to you); an empty hand takes every piece. */
  useStand(t, held) {
    const g = this.g, slots = g.crateSlots(t.x, t.y, t.z), i = standSlotOf(held), at = [t.x + 0.5, t.y + 0.5, t.z + 0.5];
    if (i >= 0) {
      const stack = g.inventory.held, old = slots[i];
      slots[i] = {id: stack.id, n: 1, ...(stack.dur !== undefined ? {dur: stack.dur} : {})};
      this.spendHeld();
      if (old) this.give(old.id, old.n, t, old.dur);
      g.say(`${held.name} on the stand`);
    } else if (held) { g.say("Only armor goes on the stand"); return true; }
    else {
      const worn = slots.filter(Boolean);
      if (!worn.length) { g.say("The stand is empty. Right click with armor."); return true; }
      for (const s of worn) this.give(s.id, s.n, t, s.dur);
      slots.fill(null);
      g.say("Took the armor");
    }
    g.sound("armor_hang", ...at);
    this.sync(t, slots);
    return true;
  }

  /** Command. The Piggy Bank: coins in hand go in; anything else takes out up to a stack of coins. */
  useBank(t, held) {
    const g = this.g, inv = g.inventory, slots = g.crateSlots(t.x, t.y, t.z), coin = ITEM.gnome_coin, max = items[coin].stack, at = [t.x + 0.5, t.y + 0.5, t.z + 0.5];
    if (held?.key === "gnome_coin") {
      const stack = inv.held, {slots: next, left} = addToSlots(slots, coin, stack.n, max), put = stack.n - left;
      next.forEach((s, i) => { slots[i] = s; });
      if (g.player.mode === "survival") { stack.n -= put; if (stack.n <= 0) inv.slots[inv.selected] = null; }
      g.sound("coin_drop", ...at);
      g.say(put ? `Saved ${put}. The bank holds ${countIn(slots, coin)}` : "The bank is full");
    } else {
      const {slots: next, taken} = takeFromSlots(slots, coin, max);
      if (!taken) { g.say("The bank is empty. Right click with coins."); return true; }
      next.forEach((s, i) => { slots[i] = s; });
      this.give(coin, taken, t);
      g.sound("coin_take", ...at);
      g.say(`Took ${taken}. ${countIn(slots, coin)} left`);
    }
    this.sync(t, slots);
    return true;
  }

  /** Command. The Backpack: opens its 27 slots in the crate dialog. They are saved with the world, so online worlds (which keep only crates) cannot hold them. */
  openBackpack() {
    const g = this.g;
    if (g.net?.online) { g.say("The backpack needs a saved world, not an online one"); return true; }
    if (!g.containers.has(BACKPACK_KEY)) g.containers.set(BACKPACK_KEY, Array(KEEP_SLOTS).fill(null));
    g.hand.swingNow();
    g.openCrate = {x: 0, y: 0, z: 0, slots: g.containers.get(BACKPACK_KEY), title: "Backpack", personal: true}; // title and personal: ui/Crate.svelte, net/online.js
    g.emit("open-crate", g.openCrate);
    g.sound("backpack_open");
    return true;
  }

  /** Command. One frame: moves the search for a jukebox on, and plays or stops the disc that is heard. */
  update(dt) {
    const g = this.g;
    if (!g.audio.internals || g.player.dead) { if (this.player.playing) this.player.stop(); return; }
    this.layerIn -= dt;
    if (this.layerIn <= 0) { this.layerIn = SCAN_STEP; this.scanLayer(); }
    const b = g.player.body, here = nearestJuke(this.found.filter(f => LOADED.has(g.world.getBlock(f.x, f.y, f.z))), [b.x, b.y + 1, b.z]);
    if (!here) { if (this.player.playing) this.player.stop(); return; }
    if (this.player.disc?.key !== here.disc) this.player.start(DISCS.find(d => d.key === here.disc));
    const volume = earshotGain(here.distance);
    this.player.update(volume);
    this.duckIn -= dt;
    if (volume > DUCK_ABOVE && this.duckIn <= 0) { this.duckIn = DUCK_PERIOD; this.duckMusic(); }
  }

  /**
   * Command. Looks at one layer of blocks round the player; when the last layer is done the finds replace the old list. Costs one `getBlock`
   * per cell of the layer (about 840), once every SCAN_STEP seconds.
   */
  scanLayer() {
    const g = this.g, b = g.player.body;
    if (this.layer === -SCAN_UP_DOWN) this.center = [Math.floor(b.x), Math.floor(b.y + 1), Math.floor(b.z)];
    const [cx, cy, cz] = this.center, y = cy + this.layer;
    for (let z = cz - HEAR_RANGE; z <= cz + HEAR_RANGE; z++) for (let x = cx - HEAR_RANGE; x <= cx + HEAR_RANGE; x++) {
      const disc = LOADED.get(g.world.getBlock(x, y, z));
      if (disc) this.pending.push({x, y, z, disc: disc.key});
    }
    if (++this.layer > SCAN_UP_DOWN) { this.found = this.pending; this.pending = []; this.layer = -SCAN_UP_DOWN; }
  }

  /**
   * Command. Turns the music of the place down while a disc plays, with the music engine's own duck (music/engine.js `out`, `duckUntil`): the
   * engine brings it back by itself DUCK_HOLD seconds after the last call.
   */
  duckMusic() {
    const engine = this.g.music?.engine;
    if (!engine?.ensureOut()) return;
    const now = engine.clock();
    for (const gain of [engine.out.dry, engine.out.rev, engine.out.echo]) { gain.gain.cancelScheduledValues(now); gain.gain.setTargetAtTime(DUCK_LEVEL, now, DUCK_TAU); }
    engine.duckUntil = now + DUCK_HOLD;
  }
}
