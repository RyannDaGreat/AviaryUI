// Page helper for the visible-activity audit. Loaded with page.addScriptTag; defines window.QA (async init first).
// All time control: speed 0 (nothing advances by itself), rt.clock set by hand (round acts), acts.now set by hand (the others).
(() => {
  const g = () => __voxel.game, rt = () => g().ages.run, av = () => rt().avatars;
  const M = {}, raf = () => new Promise(r => requestAnimationFrame(r));
  const LOCAL_WINDOW = 0.15, CAM_ROOM = 0.45, SWEEP_STEP = 0.04, AWAY = 14, VISIT_SPEED = 4, VISIT_TRIES = 300, FRAME_WAIT = 4, PLAYER_EYE = 1.62, STEP_SECONDS = 0.25, NEAR_CELLS = 2.5, HEAD_SAMPLES = [[-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1], [0, 0, 0]];
  /** Tool head boxes (PROPS box indexes) by act: the parts that should meet the work. */
  const HEAD = {chop: ["axe", [1, 2]], fell: ["axe", [1, 2]], fell_wait: ["axe", [1, 2]], mine: ["pickaxe", [1, 2, 3]], pick_wait: ["pickaxe", [1, 2, 3]], hammer: ["bighammer", [1]], pound: ["bighammer", [1]], saw: ["saw", [1]], reap: ["reaper", [1, 2]], plough: ["hoe", [1]], dig_bait: ["trowel", [1]], bake: ["peel2", [1, 2, 3]], stir: ["paddle", [1]], write: ["quill", [2]], cast: ["rod", [0]], repair: ["wrench", [1, 2]], sow: ["seedpinch", [0]], stack: ["sheaf", [0, 2]], bind: ["sheaf", [0, 2]]};
  /** 4x4 column-major matrix times a point. */
  const xf = (e, [x, y, z]) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
  const cellBoxes = id => { const b = M.B.blocks[id]; return b.boxes && b.shape !== "cube" ? b.boxes.map(q => q.map(v => v / 16)) : [[0, 0, 0, 1, 1, 1]]; };
  /** Signed distance of a point to an axis aligned box [x0,y0,z0,x1,y1,z1]: positive outside, negative inside (depth to the nearest face). */
  const sdBox = (p, q) => {
    const c = [(q[0] + q[3]) / 2, (q[1] + q[4]) / 2, (q[2] + q[5]) / 2], h = [(q[3] - q[0]) / 2, (q[4] - q[1]) / 2, (q[5] - q[2]) / 2];
    const d = [Math.abs(p[0] - c[0]) - h[0], Math.abs(p[1] - c[1]) - h[1], Math.abs(p[2] - c[2]) - h[2]];
    const out = Math.hypot(Math.max(d[0], 0), Math.max(d[1], 0), Math.max(d[2], 0));
    return out > 0 ? out : Math.max(d[0], d[1], d[2]);
  };
  /** The review camera (QA.playerCam): the worker's height in blocks (a villager is about 1.25), the share of the frame height it fills, the distance from it and the angle off its front (the coordinator's gate; not approved by owner). */
  const WORKER_HEIGHT = 1.25, WORKER_FRAME_FRACTION = 0.55, PLAYER_VIEW_DISTANCE = 2.75, PLAYER_VIEW_AZIMUTH = 45;
  /** Where the review camera tries, in order, at the eye height: [azimuth degrees off the worker's front, positive = the tool-hand side] (the tool-hand front quarter, the other front quarter, then angles round the front, a side, and last a view from behind) at each of the distances (blocks; the ones nearer than the first are inside a shed). Not approved by owner. */
  const PLAYER_VIEWS = [[45], [-45], [20], [-20], [70], [-70], [0], [95], [-95], [120], [-120], [150], [-150], [180]], PLAYER_VIEW_DISTANCES = [2.75, 2.25, 1.8, 1.4], PLAYER_BEHIND_FROM = 110;
  /** Blocks from the worker a passer-by stands (QA.streetCam): about the width of a lane. Not approved by owner. */
  const STREET_DISTANCE = 6;
  const QA = window.QA = {M};
  QA.init = async () => {
    M.A = await import("/src/game/frontier/world/activities.js"); M.P = await import("/src/game/occupations/poses.js"); M.B = await import("/src/game/blocks.js");
    M.S = await import("/src/game/frontier/world/schedule.js"); M.C = await import("/src/game/frontier/world/calendar.js");
    rt().setSpeed(0); g().player.mode = "creative"; g().player.flying = true;
    g().hand.update = () => {}; g().hand.group.visible = false; // no held item in the way of the camera
    return {daySeconds: g().ages.daySeconds};
  };
  /** The clock value of this day at a time of day as the schedule reads it (calendar.js timeOfDay has an offset). */
  QA.clockFor = tod => Math.floor(rt().clock) + ((((tod - M.C.timeOfDay(0)) % 1) + 1) % 1);
  QA.frames = async (n = FRAME_WAIT) => { for (let i = 0; i < n; i++) await raf(); };
  QA.personOf = id => { for (const town of rt().plan.towns) { const person = (rt().state.people[town.id] ?? []).find(p => p.id === id); if (person) return {person, town}; } throw new Error("no person " + id); };
  /** Query. The ids of the people of a job, all towns, in plan order. */
  QA.byJob = job => rt().plan.towns.flatMap(town => (rt().state.people[town.id] ?? []).filter(p => p.job === job).map(p => p.id));
  /** Command. Takes the player to the front of the first road stretch with a crew, at a work hour, and waits until the crew creatures are shown. Returns the number of crews shown and the stretch count. */
  QA.toCrew = async (tod = 0.12) => {
    const rc = rt().roadcrews, x = rc.works.find(w => w.people.length && w.w.ready);
    if (!x) return {works: rc.works.length, shown: 0};
    rt().clock = QA.clockFor(tod);
    const seg = rt().base.roads[x.ri].segs[x.si], f = rc.fractions().get(x.key).f, [sx, sz, ex, ez] = x.from === "a" ? [seg.x0, seg.z0, seg.x1, seg.z1] : [seg.x1, seg.z1, seg.x0, seg.z0], fx = sx + (ex - sx) * f, fz = sz + (ez - sz) * f;
    g().player.teleport(fx + 6, rt().ground.heightAt(Math.floor(fx), Math.floor(fz)) + 8, fz);
    for (let i = 0; i < 400 && !rc.shown.size; i++) await QA.frames(2);
    await QA.settle();
    return {works: rc.works.length, shown: rc.shown.size, front: [fx, fz]};
  };
  QA.crewMob = () => [...rt().roadcrews.shown.values()][0]?.[0];
  QA.entry = id => { const {person, town} = QA.personOf(id); return av().entry(person, town); };
  /** Sets the time of day and lets the game draw (the act, the pose and the sound of this moment). */
  QA.setTod = async tod => { rt().clock = QA.clockFor(tod); await QA.frames(); };
  /** Query. The place of a person at a time of day (life.js placeAt): x, z, dx, dz, act, actT, doing... */
  QA.placeAt = (id, tod) => av().placeAt(QA.entry(id), tod);
  /** Query. Scans a stretch of the day for what a person does: runs of (act) with start time of day, seconds long, position, facing. Pure computation, no drawing. */
  QA.scan = (id, t0, t1) => {
    const ds = g().ages.daySeconds, step = STEP_SECONDS / ds, e = QA.entry(id), runs = [];
    for (let tod = t0; tod < t1; tod += step) {
      const w = av().placeAt(e, tod), act = w.act ?? (w.moving ? null : M.A.actOf(e.person, M.S.legAt(tod).name, w.doing, "Spring")), last = runs.at(-1);
      const startOfStroke = w.act ? tod - w.actT / ds : null;
      if (!last || last.act !== act || last.doing !== w.doing || (w.act && Math.abs(last.stroke0 - startOfStroke) > step * 4 && last.round)) runs.push({act, doing: w.doing, tod, stroke0: startOfStroke, round: !!w.act, x: +w.x.toFixed(2), z: +w.z.toFixed(2), dx: +w.dx.toFixed(2), dz: +w.dz.toFixed(2), seconds: 0, carry: w.carry?.prop ?? null});
      runs.at(-1).seconds += STEP_SECONDS;
    }
    return runs;
  };
  /** Command. Waits until the world has no mesh work in flight (the picture round the player is drawn), at most `maxFrames` frames. */
  QA.settle = async (maxFrames = 900) => {
    let calm = 0;
    for (let i = 0; i < maxFrames && calm < 6; i++) { await QA.frames(1); calm = g().world.stats.pending === 0 ? calm + 1 : 0; }
    return {pending: g().world.stats.pending};
  };
  /** Command. Puts the player beside a person (so that their creature exists and is posed) and waits until it does. */
  QA.visit = async (id, tod) => {
    const p = g().player, {person, town} = QA.personOf(id);
    rt().clock = QA.clockFor(tod); av().selectT = 0;
    const w = QA.placeAt(id, tod); p.teleport(w.x + AWAY, rt().ground.heightAt(Math.floor(w.x), Math.floor(w.z)) + 6, w.z); // not on top of them: a creature within PLAYER_ROOM of its place is left where it is (life.js update)
    rt().setSpeed(VISIT_SPEED); // a body lives in game time (bodies.js): it walks to its place only while the clock runs
    for (let i = 0; i < VISIT_TRIES; i++) { await QA.frames(2); const e = av().entries.get(id); if (e?.mob && Math.hypot(e.mob.body.x - w.x, e.mob.body.z - w.z) < 2.5) { rt().setSpeed(0); await QA.frames(4); await QA.settle(); return {x: e.mob.body.x, z: e.mob.body.z, yaw: e.mob.yaw, posed: e.mob.posedAct, doing: e.mob.doing}; } }
    rt().setSpeed(0);
    const e = av().entries.get(id);
    throw new Error(`no creature for ${person.name} within 2.5 blocks of its place (${w.x.toFixed(1)}, ${w.z.toFixed(1)}): ${e?.mob ? `it is at (${e.mob.body.x.toFixed(1)}, ${e.mob.body.z.toFixed(1)})` : e ? "the entry has no body" : "there is no entry"}`);
  };
  /** Command. Camera at azimuth az (degrees: 0 in front of the figure, 90 its right side, 180 behind), distance, height above its feet, looking at a point `look` high. */
  QA.cam = (id, az, dist, camH = 1.0, lookH = 0.9, tries = null) => {
    const m = av().entries.get(id).mob, b = m.body, f = [-Math.sin(m.yaw), -Math.cos(m.yaw)], r = [Math.cos(m.yaw), -Math.sin(m.yaw)], w = g().world, p = g().player;
    const solid = (x, y, z) => { const i = w.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)); const blk = M.B.blocks[i]; return i > 0 && blk.solid && blk.shape === "cube"; }; // what hides a figure: whole solid blocks, leaves too (a fence does not)
    const at = (a, d) => [b.x + d * (f[0] * Math.cos(a) + r[0] * Math.sin(a)), b.z + d * (f[1] * Math.cos(a) + r[1] * Math.sin(a))];
    /** Nothing solid between the camera and the figure's feet, hips, chest and head, and none within CAM_ROOM round the camera. */
    const clear = (cx, cz, cy) => {
      for (const [ox, oy, oz] of [[0, 0, 0], [0, 0.7, 0], [0, 1.2, 0]]) for (let s = 0; s <= 0.97; s += 0.04) if (solid(b.x + ox + (cx - b.x - ox) * s, b.y + oy + (cy - b.y - oy) * s, b.z + oz + (cz - b.z - oz) * s)) return false;
      for (const [ox, oy, oz] of [[CAM_ROOM, 0, 0], [-CAM_ROOM, 0, 0], [0, 0, CAM_ROOM], [0, 0, -CAM_ROOM], [0, CAM_ROOM, 0], [0, -CAM_ROOM, 0], [0, 0, 0]]) if (solid(cx + ox, cy + oy, cz + oz)) return false;
      return true;
    };
    let used = null;
    const candidates = tries ?? [[dist, camH], [dist, 1.7], [dist * 0.85, 1.9], [dist * 0.75, 2.3], [dist * 0.65, 2.8]].flatMap(([d, h]) => [0, 20, -20, 40, -40, 60, -60, 80, -80, 100, -100, 130, -130, 180].map(dA => [az + dA, d, h]));
    for (const [a_, d, h] of candidates) {
      const a = a_ * Math.PI / 180, [cx, cz] = at(a, d);
      if (clear(cx, cz, b.y + h)) { used = {az: a_, d, h, cx, cz}; break; }
    }
    if (!used) { const a = az * Math.PI / 180, d = dist * 0.65, [cx, cz] = at(a, d); used = {az, d, h: 2.8, cx, cz, blocked: true}; } // nowhere clear: the highest close spot, marked
    p.teleport(used.cx, b.y + used.h - PLAYER_EYE, used.cz);
    p.yaw = Math.atan2(used.cx - b.x, used.cz - b.z); p.pitch = Math.atan2(lookH - used.h, used.d);
    return {asked: az, az: used.az, d: +used.d.toFixed(2), h: used.h, blocked: !!used.blocked};
  };
  /**
   * Command. The review camera of every trade, a player's view: eye height (PLAYER_EYE above the feet), PLAYER_VIEW_DISTANCE blocks from the worker, on the side of the tool hand (the right: tools are taken with the right hand), facing the
   * worker's front quarter (PLAYER_VIEW_AZIMUTH degrees off the front), and the field of view (the player's own setting) narrowed so the worker is WORKER_FRAME_FRACTION of the frame height. The player moves and turns; sets `settings.fov`.
   * @returns {{asked: number, az: number, d: number, h: number, blocked: boolean, fov: number}} where the camera ended up (QA.cam moves it off walls: az, d and h tell how far) and the field of view
   */
  QA.playerCam = id => {
    const tries = PLAYER_VIEWS.flatMap(([az]) => PLAYER_VIEW_DISTANCES.map(d => [az, d, PLAYER_EYE])), info = QA.cam(id, PLAYER_VIEW_AZIMUTH, PLAYER_VIEW_DISTANCE, PLAYER_EYE, WORKER_HEIGHT * 0.5, tries);
    const fov = 2 * Math.atan(WORKER_HEIGHT / WORKER_FRAME_FRACTION / (2 * info.d)) * 180 / Math.PI, view = info.blocked ? "blocked" : Math.abs(info.az) > PLAYER_BEHIND_FROM ? "behind" : info.az === PLAYER_VIEW_AZIMUTH ? "front, tool-hand side" : info.az === -PLAYER_VIEW_AZIMUTH ? "front, other side (tool hand may be hidden)" : info.d < PLAYER_VIEW_DISTANCE ? "closer in" : "other angle";
    g().settings.fov = fov;
    return {...info, fov: +fov.toFixed(1), view};
  };
  /**
   * Command. A passer-by's view: the player stands STREET_DISTANCE blocks behind the worker's back (a worker at a bench faces the work, so the back is the way out of the shed: the street) at eye height and looks at them.
   * Nothing is moved off a wall: what stands in the way is what a passer-by gets. The field of view is the player's own (not changed).
   * @returns {{d: number, hidden: boolean}} hidden: a solid whole block is on the line from the camera to the worker's chest
   */
  QA.streetCam = (id, dist = STREET_DISTANCE) => {
    const m = av().entries.get(id).mob, b = m.body, f = [-Math.sin(m.yaw), -Math.cos(m.yaw)], p = g().player, w = g().world;
    const cx = b.x - f[0] * dist, cz = b.z - f[1] * dist, cy = b.y + PLAYER_EYE;
    let hidden = false;
    for (let s = 0; s <= 0.97; s += 0.04) { const x = cx + (b.x - cx) * s, y = cy + (b.y + WORKER_HEIGHT * 0.6 - cy) * s, z = cz + (b.z - cz) * s, i = w.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)), blk = M.B.blocks[i]; if (i > 0 && blk.solid && blk.shape === "cube") hidden = true; }
    p.teleport(cx, b.y, cz); p.yaw = Math.atan2(cx - b.x, cz - b.z); p.pitch = Math.atan2(WORKER_HEIGHT * 0.6 - PLAYER_EYE, dist);
    return {d: dist, hidden};
  };
  /** Command. Sets the act clock so that a non-round act (w.act undefined) is `t` seconds into its cycle. */
  QA.setActT = async (id, act, t) => {
    const cycle = M.A.CYCLE[act], h = M.S.hash01(id, 31);
    av().acts.now = ((t - h * cycle) % cycle + cycle) % cycle; await QA.frames();
  };
  /** Query. Poses the act at t, then for each value sets rotation[axis] of a part (e.g. "armR", 0 = x) and returns where the tool head is (lowest point and centre, world blocks) so a pose angle can be solved against a known target. */
  QA.headTable = (id, act, t, part, axis, values, set = []) => {
    const m = av().entries.get(id).mob, P = m.model.parts, [prop, boxes] = HEAD[act], rows = [];
    for (const v of values) {
      av().acts.pose(m, act, t); for (const [pp, aa, vv] of set) P[pp].rotation[aa] = vv; P[part].rotation[axis] = v; m.model.group.updateMatrixWorld(true);
      const pts = [];
      boxes.forEach(i => { const mesh = P[`g_${prop}`].children[i]; mesh.geometry.computeBoundingBox(); const bb = mesh.geometry.boundingBox; for (const s of HEAD_SAMPLES) pts.push(xf(mesh.matrixWorld.elements, [s[0] < 0 ? bb.min.x : s[0] > 0 ? bb.max.x : (bb.min.x + bb.max.x) / 2, s[1] < 0 ? bb.min.y : s[1] > 0 ? bb.max.y : (bb.min.y + bb.max.y) / 2, s[2] < 0 ? bb.min.z : s[2] > 0 ? bb.max.z : (bb.min.z + bb.max.z) / 2])); });
      const c = [0, 1, 2].map(i => pts.reduce((a, p) => a + p[i], 0) / pts.length), low = pts.reduce((a, p) => (p[1] < a[1] ? p : a), pts[0]);
      rows.push({v, low: low.map(q => +q.toFixed(2)), centre: c.map(q => +q.toFixed(2))});
    }
    return {body: [+m.body.x.toFixed(2), +m.body.y.toFixed(2), +m.body.z.toFixed(2)], yaw: +m.yaw.toFixed(2), rows};
  };
  /** Query. The measured contact of an act at each of its contact moments: the tool head points' distance to the nearest block cell (negative = inside it). */
  QA.contact = (id, act) => {
    const m = typeof id === "object" ? id : av().entries.get(id).mob, P = m.model.parts, cycle = M.A.CYCLE[act], A = M.A;
    const times = (A.CONTACTS[act] ? A.CONTACTS[act].map(r => r[0] * cycle) : M.P.contacts(act, cycle).map(c => c.at));
    const [prop, boxes] = HEAD[act] ?? [], out = [];
    if (!prop) return {act, note: "no head table for this act", times};
    const w = g().world;
    for (const t of times.slice(0, 3)) {
      av().acts.pose(m, act, t); m.model.group.updateMatrixWorld(true);
      const node = P[`g_${prop}`]; if (!node?.visible) { out.push({t, note: "prop not shown: " + prop, show: Object.keys(P).filter(k => k.startsWith("g_") && P[k].visible)}); continue; }
      const pts = [];
      boxes.forEach(i => { const mesh = node.children[i]; mesh.geometry.computeBoundingBox(); const bb = mesh.geometry.boundingBox; for (const s of HEAD_SAMPLES) pts.push(xf(mesh.matrixWorld.elements, [s[0] < 0 ? bb.min.x : s[0] > 0 ? bb.max.x : (bb.min.x + bb.max.x) / 2, s[1] < 0 ? bb.min.y : s[1] > 0 ? bb.max.y : (bb.min.y + bb.max.y) / 2, s[2] < 0 ? bb.min.z : s[2] > 0 ? bb.max.z : (bb.min.z + bb.max.z) / 2])); });
      let best = {d: 99}, deepest = {d: 99};
      for (const p of pts) {
        const cx = Math.floor(p[0]), cy = Math.floor(p[1]), cz = Math.floor(p[2]);
        for (let x = cx - 2; x <= cx + 2; x++) for (let y = cy - 2; y <= cy + 2; y++) for (let z = cz - 2; z <= cz + 2; z++) {
          const id2 = w.getBlock(x, y, z); if (id2 <= 0) continue;
          for (const q of cellBoxes(id2)) { const d = sdBox([p[0] - x, p[1] - y, p[2] - z], q); if (d < best.d) best = {d, at: [x, y, z], id: M.B.blocks[id2].key ?? id2}; if (d < deepest.d) deepest = best; }
        }
      }
      const props = {}; // the other things the figure shows (an anvil, a log, a pot): the head's gap to each one's box
      for (const k of Object.keys(P)) if (k.startsWith("g_") && k !== `g_${prop}` && P[k].visible && P[k].children.length) {
        let gap = 99;
        for (const mesh of P[k].children) {
          mesh.geometry.computeBoundingBox(); const bb = mesh.geometry.boundingBox, cs = [];
          for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) cs.push(xf(mesh.matrixWorld.elements, [x, y, z]));
          const q = [0, 1, 2].map(i => Math.min(...cs.map(c => c[i]))).concat([0, 1, 2].map(i => Math.max(...cs.map(c => c[i]))));
          for (const p of pts) gap = Math.min(gap, sdBox(p, q));
        }
        props[k.slice(2)] = +gap.toFixed(3);
      }
      const feet = m.body.y, tip = pts.reduce((a, p) => (p[1] < a[1] ? p : a), pts[0]);
      out.push({t: +t.toFixed(3), props, gap: +best.d.toFixed(3), target: best.at, targetKey: best.id, lowestPoint: tip.map(v => +v.toFixed(2)), feetY: +feet.toFixed(2), body: [+m.body.x.toFixed(2), +m.body.z.toFixed(2)], yaw: +m.yaw.toFixed(2)});
    }
    // The sweep: the gap of the tool head to the target cell found at the first contact, over the whole cycle; the moment of the closest approach is the true impact.
    const first = out.find(o => o.target);
    let sweep = null;
    if (first) {
      const cell = first.target, id2 = w.getBlock(...cell), boxes2 = cellBoxes(id2), rows = [];
      for (let t = 0; t < cycle; t += SWEEP_STEP) {
        av().acts.pose(m, act, t); m.model.group.updateMatrixWorld(true);
        const node = P[`g_${prop}`]; if (!node?.visible) continue;
        let gap = 99;
        boxes.forEach(i => { const mesh = node.children[i], bb = mesh.geometry.boundingBox; for (const s of HEAD_SAMPLES) { const p = xf(mesh.matrixWorld.elements, [s[0] < 0 ? bb.min.x : s[0] > 0 ? bb.max.x : (bb.min.x + bb.max.x) / 2, s[1] < 0 ? bb.min.y : s[1] > 0 ? bb.max.y : (bb.min.y + bb.max.y) / 2, s[2] < 0 ? bb.min.z : s[2] > 0 ? bb.max.z : (bb.min.z + bb.max.z) / 2]); for (const q of boxes2) gap = Math.min(gap, sdBox([p[0] - cell[0], p[1] - cell[1], p[2] - cell[2]], q)); } });
        rows.push([+t.toFixed(2), +gap.toFixed(3)]);
      }
      const best = rows.reduce((a, r) => (r[1] < a[1] ? r : a), rows[0]);
      const local = Math.min(...rows.filter(r => Math.abs(r[0] - first.t) <= LOCAL_WINDOW).map(r => r[1])); // the closest the head gets within LOCAL_WINDOW seconds of the sound
      sweep = {closestAt: best[0], closestGap: best[1], contactAt: first.t, delayMs: Math.round((first.t - best[0]) * 1000), localMin: +local.toFixed(3)};
    }
    return {act, prop, contacts: out, sweep};
  };
})();
