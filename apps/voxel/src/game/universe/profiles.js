/**
 * World Profiles: the ONE answer to "may this kind of thing appear in this world?". Every system that brings content into a world (structure planners, the Places
 * menu, creature spawns, props, ambient sounds, music, weather, shops, banners, loot) asks `allows(worldId, kind)` at its single entry point, instead of checking
 * for a world of its own (`gen.age`, `lifeless`, `W.id === "moon"`, `g.ages?.id` were all such checks, one per system, and every system that forgot one leaked
 * home-world content into the Moon, the cube worlds and the Ages: owner msg 280, agents/reports/profiles-280.md).
 *
 * The rule: the home world allows everything (it is the id check `worldId === HOME`, so its behaviour is exactly what it was). Every other world has an ALLOW-LIST and
 * the default is DENY. A kind that no profile lists does not appear in any non-home world, so a new feature cannot leak. A kind is named `category:name`
 * (`structure:themepark`, `creature:dustleaper`, `sound:birds`); `DECLARED` lists every kind that exists, and tests/profiles.mjs fails when a registry holds a kind
 * that is not declared there, so a new feature must say which worlds it appears in.
 *
 * To add a kind: put its name in `DECLARED`, then add it to the profile of each world it belongs in (`list("category", "name name")`). Nothing else.
 *
 * Categories and where each is asked (the entry point):
 *   structure  structures.js `planAt` (every natural plan, so the Places menu, theme park runtime, vignettes, finds and inspect all see none); forced requests; the
 *              world's own generator features (pillar, landing pad, pedestal, great crater, Shackleton, station)
 *   landmark   the five great places (landmarks/sites.js): the Places rows `landmark:*`
 *   place      places.js `placeAllowed`: a Places row names what it needs (`needs`, default `place:<row id>`); the menu hides the rows that are not allowed
 *   prop       finds/index.js `takeProps`: the records a generator drops (people, machines, signs, worshippers)
 *   creature   mobs.js `Mobs.mayLive`: random spawns, spawn points, bestiary herds
 *   sound      sound/index.js: the random events (`birds`...) and the ambience beds (`bed_wind`...)
 *   music      music/index.js: the theme of a place; a denied theme becomes the world's first music entry
 *   weather    weather/index.js `active` (`weather:system`) and the states (`weather:rain`...)
 *   shop       mobs.js spawn points that carry a shop
 *   banner     bestiary/zones.js `zoneAt`: the danger zone banner and rating
 *   loot       game.js `lootTable`: a denied table gives an empty crate
 *   festival   finds/festive/lanterns.js: the lantern release of a festival night (`festival:lanterns`); it only happens at the towns of the home world, so it is declared and allowed nowhere else
 *   sky        game.js draw: the sky events of skyevents.js (`sky:meteors`, `sky:eclipse`) are passed to the renderer only where allowed
 * Flags (`profileOf(id).flags`): atmosphere (air or none), gravity (1 = home), dayLength (seconds of one day, 0 = no day).
 *
 * Plain data only (no DOM, no three.js): the main bundle, the world workers and the node tests import it.
 */
import {CUBE_WORLDS, STATION} from "../space/worlds.js";
import {FRONT_KIND_NAMES} from "../front/loadouts.js";
import {FRONT_TABLES} from "../front/loot.js";
import {PLACE_THEME_IDS, FRONT_THEMES} from "../music/places.js";

/** The id of the home world. The home world allows every kind. */
export const HOME = "home";
/** Seconds of one game day at the home world (game.js DAY_SECONDS). */
const HOME_DAY = 720;

/**
 * Pure function. Kind names of one category as full kind strings.
 * @example kinds("creature", "dog  cat") // ["creature:dog", "creature:cat"]
 */
export const kinds = (category, names) => names.split(/\s+/).filter(Boolean).map(name => `${category}:${name}`);

/** Pure function. The kinds of several (category, names) pairs, in one list. @example list(["sound", "birds"], ["music", "age"]) // ["sound:birds", "music:age"] */
const list = (...pairs) => pairs.flatMap(([category, names]) => kinds(category, names));

