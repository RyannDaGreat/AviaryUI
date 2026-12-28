// Reproducible world (owner msg 247: "Anything that's done in the world should be reproducible by the player"). Walks the block and item registries
// and fails when a thing the player can hold has no way to be obtained in survival and is not in the allow-list below with a reason.
//
// A way to get a thing is any of:
//   recipe   some recipe makes it;
//   drop     breaking some other block, a leaf, a sapling or a creature gives it (a block's own `drop`, `sapling`, `leafDrop`; creature drops: see MOB_DROP_FILES);
//   loot     its key is named in a loot, trade, shop, farm or creature table (LOOT_FILES: a quoted key in those files);
//   allowed  a rule in ALLOW says why the world makes it and the player takes it from there (a reason is required, and a rule that no longer
//            matches anything fails the test, so the list cannot rot).
// A block that has no item at all (the lit or moving state of another block, a part of a model) is a state, not a thing; the test lists how many.
//
// Run: node tests/reproducible.mjs            Exit code 1 when a thing has no way.
//      node tests/reproducible.mjs --report   also prints the allow-list rows and counts for agents/reports/reproducibility.md
import fs from "fs";
import path from "path";
import {fileURLToPath} from "url";
import {blocks} from "../src/game/blocks.js";
import {items, recipes, ITEM} from "../src/game/items.js";

const GAME = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "game");
/**
 * Source files with loot rows, shop offers and creature drops (path under src/game). A key counts there when it is a quoted key followed by a
 * number, the shape of every table row: ["tuft", 1, 3, 1] (a drop or loot row), sell(4, "glow_dust", 4) (a shop offer), buy("bat_wing", 3, 1).
 * Demo kits, recipes and item definitions are not in the list: they hand things out without a survival way.
 */
const LOOT_FILES = /^(loot|trades|mobs|animals)\.js$|(^|\/)(loot|shops|nightwares|uses|rules|household)\.js$|^(enemies|bestiary)\/|^worlds\/lowtide\/creatures\.js$|^dungeons\/rooms\//;
/** Pure function. Whether text holds a table row that gives `key`: the quoted key followed by a comma and a number. */
const TABLE_ROW = key => new RegExp(`["'\`]${key}["'\`]\\s*,\\s*[0-9]`);

/** Block categories that are the wild: found in terrain and harvested, so breaking the block is how a player gets it. */
const WILD_CATS = new Set(["stone", "nature", "ores", "plants", "wood"]);

/**
 * Pure function. The allow-list rows: [name, reason, test(info) -> bool]. `info` is {key, kind, cat, def, block}. First matching rule wins.
 * Each reason says what makes the thing in the world and how the player gets it from there.
 */
