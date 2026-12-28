// mapx295: the words a Treasure Map says, the X drawn on the held Treasure Map, and the X at the edge of the paper (no browser).
// Usage: node apps/voxel/tests/treasure_words295.mjs   (exit code 1 when a check fails)
import {readingWords, Treasure, LEVEL_BAND} from "../src/game/finds/treasure.js";
import {edgePlace, MapHold, MAP_PIXELS, MAP_SCALE} from "../src/game/finds/mapitem.js";
import {ITEM} from "../src/game/items.js";
import {Finds} from "../src/game/finds/index.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

// ---------- the words ----------
const land = readingWords({dx: -50, dz: 0, down: 0, deep: false});
check("land: distance and a compass word", land.includes("about 50 blocks west of you"), land);
check("land: says what to do", land.includes("Walk there and dig down where the X is."), land);
check("land: says how to see the X", land.includes("hold this map and hold right click"), land);
check("land: never talks of a cave or of going down underground", !/cave|underground/.test(land), land);
const points = {north: [0, -10], "north-east": [7, -7], east: [10, 0], "south-east": [7, 7], south: [0, 10], "south-west": [-7, 7], west: [-10, 0], "north-west": [-7, -7]};
for (const [word, [dx, dz]] of Object.entries(points)) check(`compass: (${dx}, ${dz}) is ${word}`, readingWords({dx, dz, down: 0, deep: false}).includes(`blocks ${word} of you`));
check("land: standing on the X says so", readingWords({dx: 0.4, dz: 0.4, down: 0, deep: false}).startsWith("The X is right under you. Dig down here."));
const deep = readingWords({dx: 30, dz: 30, down: 82, deep: true});
check("deep: says go down underground, and how far", deep.includes("about 82 blocks lower. Go down underground and look for a cave there."), deep);
check("deep: distance and compass word", deep.includes("about 42 blocks south-east of you"), deep);
const up = readingWords({dx: 0, dz: -100, down: -40, deep: true});
check("deep: an X above you says climb up", up.includes("about 40 blocks higher. Climb up"), up);
const level = readingWords({dx: 0, dz: -100, down: LEVEL_BAND, deep: true});
check("deep: about your height says so, no 'down'", level.includes("Look for a cave there.") && !/lower|higher|down underground/.test(level), level);
check("no sentence says 'your map' or 'marked on your map'", ![land, deep, up, level].some(s => /your map/i.test(s)));

// ---------- marks: the Treasure Map held shows its own X; the Wayfarer's Map shows every X ----------
const treasure = new Treasure({});
treasure.list = [{id: 11, x: -49, z: 1, y: null, state: "drawn", deep: false}, {id: 12, x: 500, z: 20, y: -140, state: "buried", deep: true}, {id: 13, x: 5, z: 5, y: null, state: "found", deep: false}];
check("held map: its own X", JSON.stringify(treasure.marksFor({dur: 11}).map(m => [m.x, m.z, m.glyph])) === JSON.stringify([[-49, 1, "treasure"]]));
check("held map: a blank map has no X", treasure.marksFor({dur: 0}).length === 0 && treasure.marksFor({}).length === 0);
check("held map: a dug-up X is gone", treasure.marksFor({dur: 13}).length === 0);
check("held map: an underground X is drawn faded", treasure.marksFor({dur: 12})[0].hollow === true && treasure.marksFor({dur: 11})[0].hollow === false);
check("Wayfarer's Map: every X not dug up, all kept on the paper", treasure.marks().length === 2 && treasure.marks().every(m => m.edge));

// ---------- the held Treasure Map is a map; its marks come from the Finds hook ----------
const stack = {id: ITEM.treasure_map, n: 1, dur: 11};
const game = {inventory: {held: stack}};
const finds = {g: game, treasure};
const mapHeldOf = id => Object.getOwnPropertyDescriptor(Finds.prototype, "mapHeld").get.call({g: {inventory: {held: {id}}}});
check("a Treasure Map in hand is shown as a map", mapHeldOf(ITEM.treasure_map) === true);
check("the Wayfarer's Map in hand is shown as a map", mapHeldOf(ITEM.wayfarer_map) === true);
check("other items are not", mapHeldOf(ITEM.treasure_map + 1000) === false);
const heldMarks = Finds.prototype.marks.call(finds);
check("Finds.marks with a Treasure Map held: only its X", heldMarks.length === 1 && heldMarks[0].x === -49, JSON.stringify(heldMarks));

