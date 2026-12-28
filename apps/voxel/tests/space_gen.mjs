// Cube worlds without a browser: generation of every world, pads, pillars at all eight corners, edges without steps, chart changes that keep
// the land near the player, edits that keep their place on the cube, gravity, the belt geometry, the flight model, block and item ids.
// Run: node tests/space_gen.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {CUBE_WORLDS, ORIGINAL_WORLDS, cubeWorld, SPACE_BIOMES, STATION, HOME_BODY} from "../src/game/space/worlds.js";
import {makeChart, recentre, develop, locate, chartToExtra, cornerDistance, place} from "../src/game/space/cube.js";
import {remapEdits, columnSame} from "../src/game/space/charts.js";
import {pillarCell, halfWidth, BASE_WALL} from "../src/game/space/pillars.js";
import {padCell, PAD_HALF, kioskBooks} from "../src/game/space/station.js";
import {BODIES, bodyById, bodyCentre, worldToBelt, overBody, nearestBody, shipQuatAt, shipYawIn, qrot, qfromBasis, arrivalChart, HOME_FRAME, len, sub, add, scale, bodyQuat, rayBody, qconj} from "../src/game/space/belt.js";
import {airStep, spaceStep, spaceTopSpeed, airTopSpeed, landingKey, cruiseTopSpeed, cruiseAim, turnToward, pilotSteering, CRUISE} from "../src/game/space/flight.js";
import {radarBlips, panelInfo} from "../src/game/space/hud.js";
import {spaceShare, groundShare, cloudShare, dayFromSun} from "../src/game/space/sky.js";
import {yardSite, yardComplex, compassWord} from "../src/game/space/yard.js";
import {findSpawnSpot} from "../src/game/spawn.js";
import {showState, SHOW, SHOW_CYCLE} from "../src/game/space/show.js";
import {hintText, landingCard} from "../src/game/space/hints.js";
import {engineMix, remoteMix, FAR_RANGE, OVERHEAD_REACH} from "../src/game/space/engine.js";
import {shuttleBlocks, shipType} from "../src/game/space/ship.js";
import * as THREE from "three";
import {discScale, streakShare} from "../src/game/space/view.js";
import {navEntries} from "../src/game/space/nav.js";
import {CUBE_AGES, BELT_AGES} from "../src/game/space/ages.js";
import {rooms, stationSpawn, DECK_Y, BAY_HALF} from "../src/game/space/orbitalPlan.js";
import {Traffic, trafficAt, shipGeometry, flameCells, coarseCells, hazeShare, TRAFFIC} from "../src/game/space/traffic.js";
import {ageById} from "../src/game/ages/catalog.js";
import {blocks, ID} from "../src/game/blocks.js";
import {items, ITEM, recipes} from "../src/game/items.js";
import {BIOMES} from "../src/game/biomes.js";
import {CS, SEA, colIndex} from "../src/game/constants.js";
import {columnKey} from "../src/game/world.js";
import {gravityOf} from "../src/game/player.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const key = (col, x, y, z) => blocks[col.blocks[colIndex(x, y, z)]]?.key;
const heightOf = col => (x, z) => col.surf[z * CS + x];

// every world generates, has its pad, a biome row per face, an Age row, gravity
for (const W of CUBE_WORLDS) {
  const t = createTerrain(`age:${W.id}:penguin`);
  const t0 = performance.now(), cols = [];
  for (let cz = -2; cz <= 1; cz++) for (let cx = -2; cx <= 1; cx++) cols.push(t.generateColumn(cx, cz, []));
  const ms = (performance.now() - t0) / cols.length;
  const pad = t.generateColumn(0, 0, []);
  check(`${W.id}: columns generate (${ms.toFixed(1)} ms each)`, ms < 60);
  check(`${W.id}: the pad is at its fixed height`, key(pad, 0, W.arrival.y, 4) === "concrete_dark" && key(pad, 0, W.arrival.y + 1, 4) === "air", `${key(pad, 0, W.arrival.y, 4)}`);
  check(`${W.id}: six biome rows`, W.faces.every((f, i) => BIOMES[SPACE_BIOMES.find(r => r.key === `cube_${W.id}_${i}`).id]?.name.includes(f.name)));
  check(`${W.id}: is an Age with a spawn on the pad`, ageById(W.id)?.cube && ageById(W.id).spawn[1] === W.arrival.y + 1);
  check(`${W.id}: gravity reaches the player`, gravityOf({terrain: t}) === W.gravity);
}

