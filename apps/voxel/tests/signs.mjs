// Signs and the sign reader (signs295), without a browser:
//   - the layout rules: fitting, contrast, wrapping, the one text record every sign answers (signs/layout.js, signs/text.js)
//   - legibility: every kind of in-world text board is judged at 8 blocks: shop signs (every shop kind, every shop width), the signposts and plaques of the
//     landmarks (a scan of the source for every drawSignPost call), trail signposts with the longest place names, the boards that world generation really
//     produced in towns, mines, piers and deep lines, and the sign blocks (which are small by design: the reading view covers them)
//   - the reader: the crosshair finds the nearest sign (block, board, person, vehicle), hides it behind walls, opens the view with the exact words
// Run: node tests/signs.mjs        (exit code 1 on a failure)
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import {fileURLToPath} from "node:url";
import {STYLES, LEGIBLE, fitText, wrapText, contrast, screenPixels, judge, growthFor, textBox, PIXELS_PER_BLOCK} from "../src/game/signs/layout.js";
import {linesOf, makeSign, spokenText, viewOf, getSignText, STYLE_PICTURE} from "../src/game/signs/text.js";
import {rayRect} from "../src/game/signs/aim.js";
import {SignReader} from "../src/game/signs/runtime.js";
import {KINDS} from "../src/game/shops/kinds.js";
import {signLines} from "../src/game/wild/trails.js";
import {blocks, ID} from "../src/game/blocks.js";
import {textBitmap, GLYPH_H} from "../src/game/signals/font.js";
import {TOWN_SIGNS} from "../src/game/signals/defaults.js";
import {createTerrain} from "../src/game/terrain.js";
import {LiteWorld} from "./lite_world.mjs";
import {planAt} from "../src/game/structures.js";
import {GenWorld} from "../src/game/genworld.js";
import {CURRENT_ERA, ERA_QUIET, ERA_SIGNS} from "../src/game/world/era.js";
import {gnomeName} from "../src/game/alive/villages.js";
import {bareLabel, signTextFor, spawnKeyOf, ruleApplies, SHOP_SIGN_SHARE, TAVERN_SIGN_SHARE, PUB_NAMES, NAMED_GATE} from "../src/game/signs/rule.js";
import {FAIR_ROLES} from "../src/game/shops/fronts.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/game");

// ---------- layout and text ----------
const flat = (l, s) => l.length * s * 0.5;
check(fitText("BAKERY", 92, 24, flat).size === 17 && fitText("BAKERY", 92, 24, flat).lines.length === 1, "fitText: a short word on a long board takes the biggest font");
check(JSON.stringify(wrapText("STAY INSIDE AFTER DARK", 10)) === JSON.stringify(["STAY", "INSIDE", "AFTER DARK"]), "wrapText wraps on spaces");
check(Math.abs(contrast("#000000", "#ffffff") - 21) < 1e-9 && contrast("#777777", "#777777") === 1, "contrast: black on white is 21, equal colours 1");
check(Math.abs(screenPixels(1, 8) - 55.5) < 0.5, "screenPixels: one block at 8 blocks is about 55 px at 720p, 78 degrees", screenPixels(1, 8).toFixed(1));
check(JSON.stringify(linesOf(["HI", "", ""])) === '["HI"]' && JSON.stringify(linesOf("A\nB")) === '["A","B"]', "linesOf drops trailing empty lines");
check(spokenText(["FERRY TERMINAL", "BOATS EVERY FEW MINUTES"]) === "Ferry terminal. Boats every few minutes.", "spokenText is sentence case, one sentence a line");
check(spokenText(["DO NOT GO DOWN!"]) === "Do not go down!", "spokenText keeps an exclamation mark");
const bakery = makeSign({style: "sign", text: "BAKERY", icon: "bread"});
check(viewOf(bakery).title === "BAKERY" && viewOf(bakery).icon === "bread" && viewOf(bakery).picture === STYLE_PICTURE.sign, "viewOf: title, shop emblem, picture");
check(getSignText({getSignText: () => bakery}) === bakery && getSignText({}) === null && getSignText(null) === null && getSignText({getSignText: () => makeSign({text: ""})}) === null, "getSignText: the one path; nothing and empty text give null");
check(rayRect([0, 0, 0], [0, 0, 1], {centre: [0, 0, 5], normal: [0, 0, -1], right: [1, 0, 0], w: 2, h: 1}) === 5, "rayRect hits a board in front");
check(rayRect([0, 0, 0], [0, 0, 1], {centre: [3, 0, 5], normal: [0, 0, -1], right: [1, 0, 0], w: 2, h: 1}) === null && rayRect([0, 0, 0], [0, 0, -1], {centre: [0, 0, 5], normal: [0, 0, -1], right: [1, 0, 0], w: 2, h: 1}) === null, "rayRect misses to the side and behind");

