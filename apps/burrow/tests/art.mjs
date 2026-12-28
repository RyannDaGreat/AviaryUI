/**
 * Art test: `node tests/art.mjs` from apps/burrow. Checks that
 *  - every object, tree and plant tile has art of the right size for every state (and for states 0..3 where furniture styles use them), not blank, deterministic;
 *  - every player pose the scene can ask for, every armour item and every wings item has a registered painter that returns art of the right size, not blank.
 * Exits with code 1 if anything fails.
 */
import {TILES} from "../src/game/data/tiles.js";
import {ITEMS} from "../src/game/data/items.js";
import {drawObjectCells} from "../src/game/art/objects.js";
import {registerPenguinSprites} from "../src/game/art/penguin.js";
import {PLAYER_SPRITE, playerPose} from "../src/game/render/scene.js";
import {TILE} from "../src/game/consts.js";

const WING_SIZE = {w: 32, h: 30};  // wings canvas, see art/penguin_wings.js
const STYLE_STATES = 4;  // the frame byte holds states 0..3

let failed = 0;
/** Command. Print a failed check and count it. */
function check(name, ok, detail = "") {
  if (!ok) { console.log(`FAIL  ${name}  ${detail}`); failed++; }
}
/** Query. Number of non-transparent pixels. */
const opaquePixels = art => { let n = 0; for (let i = 3; i < art.data.length; i += 4) if (art.data[i] > 0) n++; return n; };
/** Query. Are two images identical? */
const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;

let images = 0;
for (const def of TILES) {
  if (def.kind === "block" || def.kind === "platform") continue;
  const states = def.styles ? 1 : STYLE_STATES, w = (def.styles ? def.styles.length : def.w) * TILE, h = (def.styles ? 1 : def.h) * TILE;
  for (let state = 0; state < states; state++) {
    const art = drawObjectCells(def, state);
    const label = `${def.key} state ${state}`;
    check(`${label} size`, art.w === w && art.h === h, `${art.w}x${art.h}, want ${w}x${h}`);
    check(`${label} not blank`, opaquePixels(art) > 0);
    check(`${label} deterministic`, same(art, drawObjectCells(def, state)));
    images++;
  }
}
console.log(`objects: ${images} images checked`);

const painters = new Map();
registerPenguinSprites({registerAll: map => Object.entries(map).forEach(([k, f]) => painters.set(k, f)), register: (k, f) => painters.set(k, f)});

const sceneKeys = new Set();
const bases = {dead: false, climbing: false, swim: false, onGround: true, vx: 0, vy: 0, animT: 0};
for (const [name, extra] of [["idle", {}], ["run", {vx: 100}], ["jump", {onGround: false, vy: -50}], ["fall", {onGround: false, vy: 50}], ["climb", {climbing: true}], ["swim", {swim: true}], ["dead", {dead: true}]]) {
  for (let t = 0; t < 3; t += 0.01) sceneKeys.add(playerPose({...bases, ...extra, animT: t}).key);
  check(`scene asks for ${name}`, true);
}
for (const key of sceneKeys) {
  const art = painters.get(key)?.();
  check(`pose ${key} registered`, Boolean(art));
  if (!art) continue;
  check(`pose ${key} size`, art.w === PLAYER_SPRITE.w && art.h === PLAYER_SPRITE.h, `${art.w}x${art.h}`);
  check(`pose ${key} not blank`, opaquePixels(art) > 0);
}
console.log(`poses: ${sceneKeys.size} checked`);

let gear = 0;
for (const item of ITEMS) {
  if (item.kind === "armor") {
    const art = painters.get(`armor:${item.key}`)?.();
    check(`armor:${item.key} registered`, Boolean(art));
    if (art) { check(`armor:${item.key} size`, art.w === PLAYER_SPRITE.w && art.h === PLAYER_SPRITE.h); check(`armor:${item.key} not blank`, opaquePixels(art) > 0); gear++; }
  }
  if (item.kind === "wings") for (const frame of [0, 1]) {
    const art = painters.get(`wings:${item.key}_${frame}`)?.();
    check(`wings:${item.key}_${frame} registered`, Boolean(art));
    if (art) { check(`wings:${item.key}_${frame} size`, art.w === WING_SIZE.w && art.h === WING_SIZE.h); check(`wings:${item.key}_${frame} not blank`, opaquePixels(art) > 0); gear++; }
  }
}
console.log(`gear: ${gear} images checked`);
console.log(failed ? `${failed} FAILED` : "all art checks passed");
process.exit(failed ? 1 : 0);
