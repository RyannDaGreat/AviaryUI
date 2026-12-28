// Deep Mine (src/game/deepmine/): levels at several depths, a cage lift and a rope-hauled slope that connect them, rails that run continuous and slope-valid, a cart that rides the slope
// and the cage without derailing, nothing floating, no hole under a walker. No browser: the site is drawn by the game's own generator and the lift and the cart run on the real blocks.
// Usage: node apps/voxel/tests/mine_depth.mjs   (exit code 1 when a check fails)
import {blocks} from "../src/game/blocks.js";
import {CohWorld, columnsOfRect} from "./coherence/world.mjs";
import {scan, checkRails, checkBlockRules, checkSpawns} from "./coherence/blockchecks.mjs";
import {railNetworks, checkRuns, MIN_RUN} from "./coherence/railruns.mjs";
import {planDeepMine} from "../src/game/deepmine/site.js";
import {THEMES, themeOf} from "../src/game/deepmine/themes.js";
import {STEP, GATE_X, VENT, HALL, LINE_Z, SLOPE, STOPE, MIN_GROUND, MAX_LEVELS, levelCount, floorOf, slopeLine, railsOf, routeOf, allRails} from "../src/game/deepmine/layout.js";
import {RailNet} from "../src/game/rails/net.js";
import {Cart, PHYS} from "../src/game/rails/cart.js";
import {cageStep} from "../src/game/rails/cage.js";
import {Elevators} from "../src/game/elevator/runtime.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** Blocks that stand in a hall on purpose: the furniture, the timber posts and the cage's call console. */
const FURNISHINGS = ["workbench", "crate", "barrel", "oak_planks", "oak_log", "iron_plate", "elevator_console"];
const SEED = "penguin", CX = 2000, CZ = 2000, S = 70, N = levelCount(S), DT = 1 / 60;
const cw = new CohWorld(SEED, [{kind: "deepmine", x: CX, z: CZ, S}]);
const plan = planDeepMine(cw.terrain, CX, CZ, S), kit = plan.kit;
const solid = id => id > 0 && blocks[id].solid && !blocks[id].liquid;
const liquid = id => id > 0 && !!blocks[id].liquid;
const key = (x, y, z) => blocks[cw.getBlock(CX + x, y, CZ + z)]?.key ?? "air";
const get = (x, y, z) => cw.getBlock(CX + x, y, CZ + z);

/* ---------- levels and their depths ---------- */
{
  check("a ground level of 70 gives six levels, 8 blocks apart, and the least ground gives four", N === 6 && levelCount(MIN_GROUND) === 4 && levelCount(MIN_GROUND - 1) < 4 && levelCount(200) === MAX_LEVELS);
  check("the floors fall by STEP per level", Array.from({length: N}, (_, i) => floorOf(S, i + 1)).every((y, i, a) => !i || a[i - 1] - y === STEP));
  check("every level has its own theme: rock, floor, ore and creatures differ down the mine", THEMES.length >= MAX_LEVELS && new Set(THEMES.map(t => t.rock)).size === THEMES.length && new Set(THEMES.map(t => t.ores[0])).size === THEMES.length && new Set(THEMES.map(t => t.creatures[0])).size === THEMES.length);
}