// ---------- colours ----------
for (const [name, st] of Object.entries(STYLES)) check(contrast(st.bg, st.fg) >= LEGIBLE.minContrast, `style ${name}: contrast ${contrast(st.bg, st.fg).toFixed(1)} >= ${LEGIBLE.minContrast}`);

// ---------- shop signs: every kind at every shop width ----------
/** Query. The shop sign record of a kind at a half width, as shops/interiors.js drawShopSign builds it (constants copied from there; shops.mjs checks the generated signs). */
const shopSign = (k, hw) => ({text: k.name.toUpperCase(), icon: k.emblem, w: 2 * hw + 1 - 0.4, h: 1.2, style: "sign"});
const SHOP_HALF_WIDTHS = [2, 3, 4, 5];
/** How much a board may have to grow to be readable before the test calls it a planning mistake: past this the board would look visibly different from what its generator drew (this is the test's policy, not a game limit). */
const MAX_PLAN_GROWTH = 1.25;
/** The same for boards drawn by random generators (the stall and kiosk signs of shops/fronts.js pick their size by chance, so a short sign next to a long word can need up to this much); past this a sign is a bug in its generator. */
const GENERATED_MAX_GROWTH = 2;
for (const hw of SHOP_HALF_WIDTHS) {
  const grown = KINDS.map(k => [k.name, growthFor(shopSign(k, hw))]).filter(([, g]) => g > 1);
  const worst = Math.max(1, ...grown.map(([, g]) => g));
  console.log(`info shop half width ${hw}: ${grown.length} of ${KINDS.length} signs need to grow to be readable: ${grown.map(([n, g]) => `${n} x${g.toFixed(2)}`).join(", ") || "none"}`);
  check(worst <= MAX_PLAN_GROWTH, `shop signs at half width ${hw} need at most ${(MAX_PLAN_GROWTH - 1) * 100}% growth`, `worst x${worst.toFixed(2)}`);
}

// ---------- a board with a picture always leaves its words room, so it can always be made readable (coastercrash295) ----------
// A banner sign (shops/fronts.js, 1.3 blocks wide, 1.9 to 3.2 tall) with a picture left the words no width: growthFor never ended and the page froze (the Inverted Coaster ride, 14 minutes, then a kill).
{
  const sizes = [];
  for (let w = 0.5; w <= 6; w += 0.1) for (let h = 0.5; h <= 6; h += 0.1) sizes.push([w, h]);
  const roomless = sizes.filter(([w, h]) => { const t = textBox(w, h, true).text; return !(t.w > 0 && t.h > 0); });
  check(!roomless.length, "a board with a picture leaves its words a room above zero at every size", roomless.slice(0, 3).join(" | "));
  const banner = {text: "FURNITURE AND DECOR", icon: "chair_oak", w: 1.3, h: 3.2};
  const g = growthFor(banner); // before the fix this call never returned
  check(Number.isFinite(g) && g > 1 && judge({...banner, w: banner.w * g, h: banner.h * g}).fontPx >= LEGIBLE.minFontPx, "a banner sign with a picture grows until it is readable, and stops", g.toFixed(2));
  const widths = [1.3, 2, 2.9, 4.6], heights = [1, 1.2, 1.4, 1.9, 2.7, 3.2], names = KINDS.map(k => k.name.toUpperCase());
  const stuck = [];
  for (const text of names) for (const w of widths) for (const h of heights) { const g2 = growthFor({text, icon: "x", w, h}); if (!(Number.isFinite(g2) && g2 >= 1)) stuck.push(`${text} ${w}x${h}`); }
  check(!stuck.length, `every shop name on every board shape the shop fronts draw (${names.length * widths.length * heights.length}) becomes readable at a finite size`, stuck.slice(0, 3).join(" | "));
  let thrown = null; try { growthFor({text: "X", icon: "x", w: 0, h: 1}); } catch (e) { thrown = e; }
  check(thrown instanceof RangeError, "a board of no width is an error, not a loop");
  let nan = null; try { fitText("X", NaN, 24, (l, s2) => l.length * s2); } catch (e) { nan = e; }
  check(nan instanceof RangeError, "a board of NaN size is an error, not a loop");
  const wide = textBox(4.6, 1.2, true);
  check(wide.icon.side === 1.2 && wide.icon.x === 0 && wide.text.x === 1.2 && Math.abs(wide.text.w - 3.4) < 1e-9 && wide.text.h === 1.2, "a wide board keeps its picture at the left, as tall as the board");
}

