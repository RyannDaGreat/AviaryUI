// Light engine checks for Penguin Voxel (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:49711/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/light.cjs [outDir] [only]
// Needs the dev server (the page imports game modules by path). Each check drives the real game and asserts on state; screenshots go to outDir.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/light"));
const ONLY = process.argv[3];
fs.mkdirSync(OUT, {recursive: true});

const HELPERS = () => {
  const g = () => __voxel.game;
  window.K = {E: 2, M: 7}; // facings: lantern east; mirror that turns an eastbound beam north
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    /** Waits until the game has simulated `seconds` of play time. */
    async sim(seconds) {
      const t0 = g().playTime, w0 = performance.now();
      while (g().playTime - t0 < seconds) { if (performance.now() - w0 > 60000 + seconds * 20000) throw new Error("sim stalled"); await T.wait(50); }
    },
    look(x, y, z) { const p = g().player, e = p.eye, dx = x - e[0], dy = y - e[1], dz = z - e[2]; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); },
    async load(spec) {
      __voxel.startWorld(spec); g().input.scripted = true;
      while (!g().world || g().loading || !g().hud) await T.wait(100);
      await T.wait(300);
    },
    /** Levels a pad around the player (stone floor, air above) and returns its origin: the first air cell at the player's feet. */
    pad(half = 16, height = 14) {
      const {ID} = __voxel, b = g().player.body, x0 = Math.floor(b.x), z0 = Math.floor(b.z), y0 = Math.floor(b.y);
      for (let x = x0 - half; x <= x0 + half; x++) for (let z = z0 - half; z <= z0 + half; z++) { g().world.setBlock(x, y0 - 1, z, ID.stone); for (let y = y0; y < y0 + height; y++) g().world.setBlock(x, y, z, 0); }
      g().player.teleport(x0 + 0.5, y0, z0 + 0.5);
      return {x: x0, y: y0, z: z0};
    },
    /** Places a part block and gives it a facing. */
    put(key, x, y, z, facing) {
      g().world.setBlock(x, y, z, __voxel.ID[key]);
      const p = g().light.net.partAt(x, y, z);
      if (p && facing !== undefined) { p.facing = facing; g().light.net.invalidateCell(p.key); }
      return p;
    },
    power(x, y, z) { const net = g().light.net; return net.power(net.partAt(x, y, z)); },
    select(key) { const id = g().light.itemId(key); if (!g().inventory.count(key)) g().inventory.add(id, 4); g().inventory.selected = g().inventory.slots.findIndex(s => s && s.id === id); },
  };
};

