/**
 * Pictures for the locator (locate/targets.js): every target shows an icon next to its name, so a child who cannot read yet can still pick one. The icons are Material Design
 * icons of the `mdi:` set (the game bundles all of it; the few with a pixel twin are drawn in pixels, ui/pixel-icons.json).
 */
import {ruleText} from "../warp/tags.js";

/** The icon of a target nothing below matches. */
export const DEFAULT_ICON = "mdi:map-marker";
/** The icons of the things that are not Places rows. */
export const SPAWN_ICON = "mdi:home-map-marker", MARKER_ICON = "mdi:flag", REGION_ICON = "mdi:map-marker-star", CREATURE_ICON = "mdi:paw";

/** The icon of each land biome, by biome key (biomes.js). */
export const BIOME_ICONS = {
  bay: "mdi:waves", flats: "mdi:grass", woods: "mdi:tree", needle: "mdi:pine-tree", frost: "mdi:snowflake", mesa: "mdi:terrain", dunes: "mdi:cactus", bog: "mdi:leaf",
  hollow: "mdi:mushroom", peaks: "mdi:image-filter-hdr", savanna: "mdi:grass", taiga: "mdi:pine-tree", bloom: "mdi:flower", weald: "mdi:tree", dell: "mdi:flower-tulip",
  oasis: "mdi:palm-tree", sinkhole: "mdi:arrow-down-bold-circle-outline", crater: "mdi:circle-double", glade: "mdi:sprout", moonspore: "mdi:mushroom",
};

/** The icon of a creature, by its key in mobs.js (every other creature gets the paw). */
export const CREATURE_ICONS = {horse: "mdi:horse-variant", cat: "mdi:cat", dog: "mdi:dog", sheep: "mdi:sheep", fish: "mdi:fish", finch: "mdi:bird", waddler: "mdi:penguin", butterfly: "mdi:butterfly", goat: "mdi:sheep"};

/**
 * The icon rules, first match wins. A rule's test runs over the normalized `"<id> <label> <group> <section>"` of a target (warp/tags.js `ruleText`), like the search tags, so a new
 * row whose name holds the word gets its icon without an edit here.
 */
