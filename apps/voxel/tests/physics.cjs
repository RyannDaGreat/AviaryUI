// Physics checks in the real game (software WebGL), physics 2.3.3. Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/physics.cjs [outDir] [only, e.g. chain or door,mountain]
// chain:    standing on a chain link, the chain is broken next to the feet: the player falls from where they stood (no jump; 2.3.1 sent them to 0, 0, 0)
// freed:    standing on the island, every chain is cut: the player rides the island up with no jump
// door:     a door swings open into the player: the player is pushed a little, never thrown
// mountain: a freed island drifting into a wall of stone stops at it with no block inside the wall
// A frame is one 0.05 s game step (the test owns the clock). Screenshots go to outDir (default agents/.scratchpad/voxel2/tests/physics).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
/** A check is one long page call (seconds of simulated play in software rendering). */
const PROTOCOL_TIMEOUT_MS = 900000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/physics"));
const ONLY = process.argv[3]?.split(",");
fs.mkdirSync(OUT, {recursive: true});

/** Page-side helpers, installed once. */
const HELPERS = () => {
  const g = () => __voxel.game;
  /** Game seconds per drawn frame while a check runs the clock. */
  const SIM_STEP = 0.05;
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    frames: (n = 1) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    async sim(seconds) { for (let left = seconds; left > 1e-9; left -= SIM_STEP) { g().advance(Math.min(left, SIM_STEP)); await T.frames(1); } },
    /** Runs the world step by step while recording the player: per frame, the distance moved and how much farther it went than its speed (own plus carried) explains (a jump; a landing moves less, not more). */
    async track(seconds, each = () => {}) {
      const b = g().player.body, rec = {maxStep: 0, maxJump: 0, frames: 0, path: []};
      for (let t = 0; t < seconds; t += SIM_STEP) {
        const p0 = [b.x, b.y, b.z], v = [b.vx, b.vy, b.vz];
        each();
        g().advance(SIM_STEP); await T.frames(1);
        const d = [b.x - p0[0], b.y - p0[1], b.z - p0[2]], step = Math.hypot(...d);
        const carried = b.ride ? b.ride.mover.velocityAt?.(b.ride.handle) ?? [0, 0, 0] : [0, 0, 0];
        const jump = Math.max(0, step - Math.hypot(v[0] + carried[0], v[1] + carried[1], v[2] + carried[2]) * SIM_STEP);
        rec.maxStep = Math.max(rec.maxStep, step); rec.maxJump = Math.max(rec.maxJump, jump); rec.frames++;
        rec.path.push([+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2)]);
      }
      rec.maxStep = +rec.maxStep.toFixed(3); rec.maxJump = +rec.maxJump.toFixed(3);
      return rec;
    },
    expect(out, conds, label) { const bad = Object.entries(conds).filter(([, ok]) => !ok).map(([k]) => k); if (bad.length) throw new Error(`${label} check failed: ${bad.join(", ")} ${JSON.stringify(out)}`); },
    look(x, y, z) { const p = g().player, e = p.eye, dx = x - e[0], dy = y - e[1], dz = z - e[2]; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); },
    tp(x, y, z) { g().player.teleport(x, y, z); },
    async load(spec) {
      g().manualClock = false;
      if (g().settings.camera !== 0) g().setSettings({camera: 0});
      __voxel.startWorld(spec); g().input.scripted = true;
      const w0 = performance.now(), LOAD_MS = 240000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - w0 > LOAD_MS) throw new Error(`world did not load in ${LOAD_MS} ms`); await T.wait(100); }
      g().manualClock = true;
      await T.sim(0.3);
    },
    /** Loads the Sky Island demo (creative, so nothing hurts) and waits until its island is built and meshed. Returns the island. */
    async island() {
      const spec = __voxel.DEMOS.find(d => d.id === "skyisland").spec;
      await T.load({...spec, mode: "creative"});
      const w0 = performance.now(), WAIT_MS = 180000;
      while ((!g().skyislands.active.size || g().assemblies.meshing) && performance.now() - w0 < WAIT_MS) await T.sim(0.05);
      const isl = [...g().skyislands.active.values()][0];
      if (!isl) throw new Error("no sky island was built");
      return isl;
    },
    /** A local cell on an island's top with two cells of air above, about r blocks from the middle: [lx, ly, lz] of the first air cell. */
    deckSpot(asm, r) {
      for (let a = 0; a < 64; a++) {
        const lx = Math.round(Math.cos(a / 64 * Math.PI * 2) * r), lz = Math.round(Math.sin(a / 64 * Math.PI * 2) * r);
        for (let ly = 12; ly >= -4; ly--) {
          const here = asm.grid.get(lx, ly, lz);
          if (here && __mods.blocks[here].solid && !asm.grid.get(lx, ly + 1, lz) && !asm.grid.get(lx, ly + 2, lz) && !asm.grid.get(lx, ly + 3, lz)) return [lx, ly + 1, lz];
          if (here) break;
        }
      }
      throw new Error("no open spot on the island deck");
    },
    /** Island cells whose middle lies inside a solid world block (an overlap of at least half a block), counted. */
    islandInWorld(asm) {
      let n = 0;
      asm.grid.forEach((lx, ly, lz, id) => {
        if (!__mods.blocks[id].solid) return;
        const w = asm.toWorld([lx + 0.5, ly + 0.5, lz + 0.5]), here = g().world.getBlock(Math.floor(w[0]), Math.floor(w[1]), Math.floor(w[2]));
        if (here > 0 && __mods.blocks[here].solid) n++;
      });
      return n;
    },
  };
};