// ---------- signposts and plaques of the landmarks: a scan of the source ----------
/** Query. Every .js file under a folder. */
const jsFiles = dir => fs.readdirSync(dir, {withFileTypes: true}).flatMap(e => (e.isDirectory() ? jsFiles(path.join(dir, e.name)) : e.name.endsWith(".js") ? [path.join(dir, e.name)] : []));
const posts = [];
for (const file of jsFiles(SRC)) {
  for (const m of fs.readFileSync(file, "utf8").matchAll(/drawSignPost\(([^\n]*)\)\s*;/g)) {
    const str = m[1].match(/"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/);
    if (!str) continue; // a call whose text comes from a variable (trails) is judged below
    const rest = m[1].slice(m[1].indexOf(str[0]) + str[0].length), nums = [...rest.matchAll(/,\s*(\d+(?:\.\d+)?)/g)].map(n => Number(n[1]));
    const placeholder = "X".repeat(6); // a number or a name filled in at build time: about this long
    posts.push({file: path.relative(SRC, file), text: (str[1] ?? str[2]).replace(/\\n/g, "\n").replace(/\$\{[^}]*\}/g, placeholder), style: (rest.match(/"(sign|plaque|warning|chalk|screen)"/) ?? [])[1] ?? "sign", w: nums.at(-2) ?? 3, h: nums.at(-1) ?? 1.5});
  }
}
check(posts.length >= 15, "the source scan finds the signposts", String(posts.length));
for (const p of posts) { const j = judge(p); check(j.ok, `post ${p.file} ${JSON.stringify(p.text.split("\n")[0])} ${p.w}x${p.h}`, j.why.join("; ")); }

// ---------- trail signposts: typical and longest names ----------
const NAMES = new Set();
for (const f of fs.readdirSync(path.join(SRC, "wild")).filter(n => n.endsWith(".js"))) for (const m of fs.readFileSync(path.join(SRC, "wild", f), "utf8").matchAll(/\bname: "([A-Z][^"]{3,40})"/g)) NAMES.add(m[1]);
const byLength = [...NAMES].sort((a, b) => a.length - b.length), TRAIL_SIGN = {w: 5.2, h: 2.4}; // wild/trails.js TRAIL.signSize
const trailText = (own, next) => signLines(own, [0, 0], {name: next, centre: [0, -300]});
check(judge({text: trailText("Salt Pan", "Hermit Hut"), ...TRAIL_SIGN}).ok, "trail signpost with short names is readable at its size");
const longest = trailText(byLength.at(-1), byLength.at(-2));
console.log(`info trail signpost with the two longest names (${NAMES.size} names): grows x${growthFor({text: longest, ...TRAIL_SIGN}).toFixed(2)}`);
check(judge({text: longest, w: TRAIL_SIGN.w * growthFor({text: longest, ...TRAIL_SIGN}), h: TRAIL_SIGN.h * growthFor({text: longest, ...TRAIL_SIGN})}).fontPx >= LEGIBLE.minFontPx, "trail signpost with the longest names is readable once it has grown");

