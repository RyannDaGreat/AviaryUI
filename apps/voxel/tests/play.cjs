// Scripted gameplay checks for Penguin Voxel (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/play.cjs [outDir] [only, e.g. glider or mobs,hand]
// Each check drives the real game through the page's `__voxel.game` with scripted input, then asserts on game state.
// Screenshots go to outDir (default agents/.scratchpad/voxel2/tests/play).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
/** A check is one long page call (seconds of simulated play in software rendering): the default 180 s call limit is too short for the slower ones. */
const PROTOCOL_TIMEOUT_MS = 900000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/play"));
const ONLY = process.argv[3]?.split(",");  // one check or several: mobs,hand
fs.mkdirSync(OUT, {recursive: true});

/** A shader link the page waited for this long or longer (ms) is printed after its check; the defines of the program say which one it was. Not an owner number: 300 ms is a visible hitch. */
const LINK_WAIT_MS = 300, LINK_DEFS_CHARS = 200;
/** Page side, before the page's scripts: times every getProgramInfoLog (three.js calls it right after the link, so it blocks until the driver has linked) and keeps the long ones in `window.__linkWaits`. */
const LINK_HOOK = (minMs, defsChars) => {
  window.__linkWaits = [];
  const proto = WebGL2RenderingContext.prototype, orig = proto.getProgramInfoLog;
  proto.getProgramInfoLog = function (program) {
    const t = performance.now(), log = orig.call(this, program), ms = performance.now() - t;
    if (ms >= minMs) {
      const frag = (this.getAttachedShaders(program) ?? []).map(s => this.getShaderSource(s)).find(s => s && /gl_FragColor|pc_fragColor|out vec4/.test(s)) ?? "";
      window.__linkWaits.push({ms: Math.round(ms), defs: (frag.match(/#define (Q|LCOUNT|SHADOWS|SSR|REFL|USE_[A-Z_]+|[A-Z_]*TONE_MAPPING|DOUBLE_SIDED) ?[^\n]*/g) ?? []).map(l => l.replace("#define ", "")).join(",").slice(0, defsChars)});
    }
    return log;
  };
};

/** Page-side helpers, installed once. */
const HELPERS = () => {
  const g = () => __voxel.game;
  /** Game seconds per drawn frame while a check runs the clock (one MAX_FRAME step of the game). */
  const SIM_STEP = 0.05;
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    /** waits until the page has drawn `n` more frames */
    frames: (n = 2) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    /**
     * runs the world for exactly `seconds` of game time. The check owns the clock (game.manualClock): each drawn frame moves
     * the world one SIM_STEP, so timings (a double tap, a 0.15 s click) are the same on a slow software renderer as on a
     * fast machine. Key presses made just before the call are seen by the first step. Throws when the world is not live
     * (a menu is open or the player died), since then play time stands still and nothing a check waits for can happen.
     */
    async sim(seconds, label = "") {
      const t0 = g().playTime;
      for (let left = seconds; left > 1e-9; left -= SIM_STEP) {
        g().advance(Math.min(left, SIM_STEP));
        await T.frames(1);
      }
      if (seconds > 0 && g().playTime === t0 && !g().live) throw new Error(`play time stands still ${label}: dead ${g().player.dead}, uiOpen ${g().uiOpen}, loading ${g().loading}`);  // (a hit pause also stops play time for a moment, by design)
    },
    /** runs the world in steps (each also draws a frame) until the condition holds or `seconds` of game time pass; the caller's own check reports a miss */
    async until(cond, seconds = 10) { for (let t = 0; !cond() && t < seconds; t += SIM_STEP) await T.sim(SIM_STEP); },
    /** runs `step` before every game step while `cond` holds, for at most `seconds` of game time */
    async during(cond, seconds, label, step = () => {}) {
      for (let t = 0; cond() && t < seconds; t += SIM_STEP) { step(); await T.sim(SIM_STEP, label); }
    },
    /** throws when any named expectation is false, with the whole result for the log */
    expect(out, conds, label) { const bad = Object.entries(conds).filter(([, ok]) => !ok).map(([k]) => k); if (bad.length) throw new Error(`${label} check failed: ${bad.join(", ")} ${JSON.stringify(out)}`); },
    look(x, y, z) { const p = g().player, e = p.eye, dx = x - e[0], dy = y - e[1], dz = z - e[2]; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); },
    tp(x, y, z) { g().player.teleport(x, y, z); },
    block(x, y, z) { return g().world.getBlock(x, y, z); },
    async load(spec) {
      g().manualClock = false; // loading needs the world to run on its own
      if (g().settings.camera !== 0) g().setSettings({camera: 0}); // settings persist in the browser: a check that left third person on would hide the hand of the next
      __voxel.startWorld(spec); g().input.scripted = true;
      const w0 = performance.now(), LOAD_MS = 240000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - w0 > LOAD_MS) throw new Error(`world did not load in ${LOAD_MS} ms`); await T.wait(100); }
      g().manualClock = true;
      await T.sim(0.3, "after load");
    },
    /** Finds the nearest block (by predicate over block defs) to the player within a radius. */
    find(pred, r = 14) {
      const b = g().player.body, px = Math.floor(b.x), py = Math.floor(b.y), pz = Math.floor(b.z); let best = null;
      for (let y = py - 6; y <= py + 10; y++) for (let z = pz - r; z <= pz + r; z++) for (let x = px - r; x <= px + r; x++) {
        const id = g().world.getBlock(x, y, z); if (id <= 0) continue;
        if (!pred(id)) continue;
        const d = Math.hypot(x - px, y - py, z - pz); if (!best || d < best.d) best = {x, y, z, id, d};
      }
      return best;
    },
    /** Stands 2.5 blocks from a block, at a spot with a clear line to it, looking at it. Returns whether the crosshair target is that block. */
    stand(bl) {
      for (const [dx, dz] of [[0, 2.5], [2.5, 0], [0, -2.5], [-2.5, 0], [2, 2], [-2, 2], [2, -2], [-2, -2]]) {
        const x = bl.x + 0.5 + dx, z = bl.z + 0.5 + dz, y = g().world.topY(Math.floor(x), Math.floor(z)) + 1;
        T.tp(x, Math.max(y, bl.y - 2), z); T.look(bl.x + 0.5, bl.y + 0.5, bl.z + 0.5);
        const hit = g().world.raycast(g().player.eye, g().player.dir, 6, false);
        if (hit && hit.x === bl.x && hit.y === bl.y && hit.z === bl.z) return true;
      }
      return false;
    },
    /** Levels a square of ground around the player (stone floor, air above) and returns its centre {x, y, z} (y = first air cell). */
    arena(half = 24, height = 24) {
      const {ID} = window.__mods, b = g().player.body, x0 = Math.floor(b.x), z0 = Math.floor(b.z), y0 = Math.floor(b.y);
      for (let x = x0 - half; x <= x0 + half; x++) for (let z = z0 - half; z <= z0 + half; z++) {
        g().world.setBlock(x, y0 - 1, z, ID.stone);
        for (let y = y0; y < y0 + height; y++) g().world.setBlock(x, y, z, 0);
      }
      T.tp(x0 + 0.5, y0, z0 + 0.5); g().player.yaw = 0; g().player.pitch = 0;
      return {x: x0, y: y0, z: z0};
    },
    /** Selects an item (given if missing) in the hotbar and holds the use button for ms. */
    async useHeld(key, ms = 150) {
      const {ITEM} = window.__mods; if (!g().inventory.count(key)) g().inventory.add(ITEM[key], 1);
      g().inventory.selected = g().inventory.slots.findIndex(s => s && s.id === ITEM[key]);
      await T.sim(0.1); // the aim and the held item update
      g().input.press("use"); await T.sim(ms / 1000); g().input.releaseAction("use"); await T.sim(0.1);
    },
    /** Refills health so a test fall cannot kill the player. */
    heal() { g().player.health = 20; g().player.hunger = 20; },
    give(key, n = 1) { const {ITEM} = window.__mods; return g().inventory.add(ITEM[key], n); },
    count(key) { return g().inventory.count(key); },
  };
};