/**
 * Every kind that exists, by category. A registry that holds a kind not listed here fails tests/profiles.mjs: declare it, then allow it in the worlds that get it.
 * Kinds listed here and in no non-home profile appear in the home world only.
 */
export const DECLARED = {
  // the natural kinds of structures/kinds.js, then what a cube world's own generator draws (space/terrain.js, space/pillars.js, space/orbital.js)
  structure: kinds("structure", `blight outbreak village tower ruin bridge shrine city town road lshrine farm camp homestead library undermere keep mine mineshaft deepmine lattice wonder vault works army_camp
    police_station gun_shop checkpoint vignette secret story wizard testlab bandit_camp pirate_cove dragon_crag safari portal_shrine gate_ruin beacon wild landmark landmark_mountain railline
    deepline giantland dinoland themepark funfair shopfronts greatcoaster underworld pier pillar landing_pad portal_pedestal great_crater shackleton station yard_outfitter vampire_castle gate_site superisland stormwork luckymile airport kyoto tokyo`), // gate_site: the ring gate ruin a cube world draws itself (space/gatesite.js; the home planner's own is gate_ruin: never allow that one outside home, it plans a ghost); yard_outfitter: the Space Outfitter beside the home world's launch yard (space/outfitter.js, asked by space/launch.js)
  landmark: kinds("landmark", "mountain canyon harbour house occupied"),
  // prop records of a column (finds/index.js takeProps) and the prop kinds of finds/propkinds.js
  prop: kinds("prop", `poi route farmer worshipper portal_shrine beacon_site sign_text part sails wheel gear piston belt cart boat banner kinetic garland night_stall homestead bestiary_site
    textplane ferry ember_tower vehicle ledgerboard tardis_box tardis_rotor tardis_scanner tardis_door`),
  creature: kinds("creature", `doctor schoolteacher k9 patchwork gnome fluffback puddlehop waddler glowmoth mite sporeling boulderback dog cat sheep goat horse deer finch fish butterfly firefly buddy_dummy
    buddy_trainer_meadow buddy_trainer_dino buddy_trainer_glass buddy_trainer_glass_leader buddy_trainer_frost buddy_trainer_frost_leader buddy_trainer_forge buddy_trainer_forge_leader
    buddy_trainer_lantern buddy_trainer_lantern_leader lily_moth ember_elk slag_grub column_adder glowsnail puffcap mycelid sporedrifter glintswarm geodebrute prismeye shardhopper hollowarmor cellghost chestmimic
    pagefly jailer wickimp gloombat mudmaw dripfang magmaleaper cavefin snarevine sentinel wardrone zombie nightkite vesper mycora geodeheart moss_colossus scarab_matriarch drowned_matron forge_warden gale_herald rime_stag ore_maw bastion_marshal culvert_behemoth gate_knight cask_brute hex_caster hollow_king lt_mudlark lt_moored
    lt_stiltwalker giraffe elephant zebra lion hippo rhino flamingo meerkat penguin whale manta turtle jellyfish shark crab squid dolphin stingray flyingfish seal otter anglerfish narwhal whiskerfish rillfin sprigling cinderkit
    cragling gustling rimeling sparkhop duskmote glintfawn bogbelly drakeling ashwing cinder_dragon orc elf bandit bandit_slinger bandit_chief bandit_gunman bandit_rifleman pirate
    pirate_gunner pirate_captain parrot pig cow ox chicken llama duck rabbit fox wolf bear boar moose frog mouse bee trout crow gull hawk owl ash_ox dune_worm fire_minnow cinder_hopper ash_wraith lava_skate crust_crawler
    magma_eel fire_elemental glass_shrimp pearl_clam glimmer_pike moray cave_angler litter_beetle root_snare orebeetle packrat ledge_goat lick_hog salt_scorpion capback glow_hare dusk_owl hang_sloth cap_jelly pale_frog cave_crawler dusk_stalker bruntusk delver_worm gloam_slug bone_warden heartwood_warden temple_guardian stone_guardian rib_warden cinder_bat glass_skink glass_scorpion salt_golem silk_matron spiderling giant_spider thread_spider slagheart prism_golem drowned_archivist drowned_bishop frost_hulk cinder_colossus hollow_cultist skeleton necromancer giant_trilobite rime_lurker frost_wisp sluice_crab crystal_gardener rockjaw brass_sentry clockwork_warden
    spk_faceless spk_greeter spk_grin spk_hound spk_pipe vampire_thrall vampire vampire_lord dustleaper dustwisp gritback cheesebot giant_reader giant_shepherd golden_goose
    cn_crawler cn_wisp cn_wretch cn_grazer moonman ocelot lynx leopard marine ${FRONT_KIND_NAMES().join(" ")}
    glowworm_queen maze_keeper
    jumping_spider wolf_spider spitting_spider cave_spider hornet spore_balloon
    moon_guard rock_miner crater_warden
    longneck threehorn plateback duckbill tyrant raptor pteranodon plesiosaur ankylosaur spinosaur dilophosaur compsognathus mammoth sabretooth dragonfly ammonite dinoegg pachycephalosaur carnotaurus quetzalcoatlus mosasaur
    runner brute spitter bloater armored rot_pig rot_cow rot_sheep rot_wolf rot_goat rot_ox rot_boar rot_fox glimmerling plasmaspitter voidjelly`), // runner to rot_wolf: the plague zombies and rotted animals (plague/zombies.js), home only; longneck to plesiosaur: Dinosaur Valley (dinosaurs/creatures.js); marine: the carrier's crew (fleet/marines.js); cn_*: the Cinderlands (worlds/cinder/creatures.js); moonman: the visitor of meteor storms (meteors/creatures.js); fr_*: the Front's soldiers (front/loadouts.js)
  // the random events and the ambience beds of sound/index.js
  sound: kinds("sound", "birds frogs owls gulls waves drips rumbles roofRain leafRain thunder gusts bed_wind bed_water bed_lava bed_cave bed_night bed_rain"),
  music: kinds("music", `title meadow forest snow desert ocean swamp mushroom crystal cave deep castle dungeon glassCity town age sky mountain storm boss fireworks underworld
    ${PLACE_THEME_IDS.join(" ")}`), // the last line: the themes of the new places (music/places.js)
  weather: kinds("weather", "system clear cloudy drizzle rain heavy storm snow blizzard fog sand"),
  shop: kinds("shop", `potion candy provisions butcher fishmonger greengrocer weaponsmith armourer bookshop linking pets garden jeweller tailor furnishing music curio tavern pawn spaceoutfit boatshop vet bakery lamps outfitter smith maps toys grocer gadgets cartographer banker nook_seating nook_beds nook_storage nook_tables nook_kitchen nook_lights
    clinic nook_green nook_home nook_bath nook_market nook_warehouse nook_cafe nook_checkout gunsmith armory night_lights night_herbs night_curios night_stars caravan fen_hermit mine_buyer cap_cutter beekeeper orchard_keeper folk_lantern_keeper folk_fire_keeper folk_spire_smith folk_mole_miner folk_crystal_tuner folk_fossil_hunter folk_deep_trader folk_librarian folk_potter folk_bath_keeper airport_cafe airport_gifts airport_pilot airport_crew airport_tower`),
  banner: kinds("banner", "danger_zone region_name"),
  // the events of skyevents.js: shooting stars and showers, solar and lunar eclipses
  sky: kinds("sky", "meteors eclipse meteor_storm"), // meteor_storm: the rare falling-rock storms of meteors/ (home only: default deny elsewhere)
  festival: kinds("festival", "lanterns"),
  loot: kinds("loot", `lunar_cache crate vault urn household pantry flatpack none keep keep_key keep_treasure footlocker glovebox ammo gun_rack shop police desk keybox armoury depot
    backrooms_reel backrooms_outpost dungeon_1 dungeon_2 dungeon_key dungeon_3 moon_sample treasure glider_rack pirate_haul vampire_crypt cinder_keep front_supply front_mess front_cache front_armoury front_heavy front_officer hoard maze_cache cocoon cocoon_victim pharaoh bandit_stash smuggler cult dig_site picnic potter_pot wild_camp wild_wreck wild_ruin wild_ship giant_rest giant_throne shelf_house shelf_school shelf_study shelf_library clockwork_vault cathedral_relics chapel_offerings ossuary_hoard`), // pirate_haul: a wrecked raider's canister in the belt (space/piratesloot.js), taken from no block: home only
};
// A Places row is declared by its own id (`place:<id>`, or the `needs` it names), so there is no list of them here: a row nobody lists is home only.