const ALLOW = [
  ["wild", "terrain, plants and trees are found in the wild and harvested (breaking them gives them or their seeds and fruit)", i => i.block && WILD_CATS.has(i.cat)],
  ["underground-set-pieces", "the set pieces of the underground areas (Silk Warren webs and cocoons, Fossil Gallery tools, Column Hall temple stone, the Rib Halls beast, Crystal Geode Hall crystals and so on) are built by the world and harvested there, and the Ember Orchard fruit and the Sun Crown are picked up there; the player's own equivalents are the plain building blocks", i => /^(skull_wall|bone_throne|soul_brazier|fo_tools|fo_crate|giant_tooth|silk_sheet_y|silk_cable|silk_cocoon|silk_victim|cap_step|spring_cap|giant_crystal_(amber|teal|rose|violet|azure|jade)|heart_crystal|stained_red|organ_pipe|organ_key_0|crypt_gate|sap_vein|temple_stone|glyph_stone|fluted_column|papyrus_capital|fire_bowl|glyph_sun|sarcophagus_sealed|sun_crown|salt_crystal_lamp|storm_glass|prism_glass_red|spore_cache|ember_fruit|glow_strand|sinew|heart_tissue|moonstone|picnic_hamper|spire_vent)$/.test(i.key)],
  ["wild-light", "cave crystals, glowing bulbs and hanging plants of the wild, harvested", i => /^(spike_|bogbulb|dangler|berry_vine|rime_crystal|lt_vent_mouth|glow_thread)/.test(i.key)],
  ["concrete-hardens", "concrete hardens from its powder in water (signals/runtime.js hardenAt); the powder has a recipe", i => /^concrete_(red|orange|yellow|green|teal|blue|purple|pink|black)$/.test(i.key)],
  ["dungeon-kit", "dungeon walls, traps, levers and doors are set pieces of generated dungeons, harvested there; the player's traps and switches are the Signals blocks (sig_*)", i => i.key.startsWith("dg_")],
  ["lab-kit", "test-facility fixtures (chamber doors, buttons, fields), harvested there; the player's equivalents are the Signals blocks and plain building blocks", i => i.key.startsWith("lab_")],
  ["lowtide-kit", "Low Tide terrain, wreck parts and village pieces, harvested in that world", i => i.key.startsWith("lt_")],
  ["trophy-head", "trophy heads drop from the creatures they show (sundries/runtime.js adds the drop)", i => i.key.startsWith("head_")],
  ["relic", "relics are the reward of a dungeon's relic case (dungeons/kinds.js RELICS)", i => i.key.startsWith("relic_")],
  ["badge", "gym badges are given for beating a gym leader (buddies/items.js)", i => i.key.startsWith("badge_")],
  ["linking-book", "one Linking Book per Age, found on its pedestal; crafting books would make travel free (design choice, see the report)", i => i.kind === "book"],
  ["loot-container", "generated chests, urns and lockers come with their loot; the player's own chest is the Storage Crate", i => /^(vault_chest|old_urn|keep_chest|ammo_crate|supply_crate|footlocker|officer_locker|gun_rack|evidence_locker|armoury_crate|hoard_chest|cn_reliquary|bandit_strongbox|smuggler_cache)$/.test(i.key)],
  ["creature-drop-in-code", "dropped by creatures in code the table scan cannot see: the slag grub's Slag Nugget (bestiary/underground/hall.js; two make a slag chunk), the cloud goose's Golden Egg (giants/creatures.js), a zombie's sample (plague/gear.js sampleKey) and the Plague Serum the clinic gives for one (plague/clinic.js)", i => /^(slag_nugget|golden_egg|sample_(zombie|runner|brute|spitter|bloater|armored)|plague_serum)$/.test(i.key)],
  ["cult-altar", "the Cult Altar stands in the cultist shrines of the underground (deep/biomes/camps2.js); the player breaks it there", i => i.key === "cult_altar"],
  ["moon-site-kit", "the wrecks and probes of the Moon's sites (space/moonsites.js): foil, panels, cells and hull plates, harvested there; nothing builds them", i => /^(gold_foil|lander_panel|radiator_panel|solar_cell|old_probe_hull)$/.test(i.key)],
  ["castle-and-keep-kit", "the vampire castle's coffin (vampire/site.js, holds the crypt loot) and the Cinder Keep's floor (worlds/cinder/keep.js), harvested in those places", i => /^(coffin|cn_keep_floor)$/.test(i.key)],
  ["mission-pay", "Supply Credits are paid by the Front's missions by rank and spent with the armory keeper (weapons/armory.js)", i => i.key === "supply_credit"],
  ["machine-output","made by the steam machines: grain to flour (millstone), flour to dough (mixer), dough to bread (oven) in light/machines.js", i => /^(flour|dough|bread)$/.test(i.key)],
  ["shearing", "sheared from coloured sheep and llamas (farm/uses.js `shear`)", i => /^wool_/.test(i.key)],
  ["caught-or-farmed", "a full Buddyball holds a buddy you caught (buddies/rules.js), milk comes from milking a cow with a Pail and eggs from hens (farm/care.js)", i => /^(buddy_ball|milk_pail|egg)$/.test(i.key)],
  ["boss-seal", "the spent seal is what a boss leaves of its arena seal when it dies (enemies/bosses.js breakSeal)", i => i.key === "seal_spent"],
  ["pail-fill", "a Pail filled at water or lava (interact.js pail use)", i => /^(water|lava)_pail$/.test(i.key)],
  ["bowling-ball", "a ball is taken from a Bowling Ball Rack or a Ball Return (leisure/alleyhand.js); the rack has a recipe", i => /^bowling_ball_/.test(i.key)],
  ["cobweb", "cobwebs are found in caves and ruins; breaking one gives fibre, so they are never picked up (like the genre)", i => i.key === "web"],
  ["legacy-door", "the generic Door block of the first version; the doors the player makes are the door_* family (doors/recipes.js)", i => i.key === "door"],
  ["age-state", "the lit or hot state of an Age's machine part, set by the Age's own mechanism", i => /^(brass_pipe_hot|sky_anchor|glimmer_plank|um_weight)$/.test(i.key)],
  ["space-kit", "Tide Cube and ship parts of the space worlds, harvested there", i => /^(pearl_block|core_glow|ship_beam_pad)$/.test(i.key)],
  ["mine-rail", "the mine's rail is the same thing as a Rail (track_x), which has a recipe", i => i.key === "mine_rail_x"],
  ["shrine", "lantern shrines are lit by the player at a shrine; the block is the shrine's own (structures/lanternshrine.js)", i => /^shrine_(dark|lit)$/.test(i.key)],
  ["easter-egg", "the one moon cheese is a single easter egg block on the Moon (space/moonblocks.js); finding it is the point", i => i.key === "moon_cheese"],
];