// ---------- edgePlace ----------
const half = MAP_PIXELS / 2;
const on = edgePlace(10, -20, half, 12);
check("edgePlace: on the paper stays put", on.x === 74 && on.y === 44 && !on.off);
const west = edgePlace(-150, 0, half, 12);
check("edgePlace: far west lands on the west edge", west.x === 12 && west.y === 64 && west.off, JSON.stringify(west));
const slant = edgePlace(100, 50, half, 12);
check("edgePlace: keeps the direction", slant.off && slant.x === 116 && Math.abs((slant.y - half) / (slant.x - half) - 0.5) < 0.02, JSON.stringify(slant));
check("edgePlace: never outside the inset box", [[-1e4, 3], [5, 1e4], [1e4, 1e4]].every(([a, b]) => { const p = edgePlace(a, b, half, 12); return p.x >= 12 && p.x <= MAP_PIXELS - 12 && p.y >= 12 && p.y <= MAP_PIXELS - 12; }));

// ---------- the X is really drawn: redraw onto a recording canvas ----------
const X_FILL = "#f0b020"; // the treasure glyph's ink (mapitem.js GLYPH_COLOURS)
const draws = (marks, at = {x: 0, z: 0, yaw: 0}) => {
  const rects = [], fills = [], paths = [];
  let fillStyle = "";
  const ctx = {putImageData() {}, fillRect(x, y, w, h) { rects.push({x, y, w, h, fill: fillStyle}); }, save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, moveTo(x, y) { paths.push([x, y]); }, lineTo(x, y) { paths.push([x, y]); }, closePath() {}, stroke() {}, fill() { fills.push(fillStyle); },
    set fillStyle(v) { fillStyle = v; }, get fillStyle() { return fillStyle; }, set strokeStyle(v) {}, set lineWidth(v) {}, set globalAlpha(v) {}};
  const fake = {ctx, image: {data: new Uint8ClampedArray(MAP_PIXELS * MAP_PIXELS * 4)}, texture: {}};
  MapHold.prototype.redraw.call(fake, {draw() {}}, at, marks, null, new Set());
  return {inkPixels: rects.filter(r => r.fill === X_FILL), arrows: fills.filter(f => f === X_FILL), paths};
};
const near = draws(treasure.marksFor({dur: 11}), {x: 0, z: 0, yaw: 0});
const xs = near.inkPixels.map(r => r.x);
check("redraw: the X is inked at its place (50 blocks west = 12 px)", near.inkPixels.length > 0 && Math.min(...xs) >= half - 12 - 3 && Math.max(...xs) <= half - 12 + 3, `x ${Math.min(...xs)}..${Math.max(...xs)}`);
check("redraw: an X on the paper has no edge arrow", near.arrows.length === 0);
const far = draws([{x: -300 - 1, z: 0, glyph: "treasure", edge: true}], {x: 0, z: 0, yaw: 0});
const farX = far.inkPixels.map(r => r.x);
check("redraw: an X 300 blocks west is inked at the west edge", far.inkPixels.length > 0 && Math.max(...farX) <= 12 + 3, `x ${Math.min(...farX)}..${Math.max(...farX)}`);
check("redraw: ... with an arrow pointing west", far.arrows.length === 1 && far.paths.some(([x]) => x < 12), JSON.stringify(far.paths.slice(-3)));
const old = draws([{x: -301, z: 0, glyph: "treasure"}]);
check("redraw: a plain mark past the paper is still not drawn (other marks unchanged)", old.inkPixels.length === 0);
check("redraw: no mark, nothing inked", draws([]).inkPixels.length === 0);
check("MAP_SCALE is 4 (the test's 12 px = 50 blocks)", MAP_SCALE === 4);

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