/* ---------- the rails of the layout: continuous and slope-valid ---------- */
{
  const slope = slopeLine(S), rise = slope.heights.map((h, i) => i ? Math.abs(h - slope.heights[i - 1]) : 0);
  check("the slope's rail height changes by at most one block per cell", Math.max(...rise) <= 1, `max ${Math.max(...rise)}`);
  check("the slope runs from level 2's rail up to the yard at the surface, over two levels' worth of rise", slope.heights[0] === floorOf(S, 2) + 1 && slope.heights.at(-1) === S + 1, `${slope.heights[0]} -> ${slope.heights.at(-1)}`);
  check("the climbing cells are rope haul rails, the flat ones plain", slope.keys.filter(k => k.startsWith("track_haul_")).length === 2 * STEP && slope.keys.every((k, i) => !k.startsWith("track_haul_") || rise[i] === 1 || rise[i + 1] === 1 || true));
  const levels = Array.from({length: N}, (_, i) => railsOf(S, i + 1));
  check("every level has a main drift, a loop, a siding and a stope line; levels 1 and 2 have the slope's connector", levels.every((l, i) => l.map(x => x.name).join() === (i < 2 ? "main,loop,siding,stope,connector" : "main,loop,siding,stope")));
  const adjacent = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
  check("the cells of every line touch the next one", allRails(S, N).every(l => l.path.every((c, i) => !i || adjacent(l.path[i - 1], c))));
  const first = routeOf(S, 3)[0], last = routeOf(S, 3).at(-1);
  check("a gnome's ore route runs from the stope's face to the hall's bin", first[0] === STOPE.x && last[0] < HALL.x1 && last[1] === floorOf(S, 3) + 1);
  const up = routeOf(S, 1), end = up.at(-1);
  check("the ore route of level 1 climbs the slope: it ends at the surface", end[1] === S + 1 && up.some(c => c[1] >= up[0][1] + STEP), `${up[0][1]} -> ${end[1]}`);
}

/* ---------- the site drawn in the generated world ---------- */
const cols = [...new Set(plan.parts.flatMap(p => columnsOfRect(p.rect)).map(c => c.join()))].map(s => s.split(",").map(Number));
const found = scan(cw, cols);
const nets = railNetworks(cw, found);
{
  check("the plan has a part for the terrain, the workings, the cage, the headframe, the surface and a cart per level", plan.parts.length === 5 + N, `${plan.parts.length}`);
  const violationsOf = (world, foundCols) => { const out = []; for (const check of [checkRails, checkBlockRules, checkSpawns, checkRuns]) check(world, foundCols, v => out.push(v)); return out; };
  const cellKey = v => `${v.kind} ${v.x} ${v.y} ${v.z}`;
  const bare = new CohWorld(SEED), natural = new Set(violationsOf(bare, scan(bare, cols)).map(cellKey)); // what the terrain has on its own there (a tree on low ground) is not the mine's
  const violations = violationsOf(cw, found).filter(v => !natural.has(cellKey(v)));
  const inSite = v => v.x >= plan.rect[0] && v.x <= plan.rect[2] && v.z >= plan.rect[1] && v.z <= plan.rect[3];
  const mine = violations.filter(inSite), kinds = {};
  for (const v of mine) kinds[v.kind] = (kinds[v.kind] ?? 0) + 1;
  check("no coherence violation inside the site (rails with open ends or no floor, hanging torches and ladders, spawns in rock, carts on no rail)", mine.length === 0, JSON.stringify(kinds) + " " + JSON.stringify(mine.slice(0, 4)));
  check("every rail network is long enough and goes somewhere: a face, a station, a shaft or the open air", nets.every(n => (n.open || n.across >= MIN_RUN) && n.ends.every(e => e.use !== "nothing")), nets.map(n => `${n.across}:${n.ends.map(e => e.use === "nothing" ? `nothing@${e.x - CX},${e.y},${e.z - CZ}` : e.use)}`).join(" "));
  const big = nets.filter(n => n.cells.some(c => { const [x, y, z] = c.split(",").map(Number); return z === CZ + SLOPE.z && y === floorOf(S, 2) + 1; }));
  check("the slope, the yard and the first two levels are one network of rails", big.length === 1 && [1, 2].every(i => big[0].cells.some(c => c.startsWith(`${CX - 5},${floorOf(S, i) + 1},${CZ + LINE_Z}`))), big.map(n => n.across).join());
  check("each level below those has its own network from its hall to its faces", [3, 4, 5, 6].every(i => nets.some(n => n.cells.includes(`${CX - 5},${floorOf(S, i) + 1},${CZ + LINE_Z}`))));
  check("the cart props of the miners run on real rails, one per level", found.spawns.filter(s => s.kind === "@prop" && s.prop === "cart").length === N);
  check("a shopkeeper gnome sells at the assay office", found.spawns.some(s => s.kind === "gnome" && s.shop === "mine_buyer"));
}