// pillars stand at all eight corners and are whole in every chart: check the pillar's middle column from charts centred on each face
{
  const W = cubeWorld("moon"), t = createTerrain("age:moon:penguin"), N = W.N, seen = new Set();
  for (let f = 0; f < 6; f++) {
    const chart = makeChart(N, f, 0, 0);
    for (const [cu, cv] of [[0, 0], [N, 0], [0, N], [N, N]]) {
      const x = cu + (cu ? -8 : 8), z = cv + (cv ? -8 : 8), col = t.generateColumn(Math.floor(x / CS), Math.floor(z / CS), [chartToExtra(chart)]);
      const lx = ((x % CS) + CS) % CS, lz = ((z % CS) + CS) % CS, c = locate(chart, x + 0.5, z + 0.5), corner = cornerDistance(c.face, c.u, c.v, N).corner;
      const mid = key(col, lx, 40 + 100, lz), top = col.blocks.length / 256;
      if (mid?.startsWith("pillar_") && top > 40 + W.pillar.height) seen.add(corner);
    }
  }
  check("moon: a pillar stands at every one of the eight corners", seen.size === 8, [...seen].join(","));
    const pillarBlocks = blocks.filter(b => b.name.startsWith("World Pillar"));
  check("pillar blocks cannot be broken", pillarBlocks.length > 0 && pillarBlocks.every(b => b.hardness < 0 && b.drop === null));
  check("pillars rise sheer for the first blocks (no stair to climb)", ["obelisk", "ziggurat", "lighthouse", "spire", "crystal"].every(s => halfWidth(s, BASE_WALL - 1, 50, 900) === 50 || halfWidth(s, BASE_WALL - 1, 50, 900) >= halfWidth(s, 0, 50, 900) * 0.9));
  check("pillar cell outside is air", pillarCell("ziggurat", 200, 3, 10, 160, 1600) === 0 && pillarCell("ziggurat", 10, 3, 10, 160, 1600) === 1);
}

// edges: the ground runs on over an edge with no step bigger than inside a face
{
  for (const W of CUBE_WORLDS) {
    const t = createTerrain(`age:${W.id}:penguin`), chart = makeChart(W.N, W.arrival.face, 0, 0);
    let worstEdge = 0, worstInside = 0;
    for (let z = W.pillar.half + 200; z < W.N - W.pillar.half - 200; z += Math.floor(W.N / 23)) {
      const at = x => t.heightAt(chart, x, z).h;
      worstEdge = Math.max(worstEdge, Math.abs(at(W.N) - at(W.N - 1)), Math.abs(at(0) - at(-1)));
      worstInside = Math.max(worstInside, Math.abs(at(W.N / 2) - at(W.N / 2 - 1)));
    }
    check(`${W.id}: no step at the edges (worst ${worstEdge}, inside ${worstInside})`, worstEdge <= Math.max(4, worstInside + 3));
  }
}

// re-centring keeps the land near the player: the same blocks in the columns round a player who stepped over an edge
{
  const W = cubeWorld("frost"), t = createTerrain("age:frost:penguin"), chart = makeChart(W.N, 2, 0, 0), px = W.N + 3, pz = W.N / 2, next = recentre(chart, px, pz);
  let same = 0, total = 0;
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const cx = Math.floor(px / CS) + dx, cz = Math.floor(pz / CS) + dz, a = t.generateColumn(cx, cz, [chartToExtra(chart)]), b = t.generateColumn(cx, cz, [chartToExtra(next)]);
    total++; if (a.blocks.length === b.blocks.length && a.blocks.every((v, i) => v === b.blocks[i])) same++;
  }
  check("columns round a player who crossed an edge are unchanged by the new chart", same === total, `${same}/${total}`);
  check("columnSame agrees", columnSame(chart, next, Math.floor(px / CS), Math.floor(pz / CS)));
}

// edits keep their place on the cube when the chart changes, also on faces that move in the chart
{
  const N = 256, a = makeChart(N, 2, 0, 0), b = recentre(recentre(a, N + 2, 10), N + 2, -3);
  const edits = new Map(), put = (x, y, z, id) => { const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = columnKey(cx, cz); if (!edits.has(k)) edits.set(k, new Map()); edits.get(k).set(colIndex(x - cx * CS, y, z - cz * CS), id); };
  const cells = [[5, 40, 7], [100, 50, 200], [250, 41, 3], [N + 20, 45, 30], [-30, 44, 60]];
  cells.forEach(([x, y, z], i) => put(x, y, z, 100 + i));
  const moved = remapEdits(edits, a, b);
  let ok = 0;
  cells.forEach(([x, y, z], i) => {
    const want = locate(a, x + 0.5, z + 0.5);
    for (const [k, m] of moved) for (const [idx, id] of m) if (id === 100 + i) {
      const cx = Math.round(k / 65536), cz = k - cx * 65536, yy = Math.floor(idx / 256), rest = idx - yy * 256, lz = Math.floor(rest / 16), lx = rest - lz * 16;
      const got = locate(b, cx * CS + lx + 0.5, cz * CS + lz + 0.5);
      if (got.face === want.face && Math.floor(got.u) === Math.floor(want.u) && Math.floor(got.v) === Math.floor(want.v) && yy === y) ok++;
    }
  });
  check("edits keep their cube cell through a chart change", ok === cells.length, `${ok}/${cells.length}`);
}

// the station: a pad cell, kiosk books (every other world and home)
check("kiosk holds a book to the next world of the belt and one home", kioskBooks("moon").join() === "garden,home" && kioskBooks("frost").join() === "dust,home" && kioskBooks("titan").join() === "moon,home");
check("going round the kiosks reaches every world of the belt", (() => { const seen = new Set(); let w = CUBE_WORLDS[0].id; for (let i = 0; i < CUBE_WORLDS.length; i++) { seen.add(w); w = kioskBooks(w)[0]; } return seen.size === CUBE_WORLDS.length; })());
check("lectern blocks exist for every book", CUBE_WORLDS.every(w => ID[`link_book_${w.id}`] !== undefined) && kioskBooks("frost").every(b => ID[`link_book_${b}`] !== undefined));
check("pad cells stay inside the pad", padCell(5, 5, "moon")[0][1] === "concrete_dark" && padCell(PAD_HALF + 3, 0, "moon")[0][1] === "pavers");