/** Pure function. Whether a kind string is declared. @example isDeclared("structure:village") // true */
export const isDeclared = kind => Object.values(DECLARED).some(names => names.includes(kind)) || kind.startsWith("place:");

/** The Places rows of the Moon's hardware sites (space/places.js, one per kind of space/moonsites.js): they travel, so every belt world lists them. */
const MOON_SITE_ROWS = "space:moon_lander space:moon_probe space:moon_derelict space:moon_dish space:moon_solar space:moon_capsule space:moon_rover";

/** What every cube world's own generator draws (space/terrain.js, space/pillars.js) and the Places rows that travel between belt worlds (space/places.js, universe/belt.js). */
const CUBE_BASE = list(["structure", "pillar landing_pad portal_pedestal gate_site"], ["music", "age"],
  ["place", `space:gate_site space:edge space:pillar space:moon space:shackleton space:station atlas:moon atlas:cube_edge atlas:world_pillar atlas:station atlas:launch_yard ${MOON_SITE_ROWS}`]);

/** Home flags: air, standard gravity, a day of HOME_DAY seconds. */
const HOME_FLAGS = {atmosphere: true, gravity: 1, dayLength: HOME_DAY};

/**
 * Pure function. One profile: {id, name, flags, allow (Set of kind strings), order (the same kinds in the order given: the first music entry is the world's default theme)}.
 *
 * @param {string} id @param {string} name @param {{atmosphere: boolean, gravity: number, dayLength: number}} flags @param {string[]} allowed - kind strings
 * @example profile("moon", "The Moon", HOME_FLAGS, ["creature:gritback"]).allow.has("creature:gritback") // true
 */
