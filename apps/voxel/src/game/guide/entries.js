/**
 * The Field Guide's entries (owner R142 "what is this used for", R155 "how are you supposed to find things", R35/R36 child-readable): one entry for every item, block, creature,
 * vehicle, place and shop of the game. Nothing is typed by hand per entry: each one is built from the registries (items, recipes, blocks, creature kinds, spawn entries, places, shops,
 * loot tables), so a thing added to a registry is in the guide the next time the game loads. This is the usage graph: an entry lists what it is "used for" and how to "get it", and each
 * line links to the entry it names.
 *
 * An entry: `{id, tab, name, desc, pic, tags, group, used, get, creativeOnly, locate}`.
 *  - `id`: "item:torch", "creature:wolf", "vehicle:tank", "place:keep", "shop:bakery", "biome:woods".
 *  - `tab`: "items" | "blocks" | "creatures" | "vehicles" | "places" | "shops" (the guide's six pages).
 *  - `pic`: what draws it: `{item: itemId}` (an item icon from the sheet), `{icon: "mdi:..."}` (an icon name), `{creature: kind}` for the big creature portrait; a creature also has `item` (its spawn egg).
 *  - `used` and `get`: lines (a "chip"): `{kind, label, note?, pics: [{item?|icon?, n?, to?}], to?, locate?}`. `to` is the entry the chip opens, `locate` the id of a locator target (game/locate/targets.js) its button guides to.
 *  - `creativeOnly`: true when the entry has no recipe, shop, drop, loot or home in the registries and is only in the creative menu; its `get` then says so.
 *  - `locate`: the locator target of the entry itself (a place, a biome, a creature's home), or null.
 */
import {items, ITEM} from "../items.js";
import {blocks} from "../blocks.js";
import {KINDS} from "../mobs.js";
import {ENTRIES, ENTRY_BY_KEY} from "../summon/entries.js";
import {VEHICLES} from "../vehicles/models.js";
import {PLANES} from "../fleet/plane.js";
import {SHIPS} from "../fleet/ship.js";
import {COMPANION, isDogFood} from "../animals.js";
import {GUNS} from "../military/data.js";
import {TABLES} from "../loot.js";
import {SHOPS} from "../trades.js";
import {JOB_TRADES, jobOffers} from "../shops/jobtrades.js";
import {COIN} from "../shops/offers.js";
import {BIOMES} from "../biomes.js";
import {placeKinds, oneRowPerPlace} from "../places.js";
import {CREATURE_NOTES} from "../descriptions.js";
import {itemDesc, recipesMaking, recipesUsing, specName, specKey, stationLabel} from "../describe.js";
import {foodLine} from "../saturation.js";
import {creatureHomes, landBiomes} from "../locate/targets.js";
import {iconOf, BIOME_ICONS, CREATURE_ICON} from "../locate/icons.js";
import {ITEM_WORDS, KIND_WORDS, CREATURE_TAGS, CREATURE_WORDS} from "./names.js";

/** The six pages of the guide, in order: id, the word under the picture, the icon of its tab. */
export const TABS = [
  {id: "items", label: "Items", icon: "mdi:hammer-wrench"}, {id: "blocks", label: "Blocks", icon: "mdi:cube-outline"}, {id: "creatures", label: "Creatures", icon: "mdi:paw"},
  {id: "vehicles", label: "Vehicles", icon: "mdi:car"}, {id: "places", label: "Places", icon: "mdi:map-marker"}, {id: "shops", label: "Shops", icon: "mdi:store"},
];

/** The icon of each kind of chip (what the line is about), so a line reads from its picture. */
export const CHIP_ICONS = {
  recipe: "mdi:hammer", shop: "mdi:store", buy: "mdi:cart", sell: "mdi:cash", feed: "mdi:heart", build: "mdi:cube-outline", eat: "mdi:food-apple", tool: "mdi:pickaxe", fight: "mdi:sword",
  wear: "mdi:tshirt-crew", drop: "mdi:paw", mined: "mdi:pickaxe", loot: "mdi:treasure-chest", found: "mdi:map-marker", egg: "mdi:egg-easter", creative: "mdi:star-four-points",
  ride: "mdi:car", catch: "mdi:circle-slice-8", ammo: "mdi:bullet", read: "mdi:book-open-variant", visit: "mdi:walk", currency: "mdi:cash-multiple", gives: "mdi:gift",
};

