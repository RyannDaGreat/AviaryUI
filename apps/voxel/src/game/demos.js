/**
 * Demo worlds: each one is a ready-to-start world spec (seed, structure requests, spawn, kit, mode, time of day).
 * The terrain is generated from the seed, so a demo is a few lines of data rather than a big file.
 */

import {AGES, LIBRARY_BOOKS} from "./ages/catalog.js";
import {airshipSpot} from "./skyisland/arrival.js";
import {DOOR_KIT} from "./doors/showroom.js";
import {waterworksEdits, STAGE, STAGE_START} from "./effects/stage.js";
import {VIEWS, startOf} from "./demoviews.js";
import {demoSpec, subjectOf} from "./universe/index.js";
import {cityStart, skyIslandStart, militaryStart} from "./universe/home.js";
import {UNDERMERE_DEMOS, SILO_DEMOS, SHIP_DEMOS, ANNEX_DEMOS} from "./vast/demos.js";
import {LIMINAL_DEMOS} from "./liminal/index.js";
import {DEMOS as TARDIS_DEMOS} from "./tardis/demos.js";
import {BESTIARY_DEMOS} from "./bestiary/demos.js";
import {DINO_DEMOS} from "./dinosaurs/demos.js";
import {DUNGEON_DEMOS} from "./dungeons/demos.js";
import {LOWTIDE_DEMOS} from "./worlds/lowtide/demos.js";
import {CINDER_DEMOS} from "./worlds/cinder/demos.js";
import {AMATERIA_DEMOS} from "./worlds/amateria/demos.js";
import {FRONT_DEMOS} from "./front/demos.js";
import {FRONTIER_DEMOS} from "./frontier/world/demos.js";
import {FLEET_DEMOS, GIANT_DEMOS, PLACE_DEMOS, CALM_PLACE_DEMOS} from "./warp/finddemos.js";
import {AIRPORT_DEMOS} from "./airport/demo.js";
import {tierSet} from "./armor/catalog.js";
import {CABINETS, cabinetKey} from "./arcade/cabinets.js";
import {DEMOS as SPACE_DEMOS} from "./space/demos.js";
import {ERA_STORE_REACH, ERA_FESTIVE_TIDY} from "./world/era.js";
import {BUDDY_DEMOS} from "./buddies/demo.js";
import {ARENA_DEMOS} from "./tankarena/demos.js";
import {VAMPIRE_DEMOS} from "./vampire/demos.js";
import {VILLAGE_DEMOS} from "./structures/villages/demos.js";
import {KYOTO_DEMOS} from "./kyoto/demos.js";
import {TOKYO_DEMOS} from "./tokyo/demos.js";
import {UNDERGROUND_DEMOS} from "./deep/biomes/demos.js";
import {GLOWWORM_DEMO} from "./deep/biomes/glowworm_demo.js";
import {NOOK_DEMOS} from "./deep/biomes/nook_demos.js";
import {FALLS_DEMO} from "./deep/biomes/falls_demo.js";
import {NOOK2_DEMOS} from "./deep/biomes/nook2_demos.js";
import {FOLK_DEMOS} from "./deep/folk/demos.js";
import {COASTER_DEMOS} from "./coasters/demos.js";
import {MAGIC_DEMOS} from "./magic/demos.js";
import {FUNFAIR_DEMOS} from "./funfair/demos.js";
import {LUCKY_DEMOS} from "./luckymile/demos.js";
import {SHOP_DEMOS} from "./shops/demos.js";
import "./people/gallery.js"; // registers the People Gallery demo build (spec.build "people_gallery")

/** Test Facility demo: where the annex's shaft stands (x, z). */
const LAB_SITE = [300, 200];

/**
 * What a visitor wears (armor/catalog.js): a full hide set for walks (night creatures come out anywhere), copper for the test chambers,
 * a lamp cap with iron for caves and dungeons, and the army set at the military places.
 */
const HIDE_WEAR = tierSet("hide"), COPPER_WEAR = tierSet("copper"), CAVE_WEAR = ["lamp_cap", ...tierSet("iron").slice(1)];
const RAIL_WEAR = ["lamp_cap", ...tierSet("hide").slice(1)], RUIN_WEAR = ["lamp_cap", ...tierSet("copper").slice(1)];
const ARMY_WEAR = ["army_helmet", "ballistic_vest", "iron_legs", "combat_boots"];
/** The test chambers hold small fast flyers: a sword for close work and a scatter gun, whose spread finds a small target. */
const LAB_KIT = [["torch", 8], ["trail_loaf", 6], ["iron_sword", 1], ["scatter_gun", 1], ["rnd_shell", 48], ["bandage", 4]];

/** The Combat Range: every arsenal weapon with plenty to fire, a sword, bandages (the armour sets wait in crates by the firing line). */
const RANGE_KIT = [["rivet_bow", 1], ["heavy_bolt", 64], ["seeker_tube", 1], ["seeker_rocket", 16], ["skip_mortar", 1], ["cluster_shell", 24], ["glint_beam", 1],
  ["volt_lance", 1], ["power_cell", 32], ["heave_gauntlet", 1], ["burst_grenade", 16], ["sticky_grenade", 8], ["bouncy_grenade", 8], ["iron_sword", 1], ["bandage", 8], ["torch", 16]];
/** Combat Range demo: the range is built at run time around the start; this much clear view is checked from there. */
const RANGE_VIEW = 3;
/** People Gallery demo: the gallery is built at run time around the start; this much clear view is checked from there. */
const GALLERY_VIEW = 3;

/** Seed used by every demo that shows the sample world. */
export const SAMPLE_SEED = "penguin";

/** Kit for a deep expedition: light, rope, digging and a way home. */
const EXPEDITION_KIT = [
  ["iron_pickaxe", 1], ["iron_spade", 1], ["iron_sword", 1], ["torch", 32], ["rope", 24], ["glow_stick", 8], ["bridge_roll", 2], ["trail_loaf", 8],
  ["pebble_pistol", 1], ["pebble", 48], ["hand_lantern", 1], ["pail", 2], ["pointer", 1], ["fuse_lighter", 1], ["blast_keg", 3],
];
/** Starting tools for the village demo. */
const TRAVELLER_KIT = [["copper_pickaxe", 1], ["copper_hatchet", 1], ["torch", 16], ["gnome_coin", 8], ["trail_loaf", 6], ["bridge_roll", 1], ["reel_hook", 1], ["leaf_glider", 1]];