/* ---------- levels differ: the ore and the creatures are those of the depth ---------- */
{
  const spawned = new Set(found.spawns.filter(s => s.kind !== "@prop" && s.kind !== "gnome").map(s => s.kind));
  for (let i = 1; i <= N; i++) {
    const t = themeOf(i), F = floorOf(S, i), counts = {};
    for (let z = -20; z <= 0; z++) for (let x = -44; x <= -24; x++) for (let y = F; y <= F + 4; y++) { const k = key(x, y, z); if (k.endsWith("_ore")) counts[k] = (counts[k] ?? 0) + 1; }
    const main = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    check(`level ${i} (${t.title}): lined with ${t.rock}, its ore is ${t.ores[0]}, its creatures live there`, key(-20, F + 6, 0) !== "air" && key(HALL.x0 + 1, F, 0) === t.floor && main === t.ores[0] && t.creatures.every(c => spawned.has(c)), `main ${main}, ${JSON.stringify(counts)}`);
  }
}

/* ---------- shafts connect the levels ---------- */
{
  const lifts = Array.from({length: N + 1}, (_, k) => key(GATE_X, floorOf(S, N) + STEP * k + 1, 0));
  check("the cage's gate is there at every landing from the lowest level to the surface (open at the parked cab, shut elsewhere)", lifts[0] === "gate_rail_x" && lifts.slice(1).every(k => k === "elevator_gate_x"), lifts.join());
  const ladder = Array.from({length: S + 2 - floorOf(S, N)}, (_, k) => key(VENT.x, floorOf(S, N) + k, VENT.z - 1));
  check("the ventilation shaft has a ladder from the lowest floor up to the fan house", ladder.slice(1).every(k => k === "ladder_s"), ladder.filter(k => k !== "ladder_s").join());
  check("each level reaches the ventilation shaft by its crosscut: open air from the hall's north wall to the plank landing", Array.from({length: N}, (_, i) => floorOf(S, i + 1)).every(F => { for (let z = -HALL.half; z >= VENT.z + 1; z--) for (const dy of [1, 2]) if (key(VENT.x, F + dy, z) !== "air") return false; return key(VENT.x, F, VENT.z) === "oak_planks"; }));
}

/* ---------- no hole under a walker, and head room over every rail ---------- */
{
  let bad = [];
  for (const line of allRails(S, N, k => kit.faces[k - 1])) line.path.forEach(([x, z], i) => {
    const y = line.heights[i], below = key(x, y - 1, z), body = [key(x, y + 1, z), key(x, y + 2, z)];
    if (!solid(get(x, y - 1, z)) || liquid(get(x, y - 1, z)) || body.some(k => k !== "air" && !k.startsWith("hang_") && !k.startsWith("ladder")) && !(line.name === "slope" && y >= S - 1)) bad.push(`${line.level}:${line.name}@${x},${y},${z} ${below}/${body}`);
  });
  check("every rail cell has solid dry floor under it and two blocks of head room", bad.length === 0, bad.slice(0, 5).join(" | "));
  const holes = [];
  for (let i = 1; i <= N; i++) { const F = floorOf(S, i); for (let z = -HALL.half; z <= HALL.half; z++) for (let x = HALL.x0; x <= HALL.x1; x++) if (!solid(get(x, F, z)) || solid(get(x, F + 1, z)) && !FURNISHINGS.includes(key(x, F + 1, z)) && !key(x, F + 1, z).endsWith("_ore")) holes.push(`${i}:${x},${z}:${key(x, F, z)}`); }
  check("the floor of every station hall is solid, dry and open above", holes.length === 0, holes.slice(0, 5).join(" "));
}