const CHECKS = {
  /** A lantern, a mirror and a lamp: the lamp lights; turning the mirror cuts it; eight turns restore it. */
  async beams(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.53, districts: false});
      const o = T.pad(), out = {}, g = __voxel.game;
      T.put("beam_lantern", o.x, o.y, o.z, K.E); T.put("beam_mirror", o.x + 6, o.y, o.z, K.M); T.put("beam_lamp", o.x + 6, o.y, o.z - 5);
      await T.sim(1);
      out.lampMlm = T.power(o.x + 6, o.y, o.z - 5);
      out.lit = out.lampMlm >= 1000;
      const mirror = g.light.net.partAt(o.x + 6, o.y, o.z);
      g.light.net.rotate(mirror); await T.sim(0.5);
      out.afterTurn = T.power(o.x + 6, o.y, o.z - 5); out.cutByTurn = out.afterTurn < 1000;
      for (let i = 0; i < 7; i++) g.light.net.rotate(mirror);
      await T.sim(0.5);
      out.restored = T.power(o.x + 6, o.y, o.z - 5) === out.lampMlm;
      out.ribbons = g.light.ribbons.counts();
      out.volumeGain = g.renderer.uniforms.uBeamGain.value;
      out.volumeBytes = g.light.volume.bytes.reduce((n, v) => n + (v ? 1 : 0), 0);
      T.look(o.x + 3, o.y, o.z); g.player.teleport(o.x + 3.5, o.y, o.z + 6); T.look(o.x + 4, o.y + 0.5, o.z - 2);
      await T.sim(0.6);
      return out;
    });
  },

  /** Moving a mirror remeshes no chunk. */
  async noRemesh(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.53, districts: false});
      const o = T.pad(), g = __voxel.game, out = {};
      T.put("beam_lantern", o.x, o.y, o.z, K.E); const mirror = T.put("beam_mirror", o.x + 6, o.y, o.z, K.M);
      await T.sim(1.5);
      // count every remesh request and block write made while the mirror turns (the rest of the world may still be loading, so only count inside the turns)
      let marks = 0, writes = 0; const mark = g.world.markDirty, set = g.world.setBlock;
      g.world.markDirty = (...a) => { marks++; return mark.apply(g.world, a); };
      g.world.setBlock = (...a) => { writes++; return set.apply(g.world, a); };
      for (let i = 0; i < 16; i++) { g.light.net.rotate(mirror); g.light.update(0.1); }
      g.world.markDirty = mark; g.world.setBlock = set;
      out.turns = 16; out.remeshRequests = marks; out.blockWrites = writes; out.noRemesh = marks === 0 && writes === 0;
      return out;
    });
  },

  /** Frozen light: an idle assembly freezes; a block in its path thaws it. */
  async frozen(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.53, districts: false});
      const o = T.pad(), g = __voxel.game, out = {}, net = g.light.net;
      T.put("beam_lantern", o.x, o.y, o.z, K.E); T.put("beam_lamp", o.x + 8, o.y, o.z);
      await T.sim(3);
      out.frozenBeams = net.counts().frozenBeams; out.frozenRibbons = g.light.ribbons.counts().frozen; out.froze = out.frozenBeams > 0 && out.frozenRibbons > 0;
      const v = net.frozenVersion;
      g.world.setBlock(o.x + 4, o.y, o.z, __voxel.ID.stone);
      await T.sim(0.5);
      out.thawed = net.counts().liveBeams > 0 || net.frozenVersion !== v;
      out.lampOffAfterBlock = T.power(o.x + 8, o.y, o.z) < 1000;
      g.world.setBlock(o.x + 4, o.y, o.z, 0);
      await T.sim(0.5);
      out.lampOnAgain = T.power(o.x + 8, o.y, o.z) >= 1000;
      return out;
    });
  },

  /** Placing a part by hand: the ghost preview shows the beam with a lumen value at each bend, then the part goes down with the facing from the view. */
  async placing(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.53, districts: false});
      const o = T.pad(), g = __voxel.game, out = {};
      T.put("beam_lantern", o.x, o.y, o.z, K.E);
      await T.sim(0.5); // the lantern needs a tick to trace; the ghost shows what the beams would do with the part in hand
      T.select("beam_mirror");
      // stand south-east of the beam's line, look at the floor cell on the line 5 blocks east of the lantern
      g.player.teleport(o.x + 9.5, o.y, o.z + 4.5); T.look(o.x + 5.5, o.y, o.z + 0.5); // looking north-west: the mirror comes down facing so it bends the beam
      for (let i = 0; i < 12; i++) { g.interact.aim(); g.light.updateGhost(); if (g.light.ribbons.counts().ghost > 0) break; await T.wait(60); }
      const t = g.interact.target; out.aimed = t ? [t.x, t.y, t.z] : null;
      const held = g.light.heldItem(), kind = held ? held.key : null;
      out.debug = {held: kind, ghostOn: g.light.ghostOn, key: g.light.ghostKey, lantern: [o.x, o.y, o.z], previewLines: t ? g.light.net.preview("mirror", t.x, t.y + 1, t.z, 3).polylines.length : -1, sources: g.light.net.sources.size};
      out.ghost = g.light.ribbons.counts().ghost; out.labels = g.light.labels.pool.filter(s => s.visible).length;
      g.input.press("use"); await T.wait(200); g.input.releaseAction("use"); await T.sim(0.5);
      out.placedParts = [...g.light.net.parts.values()].filter(p => p.kind === "mirror").map(p => [p.x, p.y, p.z, p.facing]);
      out.ghostShown = out.ghost > 0 && out.labels > 0; out.placed = out.placedParts.length === 1;
      return out;
    });
  },

  /** The Lumen Ledger: hold use on a part for a few seconds to open it; the overlay then shows its lumens; reopening stamps before and after. */
  async ledger(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.53, districts: false});
      const o = T.pad(), g = __voxel.game, out = {};
      T.put("beam_lantern", o.x, o.y, o.z, K.E); const lamp = T.put("beam_lamp", o.x + 5, o.y, o.z);
      await T.sim(1);
      T.select("lumen_ledger");
      g.player.teleport(o.x + 5.5, o.y, o.z + 3.5); T.look(o.x + 5.5, o.y + 0.4, o.z + 0.5);
      for (let i = 0; i < 12; i++) { g.interact.aim(); if (g.light.aimedPart()) break; await T.wait(60); }
      out.aimed = !!g.light.aimedPart();
      await T.sim(0.3);
      out.sealedBefore = String(g.hud.light.ledger?.aimed?.sealed);
      g.input.press("use"); await T.sim(1.0);
      out.progressMid = g.light.ledger.progress > 0.1 && g.light.ledger.progress < 1;
      await T.sim(2.5); g.input.releaseAction("use");
      await T.sim(0.3);
      out.inspected = g.light.net.inspected.has(lamp.key);
      out.shown = g.hud.light.ledger?.aimed;
      // a change, then inspect again: the old reading becomes "before"
      g.world.setBlock(o.x + 2, o.y, o.z, __voxel.ID.stone);
      await T.sim(0.5);
      g.input.press("use"); await T.sim(3.2); g.input.releaseAction("use"); await T.sim(0.3);
      out.stamp = g.light.net.stamps.get(lamp.key);
      out.noDirections = !JSON.stringify(g.hud.light.ledger).match(/north|south|east|west|facing/i);
      return out;
    });
  },

  /** Machines: a saw cuts a log into six planks that a belt carries off; the hopper feeds the saw. */
  async machines(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.53, districts: false});
      const o = T.pad(), g = __voxel.game, out = {}, net = g.light.net;
      // the factory's layout: lantern -> rotor -> shaft -> gearbox row; a saw beside the row with a hopper of logs; belts run on from the saw
      T.put("beam_lantern", o.x, o.y, o.z, K.E); const rotor = T.put("beam_rotor", o.x + 5, o.y, o.z, 0);
      T.put("beam_shaft", o.x + 6, o.y, o.z, 2);
      for (const dx of [7, 8, 9, 10]) T.put("beam_gearbox", o.x + dx, o.y, o.z, 0);
      const saw = T.put("beam_saw", o.x + 7, o.y, o.z + 1, 2);
      const belts = [8, 9, 10].map(dx => T.put("beam_conveyor", o.x + dx, o.y, o.z + 1, 6));
      const hopper = T.put("beam_hopper", o.x + 7, o.y + 1, o.z + 1, 0);
      hopper.inv = {in: [{key: "oak_log", n: 2}], out: []};
      await T.sim(2);
      out.rotorMlm = T.power(o.x + 5, o.y, o.z); out.speeds = [rotor, saw, ...belts].map(p => net.speedOf(p));
      out.powered = out.speeds.every(v => v !== 0);
      await T.sim(14);
      const planks = g.drops.list.filter(d => g.light.itemKey(d.stack.id) === "oak_planks").reduce((n, d) => n + d.stack.n, 0);
      const onBelts = belts.reduce((n, p) => n + (p.belt ?? []).length, 0), inSaw = (saw.inv?.out ?? []).reduce((n, e) => n + e.n, 0);
      out.planksDropped = planks; out.onBelts = onBelts; out.inSaw = inSaw; out.hopperLeft = (hopper.inv?.in ?? []).reduce((n, e) => n + e.n, 0);
      out.sawedAndMoved = planks + onBelts + inSaw >= 6 && out.hopperLeft <= 1;
      return out;
    });
  },

  /** Contraptions: a drive turned by a shaft lifts its blocks into a moving assembly (an elevator that rises, a drawbridge that hinges up). */
  async contraptions(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.53, districts: false});
      const o = T.pad(), g = __voxel.game, out = {}, plank = __voxel.ID.oak_planks, UP = 8, NORTH = 0, set = (x, y, z, id) => g.world.setBlock(x, y, z, id);
      for (const dz of [0, 8]) { // two straight lines: lantern -> rotor -> shaft -> drive (straight through, so the turning keeps its sign)
        T.put("beam_lantern", o.x, o.y, o.z + dz, K.E); T.put("beam_rotor", o.x + 5, o.y, o.z + dz, 0); T.put("beam_shaft", o.x + 6, o.y, o.z + dz, 2);
      }
      T.put("beam_drive", o.x + 7, o.y, o.z, UP);
      for (let dx = 6; dx <= 8; dx++) for (let dz = -1; dz <= 1; dz++) set(o.x + dx, o.y + 1, o.z + dz, plank);
      T.put("beam_drive", o.x + 7, o.y, o.z + 8, NORTH);
      for (let dx = 6; dx <= 8; dx++) for (let dz = 4; dz <= 7; dz++) set(o.x + dx, o.y, o.z + dz, plank);
      await T.sim(5);
      const kinds = g.assemblies.list.filter(a => a.kind === "drive");
      const lift = kinds.find(a => a.state.mode === "elevator"), bridge = kinds.find(a => a.state.mode === "drawbridge");
      out.assemblies = kinds.length;
      out.liftTravel = lift?.state.t; out.bridgeAngle = bridge?.state.t;
      out.elevatorRose = !!lift && lift.pos[1] > o.y + 1.5 && g.world.getBlock(o.x + 7, o.y + 1, o.z) === 0;
      out.bridgeHinged = !!bridge && Math.abs(bridge.quat[0]) > 0.3 && g.world.getBlock(o.x + 7, o.y, o.z + 5) === 0;
      T.look(o.x + 7, o.y + 3, o.z + 3); g.player.teleport(o.x + 11.5, o.y, o.z + 12.5); T.look(o.x + 7, o.y + 3, o.z + 3);
      await T.sim(0.4);
      return out;
    });
  },

  /** Saving: the parts, their facings and their machine buffers survive a save and a reload. */
  async save(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.53, districts: false});
      const o = T.pad(), g = __voxel.game, out = {};
      T.put("beam_lantern", o.x, o.y, o.z, K.E); T.put("beam_mirror", o.x + 6, o.y, o.z, K.M); T.put("beam_lamp", o.x + 6, o.y, o.z - 5);
      T.put("beam_saw", o.x + 2, o.y, o.z + 2, 2).inv = {in: [{key: "oak_log", n: 3}], out: []}; // an unpowered saw keeps its logs
      await T.sim(0.5);
      const snap = g.rawSnapshot(), light = JSON.parse(JSON.stringify(snap.light));
      out.savedParts = light.net.parts.length;
      await T.load({...snap, light, districts: false});
      const g2 = __voxel.game;
      await T.sim(1.2);
      const mirror = g2.light.net.partAt(o.x + 6, o.y, o.z);
      out.mirrorFacing = mirror?.facing; out.restoredParts = g2.light.net.parts.size;
      out.sameParts = out.restoredParts === out.savedParts;
      out.lampLit = T.power(o.x + 6, o.y, o.z - 5) >= 1000;
      out.sawInput = g2.light.net.partAt(o.x + 2, o.y, o.z + 2)?.inv?.in;
      out.machineBufferKept = out.sawInput?.[0]?.n === 3 && out.sawInput[0].key === "oak_log";
      return out;
    });
  },

  /** Districts: the pre-generator still runs, but the old constellations are off (beacon/site.js Light Gardens replaced them): none is found and no far ribbon is drawn. */
  async districts(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.53});
      const g = __voxel.game, out = {};
      for (let i = 0; i < 100 && g.light.districts.cache.size < 9; i++) await T.wait(200);
      out.cached = g.light.districts.cache.size; out.preGenerated = out.cached >= 9; out.found = [...g.light.districts.cache.values()].filter(Boolean).length; out.noOldPosts = out.found === 0;
      await T.sim(1);
      out.farRibbons = g.light.ribbons.counts().far; out.noFarRibbons = out.farRibbons === 0; out.stats = g.light.districts.stats;
      return out;
    });
  },
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  let failed = 0;
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 960, height: 540});
    page.on("console", m => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 300)); });
    // the tree is shared: page errors are shown, but a check passes or fails on its own assertions (every boolean in its result must be true)
    page.on("pageerror", e => console.log("[pageerror]", e.message.split("\n")[0]));
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:49711/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(HELPERS);
    for (const [name, fn] of Object.entries(CHECKS)) {
      if (ONLY && ONLY !== name) continue;
      const t0 = Date.now();
      let result;
      try { await page.evaluate(HELPERS); result = await fn(page); } catch (err) { result = {error: err.message}; failed++; }
      if (Object.values(result).some(v => v === false)) failed++;
      await page.screenshot({path: `${OUT}/${name}.png`});
      console.log(name, `(${((Date.now() - t0) / 1000).toFixed(1)}s)`, JSON.stringify(result));
    }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
