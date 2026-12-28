// gnomelook295: the look of gnomes: pointy hats as the signature, bare heads, long hair, half women, and the themed place (a place that flies the Lesbian Pride Flag is a place of women).
//   1. village gnomes by the real appearance code: shares of pointy hats, flat hats, bare heads, long hair, women (thresholds below, each with its reason);
//   2. a themed place: every gnome and citizen feminine, no beards, long hair, pointy hats twice as likely, flag colours;
//   3. the pointy hat is a real stack: six narrowing layers, no two faces coplanar;
//   4. era gate: worlds before era 7 carry no flag on any spawn and keep every gnome; era 7 tags the gnomes of a place that flies the flag.
// Run: node tests/gnome_look295.mjs     Exit code 1 on a failure.
import {gnomeAppearance, figureAppearance, makeAppearance, redress} from "../src/game/people/index.js";
import {HATS} from "../src/game/people/parts.js";
import {HAT_WEIGHTS, KEPT_HATS} from "../src/game/people/fashion.js";
import {themeOfFlag, themedFlagOf} from "../src/game/people/themes.js";
import {createTerrain} from "../src/game/terrain.js";
import {CohWorld} from "./coherence/world.mjs";
import {planAt} from "../src/game/structures.js";
import {ERA_QUIET, ERA_PRIDE} from "../src/game/world/era.js";
import {CS} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const SAMPLES = 4000;
const share = (list, f) => 100 * list.filter(f).length / list.length;
const POINTY = new Set(HAT_WEIGHTS.filter(r => r[2] === "pointy").map(r => r[0]));
const FLAT = new Set(["flat_cap", "beret", "bandana", "derby", "top_hat", "straw_wide", "plumed_cap"]);
const LONG = new Set(["long", "braid", "ponytail", "pigtails"]);
const village = (i, biome) => gnomeAppearance({spawnKey: `gnome:${i * 7},64,${i * 13 % 997}`, biome}, false);

/* ---------- 1. village gnomes ---------- */
// biome ids from biomes.js: 4 = frost (snow clan), 1 = flats (hill clan); the clan must not decide whether a village has pointy hats
const hill = Array.from({length: SAMPLES}, (_, i) => village(i, undefined)), snow = Array.from({length: SAMPLES}, (_, i) => village(i, 4));
for (const [name, list] of [["hill", hill], ["snow", snow]]) {
  const pointy = share(list, a => POINTY.has(a.look.hat)), flat = share(list, a => FLAT.has(a.look.hat)), bare = share(list, a => a.look.hat === "none");
  const longHair = share(list, a => LONG.has(a.hair.style)), women = share(list, a => a.presentation === "feminine");
  // 22: soldiers, shop and trade hats (helmets, toque) are kept, so about 28 of the free ones (4 in 10) are pointy; before this change it was 17 (hill) and 4 (snow)
  check(`${name}: pointy hats at least 22 percent`, pointy >= 22, pointy.toFixed(1));
  // 30: the flat hats were a third of all hats; they stay, but are not the look any more
  check(`${name}: flat hats at most 30 percent`, flat <= 30, flat.toFixed(1));
  // 8..20: about 1 in 8 bare heads; the owner never saw one
  check(`${name}: bare heads 8 to 20 percent`, bare >= 8 && bare <= 20, bare.toFixed(1));
  // 35: women are half, and over half of them wear it long (weights in fashion.js), plus the long haired men
  check(`${name}: long hair at least 35 percent`, longHair >= 35, longHair.toFixed(1));
  check(`${name}: women 45 to 55 percent`, women >= 45 && women <= 55, women.toFixed(1));
  check(`${name}: bald at least 2 percent`, share(list, a => a.hair.style === "bald") >= 2, share(list, a => a.hair.style === "bald").toFixed(1));
}
{
  const women = hill.filter(a => a.presentation === "feminine" && a.age !== "child"), men = hill.filter(a => a.presentation === "masculine" && a.age !== "child");
  // 50: HAIR_WEIGHTS gives women 56 of 90 to long, braid, ponytail and pigtails
  check("adult women with long hair at least 50 percent", share(women, a => LONG.has(a.hair.style)) >= 50, share(women, a => LONG.has(a.hair.style)).toFixed(1));
  check("adult women with a beard at most 3 percent (a woman reads as a woman)", share(women, a => a.beard.style !== "none") <= 3, share(women, a => a.beard.style !== "none").toFixed(1));
  check("adult men with long hair 15 to 40 percent (not none, not all)", share(men, a => LONG.has(a.hair.style)) >= 15 && share(men, a => LONG.has(a.hair.style)) <= 40, share(men, a => LONG.has(a.hair.style)).toFixed(1));
}
check("every gnome signature hat exists and every fashion hat is a real hat", HAT_WEIGHTS.every(([id]) => id in HATS) && [...KEPT_HATS].every(id => id in HATS));