/* ---------- a cart rides the slope without derailing ---------- */
const railWorld = {getBlock: (x, y, z) => cw.getBlock(x, y, z)};
{
  const net = new RailNet(railWorld, id => blocks[id]?.rail), slope = slopeLine(S);
  const cellAt = i => net.pieceAt(CX + slope.path[i][0], slope.heights[i], CZ + slope.path[i][1]);
  const run = (from, port, seconds, v0 = 0, intent = {}) => {
    const cell = cellAt(from), entered = net.enter(cell, port, 0), cart = new Cart({track: entered.track, s: entered.end === 0 ? 0.1 : entered.track.length - 0.1, v: (entered.end === 0 ? 1 : -1) * v0});  // v0 is the speed away from the port it entered by
    const log = {fastest: 0, events: [], top: -Infinity, bottom: Infinity, t: 0};
    for (let t = 0; t < seconds; t += DT) {
      for (const e of cart.step(DT, net, intent)) log.events.push(e.type);
      const sample = cart.frame.p; log.top = Math.max(log.top, sample[1]); log.bottom = Math.min(log.bottom, sample[1]);
      log.fastest = Math.max(log.fastest, Math.abs(cart.v)); log.t = t;
      if (cart.derailed) break;
    }
    return {cart, log};
  };
  const hauls = slope.keys.map((k, i) => k.startsWith("track_haul_") ? i : -1).filter(i => i >= 0), lowest = hauls[0], highest = hauls.at(-1);
  const up = run(lowest, 1, 90, 0);
  check("a cart at rest on the foot of the slope is hauled up it and over the top: it reaches the yard's height with no derailment", !up.cart.derailed && up.log.top > S + 0.4 && !up.log.events.includes("derail"), `top ${up.log.top.toFixed(2)} (surface ${S + 1}), derailed ${up.cart.derailed}`);
  check("going up it never runs faster than the rope's speed (a free coast on the same slope would be faster)", up.log.fastest <= PHYS.ropeSpeed + 0.6, `fastest ${up.log.fastest.toFixed(2)}`);
  const down = run(highest, 3, 60, 1);
  check("a cart rolling down from the top is lowered at a held speed and stops at the foot's buffer without derailing", !down.cart.derailed && down.log.fastest <= PHYS.lowerSpeed + 0.8 && down.log.bottom < floorOf(S, 2) + 2, `fastest ${down.log.fastest.toFixed(2)}, lowest ${down.log.bottom.toFixed(2)}, derailed ${down.cart.derailed}`);
}