/** Command. Every .js file under src/game as [path under src/game, text]. */
function sourceFiles() {
  const out = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p); else if (p.endsWith(".js")) out.push([path.relative(GAME, p), fs.readFileSync(p, "utf8")]);
    }
  })(GAME);
  return out;
}

/**
 * Query. Which way each item without a recipe is obtained, for every item.
 *
 * @returns {Array<{key: string, kind: string, cat: string, via: "recipe"|"drop"|"loot"|"allowed"|"none", allow?: string}>}
 */
export function audit() {
  const made = new Set(recipes.map(r => r.out));
  const dropped = new Set();
  for (const b of blocks) {
    if (b.bonusDrop) dropped.add(b.bonusDrop[0]); // digging gravel sometimes gives flint, dirt a worm
    if (b.drop === null || b.id === 0) continue;
    const key = b.drop ?? b.item;
    if (key !== b.item) dropped.add(key); // a block that breaks into itself is harvest, not a second way
    if (b.sapling) dropped.add(b.sapling);
    if (b.leafDrop) dropped.add(b.leafDrop[0]);
  }
  const lootText = sourceFiles().filter(([p]) => LOOT_FILES.test(p)).map(([, t]) => t).join("\n");
  const quoted = key => TABLE_ROW(key).test(lootText);
  const rows = [];
  for (const d of items) {
    if (!d || d.replacedBy) continue;
    const block = d.block != null ? blocks[d.block] : null, info = {key: d.key, kind: d.kind, cat: block?.cat ?? "", def: d, block};
    const row = {key: d.key, kind: d.kind, cat: info.cat};
    if (made.has(d.key)) rows.push({...row, via: "recipe"});
    else if (dropped.has(d.key)) rows.push({...row, via: "drop"});
    else if (quoted(d.key)) rows.push({...row, via: "loot"});
    else {
      const rule = ALLOW.find(([, , test]) => test(info));
      rows.push(rule ? {...row, via: "allowed", allow: rule[0]} : {...row, via: "none"});
    }
  }
  return rows;
}

if (import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const rows = audit(), count = via => rows.filter(r => r.via === via).length;
  const none = rows.filter(r => r.via === "none");
  console.log(`${rows.length} items and block items: ${count("recipe")} by recipe, ${count("drop")} by drop, ${count("loot")} by loot, ${count("allowed")} allowed, ${none.length} with no way`);
  for (const r of none) console.log("FAIL no way to get", r.key, `(${r.kind}${r.cat ? ", " + r.cat : ""})`);
  // an allow rule that matches nothing has gone stale: its things got a recipe or were removed
  for (const [name] of ALLOW) if (!rows.some(r => r.allow === name)) { console.log("FAIL stale allow rule", name); process.exitCode = 1; }
  if (none.length) process.exitCode = 1;
  const states = blocks.filter(b => b.id !== 0 && ITEM[b.item] === undefined).length;
  console.log(`${states} blocks have no item of their own (states of other blocks, parts of models, liquids): not things a player holds`);
  if (process.argv.includes("--report")) {
    const by = {};
    for (const r of rows.filter(r => r.via === "allowed")) (by[r.allow] ??= []).push(r.key);
    for (const [name, reason] of ALLOW.map(a => [a[0], a[1]])) console.log(`| ${name} | ${(by[name] ?? []).length} | ${reason} |`);
  }
  if (!process.exitCode) console.log("reproducible: every thing has a way");
}