/** Waterworks demo: the foot of the waterfall (from the stage corner: x, y above the grass, z), how far away it may be and how big it is (blocks). */
const WATERFALL_FOOT = [7.5, 6, 7], WATERFALL_REACH = 80, WATERFALL_SIZE = 4;
/** Beam Workshop demo: how many blocks the view from the start must run free (the parts of the workshop stand within a few blocks). */
const WORKSHOP_VIEW = 3;
/** The books in the Library of Ages pack: one of each linking book the hall holds. */
const AGES_KIT = AGES.filter(a => LIBRARY_BOOKS.includes(a.id)).map(a => [`book_${a.id}`, 1]);
/** Flattest ground for a forced castle (x, z). The builder starts on the gravel path in front of the gate (demoviews.js). */
const CASTLE_SITE = [0, 440];

/** Coins for shopping: every storekeeper trades. */
const SHOPPER_KIT = [["gnome_coin", 24], ["trail_loaf", 4], ["torch", 8], ["copper_pickaxe", 1]];

/**
 * The Explorer's Road: the Stairs to Nowhere (wonder) ahead of the start; the nearest Old Mine (vault with loot) is about 230 blocks away (340, 491).
 * The explorer starts within sight of the stairs (demoviews.js). Kit: the map, coins, light, rope, a pick and bread.
 */
const EXPLORER_KIT = [["wayfarer_map", 1], ["gnome_coin", 12], ["torch", 24], ["lantern", 2], ["rope", 16], ["iron_pickaxe", 1], ["iron_sword", 1], ["trail_loaf", 6], ["bridge_roll", 1]];

/**
 * Festival Night: a decorated large town (fairy lights, lit tree, wreaths; x, z of its middle, found with the finds tool) on day 6, a festival night, 
 * a few seconds before its fireworks show. The player starts outside the town (demoviews.js, south of the plaza), looking up at where the bursts rise (the show of town (-154, -100) on day 6 starts at time 0.5986 of the day; see finds/festive/show.js). The demo is a world of era ERA_FESTIVE_TIDY: the town of the old coordinates (208, 95) no longer stands in the sample world, and the tidy strings (structures/finds/festive.js) are the ones to show.
 */
const FESTIVAL_DAY = 6, FESTIVAL_TIME = 0.58;
/** Rockets to launch yourself, bread and a map. */
const FESTIVAL_KIT = [["firework_rocket", 24], ["wayfarer_map", 1], ["trail_loaf", 4], ["gnome_coin", 8]];

/** Kit for the Beam Workshop: every light part and the Lumen Ledger, to rebuild the machines or make new ones. */
const WORKSHOP_KIT = [
  ["lumen_ledger", 1], ["beam_lantern", 8], ["beam_mirror", 16], ["beam_splitter", 8], ["beam_filter_red", 4], ["beam_filter_green", 4], ["beam_filter_blue", 4],
  ["beam_shutter", 4], ["beam_lamp", 8], ["beam_rotor", 4], ["beam_piston", 4], ["beam_lift", 4],
  ["beam_shaft", 16], ["beam_cog", 8], ["beam_big_cog", 4], ["beam_gearbox", 8], ["beam_clutch", 2], ["beam_conveyor", 16], ["beam_hopper", 4],
  ["beam_saw", 2], ["beam_millstone", 2], ["beam_mixer", 2], ["beam_oven", 2], ["beam_drive", 2], ["oak_log", 32], ["grain", 32],
];

/** Kit for the Mill Yard: the water wheels, sails and the machine parts, a pail to move water, and things to grind, saw, mix and press. */
const MILL_KIT = [
  ["beam_water_wheel", 4], ["beam_great_water_wheel", 2], ["beam_windmill_sails", 2], ["beam_shaft", 32], ["beam_cog", 8], ["beam_big_cog", 4], ["beam_gearbox", 8],
  ["beam_millstone", 2], ["beam_saw", 2], ["beam_mixer", 2], ["beam_press", 2], ["beam_hopper", 6], ["beam_conveyor", 16], ["water_pail", 2], ["pail", 2], ["stone_brick", 64],
  ["grain", 32], ["oak_log", 32], ["flour", 16], ["iron_ingot", 16], ["berries", 16], ["lumen_ledger", 1],
];

/** Kit for the Rec Hall: more of every game block, to build another alley, table or arcade. */
const REC_KIT = [["pinsetter", 2], ["ball_return", 1], ["bowling_rack", 6], ["cloud_planks", 64], ["basalt", 16], ["pool_table", 2], ["pool_table_cell", 14], ...CABINETS.map(c => [cabinetKey(c.id), 1]), ["oak_planks", 64], ["stone_brick", 64], ["lumen", 16]];

/** Kit for the Signal Workshop: every signal part, scaffolding, concrete powder with dyes, and the decor items. */
const SIGNAL_KIT = [
  ["sig_lever", 2], ["sig_button_stone", 2], ["sig_button_wood", 2], ["sig_plate_wood", 2], ["sig_plate_stone", 2], ["sig_plate_weighted", 2], ["sig_daylight", 2], ["sig_tripwire", 2],
  ["sig_rail_eye", 2], ["sig_observer", 2], ["sig_reader", 2], ["sig_relay", 4], ["sig_inverter", 2], ["sig_conduit", 16], ["sig_lamp", 4], ["sig_piston", 4], ["sig_piston_sticky", 4],
  ["sig_servo", 2], ["sig_note", 8], ["sig_dropper", 2], ["sig_dispenser", 2], ["sig_hopper", 4], ["sig_sorter", 2], ["beam_lantern", 4], ["beam_mirror", 8], ["beam_splitter", 4],
  ["scaffold", 16], ["concrete_powder_red", 8], ["concrete_powder_blue", 8], ["dye_red", 4], ["dye_blue", 4], ["dye_yellow", 4], ["dye_black", 4], ["water_pail", 1],
  ["sign", 4], ["hanging_sign", 2], ["banner", 4], ["item_frame", 4], ["flower_pot", 4], ["flower_sunpoppy", 4], ["oak_planks", 32], ["stone_brick", 32], ["door_oak", 2],
];

/** Kit of the castle demo: the expedition kit plus keys, so locks can be tried at once (keys are found in the dungeon too). */
const KEEP_KIT = [...EXPEDITION_KIT, ["brass_key", 2]];

/** Kit for the sky island and airship demos: a pick that can cut a chain, a glider for the way down, light, bread and coins for the gnomes. */
const SKY_ISLAND_KIT = [["iron_pickaxe", 1], ["leaf_glider", 1], ["bridge_roll", 1], ["torch", 12], ["trail_loaf", 6], ["gnome_coin", 12]];