const profile = (id, name, flags, allowed) => ({id, name, flags, allow: new Set([...allowed, HOME_ROW]), order: allowed});

/** The Warp row "Back to the main world" (universe/index.js): every world other than home lists it, so no world is a dead end. */
export const HOME_ROW = "place:universe:home";

/** Pure function. The flags of a cube world's catalog row. @example cubeFlags(CUBE_WORLDS[0]).atmosphere // false (the Moon) */
const cubeFlags = w => ({atmosphere: !!w.atmosphere, gravity: w.gravity, dayLength: HOME_DAY / w.look.rate});

/**
 * The cube worlds. Content that is not listed does not appear. The cube generator draws no natural structure (it has its own features), so no `structure:` kind of the
 * home planners is allowed here: a theme park, a village or a mirror post on the Moon is a bug.
 */
const CUBE_EXTRA = {
  // no air: no weather, no wind, no birds, no gnomes. Its own creatures (space/creatures.js) and the hardware moon275 adds (probes, robots) are listed here.
  moon: list(["structure", "great_crater shackleton"], ["creature", "dustleaper dustwisp gritback cheesebot glimmerling plasmaspitter voidjelly"], ["prop", "vehicle"], ["loot", "moon_sample lunar_cache"]),
  // gardens, orchards, bees and the folk who tend them
  garden: list(["sky", "meteors eclipse"], ["creature", "butterfly bee firefly finch rabbit deer sheep fluffback puddlehop fish glimmerling plasmaspitter voidjelly"], ["sound", "birds owls frogs gusts bed_wind bed_night bed_water bed_rain roofRain leafRain"],
    ["prop", "worshipper"], ["weather", "system clear cloudy drizzle rain heavy storm snow blizzard fog sand"]), // every weather: its faces are meadow, wood, plains, pine (snow) and desert (dust)
  // islands, docks, reefs and lighthouses: sea birds, shore creatures, surf
  tide: list(["sky", "meteors eclipse"], ["creature", "fish crab turtle dolphin gull finch waddler puddlehop butterfly firefly jellyfish squid manta glimmerling plasmaspitter voidjelly"], ["sound", "birds gulls waves gusts bed_wind bed_water bed_rain roofRain leafRain"],
    ["prop", "worshipper"], ["weather", "system clear cloudy drizzle rain heavy storm fog"]), // a warm sea: rain, storms and sea fog; no snow, no dust
  // volcano, forges, glass works and lava: ash creatures, rumbling, the lava bed
  ember: list(["sky", "meteors eclipse"], ["creature", "boulderback magmaleaper cinderkit ash_ox ashwing magma_eel fire_minnow cinder_hopper ash_wraith lava_skate glass_shrimp glimmerling plasmaspitter voidjelly"], ["sound", "rumbles drips bed_lava bed_cave bed_wind"],
    ["prop", "worshipper"], ["weather", "system clear cloudy sand"]), // black rock and a forge sky: no rain falls, dust storms blow
  // ice, glaciers, cabins and aurora: cold creatures, wind
  frost: list(["sky", "meteors eclipse"], ["creature", "waddler penguin rimeling fluffback goat deer boulderback fish fox bear glimmerling plasmaspitter voidjelly"], ["sound", "gusts owls bed_wind"],
    ["prop", "worshipper"], ["weather", "system clear cloudy snow blizzard fog"]), // everything that falls is snow
  // dunes, canyons, salt and an oasis: desert and savanna creatures, dust storms
  dust: list(["sky", "meteors eclipse"], ["creature", "puddlehop goat boulderback horse finch butterfly sheep glimmerling plasmaspitter voidjelly"], ["sound", "gusts bed_wind bed_night owls"],
    ["prop", "worshipper"], ["weather", "system clear cloudy sand"]), // dry: no rain falls, dust storms blow
  // spore meadows, glow marsh and toadcap woods: mushroom and bog creatures, fireflies, mist
  glow: list(["sky", "meteors eclipse"], ["creature", "sporeling puddlehop firefly glowmoth finch butterfly glimmerling plasmaspitter voidjelly"], ["sound", "frogs gusts bed_wind bed_night bed_water bed_rain roofRain leafRain"],
    ["prop", "worshipper"], ["weather", "system clear cloudy drizzle rain fog"]),
  // grey pines, fens and basalt crags under thick cloud: cold-country creatures, rain and storms
  titan: list(["sky", "meteors eclipse"], ["creature", "deer dog goat boulderback finch puddlehop glimmerling plasmaspitter voidjelly"], ["sound", "owls gusts thunder bed_wind bed_rain roofRain leafRain"],
    ["prop", "worshipper"], ["weather", "system clear cloudy drizzle rain heavy storm fog"]),
};

