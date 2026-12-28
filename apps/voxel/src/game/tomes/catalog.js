/**
 * The books you can take out of a library: which books exist, what they are called and how they look. A tome is a "book" item with a
 * `tome` id; its pages come from pages.js (recipe volumes are generated from the real recipe table when you open them, so they are always
 * right; tip and lore books are the entries of entries.js). Data only: block, item and shelf code all read it.
 *
 * Item ids: `items.js` registers one item per tome in the order of `TOMES`, so this list is append-only (a new book goes last).
 */

/** Cover leather, trim metal and cover emblem (bookart.js EMBLEMS) of each kind of book. */
export const KINDS = {
  recipes: {name: "Recipe book", trim: "#e6c872", emblem: "recipes", found: "In a recipe book"},
  tips: {name: "Handbook", trim: "#ecd9a0", emblem: "tips", found: "In a handbook"},
  lore: {name: "Lore book", trim: "#d6b578", emblem: "lore", found: "In a book of lore"},
  cook: {name: "Household book", trim: "#e0b890", emblem: "recipes", found: "In a household book"},
  school: {name: "Textbook", trim: "#b8d0e8", emblem: "tips", found: "In a textbook"},
  spells: {name: "Spellbook", trim: "#c9a6ff", emblem: "lore", found: "In a spellbook"},
};

/**
 * Letters that split the workbench recipes into volumes: a volume holds the recipes whose result starts at or after its first letter and
 * before the next volume's. The workbench makes most of the game, so it needs four volumes.
 */
export const BENCH_BANDS = ["A", "E", "L", "S"];

/**
 * Every book. `stations` (recipe books): the stations whose recipes it holds; `band`: index into BENCH_BANDS (workbench only);
 * `topic` (tip and lore books): the entries of entries.js it holds; `spells` (spellbooks): the ids of the spells (magic/spells.js) it teaches, one page each, learned with the Learn button of the reader; `weight`: how often a shelf gives it (rarer books get less).
 * @type {{id: string, kind: string, title: string, blurb: string, cover: string, weight: number, stations?: string[], band?: number, topic?: string}[]}
 */
