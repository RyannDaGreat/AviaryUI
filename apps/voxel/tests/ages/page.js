// Page-side helpers for the Ages playtests (installed by tests/ages/harness.mjs as `window.A`). Plain script, no imports.
// Everything the player does goes through the game's own input layer (held keys, mouse look, the use button), one game step at a time.
// The clock is the test's (game.manualClock): a drawn frame never moves the world, `A.sim` does, so software GL speed does not matter.
(() => {
  const g = () => __voxel.game;
  /** Game seconds per game step (the largest step the game takes in one go). */
  const STEP = 0.05;
  /** Game steps between two drawn frames: the world only needs real time for its workers (chunk generation), not for the simulation. */
  const STEPS_PER_FRAME = 4;
  /** A walker that moved less than this many blocks in STUCK_SECONDS is blocked and jumps. */
  const STUCK_MOVE = 0.06, STUCK_SECONDS = 0.35;
  /** Distance (blocks) from a node that lies one step up at which the walker starts jumping, so it clears the step before it presses against the wall. */
  const JUMP_NEAR = 1.3;
  /** Radians of turn the walker allows per step (a quick mouse flick). */
  const TURN_PER_STEP = 0.5;
  /** Heading error (radians) above which the walker stops and turns on the spot first. */
  const TURN_IN_PLACE = 0.6;
  /** Real milliseconds to wait for chunk meshes after arriving somewhere. */
  const SETTLE_MS = 4000;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const frames = (n = 2) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const norm = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const body = () => g().player.body;
  const fail = (msg, extra) => { throw new Error(`${msg} ${JSON.stringify({pos: A.pos(), around: A.around(), ...extra})}`); };

  const A = window.A = {
    wait, frames,
    pos() { const b = body(); return [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2)]; },
    /** Block keys of the 3 x 3 cells around the feet, at foot, knee-up and head height and one below (a stuck walker's surroundings): "dx,dz: below|feet|head|above". */
    around() {
      const b = body(), x = Math.floor(b.x), y = Math.floor(b.y), z = Math.floor(b.z), out = {};
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) out[`${dx},${dz}`] = [-1, 0, 1, 2].map(dy => A.blockKey(x + dx, y + dy, z + dz)).join("|");
      return out;
    },
    /** The last toast line (the game's short messages). */
    say() { return g().toast?.text ?? ""; },
    runtime() { return g().ages.run; },
    /** Runs the world `seconds` of game time in game steps; draws a frame now and then. Throws when the player died. */
    async sim(seconds, label = "") {
      let k = 0;
      for (let left = seconds; left > 1e-9; left -= STEP) {
        const before = g().player.health;
        g().advance(Math.min(left, STEP));
        if (g().player.health < before) (A.hurts ??= []).push({from: before, to: g().player.health, pos: A.pos(), vy: g().player.body.vy, label});
        if (g().player.dead) fail("player died", {label, health: g().player.health, hurts: A.hurts.slice(-5)});
        if (++k % STEPS_PER_FRAME === 0) await frames(1);
      }
      await frames(1);
    },
    /** Steps until `cond()` holds or `seconds` pass; returns whether it held. */
    async until(cond, seconds = 10) { for (let t = 0; !cond() && t < seconds; t += STEP) await A.sim(STEP); return !!cond(); },
    async load(spec) {
      g().manualClock = false;
      __voxel.startWorld(spec); g().input.scripted = true;
      const t0 = performance.now(), LOAD_MS = 300000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - t0 > LOAD_MS) fail("world did not load"); await wait(100); }
      g().manualClock = true;
      await A.sim(0.3, "after load");
    },
    /** Links through the Ages manager (the same call the book panel makes) and waits for the new world. */
    async link(id) {
      g().manualClock = false;
      await g().ages.link(id);
      const t0 = performance.now(), LOAD_MS = 300000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - t0 > LOAD_MS) fail("age did not load"); await wait(100); }
      g().input.scripted = true; g().manualClock = true;
      await A.sim(0.5, "after link");
      await A.settle();
    },
    /** Gives the world's workers real time to build the meshes around the player (screenshots show a half-built world otherwise). */
    async settle(ms = SETTLE_MS) { await wait(ms); await A.sim(1, "settle"); await wait(ms); },
    /** Turns the view to look at a point (mouse look through the input layer), then steps once so the game sees it. */
    async face(x, y, z) {
      const p = g().player, e = p.eye, dx = x - e[0], dy = y - e[1], dz = z - e[2];
      const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
      g().input.lookBy(norm(yaw - p.yaw), pitch - p.pitch);
      g().advance(0.01);
    },
    /**
     * Walks to a point with the forward key, steering with the mouse and jumping when blocked (or from `JUMP_NEAR` away when `stepUp`: the point is a block higher). `to` is [x, z] (block coordinates; a block centre is +0.5).
     * Resolves when within `tol` blocks horizontally; throws on timeout with the position.
     */
    async walkTo([x, z], {tol = 0.7, maxSec = 60, label = "", sprint = false, hold = false, stepUp = false} = {}) {
      const input = g().input;
      let last = A.pos(), stuckT = 0, jumpT = 0;
      input.press("forward"); if (sprint) input.press("sprint");
      try {
        for (let t = 0; t < maxSec; t += STEP) {
          const b = body(), dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
          if (d < tol) return A.pos();
          if (stepUp && d < JUMP_NEAR) input.press("jump"); else if (stepUp) input.releaseAction("jump");
          const want = Math.atan2(-dx, -dz), turn = norm(want - g().player.yaw);
          input.lookBy(Math.max(-TURN_PER_STEP, Math.min(TURN_PER_STEP, turn)), -g().player.pitch * 0.5);
          if (Math.abs(turn) > TURN_IN_PLACE) input.releaseAction("forward"); else input.press("forward"); // a wide turn while walking swings off a one-block boardwalk
          stuckT += STEP;
          if (stuckT >= STUCK_SECONDS) { if (Math.hypot(b.x - last[0], b.z - last[2]) < STUCK_MOVE) { input.press("jump"); jumpT = 0.25; } last = A.pos(); stuckT = 0; }
          if (jumpT > 0) { jumpT -= STEP; if (jumpT <= 0) input.releaseAction("jump"); }
          await A.sim(STEP, label);
        }
        fail(`walkTo ${x},${z} timed out`, {label});
      } finally { input.releaseAction("jump"); if (!hold) { input.releaseAction("forward"); input.releaseAction("sprint"); } }
    },
    /** Walks through a list of [x, z] points. */
    async walkPath(points, opts = {}) { for (const p of points) await A.walkTo(p, opts); },
    /**
     * Climbs a ladder (up or down, by where `y` lies) until the feet are at `y`. Up: forward key at the ladder (the game climbs while forward or
     * jump is held). Down: step onto the ladder from above and hold sneak (the game descends on sneak).
     */
    async climbTo([x, z], y, {maxSec = 30, label = ""} = {}) {
      const startY = body().y, up = y > startY, input = g().input;
      if (!up) await A.walkTo([x, z], {tol: 0.15, label});
      input.press(up ? "forward" : "sneak");
      try {
        for (let t = 0; t < maxSec; t += STEP) {
          const b = body(); if (up ? b.y >= y - 0.05 : b.y <= y + 0.05) return A.pos();
          const dx = x - b.x, dz = z - b.z, turn = norm(Math.atan2(-dx, -dz) - g().player.yaw);
          input.lookBy(turn, (up ? 0.8 : -0.8) - g().player.pitch);
          await A.sim(STEP, label);
        }
        fail(`climbTo y ${y} timed out`, {label});
      } finally { input.releaseAction("forward"); input.releaseAction("sneak"); }
    },
    /**
     * Steps off a ladder toward a point without climbing: the game climbs while forward is held inside a ladder cell, so the walker turns its
     * back to the target and presses the back key (which moves the body without lifting it).
     */
    async stepOff([x, z], {tol = 0.3, maxSec = 5, label = ""} = {}) {
      const input = g().input;
      input.press("back");
      try {
        for (let t = 0; t < maxSec; t += STEP) {
          const b = body(), dx = x - b.x, dz = z - b.z;
          if (Math.hypot(dx, dz) < tol) return A.pos();
          input.lookBy(norm(Math.atan2(-dx, -dz) + Math.PI - g().player.yaw), -g().player.pitch);
          await A.sim(STEP, label);
        }
        fail(`stepOff ${x},${z} timed out`, {label});
      } finally { input.releaseAction("back"); }
    },
    /** Looks at a block, checks the crosshair is on it, and presses the use button once. Throws when the crosshair is elsewhere. Returns the toast after the use. */
    async use([x, y, z], {label = "", hold = 0.12} = {}) {
      await A.face(x + 0.5, y + 0.5, z + 0.5);
      const t = g().interact.target, ok = t && t.x === x && t.y === y && t.z === z;
      if (!ok) fail(`use ${x},${y},${z}: crosshair is on ${t ? `${t.x},${t.y},${t.z} id ${t.id}` : "nothing"}`, {label, block: g().world.getBlock(x, y, z)});
      g().input.press("use"); await A.sim(hold, label); g().input.releaseAction("use"); await A.sim(0.1, label);
      return A.say();
    },
    /**
     * Uses a block from the first of several standing spots (each [x, z]) that has a clear crosshair on it: walks to the spot, looks, and
     * presses use. Throws with every spot's crosshair target when none works. Returns the toast.
     */
    async useVia(spots, block, opts = {}) {
      const [x, y, z] = block, seen = [];
      for (const spot of spots) {
        try { if (!A.goTo || !(opts.level !== undefined || opts.plan)) await A.walkTo(spot, {tol: 0.5, label: opts.label ?? "useVia"}); else await A.goTo(opts.level === undefined ? [spot[0], spot[1]] : [spot[0], opts.level, spot[1]], {label: opts.label ?? "useVia"}); }
        catch (e) { seen.push({spot, error: e.message.slice(0, 160)}); continue; } // a spot inside a wall or furniture has no route: try the next
        await A.face(x + 0.5, y + 0.5, z + 0.5);
        const t = g().interact.target;
        if (t && t.x === x && t.y === y && t.z === z) return A.use(block, opts);
        seen.push({spot, target: t ? `${t.x},${t.y},${t.z}` : null});
      }
      fail(`useVia ${x},${y},${z}: no spot has a clear crosshair`, {seen, block: A.blockKey(x, y, z)});
    },
    /** Holds the attack button on a block for `sec` seconds. */
    async attack([x, y, z], sec = 0.6) {
      await A.face(x + 0.5, y + 0.5, z + 0.5);
      g().input.press("attack"); await A.sim(sec); g().input.releaseAction("attack"); await A.sim(0.1);
    },
    block(x, y, z) { return g().world.getBlock(x, y, z); },
    blockKey(x, y, z) { const id = g().world.getBlock(x, y, z); return __voxel.modules.blocks.blocks[id]?.key ?? id; },
    /** Presses and releases a key action once ("jump", "sneak", ...). */
    async tap(action, sec = 0.15) { g().input.press(action); await A.sim(sec); g().input.releaseAction(action); await A.sim(0.1); },
    health() { return [g().player.health, g().player.hunger]; },
  };
})();