/** Sunset, as the sky has it (time of day 0.5 is the sun on the horizon), and a little before so the light is still gold. */
const GOLDEN_HOUR = 0.47;
/** The Wanderer starts in the morning light, so there is a whole day to walk. */
const MORNING_WALK = 0.3;
/** What the walkers carry: a map, coins for wells, bread, and a lens fragment to look through. */
/** Kit for the music demo: boxes to record with, and the means to walk between biomes (the music follows the place). */
const MUSIC_KIT = [["music_box", 4], ["copper_pickaxe", 1], ["torch", 16], ["trail_loaf", 6], ["leaf_glider", 1], ["gnome_coin", 8]];
/** Zombie Night: open treeless Rust Mesa (demoviews.js), late at night, so zombies come out at once and sunrise (time 1.0) follows a few minutes later. */
const ZOMBIE_NIGHT_TIME = 0.8;
/** A sword, torches to stand by, planks for a roof, bread. */
const ZOMBIE_KIT = [["iron_sword", 1], ["torch", 16], ["oak_planks", 32], ["trail_loaf", 4]];
const WANDERER_KIT = [["wayfarer_map", 1], ["gnome_coin", 10], ["trail_loaf", 6], ["lens_fragment", 1], ["old_compass", 1], ["torch", 8]];
const spotPlayer = ([x, y, z, yaw, pitch]) => ({x, y, z, yaw, pitch});

/**
 * What a visitor of the military places carries: a pistol, a shotgun, a rifle, a buzz gun, ammo of each, bandages, a fuel can and the armoury key
 * (the camp's crates are locked; the key lies in the command tent, so the demo hands one over to start the loot at once).
 */
const MILITARY_KIT = [["pocket_pistol", 1], ["scatter_gun", 1], ["ranger_rifle", 1], ["buzz_smg", 1], ["marshal_revolver", 1], ["rnd_light", 96], ["rnd_heavy", 24], ["rnd_shell", 32], ["rnd_rifle", 40], ["bandage", 6], ["fuel_can", 2], ["armoury_key", 1], ["torch", 16], ["iron_pickaxe", 1]];

/** Kit for the underworld: the expedition kit, two pails of water (water on lava makes stone: a way across), and a glider to sail from island to island over the lava. Nothing protects from fire in this game, so the way across is stone, bridges and the glider. */
const UNDERWORLD_KIT = [...EXPEDITION_KIT, ["water_pail", 2], ["leaf_glider", 1]];

/** Rails to play with: a straight, a crossing, a booster, a brake, a station and a detector, a few carts' worth of each. */
const RAIL_KIT = [["track_x", 32], ["track_cross", 4], ["track_boost_n", 6], ["track_brake_x", 2], ["track_station_x", 2], ["track_detect_x", 2], ["mine_cart", 1], ["torch", 24], ["lantern", 2], ["trail_loaf", 4]];

