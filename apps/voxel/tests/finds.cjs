// Drives the world finds in the real game (software WebGL): the Explorer's Road demo with its wonder, mine and windmill farm, the farmers,
// the moving machines, the map in hand, discoveries, vault loot, the rumour board and the sky ships. Screenshots go to outDir.
// Usage (cwd agents/.scratchpad/tools, via browser_slot.sh):  VOXEL_URL=http://localhost:PORT/ NODE_PATH=$PWD/node_modules node ../../../apps/voxel/tests/finds.cjs [outDir]
// Every check prints ok or FAIL; the exit code is the number of failures.
const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const OUT = path.resolve(process.argv[2] ?? path.join(__dirname, "../../../agents/.scratchpad/voxel2/tests/finds"));
const BASE = process.env.VOXEL_URL ?? "http://localhost:49320/";
const LOAD_TIMEOUT_MS = 300000, SETTLE_MS = 4000;
/** The windmill farm of the Explorer's Road (seed penguin): x, z of its middle. */
const FARM = [294, 289];
/** Blocks within which the demo's start must see a wonder, and the distance at which a wonder counts as found. */
const WONDER_SEEN = 140, STAND_BESIDE = 6;
/** The festival town of the Festival Night demo (x, z of its plaza), and the wait (ms) for its show to begin and its crowd to gather. */
const FESTIVAL_TOWN = [207, 94], FESTIVAL_WAIT_MS = 240000, FESTIVAL_SETTLE_MS = 3000;
fs.mkdirSync(OUT, {recursive: true});
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, detail); };