// ---------- boards world generation really made ----------
/** The kinds of place whose boards are sampled, and how many plans of each (the first ones round the origin that are small enough to build in a test). */
const SAMPLED_KINDS = ["town", "mine", "pier", "deepline", "village"], PLANS_PER_KIND = 2, MAX_COLUMNS = 60;
/** Query. The text boards and the written sign blocks (spawn "sign_text") that generation makes in the places of SAMPLED_KINDS round the origin, in a world of this era. @returns {Array<object>} spawn records plus kind */
function generatedBoards(seed, era) {
  const gen = createTerrain(seed, era), world = new GenWorld(gen, []), records = [];
  for (const kind of SAMPLED_KINDS) {
    let n = 0;
    for (let iz = -2; iz <= 2 && n < PLANS_PER_KIND; iz++) for (let ix = -2; ix <= 2 && n < PLANS_PER_KIND; ix++) {
      const plan = planAt(gen, kind, ix, iz);
      if (!plan?.rect) continue;
      const [x0, z0, x1, z1] = plan.rect;
      if (((x1 >> 4) - (x0 >> 4) + 1) * ((z1 >> 4) - (z0 >> 4) + 1) > MAX_COLUMNS) continue;
      n++;
      for (let cz = z0 >> 4; cz <= z1 >> 4; cz++) for (let cx = x0 >> 4; cx <= x1 >> 4; cx++) records.push(...world.terrain.generateColumn(cx, cz, []).spawns.filter(s => s.prop === "textplane" || s.prop === "sign_text" || (s.kind === "gnome" && s.shop)).map(s => ({...s, text: s.text ?? s.lines?.join("\n"), place: kind})));
    }
  }
  return records;
}
{
  const records = generatedBoards("penguin", CURRENT_ERA).filter(s => s.prop === "textplane");
  check(records.length >= 3, "world generation produced text boards to judge (current era)", String(records.length));
  const oldRecords = generatedBoards("penguin", ERA_QUIET).filter(s => s.prop === "textplane");
  const oldBad = oldRecords.filter(s => growthFor(s) > GENERATED_MAX_GROWTH);
  console.log(`info era ${ERA_QUIET} (older worlds keep their labels, so their stall boards are not changed): ${oldRecords.length} boards, ${oldBad.length} grow more than ${(GENERATED_MAX_GROWTH - 1) * 100}% to be readable (before signs295 this check failed on them: the stall boards of shops/fronts.js are too small for their trade words; the era ${ERA_SIGNS} names are short)`);
  const big = records.filter(s => growthFor(s) > MAX_PLAN_GROWTH);
  console.log(`info generated boards that grow more than ${(MAX_PLAN_GROWTH - 1) * 100}% to be readable: ${big.map(s => `${s.place}:${JSON.stringify(s.text ?? s.texts)} ${s.w}x${s.h}${s.icon ? " +icon" : ""} x${growthFor(s).toFixed(2)}`).join(" | ") || "none"}`);
  const bad = records.filter(s => growthFor(s) > GENERATED_MAX_GROWTH);
  const contrasts = records.filter(s => s.colors && judge(s).ratio < LEGIBLE.minContrast);
  check(!contrasts.length, "every generated board with its own colours has enough contrast", contrasts.map(s => JSON.stringify(s.text)).join(" | "));
  check(!bad.length, `every generated board is readable within ${(GENERATED_MAX_GROWTH - 1) * 100}% growth`, bad.map(s => `${s.place}:${JSON.stringify(s.text ?? s.texts)} ${s.w}x${s.h}`).join(" | "));
  check(records.every(s => ["sign", "plaque", "warning", "chalk", "screen", undefined].includes(s.style)), "every generated board has a known style");
}

// ---------- THE SIGN RULE (signs/rule.js, owner msg R203): a sign is meaningful and rare ----------
/** Words that are only the CATEGORY of a building: every shop kind's name, every fair role's title, and the plain words a label would use. A generated sign whose whole text is one of these fails. */
const CATEGORY_WORDS = [...KINDS.map(k => k.name), ...Object.values(FAIR_ROLES).map(r => r.title), "Market", "Fish Market", "Fishmarket", "Tavern", "Inn", "Shop", "Store", "Stall", "Bakery", "Smithy", "Clinic", "Hut", "Mine", "Pier", "Ferry", "Dock"];
/**
 * Texts that may equal a category word although they are on a generated sign, each with the written reason (empty on purpose: nothing needs it). A new entry needs a reason that says what the
 * sign tells the player that the building does not; the test fails on an entry with no reason and on an entry that no sign uses any more.
 */