/** The demos of the sample world of the home lands (Demos menu section "Main world"). */
const HOME_DEMOS = [
  {
    id: "crossing", place: "crossing", name: "Gnome Crossing", icon: "mdi:bridge", blurb: "A gnome village beside a canyon with a rope bridge. Trade, cross, look around.",
    spec: {name: "Gnome Crossing", seed: SAMPLE_SEED, mode: "survival", time: 0.12, give: TRAVELLER_KIT, wear: HIDE_WEAR, player: startOf("crossing")},
    subject: VIEWS.crossing.subject,
  },
  {
    id: "cavern", place: "cavern", name: "Deep Cavern", icon: "mdi:flashlight", blurb: "Start on the floor of a huge cavern with stalactites and a long way up.",
    spec: {name: "Deep Cavern", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: EXPEDITION_KIT, wear: CAVE_WEAR, player: startOf("cavern")},
    subject: VIEWS.cavern.subject,
  },
  {
    id: "ghost", place: "cavern", name: "Spectator Flight", icon: "mdi:ghost-outline", blurb: "Spectator mode in the Deep Cavern. Fly through the rock, look at the cave from inside the stone. The wheel sets the speed.",
    spec: {name: "Spectator Flight", seed: SAMPLE_SEED, mode: "spectator", time: 0.3, player: startOf("cavern")},
    subject: VIEWS.cavern.subject,
  },
  {
    id: "castle", place: "castle", name: "Castle Builder", icon: "mdi:castle", blurb: "Creative mode in front of a big castle. Fly, copy blocks, build on.",
    spec: demoSpec("castle", {name: "Castle Builder", mode: "creative", time: 0.22, give: [["stone_brick", 64], ["oak_planks", 64], ["glass", 32], ["torch", 64], ["door_oak", 8], ["door_panel_oak", 4], ["gate_oak_double", 2], ["lantern", 16]]}),
    subject: subjectOf("castle"),
  },
  {
    id: "doors", place: "doors", name: "Door Hall", icon: "mdi:door-open", blurb: "Creative mode in a hall with every door, gate, trapdoor and shutter, and every new wall and floor. Open, close, break and place them.",
    spec: {name: "Door Hall", seed: SAMPLE_SEED, mode: "creative", time: 0.28, give: DOOR_KIT, player: startOf("doors")},
    subject: VIEWS.doors.subject,
  },
  {
    id: "rift", name: "Portal Court", icon: "mdi:earth-plus", blurb: "Creative mode at a castle wall with a Portal Gun. Left click one wall, right click another, look through the opening, walk in.",
    spec: {name: "Portal Court", seed: SAMPLE_SEED, mode: "creative", time: 0.3, give: [["portal_gun", 1], ["stone_brick", 64], ["glass", 16], ["torch", 32], ["lantern", 8]], extras: [{kind: "castle", x: CASTLE_SITE[0], z: CASTLE_SITE[1]}], player: startOf("rift")},
    subject: VIEWS.rift.subject,
  },
  {
    id: "tower", place: "tower", name: "Watchtower", icon: "mdi:chess-rook", blurb: "A five floor stone tower in the hills. Climb it, loot it, look out over the land.",
    spec: {name: "Watchtower", seed: SAMPLE_SEED, mode: "survival", time: 0.28, give: TRAVELLER_KIT, wear: HIDE_WEAR, player: startOf("tower")},
    subject: VIEWS.tower.subject,
  },
  {
    id: "ruin", place: "ruin", name: "Mossy Ruin", icon: "mdi:pillar", blurb: "A crumbled hall with a hidden stairwell. Dig, search the crates, watch the dark.",
    spec: {name: "Mossy Ruin", seed: SAMPLE_SEED, mode: "survival", time: 0.18, give: EXPEDITION_KIT, wear: RUIN_WEAR, player: startOf("ruin")},
    subject: VIEWS.ruin.subject,
  },
  {
    id: "market", place: "market", name: "Market Town", icon: "mdi:storefront", blurb: "A town of streets, a plaza with a dark lantern, a market and shops. Every storekeeper trades.",
    spec: {name: "Market Town", seed: SAMPLE_SEED, mode: "survival", time: 0.2, give: SHOPPER_KIT, wear: HIDE_WEAR, player: startOf("market")},
    subject: VIEWS.market.subject,
  },
  {
    id: "countryside", place: "countryside", name: "Countryside", icon: "mdi:barn", blurb: "Farms, fields, orchards, windmills and camps around a town. Dogs, sheep and horses roam.",
    spec: {name: "Countryside", seed: SAMPLE_SEED, mode: "survival", time: 0.15, give: [...SHOPPER_KIT, ["berries", 6]], wear: HIDE_WEAR, player: startOf("countryside")},
    subject: VIEWS.countryside.subject,
  },
  {
    id: "explorer", place: "explorer", name: "Explorer's Road", icon: "mdi:compass-rose", blurb: "A staircase climbs into the sky ahead, and an old mine lies further on. You hold a map that fills in as you walk.",
    spec: {name: "Explorer's Road", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: EXPLORER_KIT, wear: HIDE_WEAR, player: startOf("explorer")},
    subject: VIEWS.explorer.subject,
  },
  {
    id: "festival", place: "festival", name: "Festival Night", icon: "mdi:firework", blurb: "A festival night in a town with fairy lights. The villagers gather in the plaza for the fireworks. You have rockets of your own.",
    spec: {name: "Festival Night", seed: SAMPLE_SEED, era: ERA_FESTIVE_TIDY, mode: "survival", time: FESTIVAL_TIME, finds: {day: FESTIVAL_DAY}, give: FESTIVAL_KIT, wear: HIDE_WEAR, player: startOf("festival")},
    subject: VIEWS.festival.subject,
  },
  {
    id: "city", place: "city", name: "Big City", icon: "mdi:city-variant", blurb: "Glass towers around the Great Lantern. Taxis and cars drive the streets and stop for you, people walk the sidewalks, and the mall has escalators, shops and an arcade.",
    get spec() { return {name: "Big City", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: SHOPPER_KIT, wear: HIDE_WEAR, player: cityStart().player}; },
    get subject() { return cityStart().subject; },
  },
  {
    id: "arcade", place: "mall_arcade", name: "Mall Arcade", icon: "mdi:gamepad-variant", blurb: "Four arcade cabinets on the first floor of the city mall. Right click one to play a Penguin Suite game (pinball, artillery, platformer, old Flash games, retro computers, dominoes).",
    get spec() { return {name: "Mall Arcade", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: SHOPPER_KIT, wear: HIDE_WEAR, player: militaryStart("arcade:city").player}; },
    get subject() { return militaryStart("arcade:city").subject; },
  },
  {
    id: "aquarium", place: "aquarium", name: "City Aquarium", icon: "mdi:fish", blurb: "A blue-tiled hall in the city with one tank round the back and both sides: sand, coral and kelp, a school of fish, jellyfish and squid behind glass. Walk down the aisle and look.",
    get spec() { return {name: "City Aquarium", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: SHOPPER_KIT, wear: HIDE_WEAR, player: militaryStart("aquarium:city").player}; },
    get subject() { return militaryStart("aquarium:city").subject; },
  },
  {
    id: "city_traffic", place: "street_traffic", name: "Street Traffic", icon: "mdi:car-multiple", blurb: "A city street at midday. Taxis and cars follow the lanes, stop for you and for people crossing, and people walk the sidewalks.",
    get spec() { return {name: "Street Traffic", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: SHOPPER_KIT, wear: HIDE_WEAR, player: militaryStart("city:traffic").player}; },
    get subject() { return militaryStart("city:traffic").subject; },
  },
  {
    id: "rec_hall", name: "Bowling, Pool and Arcade", icon: "mdi:bowling", blurb: "A big brick hall with five full-size bowling lanes (three boards wide, 21 blocks long): a classic lane, a glow-in-the-dark lane, a 70s lane, a kids lane with bumpers and a VIP lane in its own room. Staff work the shoe counter, the bar and the kitchen, a mechanic fixes jammed pinsetters, and a sealed Hall of Fame opens when someone bowls a perfect 300. Two full-size pool tables with cues and an arcade cabinet for each Penguin Suite game. Right click a ball on the rack to take it, stand at the foul line, hold the right button and let go to throw. Two players can take turns online.",
    spec: {name: "Bowling, Pool and Arcade", seed: SAMPLE_SEED, mode: "creative", time: 0.3, districts: false, build: "rec_hall", give: REC_KIT, player: startOf("rec_hall")},
    subject: {open: true, length: WORKSHOP_VIEW}, // built at run time around the start, like the Mill Yard
  },
  {
    id: "labyrinth", name: "Stone Maze", icon: "mdi:wall", blurb: "A real maze of mossy stone walls too high to see over: paths two blocks wide, junctions, dead ends and one way through to the chest in the middle. The way in is a gap in the south wall.",
    spec: {name: "Stone Maze", seed: SAMPLE_SEED, mode: "survival", time: 0.3, districts: false, build: "labyrinth", give: [["torch", 16], ["trail_loaf", 4]], player: startOf("labyrinth")},
    subject: {open: true, length: WORKSHOP_VIEW}, // built at run time around the start, like the Mill Yard
  },
  {
    id: "superstore", place: "superstore", name: "IKEA", icon: "mdi:sofa", blurb: "IKEA, the flat-pack furniture superstore, 170 blocks wide: a one-way showroom of room sets and model flats upstairs, a market hall, racks and forklifts, a bistro, a foam pit, a roof car deck, and a staff basement that leads down into the Backrooms. Sit, shop, sleep.",
    spec: {name: "IKEA", seed: SAMPLE_SEED, era: ERA_STORE_REACH, mode: "survival", time: 0.3, give: [...SHOPPER_KIT, ["gnome_coin", 40]], wear: HIDE_WEAR, player: startOf("superstore")},
    subject: VIEWS.superstore.subject,
  },
  {
    id: "beams", name: "Beam Workshop", icon: "mdi:flashlight", blurb: "Evening at a workshop of beams and brass: mirrors, a splitter, filters, a shutter, a rotor with a turning mirror, a lift, a piston, and a steam factory that saws logs, bakes bread, and runs an elevator and a drawbridge. Open the Lumen Ledger on the parts.",
    spec: {name: "Beam Workshop", seed: SAMPLE_SEED, mode: "creative", time: 0.53, districts: false, build: "beam_workshop", give: WORKSHOP_KIT, player: startOf("beams")},
    subject: {open: true, length: WORKSHOP_VIEW}, // the start is built at run time among the parts: only the nearest blocks must be clear
  },
  {
    id: "watermill", name: "Watermill", icon: "mdi:water-sync", blurb: "A millpond feeds a channel that drops onto a great water wheel. The wheel turns a cog under the mill floor and the millstone grinds grain into flour. Open the chutes, add grain, dam the water and watch the wheel stop.",
    get spec() { return {name: "Watermill", seed: SAMPLE_SEED, mode: "survival", time: 0.28, give: [...TRAVELLER_KIT, ["grain", 16], ["pail", 1]], wear: HIDE_WEAR, player: militaryStart("works:watermill").player}; }, // the nearest watermill's visiting spot (militaryStart works for any Places kind)
    get subject() { return militaryStart("works:watermill").subject; },
  },
  {
    id: "millyard", name: "Mill Yard", icon: "mdi:pinwheel", blurb: "Power from water and wind. A great water wheel runs a millstone and a saw, a spout turns a small wheel and a second saw, and windmill sails on a tower drive a mixing basin. Build your own with the parts in your pack.",
    spec: {name: "Mill Yard", seed: SAMPLE_SEED, mode: "creative", time: 0.3, districts: false, build: "mill_yard", give: MILL_KIT, player: startOf("millyard")},
    subject: {open: true, length: WORKSHOP_VIEW}, // built at run time around the start, like the Beam Workshop
  },
  {
    id: "signals", name: "Signal Workshop", icon: "mdi:electric-switch", blurb: "Light carries the signals. A pressure plate opens a door, a lever raises a piston bridge, a hopper sorts crates, and a button plays a tune. Signs, banners, pots, frames and a concrete pool stand at the side.",
    spec: {name: "Signal Workshop", seed: SAMPLE_SEED, mode: "creative", time: 0.3, districts: false, build: "signal_workshop", give: SIGNAL_KIT, player: startOf("signals")},
    subject: {open: true}, // the start is built or chosen at run time: the checker asks for a clear view ahead
  },
  {
    id: "fresh", place: "fresh", name: "Fresh Start", icon: "mdi:sprout", blurb: "Survival with empty hands at dawn. Punch a tree, make a bench, find coal.",
    spec: {name: "Fresh Start", seed: SAMPLE_SEED, mode: "survival", time: 0.04, player: startOf("fresh")},
    subject: VIEWS.fresh.subject,
  },
  {
    id: "skyraft", place: "skyraft", name: "Floating Island with Waterfall", icon: "mdi:waterfall", blurb: "A floating island with a waterfall. You have a glider and a hook.",
    spec: {name: "Floating Island with Waterfall", seed: SAMPLE_SEED, mode: "survival", time: 0.2, give: [["leaf_glider", 1], ["reel_hook", 1], ["bridge_roll", 2], ["glimmer_wand", 1], ["trail_loaf", 6], ["iron_pickaxe", 1], ["torch", 16]], player: startOf("skyraft")},
    subject: VIEWS.skyraft.subject,
  },
  {
    id: "waterworks", name: "Waterfall Island", icon: "mdi:water", blurb: "A grass slab in the sky: a tall waterfall into a pool, a river with rocks, a deep pond with bubble vents, a river and a lava flow running down steps, a campfire, a lava pool, oaks, and a stone cave hall to the south-east (wet ceiling drips, glowing mushrooms, crystals, a skylight). Fly (double tap Space) and swim. Set the time to dusk for fireflies.",
    get spec() {
      return {name: "Waterfall Island", seed: SAMPLE_SEED, mode: "creative", time: 0.3, edits: waterworksEdits(), player: {x: STAGE.x + STAGE_START.x, y: STAGE.y + STAGE_START.y, z: STAGE.z + STAGE_START.z, yaw: STAGE_START.yaw, pitch: STAGE_START.pitch}};
    },
    get subject() { return {at: [STAGE.x + WATERFALL_FOOT[0], STAGE.y + WATERFALL_FOOT[1], STAGE.z + WATERFALL_FOOT[2]], within: WATERFALL_REACH, size: WATERFALL_SIZE}; }, // the fall the start looks at
  },
  {
    id: "fireflies", place: "flats", name: "Firefly Dusk", icon: "mdi:star-four-points", blurb: "Clover Flats as the light fades: small square lights drift in loose swarms near the ground and blink on and off. Wait for night, or walk to a bog or a wood.",
    spec: {name: "Firefly Dusk", seed: SAMPLE_SEED, mode: "survival", time: 0.52, give: WANDERER_KIT, wear: HIDE_WEAR, player: startOf("fireflies")},
    subject: VIEWS.fireflies.subject,
  },
  {
    id: "zombies", name: "Zombie Night", icon: "mdi:grave-stone", blurb: "Late night on Rust Mesa. Zombies come out of the dark: slow, weak and groaning, and a nightkite may dive at you from the front. Keep to a torch, or wait for sunrise and watch the zombies burn. Some wear a pail on their head, and the pail keeps the sun off.",
    spec: {name: "Zombie Night", seed: SAMPLE_SEED, mode: "survival", time: ZOMBIE_NIGHT_TIME, give: ZOMBIE_KIT, wear: HIDE_WEAR, player: startOf("zombies")},
    subject: VIEWS.zombies.subject,
  },
  {
    id: "ember", place: "ember", name: "Crystal Cave with Lava", icon: "mdi:fire", blurb: "A cave of crystals and orange stalactites with small lava pools and slag mites. Two water buckets turn lava into stone.",
    spec: {name: "Crystal Cave with Lava", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: [...EXPEDITION_KIT, ["water_pail", 2]], wear: CAVE_WEAR, player: startOf("ember")},
    subject: VIEWS.ember.subject,
  },
  {
    id: "hollow", place: "hollow", name: "Mushroom Hollow", icon: "mdi:mushroom", blurb: "Midnight in Moonspore Fen: blue-violet turf, giant glowing mushroom trees, spore light and mushroom creatures. Caves below hold more.",
    spec: {name: "Mushroom Hollow", seed: SAMPLE_SEED, mode: "survival", time: 0.75, give: EXPEDITION_KIT, wear: CAVE_WEAR, player: startOf("hollow")},
    subject: VIEWS.hollow.subject,
  },
  {
    id: "crystals", place: "crystals", name: "Crystal Caves", icon: "mdi:diamond-stone", blurb: "A cave of glowing crystal clusters in six colours, with geodes in the rock and glints in the air. Light a torch and mine a shard.",
    spec: {name: "Crystal Caves", seed: SAMPLE_SEED, mode: "survival", time: 0.25, give: EXPEDITION_KIT, wear: CAVE_WEAR, player: startOf("crystals")},
    subject: VIEWS.crystals.subject,
  },
  {
    id: "keep", place: "keep", name: "The Castle", icon: "mdi:castle", blurb: "Vesper Keep at dusk: a great curtain wall and towers, a hall, and three dungeon floors below with locked doors, spike traps, cells, a library and a boss. You hold two brass keys.",
    spec: {name: "The Castle", seed: SAMPLE_SEED, mode: "survival", time: 0.55, give: KEEP_KIT, wear: CAVE_WEAR, player: startOf("keep")},
    subject: VIEWS.keep.subject,
  },
  {
    id: "ages", place: "ages", name: "Library of Ages", icon: "mdi:book-open-page-variant", blurb: "A hall of linking books at midday. Read a book on its lectern, press your hand to the picture, and step into another Age. Your pack holds a copy of each book.",
    spec: {name: "Library of Ages", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: AGES_KIT, player: startOf("ages")},
    subject: VIEWS.ages.subject,
  },
  {
    id: "wanderer", place: "wanderer", name: "Wanderer", icon: "mdi:map-marker-star", blurb: "A walk with nothing to do. Open Places (Demos menu or /places) and go to a swing on a cliff, a note trail, a wizard's tower or a hidden door. Right click an empty hand on almost anything to look closer.",
    spec: {name: "Wanderer", seed: SAMPLE_SEED, mode: "survival", time: MORNING_WALK, give: WANDERER_KIT, wear: HIDE_WEAR, player: startOf("wanderer")},
    subject: VIEWS.wanderer.subject,
  },
  {
    id: "sunset", place: "sunset", name: "Sunset Swing", icon: "mdi:weather-sunset", blurb: "A swing on a cliff at sunset. Sit on it with right click and watch the sun go down over the water.",
    spec: {name: "Sunset Swing", seed: SAMPLE_SEED, mode: "survival", time: GOLDEN_HOUR, give: WANDERER_KIT, wear: HIDE_WEAR, player: startOf("sunset")},
    subject: VIEWS.sunset.subject,
  },
  {
    id: "wizards", place: "wizards", name: "Wizard Tower and Observatory", icon: "mdi:wizard-hat", blurb: "A crooked mossy tower and a brass observatory. The wizards work with light: talk to them, run their errands, take a spell.",
    spec: {name: "Wizard Tower and Observatory", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: WANDERER_KIT, wear: HIDE_WEAR, player: startOf("wizards")},
    subject: VIEWS.wizards.subject,
  },
  {
    id: "trail", place: "trail", name: "Note Trail", icon: "mdi:script-text", blurb: "A note on a post leads to another and another across the hills, and the last one leads to a person. Read them in order.",
    spec: {name: "Note Trail", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: WANDERER_KIT, wear: HIDE_WEAR, player: startOf("trail")},
    subject: VIEWS.trail.subject,
  },
  {
    id: "mine", place: "mine", name: "Brightpick Mine", icon: "mdi:pickaxe", blurb: "An old timber mine under the hills: take the shaft below the headframe, follow the rails past ore carts and crates, cross the cutting on its trestles.",
    spec: {name: "Brightpick Mine", seed: SAMPLE_SEED, mode: "survival", time: 0.25, give: EXPEDITION_KIT, wear: CAVE_WEAR, player: startOf("mine")},
    subject: VIEWS.mine.subject,
  },
  {
    id: "lattice", place: "lattice", name: "Underground Station", icon: "mdi:hexagon-multiple", blurb: "A vast sealed station of graphite hull deep in the rock: long lit corridors, trenches, halls, a control room and a round reactor shaft. Sentinels and drones guard it.",
    spec: {name: "Underground Station", seed: SAMPLE_SEED, mode: "survival", time: 0.25, give: EXPEDITION_KIT, wear: CAVE_WEAR, player: startOf("lattice")},
    subject: VIEWS.lattice.subject,
  },
  {
    // the spawn point comes from the world's own terrain (the nearest tethered island's chain), so a lazy `spec` is read when the demo starts
    id: "skyisland", place: "skyisland", name: "Sky Island", icon: "mdi:island", blurb: "A town on an island in the sky, held down by huge chains. Climb a chain link by link, walk the swaying town, then cut the chains and ride the island away.",
    get spec() {
      return {name: "Sky Island", seed: SAMPLE_SEED, mode: "survival", time: 0.22, give: SKY_ISLAND_KIT, wear: HIDE_WEAR, player: skyIslandStart().player};
    },
    get subject() { return skyIslandStart().subject; },
  },
  {
    id: "airship", place: "airship", name: "Airship", icon: "mdi:airballoon", blurb: "A steampunk airship hovers over a meadow. Step aboard, right click the helm at the stern, and fly: W and S, A and D to turn, Space up, Shift down.",
    get spec() {
      const at = airshipSpot(SAMPLE_SEED);
      return {name: "Airship", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: SKY_ISLAND_KIT, wear: HIDE_WEAR, airship: at.ship, player: at.player};
    },
    subject: {open: true}, // the start is built or chosen at run time: the checker asks for a clear view ahead
  },
  {
    id: "storm", place: "flats", name: "Storm Front", icon: "mdi:weather-lightning-rainy", blurb: "Clover Flats under a clear afternoon sky, and a storm coming over the horizon: dark clouds, rain shafts, lightning, thunder that arrives late. Walk toward it or wait for it. Type /weather to change the sky.",
    spec: {name: "Storm Front", seed: SAMPLE_SEED, mode: "survival", time: 0.4, give: WANDERER_KIT, wear: HIDE_WEAR, weather: {go: "front"}, player: startOf("storm")},
    subject: VIEWS.storm.subject,
  },
  {
    id: "blizzard", place: "blizzard", name: "Blizzard", icon: "mdi:weather-snowy-heavy", blurb: "Frostbite Shelf in a whiteout: wind, flakes you can hardly see through, snow that piles up under your feet. Type /weather clear when you have had enough.",
    spec: {name: "Blizzard", seed: SAMPLE_SEED, mode: "survival", time: 0.2, give: TRAVELLER_KIT, wear: HIDE_WEAR, weather: {go: "blizzard"}, player: startOf("blizzard")},
    subject: VIEWS.blizzard.subject,
  },
  {
    id: "tornado", place: "tornado", name: "Tornado", icon: "mdi:weather-tornado", blurb: "Open Clover Flats under a clear sky. A storm comes in and a tornado comes down out of it a little way ahead. It pulls, lifts and throws you, creatures and loose items; it breaks no block, and a fall after a throw hurts like any fall. Tornadoes only form over Clover Flats and Tawny Plains, and they die out at the edge of that country. Walk away from it, or get behind a wall.",
    spec: {name: "Tornado", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: WANDERER_KIT, wear: HIDE_WEAR, weather: {go: "tornado"}, player: startOf("tornado")},
    subject: VIEWS.tornado.subject,
  },
  {
    id: "supercell", place: "supercell", name: "Severe Thunderstorm", icon: "mdi:weather-lightning", blurb: "Open grass country, and a supercell rolls in: a huge dark storm with heavy rain, strong wind and a lot of lightning. Severe storms only form over Clover Flats and Tawny Plains. Stand under a roof to be out of the rain.",
    spec: {name: "Severe Thunderstorm", seed: SAMPLE_SEED, mode: "survival", time: 0.4, give: WANDERER_KIT, wear: HIDE_WEAR, weather: {go: "supercell"}, player: startOf("supercell")},
    subject: VIEWS.supercell.subject,
  },
  {
    id: "sandstorm", place: "sandstorm", name: "Sandstorm", icon: "mdi:weather-windy", blurb: "The Salt Dunes in a dust storm: a tan sky, the sun gone dim, sand in the air. Sandstorms only blow over dry country like this.",
    spec: {name: "Sandstorm", seed: SAMPLE_SEED, mode: "survival", time: 0.2, give: TRAVELLER_KIT, wear: HIDE_WEAR, weather: {go: "sand"}, player: startOf("sandstorm")},
    subject: VIEWS.sandstorm.subject,
  },
  {
    id: "music", place: "flats", name: "Music Walk", icon: "mdi:music-box", blurb: "Clover Flats on a bright morning. The music follows the place, the hour, the weather and danger: walk into snow, sand, a cave or a town and it changes. You carry music boxes: right click one to record the music of where you stand.",
    spec: {name: "Music Walk", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: MUSIC_KIT, wear: HIDE_WEAR, player: startOf("music")},
    subject: VIEWS.music.subject,
  },
  {
    id: "army_camp", place: "army_camp", name: "Army Camp", icon: "mdi:tank", blurb: "A fenced army camp: watch towers, barracks, an armoury of locked crates (the Armoury Key is in your pack), a hangar with a tank and a jeep. Press C at a vehicle to get in; click to shoot, X to reload.",
    get spec() { return {name: "Army Camp", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: MILITARY_KIT, wear: ARMY_WEAR, player: militaryStart("military:army_camp").player}; },
    get subject() { return militaryStart("military:army_camp").subject; },
  },
  {
    id: "police_station", place: "police_station", name: "Police Station", icon: "mdi:police-badge", blurb: "A police station with cells, an evidence room and patrol cars in the lot. Loot it, shoot at the targets, drive a patrol car (L for the siren).",
    get spec() { return {name: "Police Station", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: MILITARY_KIT, wear: ARMY_WEAR, player: militaryStart("military:police_station").player}; },
    get subject() { return militaryStart("military:police_station").subject; },
  },
  {
    id: "coaster_park", place: "coaster_park", name: "Coaster Park", icon: "mdi:ferris-wheel", blurb: "A fenced theme park with a gate, strings of lights, a roller coaster (chain lift, big drop, a loop and a corkscrew), a Ferris wheel, a carousel, bumper cars and three fairground games with prizes. Right click the coaster's track at the station to get in; Shift gets you out.",
    spec: {name: "Coaster Park", seed: SAMPLE_SEED, mode: "survival", time: 0.42, give: [["gnome_coin", 6], ["trail_loaf", 4], ["torch", 8]], wear: HIDE_WEAR, player: startOf("coaster_park")},
    subject: VIEWS.coaster_park.subject,
  },
  {
    id: "test_facility", name: "Test Facility", icon: "mdi:flask-outline", blurb: "A mossy ruin in the green with a lift down to nine test chambers: take the Portal Gun from its pedestal, open portals on white panels, carry cubes, cross light bridges, turn mirrors. An overseer called SADOS talks you through, mostly.",
    spec: {name: "Test Facility", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: LAB_KIT, wear: COPPER_WEAR, extras: [{kind: "testlab", x: LAB_SITE[0], z: LAB_SITE[1]}], player: startOf("test_facility")},
    subject: VIEWS.test_facility.subject,
  },
  {
    id: "portal_shrine", name: "Portal Shrine", icon: "mdi:gate", blurb: "An old stone arch on a paved plaza, a lit plinth, and small folk kneeling round it. Walk up to the arch (or use it, or shoot it) and it opens a portal to a pedestal on another world. Step through; the folk there kneel to their own portal and look up when you land.",
    get spec() { return {name: "Portal Shrine", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: [["portal_gun", 1], ...TRAVELLER_KIT], wear: HIDE_WEAR, player: militaryStart("portal_shrine").player}; },
    get subject() { return militaryStart("portal_shrine").subject; },
  },
  {
    id: "light_garden", name: "Mirror Puzzle Garden", icon: "mdi:mirror-variant", blurb: "A rare garden of tall stone towers: one holds a lantern, the rest hold mirrors turned the wrong way. Climb the spiral stair of a tower, or turn the crank at its foot (right click; sneak turns it back), until the beam reaches every lamp. The plaza behind it gives something back, and the robed Keepers kneeling there tell you the garden's story.",
    get spec() { return {name: "Mirror Puzzle Garden", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: TRAVELLER_KIT, wear: HIDE_WEAR, player: militaryStart("light_garden").player}; },
    get subject() { return militaryStart("light_garden").subject; },
  },
  {
    id: "deep_mine_line", place: "deep_mine_line", name: "Deep Mine Line", icon: "mdi:train-car", blurb: "The surface station of a mine-cart line that runs down a long decline into the Brightpick Mine, with a switch to a side drift. Right click any rail to hop in; W pushes, S brakes, A and D (or look left and right) choose at a junction, Shift hops out. You carry rails to lay your own.",
    spec: {name: "Deep Mine Line", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: RAIL_KIT, wear: RAIL_WEAR, player: startOf("deep_mine_line")},
    subject: VIEWS.deep_mine_line.subject,
  },
  {
    id: "underworld", place: "underworld", name: "Down to the Underworld", icon: "mdi:volcano", blurb: "The bottom of the world, a thousand blocks down: a sea of lava under a roof of basalt, islands of black glass and ash, rib arches of stone, lava falling from above. Glide from island to island, or pour water on the lava to make a path. The layers above are in Places, under The deep.",
    spec: {name: "Down to the Underworld", seed: SAMPLE_SEED, mode: "survival", time: 0.3, give: UNDERWORLD_KIT, wear: CAVE_WEAR, player: startOf("underworld")},
    subject: VIEWS.underworld.subject,
  },
  {
    id: "mountain", place: "mountain", name: "The Great Mountain", icon: "mdi:image-filter-hdr", blurb: "Base camp at the foot of Pilelmuw Peak, a mountain as high as the highest on Earth: almost 9000 blocks from the sea to the top. The trail of steps starts here, with a numbered post every 250 blocks of climb. Far view shows the whole mountain.",
    spec: {name: "The Great Mountain", seed: SAMPLE_SEED, mode: "survival", time: 0.28, give: TRAVELLER_KIT, wear: HIDE_WEAR, player: startOf("mountain")},
    subject: VIEWS.mountain.subject,
  },
  {
    id: "summit", place: "summit", name: "On the Summit", icon: "mdi:flag-triangle", blurb: "Fly over the top of Pilelmuw Peak, 8880 blocks up. The land below reaches to the horizon: turn Far view up in Settings to see farther.",
    spec: {name: "On the Summit", seed: SAMPLE_SEED, mode: "creative", time: 0.28, player: {...startOf("summit"), flying: true}},
    subject: VIEWS.summit.subject,
  },
  {
    id: "combat_range", name: "Combat Range", icon: "mdi:target", blurb: "A firing range with every weapon of the arsenal: a heavy crossbow that nails creatures to trees, a rocket that follows your aim, a skipping mortar, a beam, a charged lance, a gauntlet that lifts and throws, grenades. Targets, creatures behind bars, crates of armour.",
    spec: {name: "Combat Range", seed: SAMPLE_SEED, mode: "survival", time: 0.3, districts: false, build: "combat_range", give: RANGE_KIT, wear: tierSet("crystal")},
    subject: {open: true, length: RANGE_VIEW}, // the range is built at run time around the start (arsenal/range.js)
  },
  {
    id: "people_gallery", name: "People Gallery", icon: "mdi:account-group", blurb: "Every outfit the gnomes wear, in a cage of its own, each with a feminine and a masculine wearer and a sign: farmers, bakers, blacksmiths, soldiers, wizards, a cafe regular, and the rare fair troupe (juggler, acrobat, fire eater, fire dancer, stilt walker, ringmaster, clown). In front, a plaza of ordinary villagers: half women, half men, children and elders, each clan in its own hats.",
    spec: {name: "People Gallery", seed: SAMPLE_SEED, mode: "creative", time: 0.3, districts: false, build: "people_gallery"},
    subject: {open: true, length: GALLERY_VIEW}, // the gallery is built at run time around the start (people/gallery.js)
  },
];