const CHECKS = {
  async chain(page) {
    return page.evaluate(async () => {
      const g = __voxel.game, isl = await T.island(), out = {};
      const c = isl.tethers.chains.find(ch => ch.alive), ci = isl.tethers.chains.indexOf(c), i = Math.floor(c.count / 2);
      const at = () => [c.lp[i * 3], c.lp[i * 3 + 1], c.lp[i * 3 + 2]];
      const p = at();
      T.tp(p[0], p[1] + 0.25, p[2]); g.player.flying = false;
      await T.sim(1);
      const b = g.player.body;
      out.ridesChain = b.ride?.mover === isl.tethers;
      out.before = [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2)];
      T.look(c.lp[(i + 1) * 3], c.lp[(i + 1) * 3 + 1], c.lp[(i + 1) * 3 + 2]);
      isl.tethers.snap(ci, i + 1); // breaks the chain at the next link, the way mining it does (TetherSet.breakHit)
      const early = await T.track(0.6), late = await T.track(2.4);
      out.after = late.path.at(-1); out.early = {maxStep: early.maxStep, maxJump: early.maxJump}; out.late = {maxStep: late.maxStep, maxJump: late.maxJump};
      out.horizontal = +Math.hypot(out.after[0] - out.before[0], out.after[2] - out.before[2]).toFixed(2);
      out.nearOrigin = Math.hypot(b.x, b.z) < 50;
      T.expect(out, {ridesChain: out.ridesChain, earlyUnderOneBlock: early.maxStep < 1, noJump: Math.max(early.maxJump, late.maxJump) < 0.5, stayedNear: out.horizontal < 4, notAtOrigin: !out.nearOrigin}, "chain");
      return out;
    });
  },

  async freed(page) {
    return page.evaluate(async () => {
      const g = __voxel.game, isl = await T.island(), asm = isl.asm, out = {};
      const spot = T.deckSpot(asm, 9), w = asm.toWorld([spot[0] + 0.5, spot[1] + 0.02, spot[2] + 0.5]);
      T.tp(w[0], w[1], w[2]); g.player.flying = false;
      await T.sim(1);
      out.ridesIsland = g.player.body.ride?.mover === asm;
      const local0 = asm.toLocal([g.player.body.x, g.player.body.y, g.player.body.z]);
      isl.tethers.chains.forEach((c, k) => { if (c.alive) isl.tethers.snap(k, Math.floor(c.count / 2)); });
      out.free = !!isl.free;
      let islandStep = 0, last = [...asm.pos];
      const rec = await T.track(4, () => { islandStep = Math.max(islandStep, Math.hypot(asm.pos[0] - last[0], asm.pos[1] - last[1], asm.pos[2] - last[2])); last = [...asm.pos]; });
      out.islandMaxStep = +islandStep.toFixed(3);
      const local1 = asm.toLocal([g.player.body.x, g.player.body.y, g.player.body.z]);
      out.maxStep = rec.maxStep; out.maxJump = rec.maxJump; out.stillRiding = g.player.body.ride?.mover === asm;
      out.slidOnDeck = +Math.hypot(local1[0] - local0[0], local1[1] - local0[1], local1[2] - local0[2]).toFixed(3);
      out.rose = +(asm.pos[1] - isl.rest[1]).toFixed(2);
      // the island climbs at most 3 blocks a second (sway.js RISE_SPEED): 0.15 a frame, plus sway and bob; 2.3.1 jumped by the whole sway offset on the last snap
      T.expect(out, {ridesIsland: out.ridesIsland, free: out.free, smooth: rec.maxStep < 0.4 && out.islandMaxStep < 0.4, noJump: rec.maxJump < 0.5, stillRiding: out.stillRiding, staysOnItsSpot: out.slidOnDeck < 0.3}, "freed");
      return out;
    });
  },

  async door(page) {
    return page.evaluate(async () => {
      await T.load({name: "t", seed: "penguin", mode: "creative", time: 0.3});
      const g = __voxel.game, {ID, ITEM} = __mods, out = {};
      // a level floor, a door placed from the hotbar the way a player places it
      const b = g.player.body, x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      for (let x = x0 - 8; x <= x0 + 8; x++) for (let z = z0 - 8; z <= z0 + 8; z++) { g.world.setBlock(x, y0 - 1, z, ID.stone); for (let y = y0; y < y0 + 6; y++) g.world.setBlock(x, y, z, 0); }
      const D = {x: x0, y: y0, z: z0 - 2};
      g.inventory.add(ITEM.door_oak, 1); g.inventory.selected = g.inventory.slots.findIndex(s => s && s.id === ITEM.door_oak);
      T.tp(x0 + 0.5, y0, z0 + 1.5); g.player.flying = false; T.look(D.x + 0.5, D.y, D.z + 0.5); // the top face of the floor block under the door cell
      await T.sim(0.3);
      g.input.press("use"); await T.sim(0.1); g.input.releaseAction("use"); await T.sim(0.3);
      out.placed = !!g.mb.constructAt(D.x, D.y, D.z);
      // stand inside the door's cell, where the leaf swings, and open it
      T.tp(D.x + 0.5, D.y, D.z + 0.5); await T.sim(0.3);
      out.start = [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2)];
      out.used = g.mb.use({x: D.x, y: D.y, z: D.z});
      const rec = await T.track(2.5);
      out.end = rec.path.at(-1); out.maxStep = rec.maxStep; out.maxJump = rec.maxJump;
      out.moved = +Math.hypot(out.end[0] - out.start[0], out.end[1] - out.start[1], out.end[2] - out.start[2]).toFixed(3);
      out.animsLeft = g.mb.anims.size;
      // nothing of the open door overlaps the body at the end
      const {collisionBoxes} = __voxel.modules.blocks, half = b.w / 2;
      out.overlap = false;
      for (let y = Math.floor(b.y); y <= Math.floor(b.y + b.h); y++) for (let z = Math.floor(b.z - half); z <= Math.floor(b.z + half); z++) for (let x = Math.floor(b.x - half); x <= Math.floor(b.x + half); x++) {
        const id = g.world.getBlock(x, y, z); if (id <= 0) continue;
        for (const q of collisionBoxes(id) ?? []) if (b.x + half > x + q[0] / 16 + 1e-3 && b.x - half < x + q[3] / 16 - 1e-3 && b.y + b.h > y + q[1] / 16 + 1e-3 && b.y < y + q[4] / 16 - 1e-3 && b.z + half > z + q[2] / 16 + 1e-3 && b.z - half < z + q[5] / 16 - 1e-3) out.overlap = true;
      }
      T.expect(out, {placed: out.placed, used: out.used, underOneBlock: rec.maxStep < 1, pushedAtMostTwo: out.moved <= 2, noOverlap: !out.overlap}, "door");
      return out;
    });
  },

  async mountain(page) {
    return page.evaluate(async () => {
      const g = __voxel.game, {ID} = __mods, isl = await T.island(), asm = isl.asm, out = {};
      isl.tethers.chains.forEach((c, k) => { if (c.alive) isl.tethers.snap(k, Math.floor(c.count / 2)); });
      await T.sim(0.2);
      // the island hovers where it is and drifts east into a wall of stone: cruise height = here, a fixed drift
      const f = isl.free, ctl = isl.controller;
      isl.site = {...isl.site, pos: [isl.site.pos[0], f.y - 70, isl.site.pos[2]]}; // cruise = site.pos[1] + 70 (sway.js)
      f.vy = 0; ctl.drift = [1, 0]; ctl.flightSpeed = 3;
      const bounds = () => { let lo = Infinity, hi = -Infinity; asm.grid.forEach((lx, ly, lz) => { const w = asm.toWorld([lx + 1, ly, lz]); hi = Math.max(hi, w[0]); lo = Math.min(lo, w[0]); }); return [lo, hi]; };
      const [, east] = bounds(), wallX = Math.floor(east) + 6, y0 = Math.floor(asm.pos[1]) - 40, y1 = Math.floor(asm.pos[1]) + 12, zc = Math.floor(asm.pos[2]);
      for (let x = wallX; x < wallX + 3; x++) for (let z = zc - 40; z <= zc + 40; z++) for (let y = y0; y <= y1; y++) g.world.setBlock(x, y, z, ID.stone);
      out.wallX = wallX; out.startEast = +east.toFixed(2);
      let maxEast = -Infinity, worst = 0;
      for (let t = 0; t < 10; t += 0.05) {
        ctl.flightSpeed = Math.max(ctl.flightSpeed, 3);
        await T.sim(0.05);
        maxEast = Math.max(maxEast, bounds()[1]); worst = Math.max(worst, T.islandInWorld(asm));
        if (ctl.drift[0] < 0 && t > 1) break; // it touched the wall and turned away
      }
      out.maxEast = +maxEast.toFixed(2); out.cellsInWall = worst; out.turnedAway = ctl.drift[0] < 0;
      T.look(wallX, asm.pos[1] - 10, zc); g.player.flying = true;
      T.tp(asm.pos[0] + 10, asm.pos[1] + 15, asm.pos[2] - 70); T.look(wallX, asm.pos[1] - 10, zc);
      await T.sim(0.5);
      T.expect(out, {reachedWall: maxEast > wallX - 1, stoppedAtWall: maxEast <= wallX + 0.1, noCellInWall: worst === 0, turnedAway: out.turnedAway}, "mountain");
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
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:49320/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(() => { const {blocks, items} = __voxel.modules; window.__mods = {blocks: blocks.blocks, ID: blocks.ID, ITEM: items.ITEM}; });
    await page.evaluate(HELPERS);
    for (const [name, fn] of Object.entries(CHECKS)) {
      if (ONLY && !ONLY.includes(name)) continue;
      const t0 = Date.now();
      let result;
      try { result = await fn(page); } catch (err) { result = {error: err.message}; failed++; }
      await page.screenshot({path: `${OUT}/${name}.png`});
      if (result && result.path) delete result.path;
      console.log(name, `(${((Date.now() - t0) / 1000).toFixed(1)}s)`, JSON.stringify(result));
    }
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})();
