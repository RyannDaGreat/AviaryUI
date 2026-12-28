// Entity texture check, no browser: no creature kind and no scenery figure may be a blank slate.
// A kind is flat when most of its lit surface sits in parts with no visible detail, or it holds fewer than MIN_PALETTE colours (skins/flatness.js,
// where each threshold has its reason). A new creature that fails this needs a skin spec (skins/specs.js, or `skin` in its definition), or its
// parts need marks; the generic skin of skins/auto.js already covers any part with no marks of its own, so failing it takes deliberate flatness.
// Usage: node apps/voxel/tests/entity_texture.mjs   (exit code 1 when a check fails)
import {MODELS, KINDS} from "../src/game/mobs.js";
import {skinOf, partSkin} from "../src/game/skins/index.js";
import {autoSkin, familyOf, partClass} from "../src/game/skins/auto.js";
import {measureParts, boxDetail, MIN_TEXTURED_SHARE, MIN_PALETTE} from "../src/game/skins/flatness.js";
import {paintBox, texels, TEXELS_PER_BLOCK} from "../src/game/skins/paint.js";
import {animalVariant, ANIMAL_MODELS} from "../src/game/animals.js";
import {enemyVariant} from "../src/game/enemies/index.js";
import {gnomeParts, robedParts, wagonParts, horseParts, lampPostParts, carryParts, pickParts, FIGURE_SKIN} from "../src/game/finds/figures.js";
import {dogParts, oxPlowParts} from "../src/game/work/figures.js";
import {humanParts, LOOKS} from "../src/game/vignettes/models.js";
import {HUMANOID_KINDS, makeAppearance} from "../src/game/people/index.js";
import {designParts, personSkin, acquireLook} from "../src/game/people/designer.js";
import {TINT_FLAG} from "../src/game/skins/tint.js";
import {atlasStats} from "../src/game/skins/index.js";

/** Atlas rows (of 2048) the people may take for all their looks together: body boxes of 2 templates x 3 ages x 3 builds plus 8 material patches. Measured 16; the cap is a regression alarm, not a design limit. */
const ATLAS_ROWS_FOR_PEOPLE = 64;
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const dimsOf = p => p.size.map(l => texels(l, TEXELS_PER_BLOCK));

/* ---------- the metric itself ---------- */
{
  const flat = paintBox([200, 150, 100], [4, 4, 4], {coat: "flat", amount: 1, marks: []}, 1);
  check("metric: a flat box has no detail", boxDetail(flat).detail === 0);
  const banded = paintBox([200, 150, 100], [4, 6, 4], {coat: "flat", amount: 1, marks: [{band: "bottom", rows: 2, c: -0.12}]}, 1);
  check("metric: a banded box has detail", boxDetail(banded).detail > 0.1, boxDetail(banded).detail.toFixed(2));
  const blank = measureParts([{name: "body", size: [0.5, 0.5, 0.8], hex: "#c8a060"}], () => ({coat: "flat", amount: 1, marks: []}));
  check("metric: a one-colour creature is flat", blank.flat && blank.texturedShare === 0 && blank.palette === 1);
  const dressed = measureParts([{name: "body", size: [0.5, 0.5, 0.8], hex: "#c8a060"}], p => partSkin({coat: "hide"}, p.name, {kind: "wolf", dims: dimsOf(p)}));
  check("metric: the generic skin makes the same box textured", !dressed.flat, `${dressed.texturedShare}`);
}

/* ---------- the generic skin ---------- */
check("auto: family of a wolf is hide", familyOf("wolf")[0] === "hide");
check("auto: family of a tank is metal", familyOf("fr_tank")[0] === "metal");
check("auto: family of a spider is chitin", familyOf("wolf_spider")[0] === "chitin");
check("auto: part classes", partClass("legFL") === "limb" && partClass("wingR") === "thin" && partClass("body") === "body" && partClass("eyeL") === "none");
check("auto: eyes stay flat and unmarked", autoSkin("wolf", "eyeL", [1, 1, 1], {coat: "flat"}).marks.length === 0);
check("auto: a thin box gets face tones, not bands", autoSkin("wolf", "body", [6, 2, 8], {coat: "grain"}).marks[0].face === "top");
{
  // every part with no marks of its own is painted with more than grain; a part the author marked strongly is left alone
  const bare = partSkin({coat: "fur"}, "body", {kind: "wolf", dims: [8, 8, 14]});
  check("partSkin: a bare part gets generic marks", bare.marks.length > 2);
  const authored = partSkin({coat: "fur", parts: {body: {marks: [{band: "top", rows: 1, c: "#202020"}]}}}, "body", {kind: "wolf", dims: [8, 8, 14]});
  const RULE_MARKS = 2; // skins/index.js RULES: a body gets a lighter belly face and a lighter bottom band
  check("partSkin: strong authored marks are kept and nothing generic is added", authored.marks.length === RULE_MARKS + 1);
  const off = partSkin({coat: "fur", auto: false}, "body", {kind: "wolf", dims: [8, 8, 14]});
  check("partSkin: auto false turns the generic skin off", off.marks.length === RULE_MARKS);
}

