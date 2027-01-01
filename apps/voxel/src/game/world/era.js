/**
 * The world era: one whole number saved with a world that says which generation of placement rules the world was made with. Saves hold only the
 * seed and the player's block edits, so any change to where unedited things stand would move them in every old world and leave the edits lying on
 * different ground. A world therefore keeps the era it was made in: a file with no era is era 1 and runs exactly the code it always ran, and only a
 * new world gets the newest era (agents/reports/integrate295_world.md section 6.1).
 *
 * Era 1: every planner as it was before eras. Era 2: the organic villages (structures/villages/organic.js). Era 3: the strip fields (fields/layout.js). Era 4: the grown Nookery superstore (superstore/grand/).
 * Era 5: the mountains (relief/): massifs with real profiles, beds of rock, tree lines and no soil on steep slopes (agents/reports/terrain295.md).
 * Era 6: quiet and crowded places (world/crowd.js): gnomes come in patches, whole areas have none, crowds are rare.
 * Era 7: themed places (people/themes.js): the gnomes of a village or city that flies the Lesbian Pride Flag are women (spawn records carry the place's `flag`).
 * Era 8: the gnomes keep a day (alive/life.js): they sleep in beds, eat three meals, a cook stands at the pot, a gnome alone carries a camping kit (agents/reports/gnomelife295.md). Generation is the same as era 7; only what the gnomes do differs.
 * Era 11: geology (relief/massifs.js `geo`): old rounded mountains, ranges with passes and foothills (alpine ones carry teeth), plateaus with gorges, butte fields, terraced hills; fewer jagged spires and horns (agents/reports/geology295.md).
 * Era 9: rare signs (signs/rule.js): a sign says something the build does not (a name, a direction, a warning), shop fronts show their trade through the build, not through a label.
 * Era 10: grounded pads (structures/kit.js levelTerrain): every leveled pad and skirt is filled down to solid ground; no pad hangs over air.
 * Era 12: the super island (skyisland/super/): a rare, huge floating farmland held by a dozen giant chains, with a market, farms, windmills and an airship harbour. Nothing else changes.
 * Era 13: the giants' seats (giantseats/): a giant's chair has a cushion to sit on, a note that points to the next chair or the hall, a chest at its side and a view over the land. Generation of everything else is the era 12 ground.
 * Era 15: storm places (lightrods/stormsites.js): rare laboratories with a lightning rod mast and a patched figure on the table, storm towers with a charging orb and fields of lightning rods; the ground is the era 14 ground.
 * Era 14: coasters fit the buildings (coasters/fit.js): a great coaster is planned clear of every standing structure and its posts stand on free ground; where a bore still meets a building it is lined with the building's own wall.
 * Era 16: the Sky to Hell and Back coaster (coasters/hell.js): a rare great coaster from a tower above the clouds to the Underworld and back, planned clear of buildings by the era 14 rule. Nothing else changes.
 * Era 22: the civil airport (airport/site.js): a rare airport with a runway, a terminal, hangars with planes you can fly and a flight school, beside a big city or alone on flat land. Nothing else changes.
 * Era 17: the directional lights (flashlights/): chests of some tables and wild places hold a flashlight or lamp, and the cave folk sell some. Nothing else changes.
 * Era 20: facing houses (structures/town.js, structures/villages/lots.js): a town block may turn its rows to the east and west streets, and some village houses stand gable-end to their lane with a path along the wall. Nothing else changes.
 */