export const TOMES = [
  {id: "recipes_hand", kind: "recipes", title: "Pocket Crafting", blurb: "What you can make by hand.", cover: "#3d5a80", weight: 6, stations: ["hand"]},
  {id: "recipes_bench_a", kind: "recipes", title: "Workbench Recipes, A to D", blurb: "Workbench results, A to D.", cover: "#46678f", weight: 4, stations: ["bench"], band: 0},
  {id: "recipes_bench_e", kind: "recipes", title: "Workbench Recipes, E to K", blurb: "Workbench results, E to K.", cover: "#46678f", weight: 4, stations: ["bench"], band: 1},
  {id: "recipes_bench_l", kind: "recipes", title: "Workbench Recipes, L to R", blurb: "Workbench results, L to R.", cover: "#46678f", weight: 4, stations: ["bench"], band: 2},
  {id: "recipes_bench_s", kind: "recipes", title: "Workbench Recipes, S to Z", blurb: "Workbench results, S to Z.", cover: "#46678f", weight: 4, stations: ["bench"], band: 3},
  {id: "recipes_fire", kind: "recipes", title: "Kiln and Forge", blurb: "Glass, bricks, ingots: made in fire.", cover: "#8a3d2a", weight: 3, stations: ["kiln", "forge"]},
  {id: "recipes_cut", kind: "recipes", title: "Saw and Loom", blurb: "Cut stone, cloth and thread.", cover: "#6a5a3a", weight: 3, stations: ["saw", "loom"]},
  {id: "recipes_small", kind: "recipes", title: "Small Stations", blurb: "Cauldron, grindstone, tinker's table, more.", cover: "#4a5a5a", weight: 2, stations: ["cauldron", "grind", "tinker", "fletch", "maps", "compost", "gunsmith"]},
  {id: "tips_basics", kind: "tips", title: "A Digger's First Week", blurb: "Digging, crafting, moving and the keys.", cover: "#4c6a3c", weight: 6, topic: "tips_basics"},
  {id: "tips_travel", kind: "tips", title: "Wings and Keels", blurb: "Gliders, submarines, sleds and warping.", cover: "#3c6a6a", weight: 4, topic: "tips_travel"},
  {id: "tips_gear", kind: "tips", title: "Small Gadgets", blurb: "Hooks, zips, bridges, guns and buckets.", cover: "#5a6a3c", weight: 4, topic: "tips_gear"},
  {id: "tips_world", kind: "tips", title: "The Guide and the Rest", blurb: "Field Guide, Passport, photos, group play.", cover: "#3c5a6a", weight: 4, topic: "tips_world"},
  {id: "tips_company", kind: "tips", title: "Buddies and Gnomes", blurb: "Giving jobs, trading and good company.", cover: "#6a6a3c", weight: 3, topic: "tips_company"},
  {id: "lore_gnomes", kind: "lore", title: "Ledger of the Gnomes", blurb: "Hats, coins and camp folk.", cover: "#6a3a4a", weight: 3, topic: "lore_gnomes"},
  {id: "lore_ages", kind: "lore", title: "On Linking", blurb: "Linking books and where they lead.", cover: "#4a3a6a", weight: 2, topic: "lore_ages"},
  {id: "lore_deep", kind: "lore", title: "Under the Roots", blurb: "Caves, glow and deep water.", cover: "#3a3a5a", weight: 3, topic: "lore_deep"},
  {id: "lore_sky", kind: "lore", title: "Notes from the High Places", blurb: "Islands, clouds and the moon.", cover: "#5a6a8a", weight: 3, topic: "lore_sky"},
  {id: "lore_towns", kind: "lore", title: "A Traveller's Ear", blurb: "Markets, keeps, lanterns and shelves.", cover: "#7a4a3a", weight: 3, topic: "lore_towns"},
  // appended by bookshelf295 for the shelves of houses, schools and studies (shelves/tables.js); titles and text are original and not approved by the owner
  {id: "home_hearth", kind: "cook", title: "Hearth and Kettle", blurb: "Small household wisdom for a warm kitchen.", cover: "#8a5a3a", weight: 3, topic: "home_hearth"},
  {id: "school_reader", kind: "school", title: "First Reader", blurb: "Letters and short words for new readers.", cover: "#4a7a9a", weight: 3, topic: "school_reader"},
  {id: "school_counting", kind: "school", title: "Counting Primer", blurb: "Numbers, sums and a few tricks.", cover: "#5a8a6a", weight: 3, topic: "school_counting"},
  {id: "school_hills", kind: "school", title: "Hills and Rivers", blurb: "Geography for young readers.", cover: "#6a8a4a", weight: 3, topic: "school_hills"},
  {id: "study_margins", kind: "lore", title: "A Mage's Margins", blurb: "Notes written beside bigger books.", cover: "#5a3a7a", weight: 2, topic: "study_margins"},
  {id: "study_glass", kind: "lore", title: "Lamp and Glass", blurb: "How light behaves, as a student saw it.", cover: "#3a6a8a", weight: 2, topic: "study_glass"},
  // appended by magic296: spellbooks. Registered after every other late item (SPELLBOOKS below), so they come last in the item ids too. Titles and text are original and not approved by the owner
  {id: "spells_light", kind: "spells", title: "Spellbook: Light", blurb: "Light and Bridge, with a few notes on Mana.", cover: "#4a7aa8", weight: 2, spells: ["light", "bridge"]},
  {id: "spells_growth", kind: "spells", title: "Spellbook: Growth", blurb: "Grow, for gardens and saplings.", cover: "#4a8a4a", weight: 2, spells: ["grow"]},
  {id: "spells_fire", kind: "spells", title: "Spellbook: Fire", blurb: "Firebolt, and why not to use it in the rain.", cover: "#a85a2a", weight: 2, spells: ["firebolt"]},
  {id: "spells_movement", kind: "spells", title: "Spellbook: Movement", blurb: "Feather Fall, for cliffs and bad ideas.", cover: "#7a8aa8", weight: 2, spells: ["feather_fall"]},
];

/**
 * The books of 2.3.22 and before: registered as items where items.js always did. The books after them are registered late (summon/register.js) so no item id moves, which
 * means they are not items yet when a test (or a module) imports only items.js: anything that needs every one of them to be an item must import summon/register.js.
 */
export const FIRST_TOMES = 18;
export const EARLY_TOMES = TOMES.slice(0, FIRST_TOMES);
/** The spellbooks, which are registered as items at the very end (summon/register.js), and the other books after the first 18, registered where the shelf books always were. */
export const SPELLBOOKS = TOMES.filter(t => t.kind === "spells");
export const SHELF_TOMES = TOMES.slice(FIRST_TOMES).filter(t => t.kind !== "spells");

/** Pure function. The book with an id, or undefined. @example tomeById("tips_basics").title // "A Digger's First Week" */
export const tomeById = id => TOMES.find(t => t.id === id);

/** Pure function. The item key of a tome. @example itemKeyOf("lore_sky") // "tome_lore_sky" */
export const itemKeyOf = id => `tome_${id}`;