/* ---------- every creature kind ---------- */
const flatKinds = [];
let counted = 0;
for (const kind of Object.keys(MODELS)) {
  if (kind === "gnome") continue; // measured below, look by look: a gnome is a designer person (people/designer.js) and its parts are the designer's, not MODELS.gnome's merged meshes
  const variant = ANIMAL_MODELS[kind] ? animalVariant(kind) : enemyVariant(kind);
  const spec = skinOf(kind, variant, KINDS[kind]);
  const m = measureParts(MODELS[kind](variant), p => partSkin(spec, p.name, {kind: KINDS[kind]?.skinAs ?? kind, dims: dimsOf(p)}), 1234);
  counted++;
  if (m.flat) flatKinds.push(`${kind} (textured ${m.texturedShare}, colours ${m.palette}, flat parts ${m.flatParts.join(",")})`);
}
check(`creatures: none of ${counted} kinds is flat (textured share >= ${MIN_TEXTURED_SHARE}, colours >= ${MIN_PALETTE})`, flatKinds.length === 0, flatKinds.join("; "));

/* ---------- designer people: every kind of person (gnomes, villagers, sidewalk people, story people), many looks each ---------- */
const LOOKS_PER_KIND = 8;
const flatPeople = [];
let peopleCount = 0;
for (const [kind, make] of Object.entries(HUMANOID_KINDS)) for (let i = 0; i < LOOKS_PER_KIND; i++) {
  const a = make(i), m = measureParts(designParts(a), personSkin, 1234);
  peopleCount++;
  if (m.flat) flatPeople.push(`${kind} #${i} (textured ${m.texturedShare}, colours ${m.palette}, flat parts ${m.flatParts.join(",")})`);
}
check(`designer people: none of ${peopleCount} looks is flat (same thresholds as creatures)`, flatPeople.length === 0, flatPeople.slice(0, 6).join("; "));
{ // the geometry the game draws: every lit box carries a tint skin, and the atlas does not grow with the number of looks
  const rowsBefore = atlasStats().used, looks = [];
  for (let i = 0; i < 300; i++) looks.push(makeAppearance({seed: `atlas${i}`, kind: i % 2 ? "gnome" : "villager"}));
  const bare = [];
  for (const a of looks) for (const p of acquireLook(a, {})) if (!p.glow && p.geometry.getAttribute("skin")?.getZ(0) !== TINT_FLAG) bare.push(`${a.key} ${p.name}`);
  check("designer people: every lit mesh of 300 looks carries the tint skin", bare.length === 0, bare.slice(0, 3).join(", "));
  const grown = atlasStats().used - rowsBefore;
  check(`designer people: 300 looks add ${grown} atlas rows (a bounded handful of body sizes and material patches, not one entry per look)`, grown <= ATLAS_ROWS_FOR_PEOPLE);
}

/* ---------- every scenery figure ---------- */
const figures = {
  gnome: gnomeParts({tunic: "#7a8a3a"}), robed: robedParts(), wagon: wagonParts(), horse: horseParts("chestnut"), lamp: lampPostParts(), gear: carryParts(), pick: pickParts(),
  dog: dogParts("tan"), ox: oxPlowParts("b"),
  ...Object.fromEntries(Object.entries(LOOKS).map(([name, look]) => [`vignette ${name}`, humanParts(look)])),
};
const flatFigures = [];
for (const [name, parts] of Object.entries(figures)) {
  const m = measureParts(parts, p => partSkin(skinOf(p.skin ?? FIGURE_SKIN, p.skinLook ? {look: p.skinLook} : {}), p.skinName ?? p.name, {kind: p.skin ?? FIGURE_SKIN, dims: dimsOf(p)}), 1234);
  if (m.flat) flatFigures.push(`${name} (textured ${m.texturedShare}, colours ${m.palette})`);
}
check(`figures: none of ${Object.keys(figures).length} models is flat`, flatFigures.length === 0, flatFigures.join("; "));
check("figures: every lit part is tagged with a skin kind", Object.values(figures).flat().every(p => p.glow || p.skin), Object.entries(figures).filter(([, ps]) => ps.some(p => !p.glow && !p.skin)).map(([n]) => n).join(","));

/* ---------- boxes of props and ships: each skin kind paints a plain box with visible detail ---------- */
const PROP_KINDS_SKINS = ["prop_wood", "prop_metal", "prop_cloth", "prop_stone", "prop_oddity", "skyship_airship", "skyship_starship", "skyship_probe"];
const flatProps = PROP_KINDS_SKINS.filter(kind => {
  const box = {name: "body", size: [0.9, 0.5, 1.2], hex: "#8a6038"};
  return measureParts([box], p => partSkin(skinOf(kind), p.name, {kind, dims: dimsOf(p)}), 1234).flat;
});
check(`props and ships: none of ${PROP_KINDS_SKINS.length} box skins is flat`, flatProps.length === 0, flatProps.join(","));

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