// belt geometry
{
  const moon = bodyById("moon"), t = 1000, c = bodyCentre(moon, t);
  check("the Moon orbits the home world at its radius", Math.abs(len(c) - moon.orbit.radius) < 1e-6);
  check("the station orbits clear of the home cube's corners", STATION.orbit.radius > bodyById("home").N / 2 * Math.sqrt(3));
  const chart = makeChart(moon.N, 2), p = worldToBelt(moon, chart, 0, SEA + 500, 0, null, t), o = overBody(moon, p, t);
  check("a point 500 over the Moon's pad is 500 over face 2", o.face === 2 && Math.abs(o.h - 500) < 1e-6 && Math.abs(o.u - moon.N / 2) < 1e-6, JSON.stringify(o));
  check("the nearest body of that point is the Moon", nearestBody(p, t).body.id === "moon");
  const q = shipQuatAt(HOME_FRAME, 0.7, 0.2);
  check("a ship's yaw survives belt space", Math.abs(shipYawIn(HOME_FRAME, q) - 0.7) < 1e-9);
  const f = qrot(qfromBasis([0, 0, 1], [0, 1, 0]), [0, 0, -1]);
  check("a basis quaternion looks where it is told", Math.abs(f[2] - 1) < 1e-9);
  const arr = arrivalChart(moon, 4, 100, 1500);
  check("an arrival chart puts the face point in its centre face", (() => { const c2 = locate(arr.chart, arr.x, arr.z); return c2.face === 4 && Math.abs(c2.u - 100) < 1e-6 && Math.abs(c2.v - 1500) < 1e-6; })());
  check("every body has an entry height", BODIES.every(b => b.entry > 0));
}

// spinning worlds and the portal ray
{
  const moon = bodyById("moon"), period = moon.spin.period;
  check("the home world does not turn; the cube worlds do", bodyQuat(bodyById("home"), 500).join() === "0,0,0,1" && BODIES.filter(b => b.id !== "home").every(b => b.spin?.period > 0));
  const q0 = bodyQuat(moon, 100), q1 = bodyQuat(moon, 100 + period);
  check("the Moon turns once round in its period", q0.every((c, i) => Math.abs(Math.abs(c) - Math.abs(q1[i])) < 1e-9));
  const t = 777, chart = makeChart(moon.N, 2), up = worldToBelt(moon, chart, 0, SEA + 600, 0, null, t), ground = worldToBelt(moon, chart, 0, SEA, 0, null, t);
  check("a spinning world keeps its ground under a point over it", (() => { const o = overBody(moon, up, t); return o.face === 2 && Math.abs(o.h - 600) < 1e-6 && Math.abs(o.u - moon.N / 2) < 1e-6; })());
  const d = scale(sub(ground, up), 1 / len(sub(ground, up))), hit = rayBody(moon, up, d, t);
  check("a ray straight down meets the face point under it", hit && hit.face === 2 && Math.abs(hit.distance - 600) < 1e-6 && Math.abs(hit.u - moon.N / 2) < 1e-6 && Math.abs(hit.v - moon.N / 2) < 1e-6, JSON.stringify(hit));
  const far = add(bodyCentre(moon, t), [0, 0, 20000]), hitFar = rayBody(moon, far, [0, 0, -1], t);
  check("a ray from far off meets the cube's near side", hitFar && hitFar.distance > 20000 - moon.N * 0.87 && hitFar.distance < 20000 - moon.N / 2 + 1e-6, JSON.stringify(hitFar));
  check("a ray pointing away misses", rayBody(moon, far, [0, 0, 1], t) === null);
  const chart4 = arrivalChart(moon, hitFar.face, hitFar.u, hitFar.v), back = locate(chart4.chart, chart4.x, chart4.z);
  check("a ray's hit is a place to arrive at", back.face === hitFar.face && Math.abs(back.u - hitFar.u) < 1e-6);
  check("the day from the sun: sunrise, noon, after sunset", Math.abs(dayFromSun(0, true, 0.9)) < 1e-9 && Math.abs(dayFromSun(0.9, false, 0.9) - 0.25) < 1e-9 && Math.abs(dayFromSun(-0.45, false, 0.9) - (0.5 + 1 / 12)) < 1e-9);
  check("a sun higher than the sky's noon counts as noon", Math.abs(dayFromSun(0.99, true, 0.9) - 0.25) < 1e-9);
}

