// Nothing that needs air on a world without air (owner msg 277: "an airship on the moon seems a little bit silly"). One table lists every moving or
// Earth-only system and shows it is OFF on the Moon and still ON at home and on the Garden Cube (a cube world with air).
// Run: node tests/airless_things.mjs     Exit code 1 when a check fails.
import * as THREE from "three";
import {airless, lifeless} from "../src/game/space/air.js";
import {CUBE_WORLDS, cubeWorld} from "../src/game/space/worlds.js";
import {BODIES} from "../src/game/space/belt.js";
import {SkyShips, laneOf} from "../src/game/finds/skyships.js";
import {probeBoxes} from "../src/game/finds/shipdata.js";
import {Weather} from "../src/game/weather/index.js";
import {WindField, QUIET_BREEZE} from "../src/game/wind/index.js";
import {Herds} from "../src/game/sundries/herds.js";
import {nearestSite} from "../src/game/finds/places.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/** The three worlds of the table: terrain-shaped stubs with what each system reads (seed, regionAt, cube). */
const REGION = 3, REGION_SIZE = 200, REGION_IDS = 8, LAND = 40;
const stub = cube => ({seed: 7, regionAt: (x, z) => ({region: {id: (Math.floor(x / REGION_SIZE) + Math.floor(z / REGION_SIZE)) & (REGION_IDS - 1)}}), cube, surfaceY: () => LAND});
const WORLDS = {moon: stub(cubeWorld("moon")), garden: stub(cubeWorld("garden")), home: stub(undefined)};
const SKY_CELLS = [...Array(40).keys()].map(i => i - 20);

/** Lane kinds over a block of sky cells of a world. */
function laneKinds(terrain) {
  const ships = new SkyShips(new THREE.Scene(), terrain, {far: 400}), kinds = new Set();
  for (const cz of SKY_CELLS) for (const cx of SKY_CELLS) { const k = ships.laneAt(cx, cz).lane?.kind; if (k) kinds.add(k); }
  return [...kinds].sort().join(",");
}

/* ---------- the table: [system, what it does on the Moon, what it does elsewhere] ---------- */
const TABLE = [
  ["sky ships: lanes", () => laneKinds(WORLDS.moon), () => laneKinds(WORLDS.home) + " | " + laneKinds(WORLDS.garden),
    moon => moon === "probe", else_ => else_.split(" | ").every(k => k.includes("airship") && !k.includes("probe"))],
  ["sky ships: model", () => probeBoxes(2).length, () => "-", n => n > 5, () => true],
  ["Places: Sky Traffic row", () => nearestSite(WORLDS.moon, {sky: true}, 0, 0), () => nearestSite(WORLDS.home, {sky: true}, 0, 0),
    moon => moon === null, home => home !== null],
  ["orbital shuttles (space/index.js: hidden when !body.atmosphere)", () => BODIES.filter(b => !b.atmosphere).map(b => b.id).join(","), () => BODIES.filter(b => b.atmosphere).map(b => b.id).join(","),
    ids => ids === "moon", ids => ids.includes("garden") && ids.includes("home")],
  ["herds (deer, horses, goats)", () => herdCount(WORLDS.moon), () => herdCount(WORLDS.home), n => n === 0, n => n > 0],
  ["wind: windmill sails, gust sound, plant sway (weather calmAir)", () => calm(true), () => calm(false), a => a.wind.strength === 0 && a.gain === 0 && a.field.strength === 0, a => a.wind.strength > 0 && a.gain === 1 && a.field.strength > 0],
  ["wind: flags flap (WindField uFlap)", () => flap({...QUIET_BREEZE, still: true}), () => flap(QUIET_BREEZE), moved => moved === 0, moved => moved > 0],
  ["creatures, birds, fireflies, leaves, rain (lifeless)", () => lifeless({terrain: WORLDS.moon}), () => lifeless({terrain: WORLDS.home}) || lifeless({terrain: WORLDS.garden}), v => v === true, v => v === false],
];

/** Herds planned on a world (Herds.start reads the game's terrain and spawn). */
function herdCount(terrain) {
  const herds = new Herds({world: {terrain}, player: {spawn: [0, 40, 0]}});
  herds.start();
  return herds.list.length;
}

/** What calmAir does to the wind a stub Weather owns (the weather object's own method, run on a stand-in). */
function calm(still) {
  const live = {windGain: {value: 1}}, set = [], self = {live, field: {set: w => set.push(w)}, wind: null};
  Weather.prototype.calmAir.call(self, still);
  return {wind: self.wind, gain: live.windGain.value, field: set[0]};
}

/** How far the flag ripple phase moves in one second of a WindField with this wind (a stand-in for the renderer's shared uniforms). */
function flap(wind) {
  const mat = () => ({uniforms: {}}), shared = {uWindDir: {value: new THREE.Vector2()}, uWindStrength: {value: 0}};
  const field = new WindField({uniforms: shared, opaqueMaterial: mat(), blendMaterial: mat(), skyMaterial: mat()});
  field.set(wind);
  field.advance(1);
  return shared.uFlap.value;
}

for (const [name, onMoon, elsewhere, moonOk, elseOk] of TABLE) {
  const m = onMoon(), e = elsewhere();
  check(`${name}: off on the Moon`, moonOk(m), JSON.stringify(m)?.slice(0, 80));
  check(`${name}: still on at home / on the Garden Cube`, elseOk(e), JSON.stringify(e)?.slice(0, 80));
}

/* ---------- laws that make the table complete ---------- */
check("every airless cube world is lifeless and every cube world with air is not", CUBE_WORLDS.every(w => lifeless({terrain: {cube: w}}) === !w.atmosphere));
check("the probe lane only exists in vacuum: the same cell holds an airship or nothing at a world with air", SKY_CELLS.every(cx => laneOf(7, cx, 0, REGION)?.kind !== "probe"));
check("probes fly far above the reach of the player (hundreds of blocks)", SKY_CELLS.every(cx => (laneOf(7, cx, 0, REGION, true)?.height ?? 999) >= 320));
check("the station is airless as well", airless({age: {station: true}}));

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all passed");