/** The Orbital Station: only the station (no wild creatures, no weather, no sky sounds). Its generator and the crew's visits are the content, and the keeper of the store room: a gnome who runs the Space Outfitter's stock (space/orbital.js). */
const STATION_ALLOW = list(["structure", "station"], ["music", "age"], ["creature", "gnome"], ["shop", "spaceoutfit"],
  ["place", `space:gate_site space:edge space:pillar space:moon space:shackleton space:station atlas:moon atlas:cube_edge atlas:world_pillar atlas:station atlas:launch_yard ${MOON_SITE_ROWS}`]);

/** Flags of every Age: air, standard gravity, the home day (an Age's look may stop or slow it; the sky code reads the catalog row). */
const AGE_FLAGS = HOME_FLAGS;

/** The loot tables of the Backrooms survey's boxes (liminal/survey/loot.js): every Backrooms level holds them. */
const SURVEY_LOOT = "backrooms_reel backrooms_outpost";

/** The Places rows of the other Backrooms levels, by `<level>:<key>` (the rows are in liminal/levels/<level>/index.js). */
const CHASM_ROWS = "chasm:terrace chasm:catwalk chasm:slabdoor chasm:hall chasm:windows chasm:courtyard chasm:household chasm:darkhall chasm:fire";
const STACKS_ROWS = "stacks:bottom stacks:tower stacks:roof stacks:atrium stacks:bridge stacks:archipelago stacks:hall stacks:upside";
const HOTEL_ROWS = "hotel:lobby hotel:atrium hotel:top hotel:ballroom hotel:pool hotel:bank hotel:shaft hotel:boiler";

/** The Places rows of the Utility Halls, by `utility:<key>`. */
const UTILITY_ROWS = "utility:first_deck utility:ramp utility:stairs utility:tall utility:low utility:flooded utility:orange utility:dark utility:grate_floors utility:well_top utility:well_bottom utility:station utility:catwalk utility:over_the_pit utility:tunnels";

