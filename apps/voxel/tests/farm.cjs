// Creature uses in the real game (software WebGL). Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):
//   VOXEL_URL=http://localhost:<port>/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/farm.cjs [outDir] [step...]
// Steps (all by default): cards, ride, shear, milk, breed, lead, tag, eggs, keep, bench (game.update cost standing and riding). Screenshots go to outDir (default agents/.scratchpad/animaluse/shots).
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const PROTOCOL_TIMEOUT_MS = 900000;
const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/animaluse/shots"));
const STEPS = process.argv.slice(3);
fs.mkdirSync(OUT, {recursive: true});

/** Page-side helpers. */
const HELPERS = () => {
  const g = () => __voxel.game;
  const SIM_STEP = 0.05, CLICK_WAIT = 0.4;
  window.T = {
    wait: ms => new Promise(r => setTimeout(r, ms)),
    frames: (n = 1) => new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }),
    async sim(seconds) { for (let left = seconds; left > 1e-9; left -= SIM_STEP) { g().advance(Math.min(left, SIM_STEP)); await T.frames(1); } },
    async load(spec) {
      g().manualClock = false;
      if (g().settings.camera !== 0) g().setSettings({camera: 0});
      __voxel.startWorld(spec); g().input.scripted = true;
      const w0 = performance.now(), LOAD_MS = 240000;
      while (!g().world || g().loading || !g().hud) { if (performance.now() - w0 > LOAD_MS) throw new Error(`world did not load in ${LOAD_MS} ms`); await T.wait(100); }
      g().manualClock = true;
      await T.sim(0.3);
    },
    /** Spawns a creature `ahead` blocks in front of the player (yaw 0 looks toward -z), on the ground, still. */
    spawn(kind, ahead, sideways = 0, extra) {
      const gm = g(), b = gm.player.body, x = Math.floor(b.x + sideways) + 0.5, z = Math.floor(b.z - ahead) + 0.5;
      const y = window.ARENA_Y ?? gm.world.topY(Math.floor(x), Math.floor(z)) + 1; // in the level arena the ground is where the player stands (the height map does not follow edits)
      const m = gm.mobs.spawn(kind, x, y, z, extra);
      m.state = "idle"; m.timer = 1e9; // stands still: its idle timer never runs out
      m.testSpot = [x, y, z];
      return m;
    },
    /** Looks at a creature from where the player stands and right clicks with whatever the hotbar holds. */
    look(m) {
      const gm = g(), p = gm.player, e = p.eye;
      if (m.testSpot && !m.ridden && !m.lead) { // some kinds (the horse) walk off within a second whatever their idle timer says: put it back where it was spawned
        Object.assign(m.body, {x: m.testSpot[0], y: m.testSpot[1], z: m.testSpot[2], vx: 0, vy: 0, vz: 0}); m.state = "idle"; m.timer = 1e9; m.fleeTimer = 0;
      }
      const dx = m.body.x - e[0], dy = m.body.y + m.body.h * 0.5 - e[1], dz = m.body.z - e[2];
      p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      gm.interact.aim();
      return gm.interact.mobTarget?.mob === m;
    },
    /** A right click, then a wait longer than the use cooldown, so the next click is not swallowed and the HUD has refreshed. */
    async click() { const gm = g(); gm.interact.use(gm.interact.held); await T.sim(CLICK_WAIT); },
    /** Puts n of an item in a hotbar slot and selects it (slot 8 is left empty for an empty hand). */
    hold(key, n = 1, slot = 0) { const gm = g(), id = __voxel.modules.items.ITEM[key]; gm.inventory.slots[slot] = {id, n}; gm.inventory.selected = slot; },
    empty() { g().inventory.selected = 8; g().inventory.slots[8] = null; },
    flatten() { // clears the creatures and a level stone arena round the player
      const gm = g(), {ID} = __voxel.modules.blocks, b = gm.player.body;
      for (const m of [...gm.mobs.list]) gm.mobs.remove(m);
      const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
      window.ARENA_Y = y0;
      for (let x = x0 - 40; x <= x0 + 40; x++) for (let z = z0 - 40; z <= z0 + 40; z++) { for (let y = y0 - 3; y < y0; y++) gm.world.setBlock(x, y, z, ID.stone); for (let y = y0; y < y0 + 6; y++) gm.world.setBlock(x, y, z, 0); }
      return {x0, y0, z0};
    },
  };
};

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: PROTOCOL_TIMEOUT_MS, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"]});
  let failed = 0;
  const want = name => STEPS.length === 0 || STEPS.includes(name);
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    page.on("console", m => { if (m.type() === "error" || m.text().startsWith("[farm]")) console.log("[console]", m.text().slice(0, 300)); });
    page.on("pageerror", e => console.log("[pageerror]", e.message, (e.stack || "").split("\n").slice(0, 3).join(" | ")));
    page.on("error", e => console.log("[tab crashed]", e.message));
    await page.goto(`${process.env.VOXEL_URL ?? "http://localhost:49320/"}?theme=dark&backdrop=off`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 60000});
    await page.evaluate(HELPERS);
    const stepError = (name, e) => { console.log("ERROR in step", name, e.stack ?? e); failed++; };
    const shot = name => page.screenshot({path: `${OUT}/${name}.png`});
    const expect = (label, ok, detail) => { console.log(ok ? "ok  " : "FAIL", label, detail === undefined ? "" : JSON.stringify(detail)); if (!ok) failed++; };
    await page.evaluate(async () => { await T.load({name: "t", seed: "penguin", mode: "survival", time: 0.3}); });

    if (want("cards")) try {
      for (const kind of ["horse", "sheep", "goat", "zombie", "lion"]) {
        const out = await page.evaluate(async kind => {
          const gm = __voxel.game;
          for (const m of [...gm.mobs.list]) gm.mobs.remove(m);
          const m = T.spawn(kind, 3);
          await T.sim(0.2);
          const aimed = T.look(m);
          gm.inventory.selected = 8; // an empty slot: an empty hand
          await T.click();
          await T.sim(0.3);
          return {aimed, card: gm.hud?.farm?.card ?? null, say: gm.toast?.text ?? ""};
        }, kind);
        await shot(`card-${kind}`);
        expect(`${kind}: card opens`, out.aimed && out.card && out.card.title.length > 0, out.card?.title);
        console.log("   ", JSON.stringify(out.card));
      }
    } catch (e) { stepError("cards", e); }
    if (want("ride")) try {
      const out = await page.evaluate(async () => {
        const gm = __voxel.game, p = gm.player, res = {};
        const {x0, y0, z0} = T.flatten();
        p.teleport(x0 + 0.5, y0, z0 + 0.5); p.yaw = 0; p.pitch = 0;
        await T.sim(1.5);
        p.teleport(x0 + 0.5, y0, z0 + 0.5);
        const horse = T.spawn("horse", 3);
        const calls = [], realUse = gm.farm.use.bind(gm.farm); // which clicks reach the farm, and what it answers
        gm.farm.use = (m, h, s) => { const r = realUse(m, h, s); calls.push([m.kind, h?.key ?? null, s, r]); return r; };
        res.calls = calls;
        await T.sim(0.4);
        // an unsaddled horse: a right click with an empty hand shows its card, it does not mount
        const at = () => ({horse: [horse.body.x, horse.body.y, horse.body.z].map(v => +v.toFixed(2)), player: [...gm.player.eye].map(v => +v.toFixed(2)), h: horse.body.h, w: horse.body.w, removed: !!horse.removed, listed: gm.mobs.list.includes(horse)});
        res.dbg = [at()];
        T.empty(); res.aimed = T.look(horse); res.mobTarget = gm.interact.mobTarget?.mob.kind ?? null; res.dbg.push(at()); await T.click(); await T.sim(0.1);
        res.dbg.push(at());
        res.cardFirst = gm.hud?.farm?.card?.title ?? null; res.riddenFirst = !!gm.farm.ride;
        // saddle it
        T.hold("saddle"); T.look(horse); await T.click(); await T.sim(0.2);
        res.saddled = !!horse.saddled; res.saddleLeft = gm.inventory.slots[0]?.n ?? 0; res.saddleNode = !!horse.saddleNode?.visible;
        // mount it
        T.empty(); T.look(horse); await T.click(); await T.sim(0.2);
        res.riding = !!gm.farm.ride; res.locked = !!p.locked; res.toast = gm.toast?.text ?? "";
        window.HORSE = horse;
        return res;
      });
      expect("an unsaddled horse shows its card", out.cardFirst === "Horse" && !out.riddenFirst, out);
      expect("a saddle goes on and is used up", out.saddled && out.saddleNode && out.saddleLeft === 0, out);
      expect("a saddled horse is mounted", out.riding && out.locked, out);
      await shot("ride-1-mounted");
      const run = await page.evaluate(async () => {
        const gm = __voxel.game, p = gm.player, horse = window.HORSE, res = {};
        const start = {x: horse.body.x, z: horse.body.z};
        gm.input.press("forward"); await T.sim(2.0);
        res.ran = Math.hypot(horse.body.x - start.x, horse.body.z - start.z);
        res.speed = +horse.speedNow.toFixed(2); res.riderOnHorse = Math.hypot(p.body.x - horse.body.x, p.body.z - horse.body.z) < 0.01 && Math.abs(p.body.y - horse.body.y - gm.farm.ride.stats.seat) < 0.01;
        res.stats = gm.farm.ride.stats;
        gm.input.releaseAction("forward");
        gm.input.press("jump"); await T.sim(0.15); res.jumpVy = +horse.body.vy.toFixed(2); res.air = !horse.body.onGround;
        let peak = horse.body.y; for (let i = 0; i < 20; i++) { await T.sim(0.05); peak = Math.max(peak, horse.body.y); }
        gm.input.releaseAction("jump");
        res.rise = +(peak - (horse.body.y)).toFixed(2);
        await T.sim(0.5);
        res.hud = gm.hud?.farm?.mount ?? null;
        return res;
      });
      expect("the horse runs at about its speed", run.ran > 8 && Math.abs(run.speed - run.stats.speed) < 1.5, run);
      expect("the rider stays on the saddle", run.riderOnHorse, run);
      expect("it jumps", run.air || run.rise > 1, run);
      expect("the HUD shows the ride", !!run.hud, run);
      await shot("ride-2-running");
      const off = await page.evaluate(async () => {
        const gm = __voxel.game, p = gm.player, horse = window.HORSE, res = {};
        gm.input.press("sneak"); await T.sim(0.1); gm.input.releaseAction("sneak"); await T.sim(0.2);
        res.riding = !!gm.farm.ride; res.locked = !!p.locked; res.apart = Math.hypot(p.body.x - horse.body.x, p.body.z - horse.body.z);
        res.free = !horse.ridden;
        return res;
      });
      expect("Shift gets off beside the horse", !off.riding && !off.locked && off.apart > 0.5 && off.free, off);
      await shot("ride-3-dismounted");
    } catch (e) { stepError("ride", e); }
    /** Page-side: puts the player at the centre of a fresh level arena, facing -z, and settles. Returns the arena corner. */
    const ARENA = async () => page.evaluate(async () => {
      const gm = __voxel.game, p = gm.player, a = T.flatten();
      p.teleport(a.x0 + 0.5, a.y0, a.z0 + 0.5); p.yaw = 0; p.pitch = 0;
      await T.sim(1.5);
      p.teleport(a.x0 + 0.5, a.y0, a.z0 + 0.5);
      window.dropsOf = key => gm.drops.list.filter(d => d.stack.id === __voxel.modules.items.ITEM[key]).reduce((s, d) => s + d.stack.n, 0);
      return a;
    });

    if (want("shear")) try {
      await ARENA();
      const out = await page.evaluate(async () => {
        const gm = __voxel.game, res = {}, sheep = T.spawn("sheep", 3);
        await T.sim(0.4);
        const wool = `wool_${sheep.variant.look}`;
        T.hold("shears"); T.look(sheep); await T.click(); await T.sim(0.3);
        res.wool = dropsOf(wool); res.shorn = !!sheep.shorn; res.dur = gm.inventory.slots[0]?.dur ?? null; res.fleeceHidden = sheep.model.parts.fleece?.visible === false; res.skin = !!sheep.shornNode?.visible;
        window.SHEEP = sheep;
        return res;
      });
      expect("shears take wool from a sheep", out.wool >= 1 && out.wool <= 3 && out.shorn && out.fleeceHidden && out.skin, out);
      await shot("shear-1-shorn");
      const again = await page.evaluate(async () => {
        const gm = __voxel.game, sheep = window.SHEEP, before = dropsOf(`wool_${sheep.variant.look}`);
        T.look(sheep); await T.click(); await T.sim(0.2);
        const res = {more: dropsOf(`wool_${sheep.variant.look}`) - before, stillShorn: !!sheep.shorn};
        sheep.woolAt = gm.mobs.time + 1; await T.sim(2.5);
        res.regrown = !sheep.shorn && sheep.model.parts.fleece.visible === true && !sheep.shornNode.visible;
        return res;
      });
      expect("a shorn sheep gives nothing, then the wool grows back", again.more === 0 && again.stillShorn && again.regrown, again);
      await shot("shear-2-regrown");
    } catch (e) { stepError("shear", e); }
    if (want("milk")) try {
      await ARENA();
      const out = await page.evaluate(async () => {
        const gm = __voxel.game, p = gm.player, I = __voxel.modules.items, res = {}, goat = T.spawn("goat", 3);
        await T.sim(0.4);
        T.hold("pail"); T.look(goat); await T.click(); await T.sim(0.2);
        res.milk = gm.inventory.slots[0]?.id === I.ITEM.milk_pail;
        T.hold("pail"); T.look(goat); await T.click(); await T.sim(0.2);
        res.noSecond = gm.inventory.slots[0]?.id === I.ITEM.pail;
        T.hold("milk_pail"); p.hunger = 5; await T.click(); await T.sim(0.6);
        res.hunger = p.hunger; res.pailBack = gm.inventory.slots[0]?.id === I.ITEM.pail;
        return res;
      });
      expect("a pail takes milk from a goat, once", out.milk && out.noSecond, out);
      expect("drinking milk feeds and returns the pail", out.hunger >= 8.9 && out.pailBack, out);
    } catch (e) { stepError("milk", e); }
    if (want("breed")) try {
      await ARENA();
      const out = await page.evaluate(async () => {
        const gm = __voxel.game, res = {}, a = T.spawn("sheep", 3, -1), b = T.spawn("sheep", 3, 1);
        await T.sim(0.4);
        T.hold("wheat", 4); T.look(a); await T.click(); await T.sim(0.1);
        res.afterOne = {love: a.loveUntil > gm.mobs.time, babies: gm.mobs.list.filter(m => m.baby).length, left: gm.inventory.slots[0].n};
        T.look(b); await T.click(); await T.sim(0.3);
        const baby = gm.mobs.list.find(m => m.baby);
        res.baby = !!baby; res.scale = baby?.model.group.scale.x; res.parentsWait = a.bredUntil > gm.mobs.time && b.bredUntil > gm.mobs.time; res.left = gm.inventory.slots[0].n;
        res.card = null;
        if (baby) { T.look(baby); T.empty(); await T.click(); await T.sim(0.1); res.states = gm.hud.farm.card.states; baby.growAt = gm.mobs.time + 1; await T.sim(2.5); res.grown = !baby.baby && baby.model.group.scale.x === 1; }
        return res;
      });
      expect("feeding one animal makes it ready", out.afterOne.love && out.afterOne.babies === 0 && out.afterOne.left === 3, out);
      expect("two fed sheep have a baby that is smaller and grows up", out.baby && out.scale < 0.8 && out.parentsWait && out.left === 2 && out.states?.includes("Baby") && out.grown, out);
      await shot("breed-1");
    } catch (e) { stepError("breed", e); }
    if (want("lead")) try {
      await ARENA();
      const out = await page.evaluate(async () => {
        const gm = __voxel.game, p = gm.player, {ID} = __voxel.modules.blocks, blocks = __voxel.modules.blocks.blocks, res = {}, sheep = T.spawn("sheep", 3);
        await T.sim(0.4);
        T.hold("lead", 2); T.look(sheep); await T.click(); await T.sim(0.2);
        res.led = sheep.lead?.to === "player" && gm.farm.led.size === 1 && !!sheep.leadRope; res.left = gm.inventory.slots[0].n;
        const b = p.body, x0 = Math.floor(b.x), z0 = Math.floor(b.z), y0 = Math.floor(b.y);
        p.teleport(x0 + 0.5, y0, z0 + 8.5); await T.sim(2.5); // 11.5 blocks from the sheep: past the slack of 4, short of the snap at 14
        res.pulled = Math.hypot(sheep.body.x - p.body.x, sheep.body.z - p.body.z);
        // tie it to a fence
        const fence = blocks.findIndex(d => d && d.shape === "fence");
        const fx = x0 + 2, fz = z0 + 8; gm.world.setBlock(fx, y0, fz, fence);
        T.empty();
        const e = p.eye; p.yaw = Math.atan2(-(fx + 0.5 - e[0]), -(fz + 0.5 - e[2])); p.pitch = Math.atan2((y0 + 0.5) - e[1], Math.hypot(fx + 0.5 - e[0], fz + 0.5 - e[2])); gm.interact.aim();
        res.aimedFence = gm.interact.target?.id === fence;
        res.fenceAim = {fence, target: gm.interact.target ? [gm.interact.target.id, gm.interact.target.x, gm.interact.target.y, gm.interact.target.z] : null, mob: gm.interact.mobTarget?.mob.kind ?? null, at: [fx, y0, fz], eye: [...p.eye].map(v => +v.toFixed(2)), block: gm.world.getBlock(fx, y0, fz)};
        await T.click(); await T.sim(0.2);
        res.tied = sheep.lead?.to === "post";
        p.teleport(x0 + 0.5, y0, z0 + 3.5); await T.sim(2.5);
        res.nearPost = Math.hypot(sheep.body.x - (fx + 0.5), sheep.body.z - (fz + 0.5));
        // the post goes: the lead snaps and drops
        gm.world.setBlock(fx, y0, fz, 0); await T.sim(0.5);
        res.postGone = !sheep.lead && gm.farm.led.size === 0 && !sheep.leadRope && dropsOf("lead") >= 1;
        // a second sheep led by hand and walked too far: the lead snaps
        p.teleport(x0 + 0.5, y0, z0 + 0.5);
        const sheep2 = T.spawn("sheep", 3);
        await T.sim(0.4);
        T.hold("lead", 1); T.look(sheep2); await T.click();
        res.led2 = sheep2.lead?.to === "player";
        p.teleport(x0 + 0.5, y0, z0 + 30.5); await T.sim(1.0);
        res.snapped = !sheep2.lead && gm.farm.led.size === 0 && !sheep2.leadRope;
        return res;
      });
      expect("a Lead takes a sheep on a lead", out.led && out.left === 1, out);
      expect("a led animal follows within the slack", out.pulled < 6.5, out);
      expect("a fence ties the lead and holds the animal near it", out.aimedFence && out.tied && out.nearPost < 6.5, out);
      expect("a fence that is broken lets the lead snap and drop", out.postGone, out);
      expect("a lead that is pulled too far snaps", out.led2 && out.snapped, out);
      await shot("lead-1");
    } catch (e) { stepError("lead", e); }
    if (want("tag")) try {
      await ARENA();
      const opened = await page.evaluate(async () => {
        const gm = __voxel.game, sheep = T.spawn("sheep", 3);
        await T.sim(0.4);
        T.hold("name_tag", 2); T.look(sheep); await T.click(); await T.sim(0.3);
        window.SHEEP = sheep;
        return !!document.querySelector('input[aria-label="Name"]');
      });
      expect("a Name Tag opens the name dialog", opened);
      if (opened) {
        await shot("tag-1-dialog");
        await page.type('input[aria-label="Name"]', "Dolly", {delay: 80}); // typed at the pace of a person (typing all five letters at once lost three of them)
        await page.keyboard.press("Enter");
        await new Promise(r => setTimeout(r, 400));
        const named = await page.evaluate(async () => {
          const gm = __voxel.game, sheep = window.SHEEP, res = {};
          res.name = sheep.name; res.plate = !!sheep.plate; res.left = gm.inventory.slots[0]?.n ?? 0; res.owned = !!sheep.owned;
          gm.input.scripted = true; T.empty(); T.look(sheep); await T.click(); await T.sim(0.2);
          res.title = gm.hud?.farm?.card?.title ?? null;
          return res;
        });
        expect("the name is given, the tag used, the card shows it", named.name === "Dolly" && named.plate && named.left === 1 && named.owned && named.title === "Dolly, Sheep", named);
        await shot("tag-2-named");
      }
    } catch (e) { stepError("tag", e); }
    if (want("eggs")) try {
      await ARENA();
      const out = await page.evaluate(async () => {
        const gm = __voxel.game, res = {}, bird = T.spawn("waddler", 3);
        await T.sim(0.4);
        bird.layAt = gm.mobs.time + 0.5; await T.sim(2.5);
        res.eggs = dropsOf("egg"); res.kind = bird.kind;
        return res;
      });
      expect("a bird lays an egg", out.eggs >= 1, out);
    } catch (e) { stepError("eggs", e); }
    if (want("keep")) try {
      await ARENA();
      const out = await page.evaluate(async () => {
        const gm = __voxel.game, p = gm.player, res = {}, horse = T.spawn("horse", 3), b = p.body, x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
        await T.sim(0.4);
        T.hold("saddle"); T.look(horse); await T.click(); await T.sim(0.2);
        horse.name = "Biscuit"; const hx = horse.body.x, hz = horse.body.z;
        res.saved = gm.snapshot ? JSON.stringify(gm.farm.toJSON()).length : 0;
        p.teleport(x0 + 0.5, y0, z0 + 100.5); await T.sim(3);
        res.stored = !gm.mobs.list.includes(horse) && gm.farm.pending.length === 1;
        p.teleport(x0 + 0.5, y0, z0 + 0.5); await T.sim(4);
        const back = gm.mobs.list.find(m => m.owned && m.kind === "horse");
        res.back = !!back && back.saddled === true && back.name === "Biscuit" && Math.hypot(back.body.x - hx, back.body.z - hz) < 1;
        res.pending = gm.farm.pending.length;
        res.json = JSON.stringify(gm.farm.toJSON()).includes("Biscuit");
        return res;
      });
      expect("an owned horse is stored when far and comes back as it was", out.stored && out.back && out.pending === 0 && out.json, out);
    } catch (e) { stepError("keep", e); }
    if (want("bench")) try {
      // game.update cost (ms per step, the simulation only: no drawing) standing still with animals about, then riding a horse at the same spot
      await ARENA();
      const res = await page.evaluate(async () => {
        const gm = __voxel.game, STEPS = 240, DT = 1 / 120, WARM = 30;
        for (let i = 0; i < 6; i++) T.spawn("sheep", 4 + i, i - 3); T.spawn("cow", 8, 2); T.spawn("goat", 9, -2);
        const horse = T.spawn("horse", 3);
        await T.sim(0.5);
        const time = (label) => {
          for (let i = 0; i < WARM; i++) gm.advance(DT);
          const all = [], farm = [];
          const upd = gm.farm.update.bind(gm.farm);
          gm.farm.update = dt => { const t0 = performance.now(); upd(dt); farm.push(performance.now() - t0); };
          for (let i = 0; i < STEPS; i++) { const t0 = performance.now(); gm.advance(DT); all.push(performance.now() - t0); }
          gm.farm.update = upd;
          const mean = a => a.reduce((s, x) => s + x, 0) / a.length, p95 = a => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)];
          return {label, stepMs: +mean(all).toFixed(3), stepP95: +p95(all).toFixed(3), farmMs: +mean(farm).toFixed(4), farmP95: +p95(farm).toFixed(4)};
        };
        const out = {mobs: gm.mobs.list.length};
        out.standing = time("standing");
        T.hold("saddle"); T.look(horse); await T.click(); await T.sim(0.2);
        T.empty(); T.look(horse); await T.click(); await T.sim(0.2);
        gm.input.press("forward"); gm.input.press("sprint");
        out.riding = time("riding");
        gm.input.releaseAction("forward"); gm.input.releaseAction("sprint");
        return out;
      });
      console.log("bench", JSON.stringify(res));
    } catch (e) { stepError("bench", e); }
  } catch (e) {
    console.log("ERROR", e.stack ?? e);
    failed++;
  } finally {
    await browser.close();
  }
  console.log(failed ? `${failed} failed` : "farm.cjs: ok");
  process.exit(failed ? 1 : 0);
})();
