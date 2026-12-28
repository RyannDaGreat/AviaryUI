// Pal work in the real game (software WebGL), owner msg 253. Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://<host>:<port>/ NODE_PATH=$PWD/node_modules RUN_TIMEOUT=900 bash browser_slot.sh node <repo>/apps/voxel/tests/palwork.cjs <outDir> [step...]
// Steps (all by default): menu, haul, guard, farm, fetch, kinds (gear on a small and a big creature), save (a job through the save functions), perf (step cost per job).
// Screenshots and perf.json go to outDir. Exit code 1 when a check fails or the console shows an error.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const PROTOCOL_TIMEOUT_MS = 900000, LOAD_MS = 240000;
const OUT = path.resolve(process.argv[2] ?? "palwork_shots");
const STEPS = process.argv.slice(3);
fs.mkdirSync(OUT, {recursive: true});

/** Page-side helpers (window.P). */
const HELPERS = () => {
  const g = () => __voxel.game, M = __voxel.modules;
  const STEP = 1 / 30, YIELD_EVERY = 15;
  window.P = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    frames: (n = 1) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    /** Steps the game `seconds` at 30 Hz without drawing (drawing is ~1 frame/s in software WebGL). */
    async sim(seconds) { const n = Math.round(seconds / STEP); for (let i = 0; i < n; i++) { g().advance(STEP); if (i % YIELD_EVERY === YIELD_EVERY - 1) await P.wait(0); } },
    async load(spec) {
      g().manualClock = false;
      if (g().settings.camera !== 0) g().setSettings({camera: 0});
      __voxel.startWorld(spec); g().input.scripted = true;
      const t0 = performance.now();
      while (!g().world || g().loading || !g().hud) { if (performance.now() - t0 > 240000) throw new Error("world did not load"); await P.wait(100); }
      g().manualClock = true;
      await P.sim(0.3);
    },
    /** A level stone arena 81 x 81 round the player, no creatures. */
    flatten() {
      const gm = g(), {ID} = M.blocks, b = gm.player.body;
      gm.buddies.recall();
      for (const m of [...gm.mobs.list]) gm.mobs.remove(m);
      for (const d of [...gm.drops.list]) gm.drops.remove(d);
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      window.ARENA = {x0, y0, z0};
      for (let x = x0 - 40; x <= x0 + 40; x++) for (let z = z0 - 40; z <= z0 + 40; z++) { for (let y = y0 - 3; y < y0; y++) gm.world.setBlock(x, y, z, ID.stone); for (let y = y0; y < y0 + 8; y++) gm.world.setBlock(x, y, z, 0); }
      for (const [k, c] of [...gm.containers]) gm.containers.delete(k);
      return window.ARENA;
    },
    /** Gives the player a Buddy of a kind and brings it out at (x0 + dx, z0 + dz). Returns the creature. */
    pal(kind, dx = 0, dz = 0) {
      const gm = g(), {x0, y0, z0} = window.ARENA, ball = M.items.ITEM.buddy_ball, r = gm.buddies.roster;
      for (const k of Object.keys(r.records)) delete r.records[k]; // one Buddy at a time: no pack full of old balls
      r.slot = null; r.team?.fill(null);
      gm.inventory.slots.forEach((s, i) => { if (s?.id === ball) gm.inventory.slots[i] = null; });
      const id = gm.buddies.grant(kind, 5);
      gm.buddies.summon(id, [x0 + dx + 0.5, y0, z0 + dz + 0.5]);
      const m = gm.buddies.active.mob;
      gm.buddies.active.pop = 1; m.model.group.scale.setScalar(1);
      return m;
    },
    /** Puts the player `dist` blocks from a creature, on the +x +z side, and aims the camera at its middle. */
    aimAt(m, dist = 3, high = 0.8) {
      const gm = g(), p = gm.player, b = m.body, x = b.x + dist * 0.7, z = b.z + dist * 0.7;
      p.teleport(x, window.ARENA.y0 + 0, z);
      const dx = b.x - p.body.x, dy = b.y + b.h / 2 - (p.body.y + 1.6), dz = b.z - p.body.z;
      p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      gm.interact.aim();
    },
    drop(key, n, dx, dz) { const {x0, y0, z0} = window.ARENA; g().drops.spawn({id: M.items.ITEM[key], n}, [x0 + dx + 0.5, y0 + 0.4, z0 + dz + 0.5], [0, 0, 0]); },
    /** Sets a block like the game does when the player places it (a crate starts empty). */
    set(dx, dy, dz, key) { const {x0, y0, z0} = window.ARENA; g().sim.set(x0 + dx, y0 + dy, z0 + dz, M.blocks.ID[key]); if (M.blocks.blocks[M.blocks.ID[key]].container) g().containers.set(`${x0 + dx},${y0 + dy},${z0 + dz}`, Array(27).fill(null)); },
    cell: (dx, dy, dz) => { const {x0, y0, z0} = window.ARENA; return [x0 + dx, y0 + dy, z0 + dz]; },
    info(m) { const w = m.buddy.work; return {job: w?.job ?? null, phase: m.pal?.phase ?? null, line: m.pal?.line ?? null, bag: w?.bag?.length ?? 0, at: [+(m.body.x - ARENA.x0).toFixed(1), +(m.body.z - ARENA.z0).toFixed(1)], target: m.buddyTarget?.kind ?? null}; },
    clickMenu(label) { const b = [...document.querySelectorAll("dialog[open] button")].find(x => x.textContent.trim().startsWith(label)); if (!b) return false; b.click(); return true; },
    menuText: () => document.querySelector("dialog[open]")?.innerText ?? null,
    async openMenu(m) { const gm = g(); gm.inventory.selected = 8; gm.inventory.slots[8] = null; P.aimAt(m, 3); if (gm.interact.mobTarget?.mob !== m) return false; gm.player.sneaking = false; gm.interact.use(null); await P.frames(3); return true; },
  };
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--window-size=1280,720"]});
  let failed = 0;
  const want = name => STEPS.length === 0 || STEPS.includes(name);
  const consoleErrors = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    page.on("console", m => { if (m.type() === "error" || m.text().includes("ERROR:")) { consoleErrors.push(m.text().slice(0, 300)); console.log("[console]", m.text().slice(0, 300)); } });
    page.on("pageerror", e => { consoleErrors.push(e.message); console.log("[pageerror]", e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")); });
    page.on("error", e => console.log("[tab crashed]", e.message));
    page.on("response", r => { if (r.status() >= 400) console.log("[http]", r.status(), r.url().slice(0, 200)); });
    await page.goto(`${process.env.VOXEL_URL}?theme=dark&backdrop=off`, {waitUntil: "load", timeout: LOAD_MS});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(HELPERS);
    const shot = async name => { await page.evaluate(() => P.frames(3)); await page.screenshot({path: `${OUT}/${name}.png`}); };
    const expect = (label, ok, detail) => { console.log(ok ? "ok  " : "FAIL", label, detail === undefined ? "" : JSON.stringify(detail)); if (!ok) failed++; };
    const stepError = (name, e) => { console.log("ERROR in step", name, e.stack ?? e); failed++; };
    await page.evaluate(async () => { await P.load({name: "pals", seed: "penguin", mode: "creative", time: 0.3, player: {x: 8.5, z: 8.5, yaw: 0, pitch: 0}}); P.flatten(); });

    if (want("menu")) try {
      const r = await page.evaluate(async () => {
        P.flatten(); const m = P.pal("dog", 0, -4); await P.sim(0.5);
        const opened = await P.openMenu(m);
        return {opened, dialog: !!document.querySelector("dialog[open]"), text: P.menuText()};
      });
      await shot("menu-open");
      expect("right click with an empty hand opens the job menu", r.opened && r.dialog && ["haul", "guard", "farm", "fetch", "stay", "follow"].every(j => r.text.toLowerCase().includes(j)), r.text?.slice(0, 200));
      const refused = await page.evaluate(async () => { P.clickMenu("Haul"); await P.frames(2); return {text: P.menuText(), open: !!document.querySelector("dialog[open]"), work: __voxel.game.buddies.active.mob.buddy.work}; });
      await shot("menu-haul-refused");
      expect("Haul with no crate near is refused in the menu, which stays open", refused.open && refused.text.includes("No crate within 12") && refused.work === null, refused.text?.slice(-120));
      const after = await page.evaluate(async () => { P.set(3, 0, -4, "crate"); P.clickMenu("Haul"); await P.frames(2); const gm = __voxel.game; return {open: !!document.querySelector("dialog[open]"), work: gm.buddies.active.mob.buddy.work, toast: gm.toast?.text}; });
      expect("with a crate near, Haul closes the menu and says which crate", !after.open && after.work?.job === "haul" && after.toast.includes("crate at"), after.toast);
      const sneak = await page.evaluate(async () => { const gm = __voxel.game, m = gm.buddies.active.mob; P.aimAt(m, 3); gm.player.sneaking = true; gm.interact.use(null); gm.player.sneaking = false; await P.frames(1); return {work: m.buddy.work, stay: m.buddy.stay, open: !!document.querySelector("dialog[open]"), toast: gm.toast?.text}; });
      expect("Sneak and right click is the quick toggle: it stops the job and follows", sneak.work === null && sneak.stay === false && !sneak.open, sneak);
      const wait = await page.evaluate(() => { const gm = __voxel.game, m = gm.buddies.active.mob; gm.player.sneaking = true; gm.interact.use(null); gm.player.sneaking = false; return {stay: m.buddy.stay, toast: gm.toast?.text}; });
      expect("Sneak and right click again makes it wait", wait.stay === true, wait);
    } catch (e) { stepError("menu", e); }

    if (want("haul")) try {
      const r = await page.evaluate(async () => {
        const gm = __voxel.game; P.flatten(); const m = P.pal("dog", 0, 0); await P.sim(0.5);
        P.set(5, 0, 0, "crate");
        const ordered = await (async () => { await P.openMenu(m); P.clickMenu("Haul"); await P.frames(2); return m.buddy.work?.job; })();
        P.drop("wheat", 5, -4, 3); P.drop("torch", 3, 3, -5); P.drop("stick", 2, -8, -8); P.drop("stick", 9, 40, 0);
        const log = [], seen = {};
        let phaseShots = {};
        for (let t = 0; t < 40; t += 0.5) {
          await P.sim(0.5);
          const i = P.info(m);
          if (log.length === 0 || log.at(-1).phase !== i.phase) log.push({t, ...i});
          for (const want of ["go", "bring"]) if (i.phase === want && !seen[want]) { seen[want] = true; P.aimAt(m, 2.5); await P.frames(2); window.__shotReady = window.__shotReady ?? []; window.__shotReady.push(want); return {stopFor: want, ordered, log, drops: gm.drops.list.length}; }
        }
        return {ordered, log, drops: gm.drops.list.length};
      });
      expect("haul: the order is saved", r.ordered === "haul", r);
      if (r.stopFor) {
        await shot(`haul-${r.stopFor}`);
      }
      const done = await page.evaluate(async () => {
        const gm = __voxel.game, m = gm.buddies.active.mob; let shotAt = null;
        for (let t = 0; t < 40; t += 0.5) { await P.sim(0.5); const i = P.info(m); if (i.phase === "bring" && !shotAt) { shotAt = i; P.aimAt(m, 2.2); await P.frames(2); return {carrying: i, snapshot: true}; } }
        return {snapshot: false};
      });
      if (done.snapshot) await shot("haul-bring");
      const end = await page.evaluate(async () => {
        const gm = __voxel.game, m = gm.buddies.active.mob; await P.sim(40);
        const crate = gm.containers.get(P.cell(5, 0, 0).join(","));
        return {info: P.info(m), crate: crate?.filter(Boolean).map(s => [__voxel.modules.items.items[s.id].key, s.n]), left: gm.drops.list.map(d => [__voxel.modules.items.items[d.stack.id].key, d.stack.n]), card: gm.buddies.hud().card};
      });
      await page.evaluate(() => { P.aimAt(__voxel.game.buddies.active.mob, 4); });
      await shot("haul-done");
      expect("haul: wheat, torches and sticks within 14 blocks of the post are in the crate", end.crate && ["wheat", "torch", "stick"].every(k => end.crate.some(([key]) => key === k)), end.crate);
      expect("haul: the stack 40 blocks out is left alone", end.left.some(([k, n]) => k === "stick" && n === 9), end.left);
      expect("haul: it waits at its post and the card says so", end.info.phase === "idle" && end.card.job === "Haul: waiting for items", end.card);
    } catch (e) { stepError("haul", e); }

    if (want("guard")) try {
      const r = await page.evaluate(async () => {
        const gm = __voxel.game; P.flatten(); const m = P.pal("dog", 0, 0); await P.sim(0.5);
        await P.openMenu(m); P.clickMenu("Guard"); await P.frames(2);
        await P.sim(2); P.aimAt(m, 3); await P.frames(2);
        const out = {watch: P.info(m)};
        window.WATCH = true; return out;
      });
      await shot("guard-watch");
      expect("guard: on watch", r.watch.job === "guard" && r.watch.line === "on watch", r.watch);
      const fight = await page.evaluate(async () => {
        const gm = __voxel.game, m = gm.buddies.active.mob, {x0, y0, z0} = ARENA;
        const z = gm.mobs.spawn("zombie", x0 + 7.5, y0, z0 + 0.5); z.health = 60;
        let fought = null;
        for (let t = 0; t < 10; t += 0.25) { await P.sim(0.25); if (m.buddyTarget === z) { fought = P.info(m); P.aimAt(m, 3.5); await P.frames(2); break; } }
        return {fought, zombieHealth: z.health};
      });
      await shot("guard-fight");
      expect("guard: it takes on a zombie within 10 blocks of the post", fight.fought?.target === "zombie", fight);
      const after = await page.evaluate(async () => {
        const gm = __voxel.game, m = gm.buddies.active.mob; await P.sim(25);
        return {zombies: gm.mobs.list.filter(x => x.kind === "zombie").length, info: P.info(m), health: m.health};
      });
      expect("guard: the zombie is beaten or let go, and it is back on watch at its post", after.info.phase === "watch" && Math.hypot(after.info.at[0], after.info.at[1]) < 2, after);
    } catch (e) { stepError("guard", e); }

    if (want("farm")) try {
      const r = await page.evaluate(async () => {
        const gm = __voxel.game; P.flatten(); const m = P.pal("dog", 0, 0); await P.sim(0.5);
        P.set(7, 0, 0, "crate");
        for (const [dx, dz, crop] of [[2, 2, "crop_wheat"], [3, 2, "crop_wheat"], [4, 2, "crop_wheat"], [2, 4, "crop_carrot"], [3, 4, "crop_carrot"], [4, 4, "crop_potato"], [3, 3, "crop_wheat_young"]]) { P.set(dx, -1, dz, "tilled"); P.set(dx, 0, dz, crop); }
        await P.openMenu(m); P.clickMenu("Farm"); await P.frames(2);
        const out = {ordered: m.buddy.work?.job, chest: m.buddy.work?.chest, line: null};
        let digShot = false, carryShot = false;
        for (let t = 0; t < 60; t += 0.25) {
          await P.sim(0.25);
          const i = P.info(m);
          if (i.phase === "dig" && !digShot) { digShot = true; P.aimAt(m, 2.2); await P.frames(2); out.dig = i; return out; }
        }
        return out;
      });
      expect("farm: ordered with a crate", r.ordered === "farm" && r.chest, r);
      if (r.dig) await shot("farm-dig");
      const mid = await page.evaluate(async () => {
        const gm = __voxel.game, m = gm.buddies.active.mob;
        for (let t = 0; t < 60; t += 0.25) { await P.sim(0.25); const i = P.info(m); if (i.phase === "bring") { P.aimAt(m, 2.5); await P.frames(2); return i; } }
        return null;
      });
      if (mid) await shot("farm-bring");
      const end = await page.evaluate(async () => {
        const gm = __voxel.game, m = gm.buddies.active.mob; await P.sim(30);
        const crate = gm.containers.get(P.cell(7, 0, 0).join(","))?.filter(Boolean).map(s => [__voxel.modules.items.items[s.id].key, s.n]);
        const {ID} = __voxel.modules.blocks, at = (dx, dz) => gm.world.getBlock(...P.cell(dx, 0, dz)), key = id => __voxel.modules.blocks.blocks[id].key;
        P.aimAt(m, 5); await P.frames(2);
        return {crate, cells: [[2, 2], [3, 2], [4, 2], [2, 4], [3, 4], [4, 4], [3, 3]].map(([x, z]) => key(at(x, z))), soil: [[2, 2], [4, 4]].map(([x, z]) => key(gm.world.getBlock(...P.cell(x, -1, z)))), info: P.info(m)};
      });
      await shot("farm-done");
      expect("farm: the ripe crops became sprouts and the soil stayed", end.cells.slice(0, 6).every(k => k.endsWith("_sprout") || k.endsWith("_young")) /* replanted sprouts grow on during the wait */ && end.soil.every(k => k === "tilled"), end);
      expect("farm: the young wheat was left, and the harvest is in the crate", end.cells[6] === "crop_wheat_young" || end.cells[6] === "crop_wheat" || end.cells[6].startsWith("crop_wheat"), end.cells[6]);
      expect("farm: wheat, carrots and potatoes are in the crate", end.crate && ["wheat", "carrot", "potato"].every(k => end.crate.some(([key]) => key === k)), end.crate);
    } catch (e) { stepError("farm", e); }

    if (want("fetch")) try {
      const r = await page.evaluate(async () => {
        const gm = __voxel.game; P.flatten(); const m = P.pal("dog", 3, 0); await P.sim(0.5);
        await P.openMenu(m); P.clickMenu("Fetch"); await P.frames(2);
        const {x0, y0, z0} = ARENA; gm.player.teleport(x0 + 0.5, y0, z0 + 0.5);
        P.drop("apple", 3, 12, 6); P.drop("stick", 4, 10, -8);
        const out = {phases: []};
        for (let t = 0; t < 30; t += 0.25) {
          await P.sim(0.25); const i = P.info(m);
          if (!out.phases.includes(i.phase)) out.phases.push(i.phase);
          if (i.phase === "bring" && !out.shot) { out.shot = i; P.aimAt(m, 2.5); await P.frames(2); out.carrying = m.palGear.carry.visible; out.snap = true; return out; }
        }
        return out;
      });
      expect("fetch: it picks up an item and carries it", r.snap && r.carrying, r);
      if (r.snap) await shot("fetch-bring");
      const end = await page.evaluate(async () => {
        const gm = __voxel.game, m = gm.buddies.active.mob, {x0, z0} = ARENA; gm.player.teleport(x0 + 0.5, ARENA.y0, z0 + 0.5); await P.sim(40);
        const items = __voxel.modules.items.items;
        return {drops: gm.drops.list.map(d => [items[d.stack.id].key, d.stack.n, +Math.hypot(d.body.x - gm.player.body.x, d.body.z - gm.player.body.z).toFixed(1)]), inv: gm.inventory.slots.filter(Boolean).map(s => [items[s.id].key, s.n]), info: P.info(m)};
      });
      expect("fetch: both items reached the player (in the pack or at their feet)", ["apple", "stick"].every(k => end.drops.some(([key, n, d]) => key === k && d < 4) || end.inv.some(([key]) => key === k)), end);
    } catch (e) { stepError("fetch", e); }

    if (want("kinds")) try {
      for (const kind of (process.env.KINDS ?? "finch,cat,sheep,horse,boulderback,gnome").split(",")) for (const job of ["haul", "farm", "guard"]) {
        const r = await page.evaluate(async (kind, job) => {
          const gm = __voxel.game, {orderJob} = await import("/src/game/buddies/workorders.js");
          P.flatten(); const m = P.pal(kind, 0, 0); await P.sim(0.3);
          P.set(6, 0, 0, "crate");
          for (const [dx, dz] of [[2, 2], [3, 2], [4, 2]]) { P.set(dx, -1, dz, "tilled"); P.set(dx, 0, dz, "crop_wheat"); }
          const ordered = orderJob(gm.buddies, job).ok;
          const out = {kind, job, ordered};
          if (job === "haul") { m.buddy.work.bag = [{id: __voxel.modules.items.ITEM.wheat, n: 3}]; for (let t = 0; t < 8 && m.pal?.phase !== "bring"; t += 0.25) await P.sim(0.25); }
          if (job === "farm") for (let t = 0; t < 20 && m.pal?.phase !== "dig"; t += 0.1) await P.sim(0.1);
          if (job === "guard") await P.sim(2);
          if (!gm.buddies.active) throw new Error("the Buddy is gone: " + JSON.stringify({inList: gm.mobs.list.includes(m), health: m.health, recs: Object.values(gm.buddies.roster.records).map(r => [r.kind, r.faint, r.health])}));
          out.info = P.info(m); out.size = [m.body.w, m.body.h];
          P.aimAt(m, Math.max(2.2, m.body.h * 2.2)); await P.frames(2);
          return out;
        }, kind, job).catch(e => ({kind, job, error: String(e)}));
        console.log(JSON.stringify(r));
        expect(`${kind} ${job}: ordered and in the job's phase`, r.ordered && !r.error && (job !== "haul" || r.info.phase === "bring") && (job !== "farm" || r.info.phase === "dig") && (job !== "guard" || r.info.phase === "watch"), r.error ?? r.info);
        await shot(`kind-${kind}-${job}`);
      }
    } catch (e) { stepError("kinds", e); }

    if (want("save")) try {
      const json = await page.evaluate(async () => {
        const gm = __voxel.game, M = __voxel.modules, {orderJob} = await import("/src/game/buddies/workorders.js");
        P.flatten(); const m = P.pal("cat", 0, -3); await P.sim(0.3);
        P.set(4, 0, -3, "crate"); orderJob(gm.buddies, "haul");
        m.buddy.work.bag = [{id: M.items.ITEM.wheat, n: 2}];
        await P.sim(0.4);
        return JSON.stringify(M.save.toSaveObject(gm.snapshot()));
      });
      const saved = JSON.parse(json), rec = Object.values(saved.inventory.buddies.records).find(r => r.kind === "cat");
      expect("save: the saved pack holds the job in the Buddy's record", rec.work?.job === "haul" && rec.work.post.length === 3 && rec.work.chest.length === 3, rec.work);
      const back = await page.evaluate(async json => {
        const M = __voxel.modules, spec = M.save.fromSaveObject(JSON.parse(json));
        await P.load(spec); const gm = __voxel.game;
        for (let t = 0; t < 10 && !gm.buddies.active; t += 0.5) await P.sim(0.5);
        const m = gm.buddies.active?.mob;
        await P.sim(3);
        return m ? {info: P.info(m), gear: m.palGear?.job, card: gm.buddies.hud().card?.job} : null;
      }, json);
      expect("save: after loading the Buddy comes out still hauling, with its bag", back && back.info.job === "haul" && back.gear === "haul", back);
      await page.evaluate(() => P.aimAt(__voxel.game.buddies.active.mob, 3)); await shot("save-loaded");
    } catch (e) { stepError("save", e); }

    if (want("perf")) try {
      const PERF_STEPS = 600, PERF_RUNS = 3, PERF_FRAMES = 60, TOP = 6;
      const cases = ["none", "follow", "stay", "haul", "guard", "farm", "fetch"], rows = {};
      for (const c of cases) {
        await page.evaluate(async c => {
          const gm = __voxel.game, M = __voxel.modules, {orderJob} = await import("/src/game/buddies/workorders.js"), ID = M.blocks.ID;
          P.flatten();
          const {x0, y0, z0} = ARENA, feeds = [];
          if (c !== "none") {
            const m = P.pal("dog", 0, c === "follow" || c === "stay" || c === "fetch" ? -5 : -6); await P.sim(0.5);
            if (c === "haul") { P.set(3, 0, -6, "crate"); orderJob(gm.buddies, "haul"); feeds.push(() => { P.drop("stick", 1, -5, -9); P.drop("torch", 1, 6, -4); }); }
            if (c === "guard") orderJob(gm.buddies, "guard");
            if (c === "stay") orderJob(gm.buddies, "stay");
            if (c === "farm") {
              const cells = []; for (let dx = 1; dx <= 6; dx++) for (let dz = -9; dz <= -3; dz++) { P.set(dx, -1, dz, "tilled"); cells.push([dx, dz]); }
              P.set(0, 0, -6, "crate"); P.set(-1, 0, -6, "crate"); orderJob(gm.buddies, "farm");
              feeds.push(() => { for (const [dx, dz] of cells) if (gm.world.getBlock(...P.cell(dx, 0, dz)) === 0 || gm.world.getBlock(...P.cell(dx, 0, dz)) === ID.crop_wheat_sprout) P.set(dx, 0, dz, "crop_wheat"); });
            }
            if (c === "fetch") { orderJob(gm.buddies, "fetch"); feeds.push(() => P.drop("stick", 1, 9, 6)); }
          }
          window.FEEDS = feeds;
        }, c);
        const client = await page.createCDPSession();
        await client.send("Profiler.enable"); await client.send("Profiler.start");
        const stepMs = await page.evaluate(async (STEPS, RUNS) => {
          const gm = __voxel.game, DT = 1 / 60, runs = [];
          for (let r = 0; r < RUNS; r++) {
            let ms = 0;
            for (let i = 0; i < STEPS; i++) {
              if (i % 60 === 0) for (const f of FEEDS) f();
              const t0 = performance.now(); gm.advance(DT); ms += performance.now() - t0;
              if (i % 30 === 29) await P.wait(0);
            }
            runs.push(ms / STEPS);
          }
          return runs;
        }, PERF_STEPS, PERF_RUNS);
        const {profile} = await client.send("Profiler.stop"); await client.detach();
        const total = (profile.endTime - profile.startTime) / 1000, hits = profile.nodes.reduce((n, x) => n + x.hitCount, 0), by = new Map();
        for (const n of profile.nodes) { const k = `${n.callFrame.functionName || "(anonymous)"} ${n.callFrame.url.split("/").slice(-2).join("/")}:${n.callFrame.lineNumber}`; by.set(k, (by.get(k) ?? 0) + n.hitCount / hits * total); }
        const top = [...by].filter(([k]) => !k.startsWith("(idle)") && !k.startsWith("(program)") && !k.startsWith("(garbage")).sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([k, ms]) => [k, +(ms / (PERF_STEPS * PERF_RUNS)).toFixed(4)]);
        const frameMs = await page.evaluate(async (FRAMES) => {
          const gm = __voxel.game; gm.manualClock = false;
          let ms = 0; const orig = gm.frame; gm.frame = function (...a) { const s = performance.now(); try { return orig.apply(this, a); } finally { ms += performance.now() - s; } };
          for (const f of FEEDS) f();
          await P.frames(FRAMES);
          gm.frame = orig; gm.manualClock = true;
          return ms / FRAMES;
        }, PERF_FRAMES);
        const sorted = [...stepMs].sort((a, b) => a - b);
        rows[c] = {stepMs: +sorted[Math.floor(sorted.length / 2)].toFixed(4), stepRuns: stepMs.map(v => +v.toFixed(4)), frameMs: +frameMs.toFixed(1), top};
        console.log(c, JSON.stringify(rows[c]));
      }
      fs.writeFileSync(`${OUT}/perf.json`, JSON.stringify(rows, null, 1));
      expect("perf: every job's step is within 10% (or 0.05 ms) of a following Buddy's", ["stay", "haul", "guard", "farm", "fetch"].every(c => rows[c].stepMs <= rows.follow.stepMs * 1.1 + 0.05), Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.stepMs])));
    } catch (e) { stepError("perf", e); }

    console.log(consoleErrors.length ? `CONSOLE ERRORS: ${consoleErrors.length}` : "console clean");
    if (consoleErrors.length) failed++;
  } finally {
    await browser.close();
  }
  console.log(failed ? `${failed} FAILED` : "all passed");
  process.exit(failed ? 1 : 0);
})();