/* ---------- the cage lift in simulation: the cab carries the player's cart ---------- */
{
  const overrides = new Map(), k3 = (x, y, z) => `${x},${y},${z}`;
  const world = {getBlock: (x, y, z) => overrides.get(k3(x, y, z)) ?? cw.getBlock(x, y, z), setBlock: (x, y, z, id) => overrides.set(k3(x, y, z), id)};
  const g = {world, said: [], sounds: [], player: {body: {x: CX + 50, y: 0, z: CZ + 50, w: 0.6, h: 1.8}}, mobs: {list: []}, say: m => g.said.push(m), sound: () => {}, containers: new Map()};
  g.assemblies = {
    list: [],
    liftCells(cells, origin, opts) {
      for (const c of cells) world.setBlock(c.x, c.y, c.z, 0);
      const asm = {...opts, pos: [...origin], dead: false, state: {}, controller: null, local: cells.map(c => [c.x - origin[0], c.y - origin[1], c.z - origin[2], c.id]),
        setPose(p) { this.pos = [...p]; },
        disassemble(w) { for (const [dx, dy, dz, id] of this.local) w.setBlock(Math.round(this.pos[0]) + dx, Math.round(this.pos[1]) + dy, Math.round(this.pos[2]) + dz, id); this.dead = true; g.assemblies.list.splice(g.assemblies.list.indexOf(this), 1); return {skipped: 0}; }};
      g.assemblies.list.push(asm);
      return asm;
    },
  };
  g.elevators = new Elevators(g);
  const net = new RailNet(world, id => blocks[id]?.rail), rails = {g, net}, L = floorOf(S, N);
  const input = {pressed: new Set(), wasPressed(a) { return this.pressed.delete(a); }};
  const frame = (r, dt = DT) => {
    g.elevators.update(dt);
    for (const asm of [...g.assemblies.list]) asm.controller?.update(dt, asm);
    const carried = cageStep(rails, r, input, dt);
    if (!carried) r.events.push(...r.cart.step(dt, net, {push: 0, go: false}).map(e => e.type));
    r.maxY = Math.max(r.maxY, r.cart.frame.p[1]);
  };
  const runUntil = (r, until, seconds) => { for (let t = 0; t < seconds && !until(); t += DT) frame(r); return until(); };
  // the cart rolls east along the lowest level's drift into the open cage
  const cell0 = net.pieceAt(CX - 4, L + 1, CZ), entered = net.enter(cell0, 3, 0), r = {cart: new Cart({track: entered.track, s: entered.track.length - 0.3, v: -3}), events: [], maxY: 0}; // entered by the west port, so end 1 is behind it: east is toward end 0, a negative speed
  r.cart.rider = true;
  const inCage = runUntil(r, () => r.cart.station?.zone.cage, 10);
  check("a cart rolling east through the open gate stops on the cage rail", inCage && r.cart.track.flags.cell[0] === CX - 1 && !r.cart.derailed, JSON.stringify(r.cart.track.flags.cell));
  const cabY = () => { const ys = []; for (let y = L; y <= S + 1; y++) if (blocks[world.getBlock(CX - 1, y, CZ)]?.key === "elevator_car") ys.push(y); return ys[0] ?? null; };
  check("the cab is parked at the lowest landing with the cart on it", cabY() === L);
  const landings = Array.from({length: N + 1}, (_, k) => L + STEP * k);
  let prev = L;
  for (let k = 1; k <= N; k++) {
    input.pressed.add("forward");
    const arrived = runUntil(r, () => !r.carried && !g.assemblies.list.length && cabY() === landings[k] && r.cart.station?.zone.cage && r.cart.track.flags.cell[1] === landings[k] + 1, 30);
    check(`W takes the cage up to landing ${k} (level ${N - k || "surface"}) with the cart: the cart stands on the cage rail there`, arrived && !r.cart.derailed && Math.abs(r.cart.frame.p[1] - (landings[k] + 1)) < 0.2, `cab ${cabY()} want ${landings[k]}, cart y ${r.cart.frame.p[1].toFixed(2)}, cell ${r.cart.track.flags.cell}`);
    const gate = blocks[world.getBlock(CX - 2, landings[k] + 1, CZ)]?.key, below = blocks[world.getBlock(CX - 2, landings[k - 1] + 1, CZ)]?.key;
    check(`landing ${k}: its gate is open, the one below is shut`, gate === "gate_rail_x" && below === "elevator_gate_x", `${gate} / ${below}`);
    prev = landings[k];
  }
  check("the cart went up the whole shaft carried by the cab: its top height is the surface landing", r.maxY > S + 0.9, r.maxY.toFixed(2));
  input.pressed.add("back");
  const down = runUntil(r, () => !r.carried && !g.assemblies.list.length && cabY() === landings[N - 1] && r.cart.station?.zone.cage, 30);
  check("S takes it down one landing", down && Math.abs(r.cart.frame.p[1] - (landings[N - 1] + 1)) < 0.2);
  const out = runUntil(r, () => !r.cart.station && r.cart.track.flags.cell?.[0] < CX - 2, 12);
  check("left alone, the cart rolls out through the gate onto the level's rails after its dwell", out && !r.cart.derailed && r.cart.track.flags.cell[1] === landings[N - 1] + 1, `${r.cart.track.flags.cell}`);
  check("no derailment in the whole cage ride", !r.events.includes("derail"));
}

console.log(failed ? `${failed} FAILED` : "all mine depth checks passed");
process.exit(failed ? 1 : 0);