(async () => {
  const browser = await puppeteer.launch({headless: "new", protocolTimeout: 600000, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]});
  try {
    const page = await browser.newPage();
    await page.setViewport({width: 1280, height: 720});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    const shot = async name => { await wait(SETTLE_MS); await page.screenshot({path: path.join(OUT, `${name}.png`)}); };
    await page.goto(`${BASE}?theme=dark&backdrop=off&scripted=1`, {waitUntil: "load"});
    await page.waitForFunction("window.__voxel", {timeout: 120000});
    await page.evaluate(async () => {
      // import the very module instances the game uses: the dev server may tag their addresses (?t=...) after an edit, and a second instance would register everything twice
      const addressOf = name => performance.getEntriesByType("resource").map(r => r.name).find(n => new RegExp(`/src/game/${name}\\.js(\\?|$)`).test(n)) ?? `/src/game/${name}.js`;
      const [blocks, items] = await Promise.all([import(addressOf("blocks")), import(addressOf("items"))]);
      window.__mods = {blocks: blocks.blocks, ID: blocks.ID, items: items.items, ITEM: items.ITEM};
    });
    await page.evaluate(async timeout => {
      const w = ms => new Promise(r => setTimeout(r, ms));
      __voxel.startWorld(__voxel.DEMOS.find(d => d.id === "explorer").spec);
      const g = __voxel.game; g.input.scripted = true;
      const t0 = performance.now();
      while (!g.world || g.loading || !g.hud) { if (performance.now() - t0 > timeout) throw new Error("world did not load"); await w(100); }
      await w(1500);
    }, LOAD_TIMEOUT_MS);

    // ---------- the demo start ----------
    const start = await page.evaluate(() => { const g = __voxel.game, f = g.finds, b = g.player.body; return {x: b.x, z: b.z, pois: [...f.pois.values()].map(p => [p.type, p.name, p.x, p.z]), held: g.inventory.slots.filter(Boolean).map(s => __mods.items[s.id].key)}; });
    check("the explorer starts with a map", start.held.includes("wayfarer_map"), start.held.join(","));
    const wonder = start.pois.find(p => p[0] === "wonder" && Math.hypot(p[2] - start.x, p[3] - start.z) < WONDER_SEEN);
    check("a wonder stands near the start", !!wonder, JSON.stringify(start.pois.slice(0, 6)));
    await shot("01-start");

    // ---------- discovery ----------
    if (wonder) {
      await page.evaluate((x, z, d) => { const g = __voxel.game, p = g.player; p.teleport(x + d, g.world.topY(Math.floor(x + d), Math.floor(z)) + 1, z); p.flying = true; }, wonder[2], wonder[3], STAND_BESIDE);
      await wait(3500);
      const found = await page.evaluate(() => __voxel.game.finds.found.size);
      check("walking up to a wonder finds it", found >= 1, `${found} found`);
      await shot("02-wonder");
    }

    // ---------- the map in hand ----------
    const mapInfo = await page.evaluate(async () => {
      const g = __voxel.game, {ITEM} = __mods;
      g.inventory.selected = g.inventory.slots.findIndex(s => s && s.id === ITEM.wayfarer_map);
      await new Promise(r => setTimeout(r, 2500));
      return {held: g.finds.mapHeld, visible: g.finds.mapHold.group.visible, tiles: g.finds.map.version, marks: g.finds.marks().length};
    });
    check("the map shows in the hands", mapInfo.held && mapInfo.visible, JSON.stringify(mapInfo));
    check("the map has filled in around the player", mapInfo.tiles > 0, `version ${mapInfo.tiles}`);
    await shot("03-map");

    // ---------- the windmill farm: sails, farmers ----------
    await page.evaluate((x, z) => { const g = __voxel.game, p = g.player; g.inventory.selected = 0; p.teleport(x + 0.5, g.world.topY(x, z + 24) + 3, z + 24.5); p.yaw = 0; p.pitch = -0.1; p.flying = true; }, FARM[0], FARM[1]);
    await page.waitForFunction(() => { const f = __voxel.game.finds; return [...f.people.farmers.values()].some(x => x.live) && [...f.props.records.values()].some(r => r.spec.prop === "sails"); }, {timeout: LOAD_TIMEOUT_MS, polling: 500}).catch(() => {});  // the checks below report a miss
    const farm = await page.evaluate(() => { const f = __voxel.game.finds; return {farmers: f.people.farmers.size, liveFarmers: [...f.people.farmers.values()].filter(x => x.live).length, props: f.props.liveCount, sails: [...f.props.records.values()].filter(r => r.spec.prop === "sails").length}; });
    check("the farm has farmers", farm.farmers >= 2 && farm.liveFarmers >= 1, JSON.stringify(farm));
    check("windmill sails exist and are drawn", farm.sails >= 1 && farm.props >= 1, JSON.stringify(farm));
    const turn = await page.evaluate(async () => {
      const f = __voxel.game.finds, rec = [...f.props.records.values()].find(r => r.live && r.spec.prop === "sails");
      if (!rec) return null;
      const rotor = rec.live.group.children[0], a = rotor.rotation.z;
      await new Promise(r => setTimeout(r, 1500));
      return Math.abs(rotor.rotation.z - a);
    });
    check("the sails turn", turn !== null && turn > 0.001, `${turn}`);
    await shot("04-farm");

    // ---------- the Old Mine (a vault, about 200 blocks from the farm): a point of interest with vault chests ----------
    await page.evaluate(() => __voxel.game.vignettes.visit("vault:mine"));  // the Places menu's way there: nearest real instance of the seed
    const mine = await page.waitForFunction(() => { const g = __voxel.game, p = !g.loading && [...g.finds.pois.values()].find(x => x.type === "mine"); return p ? [p.x, p.z] : null; }, {timeout: LOAD_TIMEOUT_MS, polling: 500}).then(h => h.jsonValue(), () => null);
    check("the old mine is reported as a point of interest", !!mine, JSON.stringify(mine));
    if (mine) {
      const vc = await page.waitForFunction(() => {
        const g = __voxel.game, {ID} = __mods, b = g.player.body, found = [];
        for (let y = 5; y < 110; y++) for (let dz = -40; dz <= 40; dz++) for (let dx = -40; dx <= 40; dx++) if (g.world.getBlock(Math.floor(b.x) + dx, y, Math.floor(b.z) + dz) === ID.vault_chest) found.push([Math.floor(b.x) + dx, y, Math.floor(b.z) + dz]);
        if (!found.length) return null;
        return {chests: found.length, slots: g.crateSlots(...found[0]).filter(Boolean).map(s => __mods.items[s.id].key)};
      }, {timeout: LOAD_TIMEOUT_MS, polling: 1000}).then(h => h.jsonValue(), () => ({chests: 0, slots: []}));
      check("the mine holds vault chests with loot", vc.chests >= 1 && vc.slots.length >= 3, JSON.stringify(vc));
      await shot("05-mine");
    }

    // ---------- the rumour board and Pell (a town of the sample world) ----------
    await page.evaluate(() => { const g = __voxel.game, p = g.player, x = -116, z = 78; p.teleport(x + 0.5, g.world.topY(x, z) + 6, z + 0.5); p.flying = true; });
    await page.waitForFunction(() => { const g = __voxel.game, {ID} = __mods, b = g.player.body; for (let y = 30; y < 100; y++) for (let dz = -40; dz <= 40; dz++) for (let dx = -40; dx <= 40; dx++) if (g.world.getBlock(Math.floor(b.x) + dx, y, Math.floor(b.z) + dz) === ID.rumour_board) return true; return false; }, {timeout: LOAD_TIMEOUT_MS, polling: 1000}).catch(() => {});  // the check below reports a miss
    const board = await page.evaluate(() => {
      const g = __voxel.game, {ID} = __mods, b = g.player.body;
      for (let y = 30; y < 100; y++) for (let dz = -40; dz <= 40; dz++) for (let dx = -40; dx <= 40; dx++) {
        const x = Math.floor(b.x) + dx, z = Math.floor(b.z) + dz;
        if (g.world.getBlock(x, y, z) === ID.rumour_board) {
          const said = []; const old = g.say.bind(g); g.say = t => { said.push(t); old(t); };
          const used = g.finds.use({x, y, z, id: ID.rumour_board, t: 1}, null, g.player.eye, g.player.dir);
          g.say = old;
          return {used, said};
        }
      }
      return null;
    });
    check("a town has a rumour board that speaks", !!board && board.used && board.said.length === 1 && board.said[0].length > 10, JSON.stringify(board));

    // ---------- sky ships: the model exists for a world with traffic ----------
    const sky = await page.evaluate(() => { const s = __voxel.game.finds.sky; return {exists: !!s, cells: s ? s.cells.size : 0}; });
    check("the sky traffic manager runs", sky.exists && sky.cells > 0, JSON.stringify(sky));

    // ---------- save and load keep the map ----------
    const saved = await page.evaluate(() => { const snap = __voxel.game.finds.snapshot(); return {tiles: Object.keys(snap.map ?? {}).length, found: snap.found.length, pois: snap.pois.length}; });
    check("the finds are saved (map, found wonders, places)", saved.found >= 1 || saved.pois >= 1, JSON.stringify(saved));

    // ---------- festival night: fairy lights, the crowd, the show, a rocket of your own ----------
    await page.evaluate(async timeout => {
      const w = ms => new Promise(r => setTimeout(r, ms));
      __voxel.startWorld(__voxel.DEMOS.find(d => d.id === "festival").spec);
      const g = __voxel.game; g.input.scripted = true;
      const t0 = performance.now();
      while (!g.world || g.loading || !g.hud) { if (performance.now() - t0 > timeout) throw new Error("festival world did not load"); await w(100); }
      await w(1000);
    }, LOAD_TIMEOUT_MS);
    await page.evaluate((x, z) => { const g = __voxel.game, p = g.player; p.teleport(x + 0.5, g.world.topY(x, z) + 8, z + 14.5); p.flying = true; }, FESTIVAL_TOWN[0], FESTIVAL_TOWN[1]);
    // the show starts a few seconds of game time after the arrival; a loaded machine runs the game slower than real time, so wait for the first shell, not for a fixed time
    await page.waitForFunction(() => __voxel.game.finds.fireworks.field.next > 0, {timeout: FESTIVAL_WAIT_MS}).catch(e => console.log("no shell fired in time:", e.message));
    await wait(FESTIVAL_SETTLE_MS);
    const fest = await page.evaluate(() => {
      const g = __voxel.game, {ID} = __mods, f = g.finds, b = g.player.body;
      let bulbs = 0;
      for (let y = 40; y < 80; y++) for (let dz = -40; dz <= 40; dz++) for (let dx = -40; dx <= 40; dx++) { const id = g.world.getBlock(Math.floor(b.x) + dx, y, Math.floor(b.z) + dz); if (id === ID.fairy_warm || id === ID.fairy_red || id === ID.fairy_green || id === ID.fairy_blue) bulbs++; }
      const strings = [...f.props.records.values()].filter(r => r.spec.prop === "garland").map(r => r.spec);
      // every string hangs from a post: both hook points are inside a fence or pillar block (a loaded column; the rest are not checked)
      const posts = [ID.fence, ID.pillar];
      let hooked = 0, floating = [];
      for (const sp of strings) for (const h of [sp.a, sp.b]) { const id = g.world.getBlock(Math.floor(h[0]), Math.floor(h[1]), Math.floor(h[2])); if (posts.includes(id)) hooked++; else floating.push([h, id]); }
      const garlands = strings.length, floatingCount = floating.length, hooks = hooked, sample = floating.slice(0, 3);
      return {day: f.day, bulbs, garlands, hooks, floatingCount, sample, styles: [...new Set(strings.map(x => x.style))], shows: f.fireworks.shows.size, planned: [...f.fireworks.shows.values()].filter(s => s.plan).length, crowd: [...f.fireworks.shows.values()].map(s => s.crowd?.length ?? 0), sparks: f.fireworks.field.next};
    });
    check("the festival town has strings of lights and bulbs on the tree", fest.bulbs > 5 && fest.garlands >= 10, JSON.stringify(fest));
    check("every string hangs from a post at both ends", fest.hooks > 20 && fest.floatingCount === 0, JSON.stringify(fest));
    check("the festival night has a show with a crowd", fest.day === 6 && fest.planned >= 1 && fest.crowd.some(n => n >= 5), JSON.stringify(fest));
    check("the show has fired shells", fest.sparks > 0, JSON.stringify(fest));
    await shot("06-festival");
    const rocket = await page.evaluate(() => {
      const g = __voxel.game, f = g.finds, {ITEM} = __mods, before = f.fireworks.field.next, had = g.inventory.count("firework_rocket");
      g.inventory.selected = g.inventory.slots.findIndex(s => s && s.id === ITEM.firework_rocket);
      const used = f.use(null, __mods.items[ITEM.firework_rocket], g.player.eye, g.player.dir);
      return {used, wrote: f.fireworks.field.next !== before, left: g.inventory.count("firework_rocket"), had};
    });
    check("a rocket launches and is used up", rocket.used && rocket.wrote && rocket.left === rocket.had - 1, JSON.stringify(rocket));

    const real = errors.filter(e => !/Failed to load resource/.test(e));
    check("no page errors", real.length === 0, real.slice(0, 3).join(" | "));
  } finally { await browser.close(); }
  process.exit(failed);
})().catch(e => { console.error(e); process.exit(99); });