const CHECKS = {
  async mine(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.2});
      const g = __voxel.game, {ID} = __mods, out = {};
      out.treesNearby = !!T.find(id => __mods.blocks[id].key.endsWith("_log"), 40);
      // mine a log on flat ground two blocks ahead (a tree found in the wild can stand behind leaves or on a slope)
      const a = T.arena(8, 6), log = {x: a.x, y: a.y, z: a.z - 2, id: ID.oak_log};
      g.world.setBlock(log.x, log.y, log.z, log.id);
      T.look(log.x + 0.5, log.y + 0.5, log.z + 0.5);
      await T.sim(0.2);
      g.input.press("attack");
      const t0 = g.playTime; let progress = 0;
      await T.during(() => T.block(log.x, log.y, log.z) === log.id, 12, "mining", () => { progress = Math.max(progress, g.interact.mining?.progress ?? 0); T.look(log.x + 0.5, log.y + 0.5, log.z + 0.5); });
      g.input.releaseAction("attack");
      out.broken = T.block(log.x, log.y, log.z) !== log.id; out.maxProgress = +progress.toFixed(2); out.time = +(g.playTime - t0).toFixed(2);
      await T.sim(0.5);
      out.drops = g.drops.list.length;
      for (const d of [...g.drops.list]) { T.tp(d.body.x, d.body.y + 0.1, d.body.z); await T.sim(1.2); }
      out.logs = T.count("oak_log");
      for (const k of ["broken"]) if (!out[k]) throw new Error(`mine check failed: ${k} ${JSON.stringify(out)}`);
      if (out.logs !== 1) throw new Error(`mine check failed: picked up ${out.logs} logs ${JSON.stringify(out)}`);
      return out;
    });
  },
  async craft(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.2, give: [["oak_log", 4]]});
      const g = __voxel.game, {recipes, ITEM} = __mods, out = {};
      const r = recipes.find(x => x.out === "oak_planks");
      out.crafted1 = g.craft(r, false); out.planks = T.count("oak_planks");
      const wb = recipes.find(x => x.out === "workbench"); g.craft(wb, false); out.bench = T.count("workbench");
      const pick = recipes.find(x => x.out === "wood_pickaxe");
      out.pickWithoutBench = g.craft(pick, false);
      // place the bench and stand near it
      const slot = g.inventory.slots.findIndex(s => s && s.id === ITEM.workbench); g.inventory.selected = slot;
      const b = g.player.body, bx = Math.floor(b.x) + 1, by = Math.floor(b.y), bz = Math.floor(b.z);
      g.world.setBlock(bx, by, bz, __mods.ID.workbench); // a placed bench
      await T.sim(0.2); // the station cache is keyed on play time
      out.stations = [...g.stations()];
      g.inventory.add(ITEM.oak_planks, 8); g.inventory.add(ITEM.stick, 4);
      out.pickAtBench = g.craft(pick, false); out.hasPick = T.count("wood_pickaxe");
      T.expect(out, {crafted: out.crafted1 > 0, planks: out.planks === 4, bench: out.bench === 1, noPickWithoutBench: !out.pickWithoutBench, pickAtBench: out.pickAtBench > 0, hasPick: out.hasPick === 1}, "craft");
      return out;
    });
  },
  async place(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.2, give: [["stone", 20], ["torch", 4], ["door", 1], ["oak_planks_stair", 4]]});
      const g = __voxel.game, {ITEM, ID, blocks} = __mods, out = {};
      const b = g.player.body, gx = Math.floor(b.x) + 3, gz = Math.floor(b.z), gy = g.world.topY(gx, gz);
      T.tp(gx - 3.5, gy + 1, gz + 0.5); T.look(gx + 0.5, gy + 0.5, gz + 0.5);
      g.inventory.selected = g.inventory.slots.findIndex(s => s && s.id === ITEM.stone);
      const before = T.count("stone");
      await T.sim(0.1); g.input.press("use"); await T.sim(0.15); g.input.releaseAction("use");
      await T.sim(0.5);
      const st = T.find(id => id === ID.stone, 8);
      out.placedStone = !!st; out.stoneUsed = before - T.count("stone");
      // torch on the stone's side
      if (st) {
        T.stand(st);
        g.inventory.selected = g.inventory.slots.findIndex(s => s && s.id === ITEM.torch);
        await T.sim(0.1); g.input.press("use"); await T.sim(0.15); g.input.releaseAction("use"); await T.sim(0.5);
        const torch = T.find(id => blocks[id].key.startsWith("torch"), 8);
        out.torchPlaced = !!torch;
        // pop: remove the support under a floor torch
        if (torch) { g.sim.set(torch.x, torch.y, torch.z, ID.torch); g.sim.set(torch.x, torch.y - 1, torch.z, ID.stone); await T.sim(0.3); g.sim.set(torch.x, torch.y - 1, torch.z, 0); await T.sim(1); out.torchPopped = T.block(torch.x, torch.y, torch.z) !== ID.torch; }
      }
      // break the stone under a torch: the torch must pop
      T.expect(out, {placedStone: out.placedStone, stoneUsed: out.stoneUsed === 1, torchPlaced: out.torchPlaced, torchPopped: out.torchPopped}, "place");
      return out;
    });
  },
  async mobs(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.2, give: [["iron_sword", 1]]});
      const g = __voxel.game, out = {};
      const b = g.player.body;
      const kinds = Object.keys(__mods.KINDS);
      out.kinds = kinds.length;
      const placed = {};
      // The rule: no mob dies of being spawned. The grid is COLUMNS wide so every mob stands inside mobs.js DESPAWN_DISTANCE (72 blocks): the old 5-column grid put the last
      // rows 145 blocks away and the despawn rule removed 175 of the 356 within 0.05 s (measured, no deaths among them), so "alive >= kinds" could never hold and said nothing.
      const COLUMNS = 20;
      const deaths = []; const kill0 = g.mobs.kill.bind(g.mobs); g.mobs.kill = (m, eaten) => { deaths.push(`${m.kind}: ${m.diedOf ?? (eaten ? "eaten" : "other")}`); return kill0(m, eaten); };
      kinds.forEach((k, i) => { const x = b.x + 3 + (i % COLUMNS) * 1.6, z = b.z + 3 + Math.floor(i / COLUMNS) * 2, y = g.world.topY(Math.floor(x), Math.floor(z)) + 1; placed[k] = g.mobs.spawn(k, x, y, z); });
      await T.sim(3);
      g.mobs.kill = kill0;
      out.alive = g.mobs.list.length; out.moved = Object.entries(placed).filter(([k, m]) => Math.hypot(m.body.vx, m.body.vz) > 0.01 || m.age > 2).length;
      // Kinds that leave the world by their own rule (hazards.js BURROWERS: a burrowing worm that is not on its ground digs in and is gone): not a death of the spawn.
      const BURROWERS = ["dune_worm", "delver_worm"], aliveKinds = new Set(g.mobs.list.map(m => m.kind));
      out.deaths = deaths; out.missing = kinds.filter(k => !aliveKinds.has(k) && !BURROWERS.includes(k));
      // kill a fluffback with the sword, alone in a cleared arena (with every kind around, others step in front of the blade or knock the player away)
      g.mobs.clear();
      const a = T.arena(10, 8);
      const f = g.mobs.spawn("fluffback", a.x + 0.5, a.y, a.z - 1.5);
      g.inventory.selected = g.inventory.slots.findIndex(s => s && s.id === __mods.ITEM.iron_sword);
      T.look(f.body.x, f.body.y + 0.5, f.body.z);
      await T.sim(0.1);
      g.input.press("attack");
      await T.during(() => g.mobs.list.includes(f), 8, "fighting", () => { T.tp(f.body.x, f.body.y, f.body.z + 1.5); T.look(f.body.x, f.body.y + 0.5, f.body.z); });
      g.input.releaseAction("attack");
      out.fluffDead = !g.mobs.list.includes(f); out.drops = g.drops.list.length;
      if (!out.fluffDead || out.deaths.length || out.missing.length) throw new Error(`mobs check failed: ${JSON.stringify(out)}`);
      return out;
    });
  },
  async gun(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.2, give: [["pebble_pistol", 1], ["pebble", 20], ["cinder_cannon", 1], ["powder_shell", 4], ["spore_popper", 1], ["spore", 6], ["zap_coil", 1], ["spark_cell", 4]]});
      const g = __voxel.game, {ITEM, items} = __mods, out = {};
      const b = g.player.body;
      const wallX = Math.floor(b.x) + 12, wallZ = Math.floor(b.z);
      T.look(wallX + 0.5, b.y + 1.2, wallZ + 0.5);
      for (const key of ["pebble_pistol", "spore_popper", "cinder_cannon", "zap_coil"]) {
        g.inventory.selected = g.inventory.slots.findIndex(s => s && s.id === ITEM[key]);
        const ammo = items[ITEM[__mods.GUNS[key].ammo]].key, before = T.count(ammo), pitch0 = g.player.pitch;
        await T.sim(0.1); g.input.press("attack"); await T.sim(0.12); g.input.releaseAction("attack");
        await T.sim(1.5);
        out[key] = {ammoUsed: before - T.count(ammo), kicked: g.player.pitch - pitch0 > 0.001 || key === "zap_coil", shots: g.projectiles.list.length};
        g.player.pitch = pitch0; await T.sim(1.2);
      }
      T.expect(out, Object.fromEntries(["pebble_pistol", "spore_popper", "cinder_cannon", "zap_coil"].flatMap(k => [[`${k} used ammo`, out[k].ammoUsed >= 1], [`${k} kicked`, out[k].kicked]])), "gun");
      return out;
    });
  },
  async sim(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.2});
      const g = __voxel.game, {ID, blocks} = __mods, out = {};
      const b = g.player.body, x = Math.floor(b.x) + 4, z = Math.floor(b.z), y = g.world.topY(x, z) + 6;
      // water on a platform spreads
      for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) g.sim.set(x + dx, y - 1, z + dz, ID.stone);
      g.sim.set(x, y, z, ID.water_8);
      await T.sim(4);
      let water = 0; for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (blocks[T.block(x + dx, y, z + dz)]?.liquid === "water") water++;
      out.waterCells = water;
      // sand falls
      const sy = g.world.topY(x + 10, z) + 8;
      g.sim.set(x + 10, sy, z, ID.sand);
      await T.sim(4);
      out.sandFell = T.block(x + 10, sy, z) !== ID.sand;
      out.sandDebug = {sy, top: g.world.topY(x + 10, z), now: blocks[T.block(x + 10, sy, z)]?.key, below: T.block(x + 10, sy - 1, z), can: g.sim.canFallInto(x + 10, sy - 1, z), sched: g.sim.scheduled.size, tick: g.sim.tick, pt: g.playTime};
      // explosion
      g.explode(x + 20 + 0.5, y + 0.5, z + 0.5, 3, {owner: "player"});
      out.explosionFlash = g.flash > 0;
      T.expect(out, {waterSpread: out.waterCells > 1, sandFell: out.sandFell, explosionFlash: out.explosionFlash}, "sim");
      return out;
    });
  },
  async gadgets(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.2});
      const g = __voxel.game, {ID, blocks} = __mods, out = {};
      const a = T.arena();
      const pillar = (x, z, h, top = ID.stone) => { for (let y = a.y; y < a.y + h; y++) g.world.setBlock(x, y, z, ID.stone); g.world.setBlock(x, a.y + h - 1, z, top); };
      // bridge roll: stand on a pillar, face north, roll out planks
      pillar(a.x, a.z, 6); T.tp(a.x + 0.5, a.y + 6, a.z + 0.5); await T.sim(0.5);
      await T.useHeld("bridge_roll"); await T.sim(3);
      let planks = 0; for (let x = a.x - 3; x <= a.x + 3; x++) for (let z = a.z - 20; z <= a.z; z++) if (T.block(x, a.y + 5, z) === ID.bridge_plank) planks++;
      out.bridgePlanks = planks;
      // glimmer wand
      T.tp(a.x + 0.5, a.y + 6, a.z + 0.5); g.player.yaw = Math.PI;
      await T.useHeld("glimmer_wand"); await T.sim(3);
      let glim = 0; for (let x = a.x - 3; x <= a.x + 3; x++) for (let z = a.z; z <= a.z + 22; z++) if (T.block(x, a.y + 5, z) === ID.glimmer_plank) glim++;
      out.glimmerPlanks = glim;
      T.heal();
      // reel hook: pull to a tall pillar (peak height while pulled)
      pillar(a.x + 14, a.z + 14, 14); T.tp(a.x + 4.5, a.y, a.z + 4.5); await T.sim(0.5);
      T.look(a.x + 14.5, a.y + 13.5, a.z + 14.5);
      const d0 = Math.hypot(g.player.body.x - (a.x + 14.5), g.player.body.z - (a.z + 14.5));
      await T.useHeld("reel_hook");
      let peak = 0; for (let i = 0; i < 20; i++) { await T.sim(0.15); peak = Math.max(peak, g.player.body.y - a.y); }
      out.hookPeakHeight = +peak.toFixed(1); out.hookCloser = +(d0 - Math.hypot(g.player.body.x - (a.x + 14.5), g.player.body.z - (a.z + 14.5))).toFixed(1);
      g.interact.releaseHook(); await T.sim(2, "fall after hook"); T.heal();
      // zip line between two posts on towers; stand on a neighbouring tower for each click
      T.heal(); pillar(a.x - 14, a.z - 14, 8, ID.zip_post); pillar(a.x - 14, a.z - 2, 5, ID.zip_post); pillar(a.x - 12, a.z - 14, 8); pillar(a.x - 12, a.z - 2, 5);
      const lookZip = async (px, py, pz, tx, ty, tz) => { T.tp(px, py, pz); await T.sim(0.5); T.look(tx, ty, tz); await T.sim(0.1); };
      await lookZip(a.x - 11.5, a.y + 8, a.z - 13.5, a.x - 13.5, a.y + 7.5, a.z - 13.5); await T.useHeld("zip_handle");
      await lookZip(a.x - 11.5, a.y + 5, a.z - 1.5, a.x - 13.5, a.y + 4.5, a.z - 1.5); await T.useHeld("zip_handle");
      out.zipLinks = g.zips.length;
      await lookZip(a.x - 11.5, a.y + 8, a.z - 13.5, a.x - 13.5, a.y + 7.5, a.z - 13.5); await T.useHeld("zip_handle");
      out.rideStarted = !!g.interact.ride; await T.sim(5, "ride");
      out.rideEnded = !g.interact.ride; out.rideEndZ = +(g.player.body.z - a.z).toFixed(1);
      // pails: scoop a full water block, pour it
      T.heal(); T.tp(a.x + 0.5, a.y, a.z + 6.5); await T.sim(0.5);
      g.world.setBlock(a.x, a.y, a.z + 2, ID.water_8); T.look(a.x + 0.5, a.y + 0.5, a.z + 2.5); await T.sim(0.1);
      await T.useHeld("pail", 150);
      out.pailFilled = T.count("water_pail") === 1 && T.block(a.x, a.y, a.z + 2) === 0;
      T.look(a.x + 0.5, a.y - 0.5, a.z + 4.5); await T.sim(0.1);
      const pourT = g.interact.target; out.pourDebug = {target: pourT && [pourT.x - a.x, pourT.y - a.y, pourT.z - a.z, pourT.ny], mob: !!g.interact.mobTarget, pos: [g.player.body.x - a.x, g.player.body.y - a.y, g.player.body.z - a.z].map(v => +v.toFixed(1)), pitch: +g.player.pitch.toFixed(2), sneak: g.player.sneaking};
      await T.useHeld("water_pail"); out.pourDebug.heldAfter = g.interact.held?.key; await T.sim(1, "pour");
      let water = 0; for (let x = a.x - 6; x <= a.x + 6; x++) for (let z = a.z; z <= a.z + 10; z++) if (blocks[T.block(x, a.y, z)]?.liquid === "water") water++;
      out.pailPoured = water; out.pailEmptyAgain = T.count("pail") === 1;
      // blast keg and fuse lighter
      g.world.setBlock(a.x + 8, a.y, a.z - 6, ID.blast_keg); T.tp(a.x + 8.5, a.y, a.z - 2.5); T.look(a.x + 8.5, a.y + 0.5, a.z - 5.5); await T.sim(0.1);
      await T.useHeld("fuse_lighter"); out.fuseLit = !!g.interact.fuses?.length; await T.sim(4);
      T.tp(a.x + 0.5, a.y, a.z + 0.5);
      out.kegGone = T.block(a.x + 8, a.y, a.z - 6) !== ID.blast_keg; out.craterDepth = T.block(a.x + 8, a.y - 1, a.z - 6) === 0;
      T.heal();
      // glow stick: flies and lands as a light
      T.tp(a.x - 8.5, a.y, a.z + 8.5); g.player.yaw = 0; g.player.pitch = -0.3; await T.sim(0.3);
      await T.useHeld("glow_stick"); await T.sim(2.5);
      let flares = 0; for (let x = a.x - 20; x <= a.x + 20; x++) for (let z = a.z - 30; z <= a.z + 5; z++) for (let y = a.y; y < a.y + 4; y++) if (T.block(x, y, z) === ID.flare) flares++;
      out.flareLanded = flares; out.flareDropped = g.drops.list.some(d => d.stack?.id === __mods.ITEM.glow_stick);
      T.expect(out, {bridge: out.bridgePlanks > 0, glimmer: out.glimmerPlanks > 0, hookLifts: out.hookPeakHeight > 2, hookPulls: out.hookCloser > 2, zipLinked: out.zipLinks >= 1, rideStarted: out.rideStarted, rideEnded: out.rideEnded, pailFilled: out.pailFilled, pailPoured: out.pailPoured > 0, pailEmptyAgain: out.pailEmptyAgain, fuseLit: out.fuseLit, kegGone: out.kegGone, flare: out.flareLanded > 0 || out.flareDropped}, "gadgets");
      return out;
    });
  },
  async world(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.6});
      const g = __voxel.game, {ID, ITEM} = __mods, out = {};
      const a = T.arena(12, 8);
      // crate loot is deterministic and survives a close and reopen
      g.world.setBlock(a.x + 2, a.y, a.z, ID.crate); 
      const first = JSON.stringify(g.crateSlots(a.x + 2, a.y, a.z)), second = JSON.stringify(g.crateSlots(a.x + 2, a.y, a.z));
      out.crateSame = first === second; out.crateHasLoot = g.crateSlots(a.x + 2, a.y, a.z).some(s => s);
      // cot: sleeping at night sets the spawn and skips to morning
      g.world.setBlock(a.x - 2, a.y, a.z, ID.cot); T.look(a.x - 1.5, a.y + 0.5, a.z + 0.5); T.tp(a.x - 0.5, a.y, a.z + 0.5); T.look(a.x - 1.5, a.y + 0.4, a.z + 0.5); await T.sim(0.1);
      g.timeOfDay = 0.7; await T.useHeld("stick"); out.slept = g.timeOfDay < 0.2; out.spawnSet = Math.floor(g.player.spawn[0]) === a.x - 2;
      // gnome trade: offers exist, and a trade moves items
      const gnome = g.mobs.spawn("gnome", a.x + 0.5, a.y, a.z - 1.5);
      let trade = null; g.on("trade", t => { trade = t; });
      g.inventory.add(ITEM.gnome_coin, 12);
      g.inventory.selected = g.inventory.slots.findIndex(s => s && s.id === ITEM.gnome_coin);
      // a click on the gnome opens the trade dialog, which pauses the world: step the click by hand instead of T.sim (which reports a paused world as an error)
      for (let i = 0; i < 40 && !trade; i++) {
        T.look(gnome.body.x, gnome.body.y + 0.8, gnome.body.z); await T.sim(0.05);
        if (g.interact.mobTarget?.mob === gnome) { g.input.press("use"); g.advance(0.05); g.input.releaseAction("use"); await T.frames(2); }
      }
      out.tradeOffers = trade ? trade.offers.length : 0;
      if (trade) { const before = g.inventory.slots.reduce((n, s) => n + (s ? s.n : 0), 0); out.tradeDone = !!g.trade?.(trade.offers[0]); out.itemsChanged = g.inventory.slots.reduce((n, s) => n + (s ? s.n : 0), 0) !== before; }
      T.expect(out, {crateSame: out.crateSame, crateHasLoot: out.crateHasLoot, slept: out.slept, spawnSet: out.spawnSet, tradeOffers: out.tradeOffers > 0, tradeDone: out.tradeDone, itemsChanged: out.itemsChanged}, "world");
      return out;
    });
  },
  async saveload(page) {
    return page.evaluate(async () => {
      await T.load({name: "roundtrip", seed: "penguin", mode: "survival", time: 0.3, give: [["stone", 5]]});
      const g = __voxel.game, {ID, save} = __mods, out = {};
      const x = Math.floor(g.player.body.x) + 2, z = Math.floor(g.player.body.z), y = g.world.topY(x, z) + 1;
      g.sim.set(x, y, z, ID.lumen); g.sim.set(x, y + 1, z, ID.workbench);
      await T.sim(0.3);
      const text = JSON.stringify(save.toSaveObject(g.snapshot()));
      out.bytes = text.length;
      const spec = save.fromSaveObject(JSON.parse(text));
      await T.load(spec);
      out.restored = T.block(x, y, z) === ID.lumen && T.block(x, y + 1, z) === ID.workbench;
      out.stone = T.count("stone"); out.name = g.name; out.mode = g.player.mode;
      T.expect(out, {restored: out.restored, stone: out.stone === 5, name: out.name === "roundtrip", mode: out.mode === "survival"}, "saveload");
      return out;
    });
  },
  /** Double-tap W sprint: starts on a quick second press, lasts while W is held, not on a slow second press, stops at a wall, with low hunger and when sneaking. */
  async sprint(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.2});
      const g = __voxel.game, p = g.player, {ID} = __mods, out = {};
      const tap = async gap => { g.input.press("forward"); await T.sim(0.1); g.input.releaseAction("forward"); await T.sim(gap); g.input.press("forward"); };
      const speed = () => Math.hypot(p.body.vx, p.body.vz);
      const reset = async () => { g.input.releaseAction("forward"); g.input.releaseAction("sneak"); T.arena(); T.heal(); p.tapSprint = false; p.lastForwardTap = -10; g.sprintBlend = 0; await T.sim(0.6); };
      await reset();
      g.input.press("forward"); await T.sim(1.5); out.walkSpeed = +speed().toFixed(2); out.walkSprinting = p.sprinting;
      await reset();
      await tap(0.1); await T.sim(1.5);
      out.fastTapSprinting = p.sprinting; out.fastTapSpeed = +speed().toFixed(2); out.fovBlend = +g.sprintBlend.toFixed(2); out.hudSprinting = g.hud?.sprinting;
      g.input.releaseAction("forward"); await T.sim(0.4);
      out.afterRelease = p.sprinting; out.blendFalling = g.sprintBlend < 0.9;
      await reset();
      await tap(0.5); await T.sim(1.2);
      out.slowTapSprinting = p.sprinting; out.slowTapSpeed = +speed().toFixed(2);
      await reset();
      const a = T.arena(); // a wall 6 blocks ahead (yaw 0 looks toward -z)
      for (let y = a.y; y < a.y + 3; y++) for (let x = a.x - 3; x <= a.x + 3; x++) g.world.setBlock(x, y, a.z - 6, ID.stone);
      await T.sim(0.3);
      await tap(0.1); await T.sim(0.4); out.runningBeforeWall = p.sprinting;
      await T.sim(2); out.atWallSprinting = p.sprinting; out.atWallZ = +(p.body.z - a.z).toFixed(2); out.wallStillHeld = g.input.isDown("forward");
      await reset();
      p.hunger = 2; await tap(0.1); await T.sim(0.8); out.hungrySprinting = p.sprinting;
      await reset();
      g.input.press("sneak"); await tap(0.1); await T.sim(0.8); out.sneakSprinting = p.sprinting;
      g.input.releaseAction("sneak"); g.input.releaseAction("forward");
      T.expect(out, {walkIsNotSprint: !out.walkSprinting, fastTapSprints: out.fastTapSprinting, fasterThanWalk: out.fastTapSpeed > out.walkSpeed, stopsOnRelease: !out.afterRelease, slowTapDoesNot: !out.slowTapSprinting, runsToWall: out.runningBeforeWall, stopsAtWall: !out.atWallSprinting, notWhenHungry: !out.hungrySprinting, notWhenSneaking: !out.sneakSprinting}, "sprint");
      return out;
    });
  },
  /** Leaf glider and cameras: the glider is worn in the chest slot; a jump press while falling opens it; a dive builds speed, a pull-up climbs; turning banks the view; landing folds it and slows you; F5 and V cycle the camera and the third-person penguin shows the wings. */
  async glider(page) {
    return page.evaluate(async () => {
      const GLIDE_TURN_PER_STEP = 0.25; // radians of mouse look per 0.05 s game step: a steady 5 rad/s turn
      await T.load({name: "t", seed: "held", mode: "survival", time: 0.2});
      const g = __voxel.game, p = g.player, {ITEM} = __mods, out = {};
      const tap = async (action, sec = 0.15) => { g.input.press(action); await T.sim(sec); g.input.releaseAction(action); await T.sim(0.1); };
      const speed = () => Math.hypot(p.body.vx, p.body.vy, p.body.vz);
      const a = T.arena();
      T.tp(a.x + 0.5, a.y + 20, a.z + 0.5); p.pitch = -0.1; await T.sim(0.4);
      await tap("jump"); out.noGliderNoGlide = !p.gliding;
      out.notWornYet = g.wearingGlider() === false;
      for (let i = 0; i < 100 && !p.body.onGround; i++) await T.sim(0.1);
      T.heal();
      g.inventory.armor.chest = {id: ITEM.leaf_glider, n: 1}; out.worn = g.wearingGlider();
      T.tp(a.x + 0.5, a.y + 150, a.z + 0.5); await T.sim(0.4);
      await tap("jump"); out.opens = p.gliding;
      p.pitch = -0.6; await T.sim(2); out.diveSpeed = +speed().toFixed(1); out.diveBuildsSpeed = out.diveSpeed > 20;
      const y0 = p.body.y; p.pitch = 0.6; await T.sim(2.5); out.pullUpClimbed = +(p.body.y - y0).toFixed(1); out.pullUpSlows = speed() < out.diveSpeed;
      // turn left at a steady rate per game step (a wall-clock timer turned less on a slow machine, which changed the whole flight)
      p.pitch = -0.1; await T.during(() => true, 0.8, "turning", () => g.input.lookBy(GLIDE_TURN_PER_STEP, 0)); out.rollLeft = +g.glideRoll.toFixed(2);
      out.banks = out.rollLeft > 0.05 && out.rollLeft <= 0.31;
      await T.sim(1.5); out.rollSettles = Math.abs(g.glideRoll) < 0.1;
      // landing: skid and fold, no fall damage
      // from the south edge heading north (yaw 0), low and steep enough that the glide ends on the cleared arena floor (from 14 blocks up it
      // sailed 44 blocks, past the arena, met the hillside and folded: a crash, which rightly hurts)
      const hurts = []; const hurt = p.hurt.bind(p); p.hurt = (amount, emit) => { hurts.push({amount, fall: +p.fallDistance.toFixed(1), gliding: p.gliding, y: +(p.body.y - a.y).toFixed(1), z: +(p.body.z - a.z).toFixed(1)}); return hurt(amount, emit); };
      const health = p.health; p.yaw = 0; p.pitch = -0.6; T.tp(a.x + 0.5, a.y + 6, a.z + 20.5); p.body.vx = 0; p.body.vz = -14; await T.sim(0.2);
      for (let i = 0; i < 400 && !p.body.onGround; i++) await T.sim(0.05);
      await T.sim(0.2); out.landedFolded = p.body.onGround && !p.gliding; out.noFallDamage = p.health === health; out.hurts = hurts; p.hurt = hurt;
      // cameras
      out.cameraStart = g.settings.camera;
      await tap("camera"); out.afterF5 = g.settings.camera;
      await tap("camera2"); out.afterV = g.settings.camera;
      await T.sim(0.3);
      out.selfShown = !!g.selfView?.me?.model.group.visible; out.wingsFolded = g.selfView?.me?.model.parts.wingL.visible === true && g.selfView.me.wingOpen < 0.2;
      await tap("camera"); out.backToFirst = g.settings.camera === 0; await T.sim(0.3); out.selfHidden = !g.selfView?.me?.model.group.visible;
      g.setSettings({camera: 1}); T.tp(a.x + 0.5, a.y + 150, a.z + 0.5); await T.sim(0.5); await tap("jump"); p.pitch = -0.1; await T.sim(0.6);
      out.wingsOpenInThirdPerson = p.gliding && g.selfView.me.wingOpen > 0.8;
      for (const k of ["noGliderNoGlide", "worn", "opens", "diveBuildsSpeed", "pullUpSlows", "banks", "rollSettles", "landedFolded", "noFallDamage", "selfShown", "wingsFolded", "backToFirst", "selfHidden", "wingsOpenInThirdPerson"]) if (!out[k]) throw new Error(`glider check failed: ${k} ${JSON.stringify(out)}`);
      if (out.pullUpClimbed < 1 || out.afterF5 !== 1 || out.afterV !== 2) throw new Error(`glider check failed: ${JSON.stringify(out)}`);
      return out;
    });
  },
  /** Chat: T and / open the input, commands run, mistakes are explained, Tab completes, Up recalls, Escape closes, plain text is a player message. */
  async chat(page) {
    await page.evaluate(() => T.load({name: "t", seed: "penguin", mode: "survival", time: 0.2}));
    const out = {};
    const state = () => page.evaluate(() => { const g = __voxel.game; return {open: !!document.querySelector(".chat.open input"), value: document.querySelector(".chat input")?.value ?? null, uiOpen: g.uiOpen, mode: g.player.mode, time: +g.timeOfDay.toFixed(2), stone: __mods.items && g.inventory.count("stone"), last: g.chat.lines.slice(-3).map(l => `${l.kind}:${l.text}`), paused: !!document.querySelector("section[aria-label='Paused']")}; });
    const UI_WAIT_MS = 30000;
    const chatOpen = () => page.waitForFunction(() => !!document.querySelector(".chat.open input"), {timeout: UI_WAIT_MS});
    const chatClosed = () => page.waitForFunction(() => !document.querySelector(".chat.open input") && !__voxel.game.uiOpen, {timeout: UI_WAIT_MS});
    /** types a line and presses Enter; the chat closes and the line is logged (plain text or a command's answer) */
    const line = async text => { const n = await page.evaluate(() => __voxel.game.chat.lines.length); await page.keyboard.type(text); await page.keyboard.press("Enter"); await chatClosed(); await page.waitForFunction(n => __voxel.game.chat.lines.length > n, {timeout: UI_WAIT_MS}, n); };
    const openWith = async key => { await page.keyboard.press(key); await chatOpen(); };
    await openWith("KeyT");
    let s = await state(); out.tOpens = s.open && s.uiOpen; out.noPausedCard = !s.paused;
    await line("/creative"); s = await state(); out.creative = s.mode === "creative"; out.closedAfterEnter = !s.open && !s.uiOpen; out.log = s.last;
    await openWith("Slash");
    s = await state(); out.slashOpensWithSlash = s.open && s.value === "/";
    await line("time set midnight"); s = await state(); out.time = s.time === 0.75;
    await openWith("KeyT"); await line("/give stone 5"); s = await state(); out.give = s.stone === 5;
    await openWith("KeyT"); await line("/give nothing"); s = await state(); out.errorShown = s.last.some(l => l.startsWith("error:No item"));
    await openWith("KeyT"); await page.keyboard.type("/gam"); await page.keyboard.press("Tab");
    await page.waitForFunction(() => document.querySelector(".chat input")?.value !== "/gam", {timeout: UI_WAIT_MS}).catch(() => {});  // the check below reports a miss
    s = await state(); out.tabCompletes = s.value === "/gamemode ";
    for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace");
    await page.keyboard.press("ArrowUp"); s = await state(); out.historyRecalls = s.value === "/give nothing";
    await page.keyboard.press("Escape"); await chatClosed().catch(() => {}); s = await state(); out.escapeCloses = !s.open && !s.uiOpen;
    await openWith("KeyT"); await line("hello there"); s = await state(); out.playerMessage = s.last.at(-1) === "player:hello there";
    await openWith("KeyT"); await line("/tp ~ ~5 ~"); s = await state(); out.tp = s.last.at(-1).startsWith("info:Teleported");
    for (const [k, v] of Object.entries(out)) if (v === false) throw new Error(`chat check failed: ${k} ${JSON.stringify(out)}`);
    return out;
  },
  /** Held items: every item builds a model in a known category, switching lowers then raises, eating and swinging start their animations. */
  async hand(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.2});
      const g = __voxel.game, h = g.hand, {items, ITEM} = __mods, {categoryOf} = __voxel.modules.hand, out = {categories: {}};
      for (let id = 1; id < items.length; id++) {
        const model = h.build(id), cat = categoryOf(items[id]);
        if (model.category !== cat) throw new Error(`item ${items[id].key}: model category ${model.category} differs from ${cat}`);
        out.categories[cat] = (out.categories[cat] ?? 0) + 1;
      }
      T.heal(); g.player.hunger = 8;
      g.inventory.slots[0] = {id: ITEM.berries, n: 3}; g.inventory.slots[1] = {id: ITEM.iron_pickaxe, n: 1, dur: 100};
      g.inventory.selected = 0;
      await T.until(() => h.itemId === ITEM.berries && h.equip === 0);
      out.shownBerries = h.model.category;
      g.input.press("use"); await T.until(() => h.eat > 0); g.input.releaseAction("use");
      out.eatStarted = h.eat > 0; out.hungerAfter = +g.player.hunger.toFixed(1);
      // the lowering is seen as the swap at the bottom (a slow software renderer draws so few frames that the lowering itself cannot be sampled)
      let lowered = false; const swapModel = h.swapModel.bind(h); h.swapModel = () => { if (h.itemId === ITEM.berries && h.equip >= 1) lowered = true; swapModel(); };
      g.inventory.selected = 1;
      await T.until(() => h.itemId === ITEM.iron_pickaxe && h.equip === 0);
      out.loweredThenRaised = lowered && h.itemId === ITEM.iron_pickaxe && h.equip === 0; out.shownPickaxe = h.model.category;
      let swings = 0; const swingNow = h.swingNow.bind(h); h.swingNow = () => { swings++; swingNow(); };
      g.input.press("attack"); await T.until(() => swings > 0); g.input.releaseAction("attack"); out.swingStarted = swings > 0;
      // the bare hand is a fist that punches
      g.inventory.slots[g.inventory.selected] = null;
      await T.until(() => h.itemId === 0 && h.equip === 0);
      out.fist = h.model.category === "fist" && h.group.visible;
      h.freeze = false; h.swingNow(); out.fistSwings = h.swing > 0;
      // a blow on a creature lands after the swing's contact time: pause, then a nudge of the view
      // the pause is a few game frames long and a slow renderer runs them inside one drawn frame, so the test counts the blow landing instead of sampling hitPause
      let paused = false; const landHit = g.landHit.bind(g); g.landHit = () => { paused = g.hitPause <= 0; landHit(); paused = paused && g.hitPause > 0; }; g.hitFeel(1);  // <= 0: a pause that ran out mid-step leaves hitPause a little below zero
      await T.until(() => paused);
      out.hitPauseRan = paused;
      for (const kind of ["sword", "axe", "pickaxe", "spade", "mallet", "tool", "wand", "block", "food", "aim", "lens", "upright", "flat", "fist"]) {
        const pose = h.poses[kind]; if (!pose.swing.keys.length || pose.swing.time <= 0) throw new Error(`pose ${kind} has no swing`);
      }
      for (const k of ["fist", "fistSwings", "eatStarted", "swingStarted", "loweredThenRaised", "hitPauseRan"]) if (!out[k]) throw new Error(`hand check failed: ${k}`);
      return out;
    });
  },
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let failed = 0;
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    page.on("console", m => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 300)); });
    page.on("pageerror", e => console.log("[pageerror]", e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")));
    await page.evaluateOnNewDocument(LINK_HOOK, LINK_WAIT_MS, LINK_DEFS_CHARS);
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:49320/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(async () => {
      const {blocks, items, mobs, save, combat} = __voxel.modules;
      window.__mods = {blocks: blocks.blocks, ID: blocks.ID, items: items.items, ITEM: items.ITEM, recipes: items.recipes, GUNS: items.GUNS, KINDS: mobs.KINDS, save, combat};
    });
    await page.evaluate(HELPERS);
    for (const [name, fn] of Object.entries(CHECKS)) {
      if (ONLY && !ONLY.includes(name)) continue;
      const t0 = Date.now();
      let result;
      try { result = await fn(page); } catch (err) { result = {error: err.message}; failed++; }
      await page.screenshot({path: `${OUT}/${name}.png`});
      console.log(name, `(${((Date.now() - t0) / 1000).toFixed(1)}s)`, JSON.stringify(result));
      for (const w of await page.evaluate(() => window.__linkWaits.splice(0))) console.log(`  [link wait] ${w.ms} ms in "${name}" ${w.defs}`); // three.js links a program the first time it is drawn and the page waits for the driver: a freeze
    }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