const ICON_RULES = [
  [/coaster/, "mdi:slope-uphill"],
  [/theme ?park|funfair|ferris|carousel|midway|fairground/, "mdi:ferris-wheel"],
  [/arcade|cabinet/, "mdi:gamepad-variant"],
  [/aquarium/, "mdi:fish"],
  [/\bbowling|rec hall/, "mdi:bowling"],
  [/backrooms|yellowrooms|liminal|yellow wall|field stair|dead mall|\bhotel\b/, "mdi:lightbulb-fluorescent-tube"],
  [/vampire|crypt|catacomb|\bghost|haunt|ossuary/, "mdi:ghost-outline"],
  [/dragon/, "mdi:fire"],
  [/dino|fossil|skeleton|rib halls/, "mdi:bone"],
  [/zombie|plague|blight|fallen village/, "mdi:skull"],
  [/submarine/, "mdi:submarine"],
  [/carrier|longshore/, "mdi:ship-wheel"],
  [/airbase|airfield|kestrel|\bplane|airship|sky traffic/, "mdi:airplane"],
  [/\btank/, "mdi:tank"],
  [/castle|\bkeep\b|citadel|fortress|bastion|ironhold|redoubt/, "mdi:castle"],
  [/librar|\bbooks?\b|the stacks|linking|\bages?\b|lectern/, "mdi:book-open-page-variant"],
  [/\bmines?\b|mineshaft|quarry|headframe|brightpick|mine line|\bore\b/, "mdi:pickaxe"],
  [/\bcity\b|skyscraper|downtown/, "mdi:city-variant"],
  [/market|\bmall\b|superstore|shop district|bazaar|stall/, "mdi:store"],
  [/village|hamlet|terrace village|burrow|stilt|crossing|homestead|town\b/, "mdi:home-group"],
  [/\bfarm|windmill|orchard|countryside|plowland/, "mdi:barn"],
  [/\btowers?\b|watch ?tower|lookout|observatory|orrery|lighthouse/, "mdi:radio-tower"],
  [/boat|harbou?r|\bpier\b|\bdock\b|ferry|wreck|\bsea\b|low tide|beach|\bcove\b/, "mdi:sail-boat"],
  [/\bcamp\b|campfire|bandit|folk camp|deep camp/, "mdi:tent"],
  [/\bcaves?\b|cavern|grotto|crystal|geode|glowworm|lodestone|the deep|deep /, "mdi:diamond-stone"],
  [/volcano|lava|magma|cinder|\bember|underworld|slag/, "mdi:volcano"],
  [/mushroom|glowcap|fungal|spore|moonspore/, "mdi:mushroom"],
  [/mountain|\bpeak\b|summit|canyon|cliff|gorge/, "mdi:image-filter-hdr"],
  [/waterfall|\bfalls\b|cascade|rapids|plunge|ribbon fall/, "mdi:waterfall"],
  [/ice\b|frost|snow|blizzard|glacier|rime/, "mdi:snowflake"],
  [/desert|dunes|oasis|\bmesa\b/, "mdi:cactus"],
  [/jungle|rainforest|\bgrove\b|\bvine|bamboo/, "mdi:tree"],
  [/garden|flower|meadow|bloom|dell|fairy/, "mdi:flower"],
  [/dungeon|\btomb|sewer|\bruins?\b|\bvault|temple|shrine|gate ruin|ring gate|portal/, "mdi:door-open"],
  [/moon|space|launch|orbit|station|rocket|spaceship|starship|\bhesper\b|cube|meteor|asteroid|alien|crater/, "mdi:rocket-launch"],
  [/wizard/, "mdi:wizard-hat"],
  [/giant|beanstalk|colossus/, "mdi:human-male-height-variant"],
  [/the front|army|military|checkpoint|barracks|police|arena|\bgun|combat|range/, "mdi:shield-sword"],
  [/buddy|buddies|\bgym\b|dex\b/, "mdi:paw"],
  [/bridge|viaduct|trestle/, "mdi:bridge"],
  [/stair|elevator|lift\b|escalator/, "mdi:stairs"],
  [/pool|swim|lake/, "mdi:pool"],
  [/music|concert|piano|songs?\b/, "mdi:music"],
  [/treasure|loot|chest|crates?\b/, "mdi:treasure-chest"],
  [/secret|hidden|hatch|easter/, "mdi:magnify"],
  [/swing|bench|picnic|hammock|blanket|campfire|sunset|relax|quiet scenes/, "mdi:weather-sunset"],
  [/story|stories|note\b|notes\b|trail/, "mdi:book-open-page-variant"],
  [/weather|storm|rain|fog|wind/, "mdi:weather-lightning-rainy"],
  [/test|lab\b|laboratory|workshop|factory|machine|forge|mill\b|gears?\b|clock/, "mdi:cog-outline"],
];

/**
 * Pure function. The icon of a target: its own `icon` when it has one, else the first rule that matches its id, name, group and section, else a map pin.
 *
 * @param {{id?: string, label: string, group?: string, section?: string, icon?: string}} target
 * @returns {string} an `mdi:` icon name
 *
 * @example iconOf({id: "coaster:ridge", label: "Great coaster", group: "Places to visit"}) // "mdi:slope-uphill"
 * @example iconOf({id: "arcade:city", label: "Mall arcade", group: "Places to visit"}) // "mdi:gamepad-variant"
 * @example iconOf({id: "x", label: "Nothing in particular", group: "Nowhere"}) // "mdi:map-marker"
 * @example iconOf({id: "x", label: "Anything", icon: "mdi:star"}) // "mdi:star"
 */
export const iconOf = target => target.icon ?? ICON_RULES.find(([test]) => test.test(ruleText(target)))?.[1] ?? DEFAULT_ICON;

/** Pure function. Every icon name this file can give, for the test that every one exists in the icon set. @example allIcons().includes("mdi:castle") // true */
export const allIcons = () => [...new Set([DEFAULT_ICON, SPAWN_ICON, MARKER_ICON, REGION_ICON, CREATURE_ICON, ...Object.values(BIOME_ICONS), ...Object.values(CREATURE_ICONS), ...ICON_RULES.map(([, icon]) => icon)])];