const ALLOWED_BARE = new Map([]);
{
  const era7 = generatedBoards("penguin", CURRENT_ERA), era6 = generatedBoards("penguin", ERA_QUIET);
  const texts = rec => rec.map(s => s.text ?? s.texts?.join("\n")).filter(Boolean);
  const bare = list => list.filter(x => bareLabel(x, CATEGORY_WORDS) && !ALLOWED_BARE.has(x));
  check(CURRENT_ERA >= ERA_SIGNS && ruleApplies(CURRENT_ERA) && !ruleApplies(ERA_QUIET) && !ruleApplies(undefined), "a new world runs the sign rule, an era 6 world and a frame with no era do not");
  check(bare(texts(era6)).length >= 3, "the detector finds the labels that older worlds keep (it would catch them)", bare(texts(era6)).slice(0, 4).join(" | "));
  check(texts(era7).length >= 3 && !bare(texts(era7)).length, `no generated sign of a new world says only its building's category (${texts(era7).length} signs: ${[...new Set(texts(era7))].slice(0, 6).join(" | ")})`, bare(texts(era7)).join(" | "));
  const shopSigns = era7.filter(s => s.prop === "textplane" && s.icon && !/VET|PIER|QUAY|WHARF/.test(s.text));
  // the name on a shop sign is the given name of the keeper who stands behind that counter (the nearest keeper of the shop, within a few blocks)
  const KEEPER_REACH = 8, keepers = era7.filter(s => s.kind === "gnome" && s.shop);
  const keeperOf = sign => keepers.map(k => [Math.hypot(k.x - sign.x, k.z - sign.z), k]).filter(([d]) => d <= KEEPER_REACH).sort((a, b) => a[0] - b[0])[0]?.[1];
  const people = shopSigns.filter(s => /'S$/.test(s.text)), wrong = people.filter(s => { const k = keeperOf(s); return !k || gnomeName(spawnKeyOf("gnome", k.x, k.y, k.z), 0).split(" ")[0].toUpperCase() + "'S" !== s.text; });
  check(people.length >= 1 && !wrong.length, `every shop sign of a new world names the keeper behind its counter (${people.length} signs)`, wrong.map(s => s.text).join(" | "));
  check(shopSigns.every(s => /'S$/.test(s.text) || PUB_NAMES.includes(s.text)), "every shop sign of a new world is a keeper's name or a pub's name", shopSigns.map(s => s.text).join(" | "));
  check(posts.every(p => !bareLabel(p.text, CATEGORY_WORDS)), "no signpost written in the source says only a category", posts.filter(p => bareLabel(p.text, CATEGORY_WORDS)).map(p => JSON.stringify(p.text)).join(" | "));
  for (const [text, why] of ALLOWED_BARE) check(typeof why === "string" && why.length > 20 && [...era7, ...era6].some(s => s.text === text) , `allowlist entry ${JSON.stringify(text)} has a written reason and a sign that uses it`);
  // a trail post points somewhere: a new world has no post that only names its own place
  const trailPosts = era7.filter(s => /Next: |Nothing else/.test(s.text ?? ""));
  check(!trailPosts.some(s => /Nothing else signed/.test(s.text)), "a trail post of a new world always points at another place", String(trailPosts.length));
  // the names: a keeper's sign names the keeper (the given name its spawn key gives), a tavern gets a pub name
  const keys = Array.from({length: 4000}, (_, i) => spawnKeyOf("gnome", i * 7, 60 + (i % 5), -i * 3));
  const share = shop => keys.filter(k => signTextFor(k, shop)).length / keys.length;
  check(Math.abs(share("bakery") - SHOP_SIGN_SHARE) < 0.03 && Math.abs(share("tavern") - TAVERN_SIGN_SHARE) < 0.04, `the share of shops with a sign is SHOP_SIGN_SHARE (${share("bakery").toFixed(3)} of ${SHOP_SIGN_SHARE}), of taverns TAVERN_SIGN_SHARE (${share("tavern").toFixed(3)} of ${TAVERN_SIGN_SHARE})`);
  check(signTextFor(null, "bakery") === null && signTextFor(null, "tavern") === null, "a front with no keeper has no sign");
  const named = keys.map(k => signTextFor(k, "smith")).filter(Boolean);
  check(named.length > 100 && named.every(t => /^[A-Z]+'S$/.test(t)) && new Set(named).size > 10, "a shop sign is one capital name and 'S, with variety", [...new Set(named)].slice(0, 5).join(" "));
  check(NAMED_GATE === 0, "a town names itself at its first gate only");
}
// the rate: signs per 100 chunks, in the sign-richest windows of the land and over the whole census
{
  /**
   * Two windows of WINDOW x WINDOW chunks that hold the most signs of any window of signs295's census (12 seeds x 3364 chunks; 23 signs each by that count (text boards and sign blocks); the test counts text boards and written signs only: 34 in the two together at era 6, 11.8 per 100 chunks, towns and markets and wild places).
   * They are the hard case on purpose: the whole census gave 3.3 signs per 100 chunks before the rule and 0.8 after it (agents/reports/signs295.md), and a regression (a label on every stall) shows
   * first where there are towns. Bounds: a new world has at most MAX_SHARE of the signs of an older world on the same land, and at most BOUND_PER_100 per 100 chunks even here; the whole census gave 3.3 per 100
   * before the rule, so a window near that even in the richest land has its labels back.
   */
  const WINDOWS = [{seed: "kilo", cx0: 0, cz0: -12}, {seed: "echo", cx0: -12, cz0: 0}], WINDOW = 12, MAX_SHARE = 0.4, BOUND_PER_100 = 4;
  const count = era => { let n = 0, c = 0; for (const {seed, cx0, cz0} of WINDOWS) { const gen = createTerrain(seed, era); for (let cz = cz0; cz < cz0 + WINDOW; cz++) for (let cx = cx0; cx < cx0 + WINDOW; cx++) { c++; n += gen.generateColumn(cx, cz, []).spawns.filter(s => s.prop === "textplane" || s.prop === "sign_text").length; } } return {n, c}; };
  const now = count(CURRENT_ERA), before = count(ERA_QUIET);
  console.log(`info signs in the ${now.c} sign-richest chunks: era ${ERA_QUIET} ${before.n} (${(before.n / before.c * 100).toFixed(1)} per 100), era ${CURRENT_ERA} ${now.n} (${(now.n / now.c * 100).toFixed(1)} per 100)`);
  check(before.n / before.c * 100 > BOUND_PER_100, "the windows are sign-rich: an older world has more signs per 100 chunks here than the bound (so the bound can fail)", String(before.n));
  check(now.n <= MAX_SHARE * before.n, `a new world has at most ${MAX_SHARE * 100}% of the signs an older world has on the same land`, `${now.n} of ${before.n}`);
  check(now.n / now.c * 100 <= BOUND_PER_100, `a new world has at most ${BOUND_PER_100} signs per 100 chunks even in the sign-richest land`, (now.n / now.c * 100).toFixed(2));
}

// ---------- sign blocks ----------
{
  const seen = new Set(), signBlocks = blocks.filter(b => { const key = `${b?.name}|${b?.decor?.planes?.[0]?.w}|${b?.decor?.planes?.[0]?.h}`; if (b?.decor?.type !== "sign" || seen.has(key)) return false; seen.add(key); return true; }); // one per name and board size
  check(signBlocks.length >= 2, "there are sign blocks", String(signBlocks.length));
  for (const b of signBlocks) {
    const plane = b.decor.planes[0], bits = textBitmap(TOWN_SIGNS[0], plane.w / plane.h), glyphBlocks = GLYPH_H * plane.h / bits.height;
    // distance at which the glyphs reach the minimum screen size
    const distance = glyphBlocks * (LEGIBLE.screenHeight / 2) / Math.tan(LEGIBLE.fov * Math.PI / 360) / LEGIBLE.minScreenPx;
    console.log(`info sign block "${b.name}" (${plane.w}x${plane.h}): glyphs reach ${LEGIBLE.minScreenPx} px on screen at ${distance.toFixed(1)} blocks (the 8 block rule is for boards; a sign block is read up close or in the reading view)`);
    check(distance > 1, `sign block "${b.name}" is readable from at least 1 block`, distance.toFixed(2));
  }
}

// ---------- the reader, with a fake game ----------
{
  /** A board face for the crosshair test: 4 wide, 2 high, centred at (0, 0, 10), looking back at the player (-z). */
  const live = {face: () => ({centre: new THREE.Vector3(0, 0, 10), normal: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0), w: 4, h: 2}), getSignText: () => makeSign({style: "warning", text: "CHECKPOINT\nPAPERS READY", icon: null})};
  const events = [], player = {eye: [0, 0, 0], dir: [0, 0, 1], dead: false, mode: "survival", body: {}};
  const input = {bindings: {look: "KeyU"}};
  const wall = {hit: null, raycast(eye, dir, range) { return this.hit !== null && this.hit < range ? {t: this.hit} : null; }};
  const g = {player, input, world: wall, space: {flown: false}, finds: {props: {readables: new Set([live])}}, interact: {target: null, mobTarget: null, asmTarget: null},
    signals: {decor: {getSignText: (x, y, z) => (x === 1 ? makeSign({style: "sign", lines: ["MARKET", "THIS WAY"], edit: {x, y, z}}) : null)}}, emit: (type, data) => events.push([type, data])};
  const reader = new SignReader(g);
  reader.update();
  check(events.length === 1 && events[0][0] === "sign-hint" && events[0][1].word === "Read" && events[0][1].key === "Right click", "looking at a far board shows the Read prompt with the right click key");
  reader.update();
  check(events.length === 1, "the prompt is sent once, not every frame");
  check(reader.use(null, false) && events.at(-1)[0] === "read-sign" && events.at(-1)[1].lines.join("|") === "CHECKPOINT|PAPERS READY", "right click opens the reading view with the exact words");
  events.length = 0;
  check(!reader.use({key: "stone"}, true), "sneaking with an item in hand does not read (it places the item)");
  wall.hit = 4; reader.update();
  check(reader.aimed === null && events.at(-1)[0] === "sign-hint" && events.at(-1)[1] === null, "a wall in front of the board hides it and the prompt goes");
  wall.hit = null; player.dir = [0.5, 0, Math.sqrt(0.75)]; reader.update();
  check(reader.aimed === null, "looking beside the board finds nothing");
  player.dir = [0, 0, 1]; g.interact.target = {id: ID.sign_wall_n ?? blocks.findIndex(b => b?.decor?.type === "sign"), x: 1, y: 2, z: 3, t: 2};
  reader.update();
  check(reader.aimed?.id === "block:1,2,3" && reader.aimed.sign.edit.x === 1, "a sign block nearer than the far board wins, and it can be edited");
  events.length = 0; check(reader.use(null, false) && events[0][0] === "read-sign" && events[0][1].lines[0] === "MARKET", "right click reads the sign block");
  g.interact.target = {id: g.interact.target.id, x: 9, y: 2, z: 3, t: 2}; events.length = 0; reader.update();
  check(reader.aimed?.sign === null && reader.use(null, false) && events.at(-1)[0] === "edit-sign", "an empty sign block opens the writing dialog (nothing to read)");
  g.interact.target = null;
  g.interact.mobTarget = {mob: {id: 7, getSignText: () => makeSign({style: "mob", lines: ["BAKERY"], icon: "bread"})}, t: 1.5};
  events.length = 0; reader.update();
  check(reader.aimed?.id === "mob:7" && reader.aimed.kind === "mob" && events.some(e => e[0] === "sign-hint" && e[1].key === "U"), "a storekeeper is found, and the prompt names the Look closer key (U)");
  reader.open(reader.aimed);
  check(events.at(-1)[0] === "read-sign" && events.at(-1)[1].icon === "bread", "open (the Read button, or Look closer when there is no guide entry) shows the shop emblem");
  events.length = 0;
  check(!reader.use(null, false), "right click does not read a person (it trades)");
  g.interact.mobTarget = null; g.interact.asmTarget = {asm: {id: 3, getSignText: () => makeSign({style: "vehicle", lines: ["Tank"]})}, t: 2};
  reader.update(); check(reader.aimed?.id === "asm:3" && reader.aimed.kind === "asm" && !reader.aimed.click, "a named vehicle is found (read with Look closer)");
  g.interact.asmTarget = null; player.dead = true; reader.update(); check(reader.aimed === null, "nothing is read while dead");
}

console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
