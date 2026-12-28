// Page-side walker for the Ages playtests (installed after page.js as `A.goTo`). Plans over the real collision boxes (navcore.mjs), then walks
// the plan with the forward key like a player. A plan that cannot be found is a finding: the place is unreachable on foot, or needs a machine
// that has not been run yet.
(() => {
  const g = () => __voxel.game;
  /** A node this much higher than the one before it is a step up: the walker jumps for it (0.5 is one slab; a plain step of the planner is up to 1.1). */
  const STEP_UP_MIN = 0.45;
  let planner = null;

  /** The world as the planner sees it: loaded blocks, and for unloaded columns the generator's blocks plus the saved edits. */
  function planWorld() {
    const w = g().world, cache = new Map();
    const generated = (x, y, z) => {
      const cx = x >> 4, cz = z >> 4, k = `${cx},${cz}`;
      if (!cache.has(k)) cache.set(k, w.terrain.generateColumn(cx, cz).blocks);
      const edits = w.edits.get(cx * 65536 + cz), idx = (((y * 16) + (z & 15)) * 16) + (x & 15);
      return edits?.has(idx) ? edits.get(idx) : (cache.get(k)[idx] ?? 0);
    };
    return {getBlock(x, y, z) { const id = w.getBlock(x, y, z); return id >= 0 ? id : generated(x, y, z); }};
  }

  async function ensurePlanner() {
    if (planner) return planner;
    const [physics, core] = await Promise.all([import("/src/game/physics.js"), import("/tests/ages/navcore.mjs")]);
    return planner = core.makePlanner(physics, __voxel.modules.blocks.blocks);
  }

  const here = () => { const b = g().player.body; return {x: Math.floor(b.x), z: Math.floor(b.z), level: Math.round(b.y * 2) / 2}; };
  const target = to => to.length === 3 ? {x: Math.floor(to[0]), z: Math.floor(to[2]), level: to[1]} : {x: Math.floor(to[0]), z: Math.floor(to[1])};

  Object.assign(window.A, {
    /**
     * Every standing node a walker can reach from here on foot (ladders included), as [x, level, z] cells, by flooding the planner until it runs out.
     * Whatever is not in the list needs a machine (a bridge, a lift) or is walled off.
     */
    async floodReach() {
      const r = (await ensurePlanner()).plan(planWorld(), here(), {x: 1e7, z: 1e7});
      return [...r.visited.keys()].map(k => { const [x, z, v] = k.replace(/^L/, "").split(",").map(Number); return [x, k[0] === "L" ? v : v / 2, z]; });
    },
    /** Planner access for tests that ask whether a place is reachable on foot, without walking. */
    async reachable(to) { const r = (await ensurePlanner()).plan(planWorld(), here(), target(to)); return r.path ? {ok: true, steps: r.path.length} : {ok: false, nearest: r.nearest, nodes: r.nodes}; },
    /**
     * Walks to a block column on foot by the planned route. `to` is [x, z] or [x, y, z] (block cell; y is the feet level to stand at).
     * Replans when the walk drifts. Throws when there is no route (the message names the nearest reachable node) or the walk fails.
     */
    async goTo(to, {label = "", replans = 4} = {}) {
      const p = await ensurePlanner();
      for (let attempt = 0; attempt <= replans; attempt++) {
        const from = here(), r = p.plan(planWorld(), from, target(to));
        if (!r.path) throw new Error(`goTo ${JSON.stringify(to)} ${label}: no route. nearest ${JSON.stringify(r.nearest)} from ${JSON.stringify(from)} (${r.nodes} nodes)`);
        try { await follow(r.path, label); return A.pos(); }
        catch (e) { if (attempt === replans) throw e; await A.sim(0.3); }
      }
    },
  });

  /** Query. Whether the body overlaps a climbable block (a ladder): the forward key then climbs instead of walking. */
  const inClimb = () => { const b = g().player.body, defs = __voxel.modules.blocks.blocks; return [0, 1].some(dy => { const id = g().world.getBlock(Math.floor(b.x), Math.floor(b.y + dy), Math.floor(b.z)); return id > 0 && defs[id].climb === true; }); };

  /** Command. Walks along planned nodes: ground cells by walking, ladders by climbing. */
  async function follow(path, label) {
    for (let i = 1; i < path.length; i++) {
      const n = path[i], prev = path[i - 1];
      if (A.trace) console.log(`@@ walk ${label} node ${i}/${path.length - 1} ${JSON.stringify(n)} from ${JSON.stringify(A.pos())}`);
      if (i === 1 && !n.ladder && !prev.ladder && inClimb()) { await A.stepOff([n.x + 0.5, n.z + 0.5], {label}); continue; } // starting on a ladder cell: step off it first
      if (n.ladder || (prev.ladder && n.x === prev.x && n.z === prev.z)) {
        if (n.x !== prev.x || n.z !== prev.z) await A.walkTo([n.x + 0.5, n.z + 0.5], {tol: 0.3, label, hold: true});
        else await A.climbTo([n.x + 0.5, n.z + 0.5], n.level + 0.01, {label});
        continue;
      }
      if (prev.ladder) { await A.stepOff([n.x + 0.5, n.z + 0.5], {label}); continue; }
      const last = i === path.length - 1, next = path[i + 1];
      const straight = next && !next.ladder && (next.x - n.x === n.x - prev.x) && (next.z - n.z === n.z - prev.z);
      if (straight) continue; // keep walking: the next cell is on the same line
      await A.walkTo([n.x + 0.5, n.z + 0.5], {tol: last ? 0.3 : 0.45, label, hold: !last, stepUp: n.level - prev.level > STEP_UP_MIN});
    }
  }
})();