/* ---------- 2. the themed place ---------- */
{
  const lesbian = Array.from({length: SAMPLES}, (_, i) => gnomeAppearance({spawnKey: `gnome:${i * 7},64,${i * 13 % 997}`, flag: "lesbian"}, false));
  check("themed gnomes: every one is feminine", lesbian.every(a => a.presentation === "feminine"));
  check("themed gnomes: not one has a beard", lesbian.every(a => a.beard.style === "none"));
  const adults = lesbian.filter(a => a.age !== "child");
  // 60: the theme weights give 72 percent of long, braid, ponytail and pigtails; an outfit that names its hair (a child's) does not count
  check("themed adults: long hair at least 60 percent", share(adults, a => LONG.has(a.hair.style)) >= 60, share(adults, a => LONG.has(a.hair.style)).toFixed(1));
  const free = share(lesbian, a => POINTY.has(a.look.hat)), plain = share(hill, a => POINTY.has(a.look.hat));
  check("themed place: pointy hats more common than elsewhere", free > plain + 4, `${free.toFixed(1)} vs ${plain.toFixed(1)}`);
  const palette = themeOfFlag("lesbian").palette;
  check("themed place: a third or more of the fashion hats are in the flag's colours", share(lesbian.filter(a => !KEPT_HATS.has(a.look.hat) && a.look.hat !== "none"), a => palette.includes(a.colours.hat)) >= 33);
  const skirts = adults.filter(a => !["soldier", "guard", "night_watch", "miner", "blacksmith", "builder", "boss"].includes(a.outfit));
  check("themed place: most clothed adults wear a skirt", share(skirts, a => a.look.bottom.endsWith("skirt")) >= 40, share(skirts, a => a.look.bottom.endsWith("skirt")).toFixed(1));
  const citizens = Array.from({length: 1000}, (_, i) => figureAppearance("citizen", i, {template: "human", theme: "lesbian"}));
  check("themed city: every citizen is feminine, none has a beard", citizens.every(a => a.presentation === "feminine" && a.beard.style === "none"));
  const plainCitizens = Array.from({length: 1000}, (_, i) => figureAppearance("citizen", i, {template: "human"}));
  check("an ordinary city: citizens 45 to 55 percent feminine", share(plainCitizens, a => a.presentation === "feminine") >= 45 && share(plainCitizens, a => a.presentation === "feminine") <= 55);
  const smith = redress(lesbian[3], "blacksmith");
  check("a themed gnome who takes a trade stays feminine, beardless and themed", smith.presentation === "feminine" && smith.beard.style === "none" && smith.theme === "lesbian");
  check("no flag, no theme: a gnome without a flag is as before (record has theme null)", village(5).theme === null && gnomeAppearance({spawnKey: "gnome:1,64,1", flag: "rainbow"}, false).theme === null);
  check("same seed, same gnome", village(77).key === village(77).key && JSON.stringify(village(77)) === JSON.stringify(village(77)));
  check("themedFlagOf reads a village flag and a city's plaza row", themedFlagOf({flag: "lesbian"}) === "lesbian" && themedFlagOf({flags: ["us", "trans", "lesbian"]}) === "lesbian" && themedFlagOf({flag: "us", flags: ["bi"]}) === undefined);
  let threw = false; try { makeAppearance({seed: 1, theme: "nonsense"}); } catch { threw = true; }
  check("an unknown theme throws (no silent fallback)", threw);
}