/** Names of the loot tables (loot.js TABLES) a player would call them; a table not here is its key in words. */
const LOOT_NAMES = {
  crate: "Crates", vault: "Vaults", urn: "Old urns", treasure: "Treasure chests", household: "Houses", pantry: "Pantries", flatpack: "Furniture boxes", keep: "Keeps", footlocker: "Footlockers",
  glovebox: "Car gloveboxes", ammo: "Ammo boxes", gun_rack: "Gun racks", shop: "Shop stockrooms", police: "Police stations", desk: "Desks", armoury: "Armouries", depot: "Depots",
  lunar_cache: "Moon caches", pirate_haul: "Pirate hauls", vampire_crypt: "Vampire crypts", hoard: "Hoards", dig_site: "Dig sites", picnic: "Picnic baskets", wild_camp: "Wild camps",
};

/** Pure function. Title case of words. @example titleCase("pirate_haul") // "Pirate Haul" */
export const titleCase = key => key.split(/[_\s]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(" ");

/**
 * Pure function. The first sentence of a text (a one-line description).
 *
 * @example firstSentence("Light source. Place it on a wall.") // "Light source."
 * @example firstSentence("No full stop") // "No full stop"
 * @example firstSentence("") // ""
 */
export const firstSentence = text => (text.match(/^.*?[.!?](?=\s|$)/s)?.[0] ?? text).trim();

/** Query. A picture reference of an item key (reads the item registry). @example itemPic("torch", 3).n // 3 */
export const itemPic = (key, n, to) => ({item: ITEM[key], ...(n > 1 ? {n} : {}), to: to ?? `item:${key}`});
const iconPic = (icon, to) => ({icon, ...(to ? {to} : {})});

/** Pure function. A chip (one line of "Used for" or "Get it"). @example chip("recipe", "Torch", [iconPic("mdi:hammer")]).kind // "recipe" */
const chip = (kind, label, pics, extra = {}) => ({kind, label, pics, ...extra});

/** Pure function. The text of a station for a chip note. @example stationNote("hand") // "By hand" */
const stationNote = station => station === "hand" ? "By hand" : `At the ${stationLabel(station)}`;

/** Pure function. The entry id of the item with a key. @example itemEntryId("torch") // "item:torch" */
export const itemEntryId = key => `item:${key}`;

/** Query. Adds a value under a key of a Map of lists. */
function push(map, key, value) { if (!map.has(key)) map.set(key, []); map.get(key).push(value); }

/** Query. Whether an item key is a real item (a loot row may name one that does not exist; the guide then shows nothing for it). */
const isItem = key => ITEM[key] !== undefined;

/**
 * Query. The indexes the entries are built from, each made once by one pass over a registry: who sells and buys each item, which blocks and creatures give it, which loot tables hold it,
 * which guns take it as ammo, which companion creatures eat it.
 */
function indexes() {
  const sellers = new Map(), buyers = new Map(), mined = new Map(), droppers = new Map(), loot = new Map(), ammoOf = new Map(), eaters = new Map();
  for (const [key, shop] of Object.entries(SHOPS)) {
    for (const o of shop.sells) if (o.give[0] === COIN) push(sellers, o.get[0], {shop: key, name: shop.name, n: o.get[1], coins: o.give[1]});
    for (const o of shop.buys) if (o.get[0] === COIN) push(buyers, o.give[0], {shop: key, name: shop.name, n: o.give[1], coins: o.get[1]});
  }
  for (const [job, row] of Object.entries(JOB_TRADES)) { // the villagers: each job sells what its work makes (shops/jobtrades.js)
    const {sells, buys} = jobOffers(job), name = `${row.title} (villager)`;
    for (const o of sells) push(sellers, o.get[0], {shop: null, name, n: o.get[1], coins: o.give[1]});
    for (const o of buys) push(buyers, o.give[0], {shop: null, name, n: o.give[1], coins: o.get[1]});
  }
  for (const b of blocks) { const key = b.drop === undefined ? b.item : b.drop; if (key && key !== b.item && isItem(key)) push(mined, key, b); }
  for (const [kind, def] of Object.entries(KINDS)) for (const [key] of def.drops ?? []) push(droppers, key, kind);
  for (const [name, rolls] of Object.entries(TABLES)) for (const roll of rolls) for (const row of roll.rows) { const list = loot.get(row[0]); if (!list?.includes(name)) push(loot, row[0], name); }
  for (const it of items) if (it?.gun && GUNS[it.gun]) for (const a of GUNS[it.gun].ammo) push(ammoOf, a, it.key);
  for (const it of items) if (it && it.kind !== "block") for (const [kind, c] of Object.entries(COMPANION)) if ((c.food ?? isDogFood)(it.key)) push(eaters, it.key, kind);
  return {sellers, buyers, mined, droppers, loot, ammoOf, eaters, homes: creatureHomes()};
}

/** Pure function. A price for a note. @example priceNote({n: 8, coins: 1}) // "8 for 1 coin" @example priceNote({n: 1, coins: 3}) // "3 coins" */
export const priceNote = ({n, coins}) => n > 1 ? `${n} for ${coins} coin${coins === 1 ? "" : "s"}` : `${coins} coin${coins === 1 ? "" : "s"}`;

/** Query. The locator target a shop is found at: villages hold the small shops, cities the big ones; the special shops (a person, a night market, a camp) have no place to point to. */
const shopLocate = shop => shop?.kind ? (shop.kind.tier <= 2 ? "structure:village" : "structure:city") : null;

/** Query. The entry id of a creature kind. */
const creatureEntryId = kind => `creature:${kind}`;
/** Query. The egg item key of a creature or vehicle kind, or undefined. */
const eggKeyOfKind = (category, kind) => ENTRIES.find(e => e.category === category && e.kind === kind)?.key;

/** Query. A creature as a picture: its spawn egg (the egg shows the creature's own model; a creature has no icon of its own) and the entry it opens. */
function creaturePic(kind) {
  const egg = eggKeyOfKind("creature", kind);
  return {item: egg ? ITEM[egg] : undefined, icon: egg ? undefined : CREATURE_ICON, to: creatureEntryId(kind)};
}

/** Query. The chips of "Get it" for an item, from the indexes. */
function itemGet(it, ix) {
  const get = [];
  for (const r of recipesMaking(it.key)) get.push(chip("recipe", `Make ${it.name}`, r.in.map(([spec, n]) => ({item: ITEM[specKey(spec)], n, to: itemEntryId(specKey(spec)), name: specName(spec)})), {note: `${stationNote(r.station)}${r.n > 1 ? `, makes ${r.n}` : ""}`}));
  for (const s of ix.sellers.get(it.key) ?? []) get.push(chip("shop", `Buy at ${s.name}`, [s.shop ? shopPic(s.shop) : iconPic(CHIP_ICONS.shop)], {note: priceNote(s), locate: s.shop ? shopLocate(SHOPS[s.shop]) : null, to: s.shop ? `shop:${s.shop}` : undefined}));
  for (const b of ix.mined.get(it.key) ?? []) get.push(chip("mined", `Dig ${b.name}`, [b.item && isItem(b.item) ? itemPic(b.item) : iconPic(CHIP_ICONS.mined)], {note: "Dig it"}));
  for (const kind of new Set(ix.droppers.get(it.key) ?? [])) get.push(chip("drop", `Dropped by ${KINDS[kind].name}`, [creaturePic(kind)], {note: "It drops it", locate: ix.homes.has(kind) ? `creature:${kind}` : null}));
  for (const table of ix.loot.get(it.key) ?? []) get.push(chip("loot", `Found in ${LOOT_NAMES[table] ?? titleCase(table)}`, [iconPic(CHIP_ICONS.loot)], {note: "In a chest or crate"}));
  const egg = ENTRY_BY_KEY.get(it.key);
  if (egg) get.push(chip("creative", "Creative menu, Spawn tab", [iconPic(CHIP_ICONS.creative)], {note: "Creative only"}));
  return get;
}

/** Query. The chips of "Used for" for an item, from the indexes. */
function itemUsed(it, ix) {
  const used = [];
  for (const r of recipesUsing(it.key)) {
    const need = r.in.find(([spec]) => spec === it.key || spec.startsWith("#"))?.[1] ?? 1;
    used.push(chip("recipe", `Makes ${items[ITEM[r.out]].name}`, [{item: ITEM[r.out], to: itemEntryId(r.out)}], {note: `${stationNote(r.station)}, needs ${need}`}));
  }
  if (it.key === "gnome_coin") used.push(chip("currency", "Pay in shops", [iconPic(CHIP_ICONS.currency)], {note: "Every shop takes brass coins"}));
  else for (const s of ix.buyers.get(it.key) ?? []) used.push(chip("sell", `Sell to ${s.name}`, [s.shop ? shopPic(s.shop) : iconPic(CHIP_ICONS.shop)], {note: `${s.n} for ${s.coins} coin${s.coins === 1 ? "" : "s"}`, locate: s.shop ? shopLocate(SHOPS[s.shop]) : null, to: s.shop ? `shop:${s.shop}` : undefined}));
  for (const kind of ix.eaters.get(it.key) ?? []) used.push(chip("feed", `Feed to ${KINDS[kind].name}`, [creaturePic(kind)], {note: "Hold it and right click"}));
  for (const gun of ix.ammoOf.get(it.key) ?? []) used.push(chip("ammo", `Ammo for ${items[ITEM[gun]].name}`, [itemPic(gun)], {note: "Load it"}));
  const line = it.kind === "food" ? foodLine(it) : "";
  if (it.kind === "food") used.push(chip("eat", "Eat it", [iconPic(CHIP_ICONS.eat)], {note: line}));
  if (it.kind === "tool") used.push(chip("tool", "Dig and chop", [iconPic(CHIP_ICONS.tool)], {note: it.dur ? `Lasts ${it.dur} uses` : ""}));
  if (it.kind === "weapon" || it.kind === "gun") used.push(chip("fight", "Fight with it", [iconPic(CHIP_ICONS.fight)], {note: ""}));
  if (it.kind === "armor") used.push(chip("wear", "Wear it", [iconPic(CHIP_ICONS.wear)], {note: ""}));
  if (it.kind === "book") used.push(chip("read", "Read it", [iconPic(CHIP_ICONS.read)], {note: ""}));
  if (it.kind === "block") used.push(chip("build", "Place it to build", [iconPic(CHIP_ICONS.build)], {note: ""}));
  return used;
}

/** Query. The picture of a shop: the item on its sign, else a shop icon. */
function shopPic(key) {
  const emblem = SHOPS[key]?.kind?.emblem;
  return {...(emblem && isItem(emblem) ? {item: ITEM[emblem]} : {icon: CHIP_ICONS.shop}), to: `shop:${key}`};
}

/** Pure function. The words an item is searched by: its kind's words, its category, the common names of names.js and the words of its key. @example itemTags({key: "pail", kind: "gadget"}).includes("bucket") // true */
export const itemTags = it => [KIND_WORDS[it.kind] ?? "", it.cat ?? "", ITEM_WORDS[it.key] ?? "", it.key.replaceAll("_", " ")].join(" ").trim();

/** Query. The entry of one item. */
function itemEntry(it, ix) {
  const get = itemGet(it, ix), used = itemUsed(it, ix), egg = ENTRY_BY_KEY.get(it.key);
  if (egg) used.unshift(chip("egg", `Summons a ${egg.name}`, [egg.category === "creature" ? creaturePic(egg.kind) : {item: undefined, icon: CHIP_ICONS.ride, to: `vehicle:${egg.id}`}], {note: "Right click the ground"}));
  const creativeOnly = get.length === 0 || (egg && get.length === 1);
  if (get.length === 0) get.push(chip("creative", "Creative menu", [iconPic(CHIP_ICONS.creative)], {note: "No recipe, shop or drop yet"}));
  const tab = it.kind === "block" ? "blocks" : "items";
  return {id: itemEntryId(it.key), tab, name: it.name, desc: firstSentence(itemDesc(it.id)) || KIND_DESC[it.kind] || "", pic: {item: it.id}, tags: itemTags(it), group: it.kind, used, get, creativeOnly, locate: null};
}

/** What an item of a kind is, for the item that has no description of its own. */
const KIND_DESC = {block: "A block. Place it to build.", material: "A material for making things.", food: "Food. Eat it when you are hungry.", tool: "A tool for digging and chopping.", weapon: "A weapon for fighting.", gun: "A gun.", ammo: "Ammunition for a gun.", gadget: "A gadget.", armor: "Armor to wear.", book: "A book to read."};

/** Query. The "Used for" chips of a creature: what it gives, what tames it, whether a Buddyball catches it. */
function creatureUsed(kind, def) {
  const used = [];
  for (const key of new Set((def.drops ?? []).map(d => d[0]))) if (isItem(key)) used.push(chip("gives", `Gives ${items[ITEM[key]].name}`, [itemPic(key)], {note: "It drops this"}));
  if (def.tame) used.push(chip("feed", `Tame it with ${def.tame}`, [iconPic(CHIP_ICONS.feed)], {note: "Hold it and right click"}));
  if (def.uses?.length) used.push(chip("gives", `Gives ${def.uses.join(", ")}`, [iconPic(CHIP_ICONS.gives)], {note: def.farm ? "Keep it on a farm" : ""}));
  if (def.buddy) used.push(chip("catch", "Catch it as a Buddy", [itemPic("buddy_ball")], {note: "Throw a Buddyball"}));
  return used;
}

/** Query. Places whose name or text names a thing: the entry ids and labels of the place rows, for the "found at" line of a thing that has no home (a vehicle, a creature of a scene). */
function placesNaming(name, rows) {
  const word = new RegExp(`\\b${name.toLowerCase().replace(/[^a-z0-9 ]/g, "")}s?\\b`);
  return rows.filter(k => word.test(`${k.label} ${k.blurb ?? ""}`.toLowerCase()));
}

/** Query. The entry of a creature. */
function creatureEntry(e, rows, homes) {
  const def = KINDS[e.kind], egg = ITEM[e.key];
  const biomes = homes.get(e.kind), get = [];
  if (biomes) for (const id of biomes) get.push(chip("found", `Lives in ${BIOMES[id].name}`, [iconPic(BIOME_ICONS[BIOMES[id].key] ?? CHIP_ICONS.found)], {locate: `creature:${e.kind}`, note: "Look there"}));
  else for (const k of placesNaming(def.name, rows)) get.push(chip("found", `Seen at ${k.label}`, [iconPic(iconOf(k), `place:${k.id}`)], {locate: k.id, note: k.group}));
  const found = get.length;
  get.push(chip("egg", `${def.name} Spawn Egg`, [{item: egg, to: itemEntryId(e.key)}], {note: "Creative only"}));
  const tags = [CREATURE_WORDS[e.kind] ?? "", def.hostile ? CREATURE_TAGS.hostile : "animal creature", def.boss ? CREATURE_TAGS.boss : "", def.neutral ? CREATURE_TAGS.neutral : "", def.fly ? CREATURE_TAGS.fly : "", def.swim ? CREATURE_TAGS.swim : "", def.tame ? CREATURE_TAGS.tame : "", e.kind.replaceAll("_", " ")].join(" ");
  const desc = firstSentence(CREATURE_NOTES[e.kind] ?? def.note ?? "") || (def.boss ? "A boss that guards its lair." : def.hostile ? "A hostile creature." : "A creature.");
  return {id: creatureEntryId(e.kind), tab: "creatures", name: def.name, desc, pic: {creature: e.kind, item: egg}, tags, group: def.boss ? "boss" : def.hostile ? "hostile" : "friendly", used: creatureUsed(e.kind, def), get, creativeOnly: !found, locate: biomes ? `creature:${e.kind}` : null};
}

/** Pure function. What a vehicle of a category does, for its "Used for" line. @example rideVerb("aircraft") // "Fly it" */
export const rideVerb = category => ({vehicle: "Drive it", aircraft: "Fly it", ship: "Sail it", boat: "Row it"})[category];

/** Query. The entry of a vehicle, aircraft, ship or boat. */
function vehicleEntry(e, rows) {
  const spec = {vehicle: VEHICLES, aircraft: PLANES, ship: SHIPS}[e.category]?.[e.kind] ?? {};
  const used = [chip("ride", rideVerb(e.category), [iconPic(CHIP_ICONS.ride)], {note: "Walk up to it and get in"})];
  if (spec.turret || spec.gun || spec.salvo) used.push(chip("fight", "It shoots", [iconPic(CHIP_ICONS.fight)], {note: ""}));
  const get = placesNaming(e.name, rows).map(k => chip("found", `Seen at ${k.label}`, [iconPic(iconOf(k), `place:${k.id}`)], {locate: k.id, note: k.group}));
  const found = get.length;
  const boat = e.category === "boat" && isItem("rowboat");
  if (boat) get.push(chip("recipe", "Boat item", [itemPic("rowboat")], {note: "Make it, then place it on water"}));
  get.push(chip("egg", `${e.name} Spawn Egg`, [{item: ITEM[e.key], to: itemEntryId(e.key)}], {note: "Creative only"}));
  const desc = {vehicle: "A vehicle you can drive.", aircraft: "An aircraft you can fly.", ship: "A ship you can sail.", boat: "A small boat."}[e.category];
  return {id: `vehicle:${e.id}`, tab: "vehicles", name: e.name, desc, pic: {item: ITEM[e.key]}, tags: `${e.category} vehicle ${e.kind.replaceAll("_", " ")} ${e.category === "aircraft" ? "plane flying air" : e.category === "ship" || e.category === "boat" ? "sea water boat" : "car road drive"}`, group: e.category, used, get, creativeOnly: !found && !boat, locate: null};
}

/** Query. The entry of a place row. */
function placeEntry(k) {
  const where = chip("found", k.group ?? "In the world", [iconPic(iconOf(k))], {locate: k.id, note: "Walk there"});
  return {id: `place:${k.id}`, tab: "places", name: k.label, desc: firstSentence(k.blurb ?? "") || "A place to visit.", pic: {icon: iconOf(k)}, tags: `${k.group ?? ""} ${k.tags ?? ""} place visit`, group: k.group ?? "Places", used: [chip("visit", "Visit it", [iconPic(CHIP_ICONS.visit)], {note: k.blurb ?? ""})], get: [where], creativeOnly: false, locate: k.id};
}

/** Query. The entry of a land biome. */
function biomeEntry(id) {
  const b = BIOMES[id];
  return {id: `biome:${b.key}`, tab: "places", name: b.name, desc: `The ${b.name.toLowerCase()} land.`, pic: {icon: BIOME_ICONS[b.key]}, tags: `land biome terrain ${b.key}`, group: "Land", used: [chip("visit", "Walk there", [iconPic(CHIP_ICONS.visit)], {note: ""})], get: [chip("found", "Out in the world", [iconPic(BIOME_ICONS[b.key])], {locate: `biome:${b.key}`, note: "Walk there"})], creativeOnly: false, locate: `biome:${b.key}`};
}

/** Pure function. Where a shop kind is found, in words. @example tierNote(1) // "Hamlets, towns and cities" */
export const tierNote = tier => ["", "Hamlets, towns and cities", "Towns and cities", "Large towns and cities", "Cities"][tier] ?? "Special place";

/** Query. The entry of a shop. */
function shopEntry(key, shop) {
  const used = [];
  for (const o of shop.sells) if (o.give[0] === COIN && isItem(o.get[0])) used.push(chip("buy", `Buy ${items[ITEM[o.get[0]]].name}`, [itemPic(o.get[0], o.get[1])], {note: priceNote({n: o.get[1], coins: o.give[1]})}));
  for (const o of shop.buys) if (o.get[0] === COIN && isItem(o.give[0])) used.push(chip("sell", `Sell ${items[ITEM[o.give[0]]].name}`, [itemPic(o.give[0], o.give[1])], {note: `${o.give[1]} for ${o.get[1]} coin${o.get[1] === 1 ? "" : "s"}`}));
  const place = shopLocate(shop);
  const get = [chip("found", shop.kind ? tierNote(shop.kind.tier) : "A special trader or place", [iconPic(CHIP_ICONS.shop)], {locate: place, note: place ? "Walk there" : ""})];
  return {id: `shop:${key}`, tab: "shops", name: shop.name, desc: shop.kind?.say ?? "A place to trade.", pic: shopPic(key), tags: `shop store trade buy sell market ${key.replaceAll("_", " ")}`, group: shop.special ? "Special" : "Town", used, get, creativeOnly: false, locate: place};
}

/**
 * Query. Builds every entry of the guide from the registries. Call `guide()` instead (it keeps the result).
 * @returns {{entries: object[], byId: Map<string, object>, byTab: Record<string, object[]>}}
 */
export function buildGuide() {
  const ix = indexes(), homes = creatureHomes(), rows = oneRowPerPlace(placeKinds()), entries = [];
  for (const it of items) if (it) entries.push(itemEntry(it, ix));
  for (const e of ENTRIES) entries.push(e.category === "creature" ? creatureEntry(e, rows, homes) : vehicleEntry(e, rows));
  for (const id of landBiomes()) entries.push(biomeEntry(id));
  for (const k of rows) entries.push(placeEntry(k));
  for (const [key, shop] of Object.entries(SHOPS)) entries.push(shopEntry(key, shop));
  const byId = new Map(entries.map(e => [e.id, e])), byTab = Object.fromEntries(TABS.map(t => [t.id, entries.filter(e => e.tab === t.id)]));
  if (byId.size !== entries.length) throw new Error(`guide: two entries share an id (${entries.length - byId.size} repeats)`);
  return {entries, byId, byTab};
}

let built = null;
/** Query. The guide's entries, built on first use (after every module has registered its items, recipes and places) and kept. */
export const guide = () => built ?? (built = buildGuide());