/** The Places rows of the Front, by `front:<key>` (front/places.js): one per mission. */
const FRONT_ROWS = "front:landing front:harrow front:bridge front:tankrun front:compound front:citadel";

/** The Places rows of the Cinderlands, by `cinder:<key>` (worlds/cinder/places.js). */
const CINDER_ROWS = "cinder:gate cinder:emberwood cinder:gorge cinder:bone cinder:spires cinder:keep";

/** The Places rows of Amateria, by `amateria:<key>` (worlds/amateria/places.js). */
const AMATERIA_ROWS = "amateria:arrival amateria:tower amateria:cupola amateria:weighbridge amateria:chime amateria:tumble amateria:farlight";

/** The Ages and Low Tide and the Backrooms: their own generators draw all their content, so no home structure, shop or loot, and weather only where an Age lists `weather:system` (open air with a moving day: Greatbough, Tallow Moor, Ropeway). What lives and sounds there is listed. */
const AGE_EXTRA = {
  kettle: list(["creature", "finch gull"], ["sound", "birds gulls waves bed_water bed_wind"]),
  bough: list(["creature", "finch butterfly firefly"], ["sound", "birds owls bed_wind bed_rain roofRain leafRain"], ["weather", "system clear cloudy drizzle rain fog"]), // no storm: lightning would set the village tree alight
  noonwatch: list(["creature", "finch"], ["sound", "birds gusts bed_wind"]),
  gloam: list(["creature", "sporeling"], ["sound", "drips bed_cave"]),
  moor: list(["creature", "sheep deer"], ["sound", "birds gusts bed_wind bed_rain roofRain leafRain"], ["weather", "system clear cloudy drizzle rain fog"]),
  kilnglass: list(["creature", "goat"], ["sound", "gusts rumbles bed_wind"]),
  hushbell: list(["creature", "goat"], ["sound", "gusts bed_wind"]),
  ropeway: list(["creature", "goat"], ["sound", "gusts bed_wind bed_rain roofRain leafRain"], ["weather", "system clear cloudy drizzle rain fog"]),
  mirrormere: list(["creature", "butterfly"], ["sound", "birds bed_water"]),
  saltcellar: list(["creature", "puddlehop"], ["sound", "drips bed_cave"]),
  lowtide: list(["creature", "lt_mudlark lt_moored lt_stiltwalker gnome fish"], ["sound", "gulls waves gusts bed_water bed_wind"]),
  cinder: list(["creature", "cn_crawler cn_wisp cn_wretch cn_grazer"], ["sound", "rumbles drips bed_lava"], ["music", "underworld deep crystal mushroom castle cinder"], ["loot", "cinder_keep"], ["place", CINDER_ROWS]), // the Cinderlands: its own generator, creatures, keep loot and themes (worlds/cinder/)
  amateria: list(["creature", "gull"], ["sound", "gulls waves gusts bed_water bed_wind"], ["place", AMATERIA_ROWS]), // Amateria: its own generator and machines, a dusk sea with gulls (worlds/amateria/)
  front: list(["creature", `gnome ${FRONT_KIND_NAMES().join(" ")}`], ["shop", "armory"], ["sound", "waves gusts bed_wind bed_water"], ["music", `castle boss ${FRONT_THEMES.join(" ")}`], ["loot", Object.keys(FRONT_TABLES).join(" ")], ["place", FRONT_ROWS]), // the Front: its own generator, soldiers and crates (front/)
  frontier: list(["creature", "gnome bandit bandit_slinger"], ["prop", "sign_text"], ["sound", "birds gusts bed_wind bed_rain roofRain leafRain"], ["music", "town fallen meadow forest wild snow mountain desert swamp ocean storm cave deep"], ["weather", "system clear cloudy drizzle rain heavy snow blizzard fog"]), // no thunderstorm: its lightning would set the towns' timber alight, and fire is the sim's (its hazard events), not the sky's // the Frontier demo (frontier/world/): its towns' signs and the residents its runtime walks about
  tardis: list(["prop", "tardis_rotor tardis_scanner tardis_door"], ["creature", "doctor schoolteacher k9"]), // the inside of the Tardis (tardis/): a white pocket with no weather, no wildlife and no music; its crew are placed by its runtime
  yellowrooms: list(["creature", "spk_faceless spk_greeter spk_grin spk_hound spk_pipe"], ["loot", SURVEY_LOOT]), // silent: no music (liminal/catalog.js), no sky sounds, its hum is its own
  // the other Backrooms levels (liminal/levels/): silent too, each with the creatures of its spook level (liminal/spook.js LEVELS: vast, hotel, none)
  chasm: list(["creature", "spk_faceless spk_hound spk_greeter"], ["place", CHASM_ROWS], ["loot", SURVEY_LOOT]),
  stacks: list(["creature", "spk_faceless spk_hound spk_greeter"], ["place", STACKS_ROWS], ["loot", SURVEY_LOOT]),
  hotel: list(["creature", "spk_faceless spk_greeter spk_grin"], ["place", HOTEL_ROWS], ["loot", SURVEY_LOOT]),
  utility: list(["creature", "spk_faceless spk_grin spk_hound spk_pipe"], ["place", UTILITY_ROWS], ["loot", SURVEY_LOOT]), // the Utility Halls: its own generator and drone; the creatures of its spook table (liminal/spook.js) and its Places rows (liminal/levels/utility/index.js)
};