/** Spawn Army demo (summon/runtime.js buildArmy): the eggs to try, in creative mode. A hundred tanks stand in a grid on a flat pad forty blocks ahead. */
const SPAWN_KIT = [["egg_tank", 1], ["egg_zombie", 1], ["egg_fighter", 1], ["egg_gunboat", 1], ["egg_cow", 1]];
/** Blocks of clear view ahead of the Spawn Army start (the army is made at run time, 40 blocks ahead). */
const SPAWN_VIEW = 3;
const SUMMON_DEMOS = [{
  id: "spawn_army", name: "Spawn Army", icon: "mdi:tank", blurb: "A hundred tanks stand in a grid on a flat field ahead of you. You are in creative mode with spawn eggs in the hotbar: right click the ground to make more, set how many, the formation and the team in the Spawn tab of the pack (E), or type /summon tank 50 ring enemy.",
  spec: {name: "Spawn Army", seed: SAMPLE_SEED, mode: "creative", time: 0.3, districts: false, build: "spawn_army", give: SPAWN_KIT},
  subject: {open: true, length: SPAWN_VIEW}, // the field is built at run time around the start (summon/runtime.js)
}];

/**
 * The Demos menu's sections, in menu order: [section name, demos]. Every demo is in exactly one (tests/demo_groups.mjs).
 * Each other list comes from the module that owns it.
 */