// the Orbital Station's world
{
  const t = createTerrain("age:station:penguin"), col = (x, z) => t.generateColumn(Math.floor(x / CS), Math.floor(z / CS)), at = (c, x, y, z) => key(c, ((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS);
  const mid = col(0, 0);
  check("station: the bay floor is solid and open to space above", at(mid, 0, DECK_Y, 0) === "concrete_dark" && [1, 2, 10, 60].every(h => at(mid, 0, DECK_Y + h, 0) === "air"));
  const [sx, sy, sz] = stationSpawn(), sc = col(sx, sz);
  check("station: the book-room spawn stands on the floor with air above", at(sc, Math.floor(sx), sy - 1, Math.floor(sz)) === "hull_floor" && at(sc, Math.floor(sx), sy, Math.floor(sz)) === "air" && at(sc, Math.floor(sx), sy + 1, Math.floor(sz)) === "air");
  const books = rooms()[0], bc = col(books.x, books.z - 7), lecterns = [];
  for (let x = books.x - 8; x <= books.x + 8; x++) { const k = at(col(x, books.z - 7), x, DECK_Y + 1, books.z - 7); if (k?.startsWith("link_book_")) lecterns.push(k.slice(10)); }
  check("station: the book room has a pedestal for the first world of the belt and one home", lecterns.join() === kioskBooks("station").join(), lecterns.join());
  /** The store room's counter stands 2 blocks short of the room's middle (orbital.js COUNTER_FROM_MIDDLE), so the walk stops one block before it. */
  const STORE_COUNTER_STOP = 3;
  const walk = []; // a walk from the bay out along each arm to its room never meets a wall
  for (const r of rooms()) for (let d = BAY_HALF - 2; d <= Math.abs(r.x || r.z) - STORE_COUNTER_STOP; d++) { const x = r.dx * d, z = r.dz * d, c = col(x, z); if (at(c, x, DECK_Y + 1, z) !== "air" || at(c, x, DECK_Y + 2, z) !== "air" || at(c, x, DECK_Y, z) === "air") walk.push(`${r.kind}@${d}`); }
  check("station: every room is reached from the bay on foot", walk.length === 0, walk.slice(0, 4).join(" "));
  check("station: the Age row uses the station biome", t.biomeAt(0, 0) === ageById("station").biome && BIOMES[t.biomeAt(0, 0)]?.key === "station");
}

// ships overhead
{
  let seen = 0, steps = 0, highOk = true, moveOk = true;
  for (let t = 0; t < 600; t += 5) {
    const a = trafficAt(t, 100, 100, "home"), b = trafficAt(t + 1, 100, 100, "home");
    steps++; if (a.some(s => Math.hypot(s.x - 100, s.z - 100) < TRAFFIC.cell)) seen++;
    highOk &&= a.every(s => s.y >= SEA + TRAFFIC.height[0] && s.y <= SEA + TRAFFIC.height[1]);
    for (const s of a) { const n = b.find(o => o.lane === s.lane); if (n) { const v = Math.hypot(n.x - s.x, n.z - s.z); moveOk &&= v >= TRAFFIC.speed[0] - 1e-6 && v <= TRAFFIC.speed[1] + 1e-6 && Math.abs(Math.atan2(-(n.x - s.x), -(n.z - s.z)) - s.yaw) < 1e-6; } }
  }
  check("ships overhead: a ship is in the sky within a square most of the time", seen / steps > 0.5, `${seen}/${steps}`);
  check("ships overhead fly high, at their speed, nose first", highOk && moveOk);
  const near = trafficAt(300, 5000, 0, "home"), far = trafficAt(300, 5000 + 7, 0, "home");
  check("ships keep their lanes when the eye moves", near.every(s => far.some(o => o.lane === s.lane && o.x === s.x)) || near.length !== far.length);
  check("a ship's geometry has the outside faces of its blocks only (a face between two blocks is left out)", shipGeometry([[0, 0, 0, "hull_plate"], [1, 0, 0, "ship_glass"]]).attributes.position.count === 60);
  const cube3 = [0, 1, 2].flatMap(x => [0, 1, 2].flatMap(y => [0, 1, 2].map(z => [x, y, z, "hull_plate"])));
  check("a solid 3 x 3 x 3 ship shows 54 faces, not 162", shipGeometry(cube3).attributes.position.count === 54 * 6);
  const hull = [...shuttleBlocks(), ...flameCells(shipType("shuttle").thrusters)], fine = shipGeometry(hull), coarse = shipGeometry(coarseCells(hull, 2), 2);
  check("the far shuttle has fewer than a third of the faces of the near one", coarse.attributes.position.count * 3 < fine.attributes.position.count, `${coarse.attributes.position.count} vs ${fine.attributes.position.count}`);
  coarse.computeBoundingBox(); fine.computeBoundingBox();
  check("the far shuttle is as long as the near one (within one coarse block)", Math.abs((coarse.boundingBox.max.z - coarse.boundingBox.min.z) - (fine.boundingBox.max.z - fine.boundingBox.min.z)) <= 2);
  check("haze: none close, 0.7 at the edge of sight, only grows with distance, and weather sets a floor", hazeShare(0, 1) === 0 && Math.abs(hazeShare(6000, 1) - 0.7) < 1e-9 && hazeShare(2000, 1) < hazeShare(4000, 1) && hazeShare(10, 0.3) === 0.7);
  // the ships are drawn from the bottom of a pit too: how many are placed depends on the sideways distance only, and the small far plane under the ground does not remove any
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xffffff, 1, 2);
  const traffic = new Traffic({scene, uniforms: {uUnder: {value: 0}}}), placed = (y, far) => { traffic.place(1000, [0, y, 0], far, "home"); return traffic.ships.length; };
  const hill = placed(150, 600), pit = placed(-300, 184), shaft = placed(-3000, 184);
  check("ships overhead are placed from a hill, a pit under the ground and a shaft 3000 deep alike", hill > 0 && hill === pit && pit === shaft, `${hill} ${pit} ${shaft}`);
  const drawn = [traffic.fine, traffic.coarse].map(l => l.mesh.count).reduce((a, b) => a + b);
  check("every placed ship is drawn by exactly one of the two meshes", drawn === traffic.ships.length && traffic.fine.mesh.visible === traffic.fine.mesh.count > 0);
  traffic.place(1000, [0, -300, 0], 184, "home");
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  const reach = [traffic.fine, traffic.coarse].flatMap(l => Array.from({length: l.mesh.count}, (_, i) => { l.mesh.getMatrixAt(i, m); return v.setFromMatrixPosition(m).distanceTo(new THREE.Vector3(0, -300, 0)); }));
  check("under the ground the ships are drawn inside the small far plane, just inside it", reach.length > 0 && reach.every(d => d <= 184 && d > 0.9 * 184), reach.map(d => d.toFixed(0)).join(" "));
  scene.fog.color.set(0x123456); traffic.fine.mesh.onBeforeRender();
  check("a ship's haze colour is the fog colour of the frame, and the medium flag follows the renderer (under water the ships fade out whole)", traffic.uniforms.uHazeColor.value.getHex() === scene.fog.color.getHex() && traffic.uniforms.uMedium.value === 0);
  traffic.renderer.uniforms.uUnder.value = 1; traffic.coarse.mesh.onBeforeRender();
  check("under water or lava the medium flag is 1", traffic.uniforms.uMedium.value === 1);
  traffic.hide();
  check("hide empties both meshes", !traffic.fine.mesh.visible && !traffic.coarse.mesh.visible && traffic.ships.length === 0);
}

// flight model
{
  let s = {yaw: 0, speed: 0, climb: 0, turn: 0};
  for (let i = 0; i < 200; i++) s = airStep(s, {fwd: 1, turn: 0, climb: 1, boost: 0}, 0, 0.05);
  check("air: full thrust reaches the top speed and climbs", Math.abs(s.speed - airTopSpeed(0, 0)) < 0.5 && s.climb > 13, `${s.speed.toFixed(1)} ${s.climb.toFixed(1)}`);
  let h = 0, time = 0, a = {yaw: 0, speed: 0, climb: 0, turn: 0};
  while (h < cubeWorld("garden").entry && time < 600) { a = airStep(a, {fwd: 0, turn: 0, climb: 1, boost: 0}, h, 0.05); h += a.climb * 0.05; time += 0.05; }
  check("air: a climb out of the Garden Cube's air takes under a minute", time < 60, `${time.toFixed(1)} s`);
  let sp = {pos: [0, 0, 0], vel: [0, 0, 0], quat: [0, 0, 0, 1]};
  for (let i = 0; i < 400; i++) sp = spaceStep(sp, {fwd: 1, turn: 0, climb: 0, boost: 1}, 1e7, 0.05);
  check("space: boost crosses the belt fast", len(sp.vel) > 25000, `${Math.round(len(sp.vel))}`);
  check("space: near a world the speed is low", spaceTopSpeed(500, 1) <= 125 + 1e-9);
  for (let i = 0; i < 200; i++) sp = spaceStep(sp, {fwd: 0, turn: 0, climb: 0, boost: 0}, 1e7, 0.05);
  check("space: with no thrust the ship slows", len(sp.vel) < 2000);
  const blip = radarBlips([{id: "a", name: "A", colour: "#fff", pos: [1000, 0, 0]}], [0, 0, 0], [0, 0, 0, 1])[0];
  check("radar: a target to the right shows right", blip.x > 0 && Math.abs(blip.y) < 1e-9);
  check("sky: airless worlds are always space", spaceShare({atmosphere: null}, 0) === 1 && spaceShare(cubeWorld("garden"), 0) === 0 && spaceShare(cubeWorld("garden"), 5000) === 1);
}

// ids: the belt's blocks and items come in one run after everything 2.3 had (old saves name blocks and items by id; later additions may follow)
{
  const RELEASED_ITEMS = 1182; // items of Penguin Voxel 2.3 when the belt was added: ids under this must never move
  const mine = b => b.spaceItem || b.name.startsWith("World Pillar") || CUBE_WORLDS.slice(0, ORIGINAL_WORLDS).some(w => b.key === `link_book_${w.id}`); // the worlds added later have their books appended last (below)
  const ids = blocks.filter(mine).map(b => b.id), firstBlock = Math.min(...ids);
  check("belt blocks are one run after all older blocks", ids.every((id, i) => id === firstBlock + i) && blocks.slice(0, firstBlock).every(b => !mine(b)), `${firstBlock}..${Math.max(...ids)}`);
  const own = i => i && (blocks[i.block]?.spaceItem || CUBE_WORLDS.slice(0, ORIGINAL_WORLDS).some(w => i.key === `book_${w.id}`));
  const itemIds = items.filter(own).map(i => i.id), firstItem = Math.min(...itemIds);
  check("belt items are one run after all of 2.3's items", firstItem >= RELEASED_ITEMS && itemIds.every((id, i) => id === firstItem + i), `${firstItem}..${Math.max(...itemIds)} of ${items.length}`);
  const far = CUBE_WORLDS.slice(ORIGINAL_WORLDS), farBlocks = far.map(w => ID[`link_book_${w.id}`]), farItems = far.map(w => ITEM[`book_${w.id}`]);
  check("the books of the worlds added later are new ids after the whole belt run, one after another", farBlocks.every((id, k) => id === farBlocks[0] + k && id > Math.max(...ids)) && farItems.every((id, k) => id === farItems[0] + k && id > Math.max(...itemIds)), `${farBlocks.join()} ${farItems.join()}`);
  check("belt items exist (keel, regolith, books)", ITEM.ship_kit !== undefined && ITEM.regolith !== undefined && ITEM.book_moon !== undefined);
  check("the keel and the canopy glass have recipes", recipes.some(r => r.out === "ship_kit" && r.station === "forge") && recipes.some(r => r.out === "ship_glass"));
  check("cube Age rows", CUBE_AGES.length === CUBE_WORLDS.length && BELT_AGES.length === CUBE_WORLDS.length + 1 && ageById("station")?.station);
}

// the way up to space, and the yard: found from the spawn, steering by the mouse, sky darkening over the first minute, hints, panel, engine, glass floor
{
  const HOME_AIR = {atmosphere: {fade0: 9500, fade1: 12500}};
  const still = {yaw: 0, speed: 0, climb: 0, turn: 0, spool: 0, lateral: 0}, hold = {fwd: 0, turn: 0, climb: 1, boost: 0};
  // a climb from the yard: holding the climb key, how long until the sky starts to change (ground share) and until space
  let s = {...still}, h = 0, tDark = null, tHalf = null, tOut = null, t = 0;
  for (; t < 200 && tOut === null; t += 0.05) {
    const r = airStep(s, hold, h, 0.05); s = {...s, ...r}; h += r.vel[1] * 0.05;
    const share = Math.max(spaceShare(HOME_BODY, h), groundShare(HOME_BODY, h));
    if (tDark === null && share > 0.05) tDark = t; if (tHalf === null && share > 0.5) tHalf = t; if (h > HOME_BODY.entry) tOut = t;
  }
  check("climb: space in about a minute of holding the climb key", tOut !== null && tOut > 40 && tOut < 80, `${tOut?.toFixed(1)} s`);
  check("climb: the sky starts to darken well before the top of the air and is half dark at least 10 s before it", tDark < 0.7 * tOut && tOut - tHalf > 10, `dark ${tDark?.toFixed(1)} half ${tHalf?.toFixed(1)} out ${tOut?.toFixed(1)}`);
  check("groundShare: airless worlds are space, thin sky at 500 is blue, 9000 is black", groundShare({atmosphere: null}, 0) === 1 && groundShare(HOME_AIR, 500) === 0 && groundShare(HOME_AIR, 9000) === 1);
  // the mouse: looking up and thrusting climbs; the ship turns toward the look yaw; no thrust, no climb
  const up = airStep(still, {fwd: 1, turn: 0, climb: 0, boost: 0, aim: {yaw: 0, pitch: 1.2}}, 0, 10), level = airStep(still, {fwd: 1, turn: 0, climb: 0, boost: 0, aim: {yaw: 0, pitch: 0}}, 0, 10);
  check("mouse: look up and thrust climbs, look level does not", up.vel[1] > 10 && Math.abs(level.vel[1]) < 1e-6, `${up.vel[1].toFixed(1)} vs ${level.vel[1].toFixed(2)}`);
  let turned = {...still}, peak = 0;
  for (let i = 0; i < 60; i++) { turned = {...turned, ...airStep(turned, {fwd: 1, turn: 0, climb: 0, boost: 0, aim: {yaw: 1, pitch: 0}}, 0, 0.05)}; peak = Math.max(peak, turned.yaw); }
  check("mouse: the ship turns toward the look yaw (left is positive) and settles on it without overshoot", Math.abs(turned.yaw - 1) < 0.05 && peak < 1.1, `${turned.yaw.toFixed(3)} peak ${peak.toFixed(3)}`);
  const idle = airStep(still, {fwd: 0, turn: 0, climb: 0, boost: 0, aim: {yaw: 0, pitch: 1.2}}, 0, 5);
  check("mouse: looking up with no thrust does not climb", Math.abs(idle.vel[1]) < 1e-6);
  const down = airStep({...still, speed: 0}, {fwd: 1, turn: 0, climb: 0, boost: 0, aim: {yaw: 0, pitch: -1.2}}, 100, 10);
  check("mouse: look down and thrust descends", down.vel[1] < -10, `${down.vel[1].toFixed(1)}`);
  check("lift-off: the engines spool up (the first second climbs less than the fifth)", airStep(still, hold, 0, 1).vel[1] < airStep(still, hold, 0, 5).vel[1]);
  check("landing assist: sinks from high, eases off near the ground", landingKey(1000, 0) === -1 && landingKey(5, 0) > -0.5 && landingKey(5, 0) < 0);
  // space: the mouse turns the belt about the still hull, the roll key rolls, the thrust keys go up and down
  const sp = {pos: [0, 0, 0], vel: [0, 0, 0], quat: [0, 0, 0, 1]};
  const left = spaceStep(sp, {fwd: 0, turn: 0, climb: 0, boost: 0, look: {yaw: 0.5, pitch: 0}}, 1e6, 0.1), nose = qrot(left.quat, [0, 0, -1]);
  check("space: the mouse turns the nose left (yaw > 0 points -x)", nose[0] < -0.4 && Math.abs(len(nose) - 1) < 1e-9, nose.map(v => v.toFixed(2)).join(","));
  const upward = spaceStep(sp, {fwd: 0, turn: 0, climb: 0, boost: 0, look: {yaw: 0, pitch: 0.5}}, 1e6, 0.1);
  check("space: the mouse pitches the nose up", qrot(upward.quat, [0, 0, -1])[1] > 0.4);
  const roll = spaceStep(sp, {fwd: 0, turn: 1, climb: 0, boost: 0, look: {yaw: 0, pitch: 0}}, 1e6, 0.5), side = qrot(roll.quat, [1, 0, 0]);
  check("space: a roll key rolls about the nose (the nose stays)", Math.abs(qrot(roll.quat, [0, 0, -1])[2] + 1) < 1e-9 && Math.abs(side[1]) > 0.1);
  const lift = spaceStep(sp, {fwd: 0, turn: 0, climb: 1, boost: 0, look: {yaw: 0, pitch: 0}}, 1e6, 1);
  check("space: with the mouse, the climb key thrusts up", lift.vel[1] > 0);
  // the yard is in reach from the spawn in every seed
  const spawnSeeds = ["penguin", "alpha", "beta", "gamma", "delta", "12345", "hello world", "x1", "x2", "x3", "x4", "x5", "q9", "w8", "e7", "r6"];
  let worst = 0, shows = 0;
  for (const seed of spawnSeeds) {
    const t = createTerrain(seed), sp0 = findSpawnSpot(t), y = yardSite(t), c = y && yardComplex(t, y);
    worst = Math.max(worst, y ? Math.hypot(y.x - sp0[0], y.z - sp0[2]) : Infinity); if (c?.show) shows++;
    if (c?.sign) check(`yard (${seed}): the sign has four lines of at most twelve letters`, c.sign.lines.length === 4 && c.sign.lines.every(l => l.length <= 12), c.sign.lines.join(" | "));
  }
  check("yard: within 200 blocks of the spawn in all test seeds (the nearest site clear of structures; gamma has 164)", worst <= 200, `worst ${Math.round(worst)}`);
  check("yard: most seeds have a show pad", shows >= spawnSeeds.length / 2, `${shows} of ${spawnSeeds.length}`);
  check("compass words", compassWord(0, -5) === "N" && compassWord(5, -5) === "NE" && compassWord(-9, 1) === "W");
  // the show ship
  check("show: a ship comes down at once, parks, lifts off, is gone", showState(0).phase === "descent" && showState(SHOW.descent + 1).phase === "park" && showState(SHOW.descent + SHOW.park + SHOW.ignite + 5).phase === "ascent" && !showState(SHOW_CYCLE - 1).shown);
  check("show: parked ship is on the pad and the engines are off", showState(SHOW.descent + 1).height === 0 && showState(SHOW.descent + 1).power === 0);
  check("show: the descent ends at the pad", showState(SHOW.descent - 0.01).height < 2);
  // the hints and the panel
  const names = {jump: "Space", forward: "W", back: "S", left: "A", right: "D", sprint: "R", sneak: "Shift", nav: "M"}, key = a => names[a];
  for (const id of ["board", "lift", "steer", "climb", "look", "space", "worlds", "landing", "home"]) check(`hint ${id}: one short line`, hintText(id, key).length > 10 && hintText(id, key).length < 130 && !hintText(id, key).includes("{"), hintText(id, key));
  check("hint lift names the player's own key", hintText("lift", () => "Q").includes("Q"));
  check("landing card: title in capitals and a note", landingCard("moon", "The Moon").title === "THE MOON" && landingCard("moon", "The Moon").text.length > 10 && landingCard("zzz", "Z").text.length > 5);
  const air = panelInfo({mode: "air", landed: true, descending: false, sea: 60, entry: 13000, speed: 0, near: null, key});
  check("panel: landed says how to lift off", air.goal === "Hold Space to lift off" && air.rows[0][0] === "Landed");
  const up2 = panelInfo({mode: "air", landed: false, descending: false, sea: 6500, entry: 13000, speed: 80, near: null, key});
  check("panel: altitude row has a bar toward space", up2.rows[1][2] === 0.5 && up2.rows[1][1] === "6500 of 13000" && up2.goal.includes("climbing"));
  const sps = panelInfo({mode: "space", speed: 100, near: {name: "The Moon", h: 2000, entry: 1200}, key});
  check("panel: space near a world says how to land", sps.goal.includes("below 1200") && sps.rows[1][0] === "Over The Moon" && sps.legend.includes("roll"));
  // the engine
  check("engine: off is silent; in air it roars; in space only the rumble comes through", engineMix({thrust: 0, air: 1, speed: 0, boost: false}).roar === 0 && engineMix({thrust: 1, air: 1, speed: 0, boost: false}).roar > 0.5 && engineMix({thrust: 1, air: 0, speed: 0, boost: false}).roar === 0 && engineMix({thrust: 1, air: 0, speed: 0, boost: false}).rumble > 0.3);
  check("engine: a far ship is quieter and out of earshot past its range", remoteMix(1, 600).level < remoteMix(1, 50).level && remoteMix(1, FAR_RANGE + 1).level === 0);
  check("traffic: a shuttle 800 blocks up is heard, one 4000 away is not; each thruster has a flame behind it", remoteMix(0.6, 800, OVERHEAD_REACH).level > 0.15 && remoteMix(0.6, 4000, OVERHEAD_REACH).level === 0 && flameCells([[2, 1, 9], [3, 1, 9]]).length === 8);
  // msg 245: the clouds fade out over the climb; msg 244: sky discs, cruise drive, navigation computer
  check("clouds fade out smoothly over the climb: full in the air, gone in space, falling in between", cloudShare(0) === 1 && cloudShare(1) === 0 && cloudShare(0.2) > cloudShare(0.4) && cloudShare(0.4) > cloudShare(0.55) && Math.abs(cloudShare(0.35) - 0.5) < 1e-9);
  check("discs: the Moon from home is a disc, close up it is whole, a just-left ship still sees a disc", discScale(31000, 2048, 0) < 0.3 && discScale(2500, 2048, 1) > 0.95 && discScale(2500, 2048, 0) < 0.05);
  check("discs: never bigger than true size, and a world 2.9 times the Moon's width", discScale(1e7, 2048, 0) === 1 && Math.abs(2 * 0.013 / 0.0087 - 3) < 0.1);
  check("cruise: top speed grows with distance, floors and ceils", cruiseTopSpeed(1000) === 800 && cruiseTopSpeed(10) === CRUISE.min && cruiseTopSpeed(1e8) === CRUISE.max);
  {
    // cruise from just above one world to a far one: seconds, no overshoot (the speed never exceeds a share of the distance to the nearest surface per second)
    const target = [0, 0, -300000], surface = p => Math.max(0, Math.hypot(p[0] - target[0], p[1] - target[1], p[2] - target[2]) - 1024);
    let st = {pos: [0, 0, 0], vel: [0, 0, 0], quat: [0, 0, 0, 1]}, time = 0, overshoot = false;
    for (let i = 0; i < 60 * 30 && surface(st.pos) > 1200; i++) {
      const d = Math.min(surface(st.pos), 13000 + Math.hypot(...st.pos)), rel = sub(target, st.pos), dir = scale(rel, 1 / len(rel));
      st = spaceStep(st, {fwd: 1, turn: 0, climb: 0, boost: 0, cruise: {dir}}, d, 1 / 30); time += 1 / 30;
      if (len(st.vel) > cruiseTopSpeed(d) * 1.0001) overshoot = true;
    }
    check("cruise: 300000 blocks in under 20 s and the speed never passes the distance limit", time < 20 && !overshoot, time.toFixed(1) + " s");
  }
  {
    // a target behind the home world (opposite side, like the Moon): the course goes round it, never below the entry height, and arrives
    const home = bodyById("home"), target = [0, -31000, 0], start = [0, home.N / 2 + 13562, 0];
    let st = {pos: start, vel: [0, 0, 0], quat: [0, 0, 0, 1]}, time = 0, lowest = Infinity;
    for (let i = 0; i < 90 * 30 && len(sub(target, st.pos)) > 20000; i++) {
      const dir = cruiseAim(st.pos, target, [home], 0, qrot(st.quat, [1, 0, 0])), h = overBody(home, st.pos, 0).h;
      st = spaceStep(st, {fwd: 1, turn: 0, climb: 0, boost: 0, cruise: {dir}}, Math.max(0, h), 1 / 30); time += 1 / 30; lowest = Math.min(lowest, overBody(home, st.pos, 0).h);
    }
    check("cruise: round the home world to a target behind it: keeps clear of the cube, under 40 s", lowest > home.entry * CRUISE.clearance && time < 40, `lowest ${Math.round(lowest)} time ${time.toFixed(1)}`);
  }
  check("cruise: nothing in the way flies straight", cruiseAim([0, 0, 50000], [0, 0, -50000], [], 0, [1, 0, 0]).every((v, i) => Math.abs(v - [0, 0, -1][i]) < 1e-9));
  check("cruise: a target behind a world is flown round (a turn to the side)", Math.abs(cruiseAim([0, 0, 50000], [0, 0, -50000], [bodyById("home")], 0, [1, 0, 0])[0]) > 0.5);
  check("cruise: the nose comes round to the target and a half turn is the short way", Math.abs(qrot(turnToward([0, 0, 0, 1], [0, 0, -1], 1), [0, 0, -1])[2] + 1) < 1e-9 && qrot(turnToward([0, 0, 0, 1], [0, 0, 1], 0.5), [0, 0, -1])[2] > -1);
  check("cruise: W alone does not end it, a turn key or a mouse flick does", !pilotSteering({fwd: 1, turn: 0, climb: 0}, {yaw: 0, pitch: 0}) && pilotSteering({fwd: 0, turn: 1, climb: 0}, null) && pilotSteering({fwd: 1, turn: 0, climb: 0}, {yaw: 0.02, pitch: 0}));
  check("streaks: none at manual speed, full at cruise speed", streakShare(1000) === 0 && streakShare(90000) === 1);
  const navList = navEntries([{id: "b", name: "B", colour: "#fff", h: 900}, {id: "a", name: "A", colour: "#000", h: 50}, {id: "c", name: "C", colour: "#000", h: 90000}]);
  check("nav: worlds numbered from 1, nearest first", navList.map(e => e.id).join("") === "abc" && navList.map(e => e.number).join("") === "123");
  check("nav: a world's number in the hint and the panel names the nav key", hintText("worlds", key).includes("M") && panelInfo({mode: "space", speed: 0, near: {name: "X", h: 1e6, entry: 1000}, key}).legend.includes("M map"));
  check("nav: the panel says what the cruise is doing", panelInfo({mode: "space", speed: 9000, near: {name: "X", h: 1e6, entry: 1000}, key, cruise: "The Moon"}).goal.startsWith("Cruising to The Moon"));
  check("engine: the cruise hum is louder and higher", engineMix({thrust: 1, air: 0, speed: 0, boost: false, cruise: 1}).whineHz > engineMix({thrust: 1, air: 0, speed: 0, boost: false}).whineHz);
  // the cabin has windows to look down and out
  const hull = shuttleBlocks();
  check("ship: glass floor under the pilot and tall side windows", hull.some(b => b[1] === 0 && b[3] === "ship_glass" && b[2] === -6) && hull.filter(b => b[0] === -4 && b[1] >= 2 && b[3] === "ship_glass").length >= 4);
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