/** The Backrooms levels: silent (no Age theme; each has its own drone). */
const SILENT_AGES = new Set(["yellowrooms", "chasm", "stacks", "hotel", "utility"]);

/** Ages that play the Age theme (every one except the silent Backrooms). */
const AGE_MUSIC = list(["music", "age"]);

/** Every non-home profile by id. */
const PROFILES = new Map([
  ...CUBE_WORLDS.map(w => [w.id, profile(w.id, w.name, cubeFlags(w), [...CUBE_BASE, ...(CUBE_EXTRA[w.id] ?? [])])]),
  [STATION.id, profile(STATION.id, STATION.name, {atmosphere: false, gravity: 1, dayLength: 0}, STATION_ALLOW)],
  ...Object.entries(AGE_EXTRA).map(([id, extra]) => [id, profile(id, id, AGE_FLAGS, [...(SILENT_AGES.has(id) ? [] : AGE_MUSIC), ...extra])]),
]);

/** The home profile: it allows everything (the answer for HOME is decided by the id, not by a list). */
const HOME_PROFILE = {id: HOME, name: "The Lantern Lands (main world)", flags: HOME_FLAGS, allow: null, order: []};

/**
 * Query (pure of its arguments). The profile of a world.
 *
 * @param {string} id - "home", a cube world id, "station", or an Age id
 * @returns {{id: string, name: string, flags: object, allow: Set<string>|null, order: string[]}} `allow` is null for the home world (everything)
 * @throws {Error} for a world with no profile: add one to universe/profiles.js (a cube world needs none: its row in space/worlds.js is enough)
 * @example profileOf("moon").flags.atmosphere // false
 */
export function profileOf(id) {
  if (id === HOME) return HOME_PROFILE;
  const p = PROFILES.get(id);
  if (!p) throw new Error(`profiles: world "${id}" has no World Profile; add it to universe/profiles.js`);
  return p;
}

/** Pure function. Ids of every world that has a profile, home first. @example worldIds()[0] // "home" */
export const worldIds = () => [HOME, ...PROFILES.keys()];

/**
 * Query (pure of its arguments). Whether a kind of content may appear in a world. The home world allows everything; every other world allows only what its profile lists.
 *
 * @param {string} worldId - "home" or the id of a profile
 * @param {string} kind - `category:name`, e.g. "structure:themepark"
 * @returns {boolean}
 * @throws {Error} for a world with no profile
 * @example allows("home", "structure:themepark") // true
 * @example allows("moon", "structure:themepark") // false
 * @example allows("moon", "creature:dustleaper") // true
 * @example allows("garden", "structure:invented_in_2027") // false (an unlisted kind is denied outside the home world)
 */
export const allows = (worldId, kind) => worldId === HOME || profileOf(worldId).allow.has(kind);