/* ---------- 3. the pointy hat is a real stack ---------- */
{
  const boxes = HATS.pointy_hat.boxes({hat: "#336699", hat2: "#cc3333", trim: "#ffffff", metal: "#888888"}), layers = boxes.slice(1);
  const width = b => b[1][0], low = b => b[2][1] - b[1][1] / 2, high = b => b[2][1] + b[1][1] / 2;
  check("pointy hat: a brim and at least six layers", boxes.length >= 7, String(boxes.length));
  check("pointy hat: each layer narrower than the one below (a cone)", layers.every((b, i) => i === 0 || width(b) < width(layers[i - 1]) && b[1][2] < layers[i - 1][1][2]));
  check("pointy hat: the tip rises at least 0.6 above the crown (0.36)", Math.max(...boxes.map(high)) - 0.36 >= 0.6, Math.max(...boxes.map(high)).toFixed(2));
  // coplanar faces z-fight: no two boxes may have a top or bottom plane at the same height (within 0.002) where their footprints overlap, nor the same side plane
  const same = (a, b) => Math.abs(a - b) < 0.002;
  let coplanar = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const A = boxes[i], B = boxes[j], overlap = [0, 2].every(ax => Math.abs(A[2][ax] - B[2][ax]) < (A[1][ax] + B[1][ax]) / 2);
    if (overlap && [[high(A), high(B)], [low(A), low(B)], [high(A), low(B)], [low(A), high(B)]].some(([p, q]) => same(p, q))) coplanar++;
    for (const ax of [0, 2]) for (const sa of [-1, 1]) for (const sb of [-1, 1]) if (same(A[2][ax] + sa * A[1][ax] / 2, B[2][ax] + sb * B[1][ax] / 2) && Math.abs(A[2][1] - B[2][1]) < (A[1][1] + B[1][1]) / 2) coplanar++;
  }
  check("pointy hat: no two boxes share a face plane", coplanar === 0, String(coplanar));
}

/* ---------- 4. the era gate ---------- */
{
  const SEED = "coh-a", SCAN = 6, flagsOf = era => {
    const gen = createTerrain(SEED, era), world = new CohWorld(SEED, [], era), out = {spawns: [], themed: 0, gnomes: 0};
    for (let ix = -SCAN; ix <= SCAN; ix++) for (let iz = -SCAN; iz <= SCAN; iz++) {
      const plan = planAt(gen, "village", ix, iz);
      if (!plan) continue;
      const [x0, z0, x1, z1] = plan.rect;
      for (let cz = Math.floor(z0 / CS); cz <= Math.floor(z1 / CS); cz++) for (let cx = Math.floor(x0 / CS); cx <= Math.floor(x1 / CS); cx++) for (const s of world.spawnsOf(cx, cz)) if (s.kind === "gnome") {
        out.spawns.push(`${Math.round(s.x)},${Math.round(s.y)},${Math.round(s.z)}:${s.flag ?? ""}`); out.gnomes++; if (s.flag === "lesbian") out.themed++;
      }
    }
    return out;
  };
  const before = flagsOf(ERA_QUIET), after = flagsOf(ERA_PRIDE);
  check("era 6: no spawn carries a flag", before.spawns.every(s => s.endsWith(":")) && before.gnomes > 0, `${before.gnomes} gnomes`);
  check("era 7: the same gnomes stand in the same places (only the flag is new)", JSON.stringify(before.spawns.map(s => s.split(":")[0]).sort()) === JSON.stringify(after.spawns.map(s => s.split(":")[0]).sort()), `${after.gnomes} gnomes`);
  check("era 7: the gnomes of a village that flies the lesbian flag carry it (this seed has such a village)", after.themed > 0, `${after.themed} themed gnomes`);
}

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