/** Worlds made before eras existed, and the era of any world file with no `era`. */
export const ERA_OLD = 1;
/** The era of villages that grow organically. */
export const ERA_ORGANIC = 2;
/** The era of fields laid in strips with ditches, a scarecrow and haystacks. */
export const ERA_FARMS = 3;
/** The era of the grown superstore: 169 x 72 blocks, a basement and a roof deck (superstore/grand/); older worlds keep the small store. */
export const ERA_STORE = 4;
/** The era of the new mountains: massifs of many kinds, volcanoes and giants, beds of rock, scree, tree lines. */
export const ERA_TERRAIN = 5;
/** The era of varied gnome numbers: areas with none, a few, or a crowd (world/crowd.js); older worlds keep gnomes everywhere as before. */
export const ERA_QUIET = 6;
/** The era of themed places: a village or city that flies a themed flag has people dressed to match (people/themes.js); older worlds keep the people they had. */
export const ERA_PRIDE = 7;
/** The era of gnomes with a daily life: beds at night, meals, a cook, camping kits. The ground is the era 7 ground. */
export const ERA_LIFE = 8;
/** The era of rare, meaningful signs: shops and stalls carry a sign only with their keeper's name, a town names itself at one gate, trail posts only point somewhere (signs/rule.js); older worlds keep every label. */
export const ERA_SIGNS = 9;
/** The era of grounded pads: a site that levels ground (structures/kit.js levelTerrain) fills under its pad and skirt down to solid ground, so no pad hovers over a ravine or a sky island (agents/reports/pad295.md); older worlds keep the pads they had. */
export const ERA_PADS = 10;
/** The era of varied geology: more kinds of mountain and a gentler mix, so most mountain ground can be walked (relief/massifs.js, geo). Terrain only; everything else is the era 10 rules. */
export const ERA_GEOLOGY = 11;
/** The era of the super island: a rare floating farmland of 100+ blocks radius on giant chains (skyisland/super/); older worlds have none, and no small island is moved by it. */
export const ERA_SUPER = 12;
/** The era of the giants' seats (giantseats/): the chairs have a cushion to sit on, a note, a chest at the side and a view; the ground is the era 12 ground. */
export const ERA_SEATS = 13;
/** The era of coasters that fit the buildings: a great coaster keeps clear of every structure's footprint and lines its tunnel where it meets a building (coasters/fit.js, agents/reports/coasterfit295.md); older worlds keep their old coasters. */
export const ERA_COASTER_FIT = 14;
/** The era of the storm places: laboratories, storm towers and rod fields (lightrods/stormsites.js); older worlds have none. Nothing else changes. */
export const ERA_STORMS = 15;
/** The era of the Sky to Hell and Back coaster: a rare natural great coaster from a sky tower down to the Underworld lava sea (coasters/hell.js); older worlds keep the coaster of their cell. */
export const ERA_HELL = 16;
/** The era of the directional lights' finds and trades (flashlights/loot.js, deep/folk/runtime.js): the world's generated chests and the folk's shelves carry them; the ground is the era 13 ground. */
export const ERA_LIGHTS = 17;
/** The era of the livelier Backrooms: mood zones (wallpaper, carpet and light change from zone to zone), out-of-place props and a landmark in each stretch of every level (liminal/variety.js). Backrooms levels never visited in an older world get it too; a level already visited keeps the way it was generated. */
export const ERA_BACKROOMS = 18;
/** The era of the whole Nookery: a fixed store site (universe/home.js, the Superstore demo) keeps its reach to the grown plan, so no outer wall past the old 70 block box is left undrawn (superstore/index.js GRAND_REACH, structures/kinds.js forcedReach, agents/reports/nookerywalls295.md); older worlds keep the walls they had. */
export const ERA_STORE_REACH = 19;
/** The era of facing houses: doors of a town block turn to any of its four streets, and village houses now and then stand gable-end to their lane with a path along the wall (structures/town.js, structures/villages/lots.js). Everything else is the era 19 ground. */
export const ERA_FACING = 20;
/** The era of Lucky Mile: a rare desert gambling strip with resorts (luckymile/site.js); older worlds have none, and no older plan moves. The ground is the era 20 ground. */
export const ERA_LUCKY_MILE = 21;
/** The era of the civil airport: a rare natural airport with a terminal, hangars with planes and a flight school (airport/site.js); older worlds have none. Nothing else changes. */
export const ERA_AIRPORT = 22;
/** The era of Kyoto: a rare Kyoto-style old town with a hill of 1000 vermilion gates, a temple and a pagoda (kyoto/); older worlds have none, and nothing else changes. */
export const ERA_KYOTO = 23;
/** The era of tidy festival strings: a festive town hangs one kind of light along its east-west streets only (straight spans between the lamp posts, one string a span, no crossings, no bunting), instead of crossing strings in every direction (structures/finds/festive.js, agents/reports/lanternfix295.md); older worlds keep their tangled strings. Nothing else changes. */
export const ERA_FESTIVE_TIDY = 24;
/** The era of the return gates and the spiral hell coaster: every great coaster has a ring gate beside each end station, a pair that takes a rider from the end back to the start (coasters/returns.js), and a new world's hell coaster is the Spiral one (coasters/spiral.js); older worlds have neither. */
export const ERA_SPIRAL = 25;
/** The era of Tokyo: a rare dense neon district beside every Kyoto, with a scramble crossing and its crowd, towers with signs and big screens, a konbini, vending machines, a rail viaduct with a station and trains, a lantern alley, a small shrine between two towers and a red-and-white lattice tower (tokyo/); older worlds have none, and nothing else changes. The ground is the era 25 ground. */
export const ERA_TOKYO = 26;
/** The era of coaster variety: the hell coasters of a world are no longer one design. Each is a design drawn from the world seed and its cell (coasters/spiral.js designOf: how many turns the sky helix takes, the lift, the low run, the helices in the rock, the loops and corkscrews over the lava, the way back up), more cells have one (plan.js HELL_SHARE_VARIETY), and each is ridden by the cart physics before it is built (coasters/ridecheck.js). Older worlds keep their coasters, and so do the demo coasters. */
export const ERA_VARIETY = 27;
/** The era of the findable Underworld coaster: every cell of its own grid (coasters/plan.js UNDERWORLD, the natural kind "underworld") reserves a zone from the seed alone (the other kinds give way to its claim square, nothing is designed at the world's start) and holds a Spiral Hell Coaster that is designed on demand inside it (when a chunk column that touches the zone is generated, or Places asks), so a Places search finds one in a new world. Older worlds keep their coasters and gain none. */
export const ERA_UNDERWORLD = 28;
/** The era a new world gets. Still ERA_VARIETY: the Underworld coasters (ERA_UNDERWORLD) are OFF by default until the owner approves them (measured: +19 percent world start on seed 1 and 25 to 160 CPU seconds a cell to design). A world file with `era: 28` has them. */
export const CURRENT_ERA = ERA_VARIETY;

/**
 * Pure function. The era of a world file or game spec: its `era`, or ERA_OLD when it has none.
 *
 * @param {{era?: number}} spec
 * @returns {number}
 *
 * @example eraOf({seed: "penguin"}) // 1
 * @example eraOf({seed: "penguin", era: 2}) // 2
 */
export const eraOf = spec => spec.era ?? ERA_OLD;

/**
 * Pure function. Whether a terrain generator (createTerrain) runs the rules of an era or a later one.
 *
 * @param {{era: number}} gen
 * @param {number} era
 *
 * @example atLeast({era: 1}, ERA_ORGANIC) // false
 * @example atLeast({era: 2}, ERA_ORGANIC) // true
 */
export const atLeast = (gen, era) => gen.era >= era;