/**
 * Query (pure of its arguments). The id of the world a terrain (or a World holding one) belongs to: the Age id (a cube world's id, "station", an Age) or "home".
 *
 * @param {{terrain?: object, age?: {id: string}}|null|undefined} source - a terrain object (`world.terrain`) or a world
 * @returns {string}
 * @example worldIdOf({age: {id: "moon"}}) // "moon"
 * @example worldIdOf({terrain: {age: {id: "frost"}}}) // "frost"
 * @example worldIdOf({}) // "home"
 */
export function worldIdOf(source) {
  const terrain = source?.terrain ?? source;
  return terrain?.age?.id ?? HOME;
}

/**
 * Pure function. The allowed kinds of a category in a world, in the order the profile lists them (the home world: every declared kind).
 *
 * @example allowedIn("moon", "creature") // ["creature:dustleaper", "creature:dustwisp", "creature:gritback", "creature:cheesebot"]
 */
export function allowedIn(worldId, category) {
  const p = profileOf(worldId);
  return p.allow === null ? (DECLARED[category] ?? []) : p.order.filter(k => k.startsWith(`${category}:`));
}

/**
 * Pure function. The music theme a world plays in place of a theme it does not allow: the first music entry of its profile, or null (silence).
 *
 * @example defaultMusic("moon") // "age"
 * @example defaultMusic("yellowrooms") // null
 * @example defaultMusic("home") // null (the home world allows every theme: nothing is replaced)
 */
export function defaultMusic(worldId) {
  const first = allowedIn(worldId, "music")[0];
  return worldId === HOME || !first ? null : first.slice("music:".length);
}

/**
 * The climate of each non-home world that has weather: what the weather model (weather/model.js) is told about a place there, in place of the home terrain's
 * biome, humidity and season. `like` is the home biome a world without faces borrows (a cube world takes it per face from the face's own `like`), `humid` is added to
 * the humidity field (-0.5..0.6), and `cold`, `arid`, `harbour` (0..1) replace the value the biome would give. A world listed in `AGE_EXTRA` or `CUBE_EXTRA` with the
 * kind `weather:system` and no row here uses the plain climate of its faces.
 */
/** Added humidity of the Frontier (the same scale as the others: -0.5..0.6). Invented, not approved by owner. */
const FRONTIER_HUMID = -0.15;
const WEATHER_CLIMATE = {
  tide: {humid: 0.2, harbour: 0.4},
  ember: {humid: -0.3, arid: 1},
  frost: {humid: 0.05, cold: 1},
  dust: {humid: -0.3, arid: 1},
  glow: {humid: 0.3},
  titan: {humid: 0.2},
  bough: {like: "woods", humid: 0.25},
  moor: {like: "bog", humid: 0.3, harbour: 0.3},
  ropeway: {like: "savanna"},
  frontier: {humid: FRONTIER_HUMID, seasonal: true}, // the Frontier turns through its own year (frontier/world/runtime.js seasonPhase): snow in winter, wetter spring and autumn
};

/** The climate used when a world has no row: the biome of the place, no offsets. */
const PLAIN_CLIMATE = {like: "flats"};

/**
 * Pure function. The climate of a world with weather (see WEATHER_CLIMATE).
 *
 * @param {string} worldId
 * @returns {{like: string, humid?: number, cold?: number, arid?: number, harbour?: number}}
 * @example climateOf("frost").cold // 1
 * @example climateOf("garden").like // "flats" (the faces of the Garden Cube name their own biome)
 */
export const climateOf = worldId => ({...PLAIN_CLIMATE, ...WEATHER_CLIMATE[worldId]});

/**
 * Pure function. The weather kinds (keys of weather/model.js KINDS) a world may have, in the order of the model's kind list. Home: every kind. A world without the
 * `weather:system` kind: none.
 *
 * @param {string} worldId
 * @returns {string[]}
 * @example weatherKindsIn("frost") // ["clear", "cloudy", "snow", "blizzard", "fog"]
 * @example weatherKindsIn("moon") // []
 * @example weatherKindsIn("home").includes("storm") // true
 */
export function weatherKindsIn(worldId) {
  if (!allows(worldId, "weather:system")) return [];
  return DECLARED.weather.filter(k => k !== "weather:system" && allows(worldId, k)).map(k => k.slice("weather:".length));
}