export const DEMO_GROUPS = [
  ["Main world", [...HOME_DEMOS, ...CALM_PLACE_DEMOS, ...AIRPORT_DEMOS]],
  ["Big structures", [...UNDERMERE_DEMOS, ...SILO_DEMOS, ...SHIP_DEMOS, ...ANNEX_DEMOS, ...GIANT_DEMOS, ...KYOTO_DEMOS, ...TOKYO_DEMOS]], // the big structures of the tall world (vast/)
  ["Backrooms and other levels", LIMINAL_DEMOS], // the Yellow Rooms, the field stair mall, the levels (liminal/)
  ["The Tardis", TARDIS_DEMOS], // a police box on the grass whose door opens onto a bigger inside, and the console room itself (tardis/)
  ["Danger zones and dungeons", [...BESTIARY_DEMOS, ...DINO_DEMOS, ...VAMPIRE_DEMOS, ...DUNGEON_DEMOS, ...PLACE_DEMOS]], // safari, bandit camp, pirate cove, dragon crag, Dinosaur Valley, the vampire castle, a dungeon of each kind
  ["Adventure worlds", [...LOWTIDE_DEMOS, ...CINDER_DEMOS, ...AMATERIA_DEMOS, ...FRONTIER_DEMOS]], // Low Tide (the sea drains and returns), the Cinderlands, Amateria (a Myst-style Age), the Frontier (a pre-simulated economy: frontier/world/)
  ["The Front", [...FRONT_DEMOS, ...FLEET_DEMOS]], // a military campaign, one demo per mission (front/demos.js)
  ["Space", SPACE_DEMOS], // spaceships, the Moon, cube worlds (space/demos.js)
  ["Buddies and the arena", [...BUDDY_DEMOS, ...ARENA_DEMOS]], // the Buddy Meadow and the gyms, the Tank Arena
  ["Magic", MAGIC_DEMOS], // a practice pad for the wand, the staff and the starter spells (magic/demos.js)
  ["Summoning", SUMMON_DEMOS], // spawn eggs and /summon: an army on a field (summon/)
  ["Villages", VILLAGE_DEMOS], // one village of each style (structures/villages/demos.js)
  ["Roller coasters", COASTER_DEMOS], // one great coaster of each style, started at its station (coasters/demos.js)
  ["Funfairs", FUNFAIR_DEMOS], // a funfair of each theme, started outside its gate (funfair/demos.js)
  ["Las Vegas", LUCKY_DEMOS], // Las Vegas (the Lucky Mile in the code): the desert gambling strip and the Grand Tick resort (luckymile/)
  ["Shops and stalls", SHOP_DEMOS], // the Shopfront Street: a front of every shop kind and fair role (shops/demos.js)
  ["Underground", [...UNDERGROUND_DEMOS, GLOWWORM_DEMO, FALLS_DEMO, ...NOOK_DEMOS, ...NOOK2_DEMOS, ...FOLK_DEMOS]], // one demo per underground biome, the Glowworm Cave, the nooks, a camp of the cave folk (deep/)
];

/** Every demo, in menu order. */
export const DEMOS = DEMO_GROUPS.flatMap(([, demos]) => demos);
