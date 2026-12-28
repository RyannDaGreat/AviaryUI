/**
 * The facts a villager's lines are built from. Every fact is real state of the world or the person at the moment of the talk (what the game really knows);
 * a fact the game does not have is left out, and a line that needs it is simply not picked (talk/picker.js). Two layers:
 *   `factsFrom(raw)`   pure: turns plain gathered numbers and names into the flat facts object the line table reads
 *   `gather(g, m)`     query: reads the game (the person, the job, the town's ledger, the clock, the weather, the season, the memory) into `raw`
 *
 * Facts (all optional): household ("partner" or "quiet": a gnome who lives with a partner, mobs.js) name title a job workplace made stock doing atWork eating soldier | life cooking woken lone (the gnome's day, alive/life.js) | personality quirk outfit age clan | mood wary level known unwelcome helped jobTaken
 * | phase weather weatherWord wet season Season cold dry harbour region meteor | town hamlet bigTown shopsCount shopName shop shopSay sells lowGood plentyGood
 * | neighbour neighbourJob nJob neighbourWork | met recent longAgo days lastTopic lastAbout | where place (added by the Find lookup, talk/runtime.js).
 */
import {dayPhase} from "../alive/dayphase.js";
import {OCCUPATIONS} from "../occupations/table.js";
import {ABOUT} from "./lines.js";
import {LIFE_WORDS} from "../alive/daily.js";
import {levelOf} from "../shops/standing.js";
import {KIND} from "../shops/kinds.js";
import {items, ITEM} from "../items.js";
import {phaseOf} from "../meteors/storm.js";

/** Every key a line may use as a slot or a condition (tests/talk.mjs checks the table against this list). `where` and `place` come from the Find lookup (talk/runtime.js). */
export const FACT_KEYS = ["household", "life", "cooking", "woken", "lone", "name", "title", "a", "job", "workplace", "made", "stock", "doing", "atWork", "eating", "soldier", "personality", "quirk", "outfit", "age", "clan", "phase", "weather", "weatherWord", "wet", "season", "cold", "dry", "harbour", "region", "meteor",
  "level", "known", "unwelcome", "jobTaken", "helped", "town", "hamlet", "bigTown", "shopsCount", "shopName", "lowGood", "plentyGood", "shop", "shopSay", "sells", "neighbour", "neighbourJob", "nJob", "neighbourWork", "mood", "met", "lastTopic", "lastAbout", "recent", "longAgo", "days", "where", "place"];

/** What a worker says it is doing, by its job act (occupations/runtime.js `job.act`) and by where it is walking (`job.step.go`): first person, no capital. */
export const DOING_BY_ACT = {write: "writing a book", plant: "planting seedlings", water: "watering the beds", bake: "baking bread", hammer: "hammering out a tool", cast: "fishing", hand: "handing goods over", pick: "picking up goods", put: "putting the catch away", tidy: "tidying the stall", eat: "eating what I bought", idle: "taking a breather"};
export const DOING_BY_GO = {stand: "walking to work", cell: "walking to the beds", shore: "walking to the water", stall: "walking to the stall", home: "walking home"};

/** The weather kinds (weather/model.js `kindOf`) as a word for "it's ... out". */
export const WEATHER_WORDS = {clear: "clear", cloudy: "cloudy", drizzle: "drizzly", rain: "rainy", heavy: "pouring", storm: "stormy", snow: "snowy", blizzard: "blizzardy", fog: "foggy", sand: "sandy"};
/** Weather kinds in which people get wet. */
const WET = new Set(["drizzle", "rain", "heavy", "storm"]);
/** The standing level names (shops/standing.js) from which a town knows the player, and the one at which it does not want them. */
const KNOWN_LEVELS = new Set(["Regular", "Trusted", "Friend of the Town"]), UNWELCOME = "Unwelcome";
/** A good counts as running low under this share of the town's target stock, as plentiful over this share (shops/chain.js targets). */
export const LOW_SHARE = 0.3, PLENTY_SHARE = 1.15;
/** A talk this many world days after the last one counts as a long time. */
export const LONG_AGO_DAYS = 2;
/** A talk within this many world days of the last counts as "just now" (half a day). */
export const RECENT_DAYS = 0.5;
/** Seasons of the year clock that a line may name (the desert has none). */
const NAMED_SEASONS = new Set(["spring", "summer", "fall", "winter"]);

/**
 * Pure function. "a" or "an" for a word.
 *
 * @param {string} word
 * @returns {string}
 * @example article("baker") // "a"
 * @example article("elder") // "an"
 * @example article("hat") // "a"
 */
export const article = word => /^[aeiou]/i.test(word) ? "an" : "a";

/**
 * Pure function. How a person feels, from real state: wary of the player (the village remembers a killing), worried (a good the town needs is nearly gone), glad
 * (the town knows and trusts the player), else plain.
 *
 * @param {{wary: boolean, worried: boolean, level: string}} s
 * @returns {"wary"|"worried"|"glad"|"plain"}
 * @example moodOf({wary: true, worried: true, level: "Stranger"}) // "wary"
 * @example moodOf({wary: false, worried: true, level: "Trusted"}) // "worried"
 * @example moodOf({wary: false, worried: false, level: "Friend of the Town"}) // "glad"
 * @example moodOf({wary: false, worried: false, level: "Stranger"}) // "plain"
 */
export const moodOf = ({wary, worried, level}) => wary ? "wary" : worried ? "worried" : level === "Trusted" || level === "Friend of the Town" ? "glad" : "plain";

/**
 * Pure function. The facts object for a talk, from what was gathered. See the header for the list of keys.
 *
 * @param {object} raw - from `gather` (or made up by a test): {name, title, occ, workplace, made, stock, act, go, atWork, soldier, shop, look, tod, weather, season, cold, dry, harbour, region, meteor, town, level, wary, jobTaken, helped, neighbour, memory}
 * @returns {object} flat facts, every value a string or boolean
 *
 * @example factsFrom({name: "Pip", title: "baker", occ: "baker", tod: 0.25, weather: "rain"}).wet // true
 * @example factsFrom({name: "Pip", title: "baker", occ: "baker", tod: 0.25}).a // "a"
 * @example factsFrom({name: "Pip", tod: 0.7}).phase // "night"
 * @example factsFrom({name: "Pip", tod: 0.25, memory: {n: 2, daysAway: 3.4, topic: "weather"}}).lastAbout // "the weather"
 * @example factsFrom({name: "Pip", tod: 0.25, town: {name: "Brookmere", low: ["Bread"], plenty: [], tier: 2, kinds: ["Bakery"]}}).lowGood // "bread"
 */
export function factsFrom(raw) {
  const f = {}, set = (k, v) => { if (v !== undefined && v !== null && v !== "" && v !== false) f[k] = v; };
  const look = raw.look ?? {}, town = raw.town, mem = raw.memory, level = raw.level ?? "Stranger", nb = raw.neighbour;
  set("name", raw.name); set("title", raw.title); set("a", raw.title && article(raw.title)); set("job", raw.occ); set("workplace", raw.workplace);
  set("made", raw.made > 0 && String(raw.made)); set("stock", raw.stock > 0 && String(raw.stock));
  set("doing", raw.go ? DOING_BY_GO[raw.go] : raw.act ? DOING_BY_ACT[raw.act] : raw.life ? LIFE_WORDS[raw.life] : undefined);
  set("household", raw.household); set("life", raw.life); set("cooking", raw.cooking); set("woken", raw.woken); set("lone", raw.lone);
  set("atWork", Boolean(raw.atWork)); set("eating", raw.act === "eat"); set("soldier", raw.soldier);
  set("personality", look.personality); set("quirk", look.quirks?.[0]); set("outfit", look.outfit); set("age", look.age); set("clan", look.clan);
  set("phase", dayPhase(raw.tod)); set("weather", raw.weather); set("weatherWord", WEATHER_WORDS[raw.weather]); set("wet", WET.has(raw.weather));
  set("season", NAMED_SEASONS.has(raw.season) && raw.season); set("cold", raw.cold); set("dry", raw.dry); set("harbour", raw.harbour); set("region", raw.region); set("meteor", raw.meteor);
  set("level", level); set("known", KNOWN_LEVELS.has(level)); set("unwelcome", level === UNWELCOME); set("helped", raw.helped); set("jobTaken", raw.jobTaken);
  const low = town?.low?.[0]?.toLowerCase();
  set("town", town?.name); set("hamlet", town && town.tier === 1); set("bigTown", town && town.tier >= 3); set("shopsCount", town && String(town.kinds.length));
  set("shopName", town && town.kinds[0]?.toLowerCase()); set("lowGood", low); set("plentyGood", town?.plenty?.[0]?.toLowerCase());
  set("shop", raw.shop?.name); set("shopSay", raw.shop?.say); set("sells", raw.shop?.sells?.[0]?.toLowerCase());
  set("neighbour", nb?.name); set("neighbourJob", nb?.title); set("nJob", nb?.occ); set("neighbourWork", nb?.workplace);
  f.mood = moodOf({wary: Boolean(raw.wary), worried: Boolean(low), level});
  set("met", mem?.n > 0 && String(mem.n)); set("lastTopic", mem?.topic); set("lastAbout", mem?.topic && ABOUT[mem.topic]);
  if (mem?.n > 0) { set("recent", mem.daysAway < RECENT_DAYS); set("longAgo", mem.daysAway >= LONG_AGO_DAYS); set("days", mem.daysAway >= LONG_AGO_DAYS && String(Math.round(mem.daysAway))); }
  return f;
}

/** Pure function. The first word of a full name. @example firstName("Pell Thimblewick") // "Pell" */
export const firstName = full => full.split(" ")[0];

/**
 * Query. The scarcest and the most plentiful goods of a town's ledger, by display name: {low, plenty}. A good is low under LOW_SHARE of its target, plentiful over PLENTY_SHARE.
 *
 * @param {object} shops - the Shops runtime (`ledgerTable`) @param {string} ledgerId
 * @returns {{low: string[], plenty: string[]}}
 */
function stockWords(shops, ledgerId) {
  const rows = shops.ledgerTable(ledgerId)?.rows ?? [];
  return {low: rows.filter(r => r.target > 0 && r.share < LOW_SHARE).map(r => r.name), plenty: rows.filter(r => r.target > 0 && r.share > PLENTY_SHARE).sort((a, b) => b.share - a.share).map(r => r.name)};
}

/** A pot at work this close (blocks) to the person can be smelled: "smells like soup". */
const COOK_SMELL_RANGE = 24;

/** Query. The nearest other villager with a job within this many blocks of the person, the one it gossips about. */
const NEIGHBOUR_RADIUS = 40;

/**
 * Query. What the game knows that a talk with gnome `m` can use. Reads the mob, its job, the town ledger, the civic log, the clock, the weather, the season, the
 * meteor storms and the memory of past talks. Changes nothing (a ledger is looked at, not advanced).
 *
 * @param {object} g - the game @param {object} m - the gnome mob @param {string|null} key - the person's memory key (its spawn point), or null when it has none
 * @returns {object} `raw` for `factsFrom`
 */
export function gather(g, m, key) {
  const jobs = g.alive.jobs, job = m.job, occ = job ? OCCUPATIONS[job.occ] ?? null : null, b = m.body, day = g.alive.worldDay();
  const l = g.shops.settlementAt(b.x, b.z), kind = m.shop ? KIND[m.shop] ?? null : null, civic = l && g.shops.civic;
  const deed = key ? g.alive.memory.deed("talk", key) : null, site = g.weather.active ? g.weather.site : null;
  const stock = l ? stockWords(g.shops, l.id) : {low: [], plenty: []};
  const near = g.mobs.list.find(o => o !== m && o.kind === "gnome" && !o.removed && o.job?.tag && Math.hypot(o.body.x - b.x, o.body.z - b.z) <= NEIGHBOUR_RADIUS);
  const nOcc = near && OCCUPATIONS[near.job.occ];
  const storm = g.meteors?.last == null ? null : g.meteors.storms.map(s => phaseOf(s, g.meteors.last)).find(phase => phase !== "before");
  return {
    name: m.gnomeName ? firstName(m.gnomeName) : undefined, title: job?.title ?? (m.soldier ? "guard" : kind ? "shopkeeper" : undefined), occ: job?.occ ?? (m.soldier ? "soldier" : kind ? "shopkeeper" : "resident"),
    workplace: occ?.place ? occ.placeName : undefined, made: job?.made, stock: job?.place?.stock, act: job?.act, go: job?.step?.go,
    household: m.household ?? undefined, life: m.life && m.life.state !== "free" ? m.life.state : undefined, woken: Boolean(m.life && m.life.wantBed && g.mobs.time < m.life.wokenUntil), lone: Boolean(m.life?.lone), cooking: jobs.kitchens().some(k => Math.hypot(k.x - b.x, k.z - b.z) <= COOK_SMELL_RANGE),
    atWork: Boolean(job && jobs.dutyOf(job, occ) === "work"), soldier: Boolean(m.soldier), shop: kind ? {name: kind.name, say: kind.say, sells: kind.sells.map(([item]) => items[ITEM[item]].name)} : undefined,
    look: m.appearance ?? undefined, tod: g.timeOfDay, weather: g.weather.active ? g.weather.kind : undefined, season: g.seasons.here, cold: site ? site.cold > 0.5 : false, dry: site ? site.arid > 0.5 : false, harbour: site ? site.harbour > 0.5 : false,
    region: g.atlas.regionOf(b.x, b.z).name, meteor: storm ?? undefined,
    town: l ? {name: l.name, tier: l.tier, kinds: l.kinds.map(k => KIND[k].name), ...stock} : undefined,
    level: l ? levelOf(l.civic.standing).name : undefined, wary: Boolean(m.wary),
    jobTaken: Boolean(civic?.active.some(q => q.board === l.id)), helped: Boolean(civic && [...civic.done].some(id => id.startsWith(`${l.id}|`))),
    neighbour: near ? {name: firstName(near.gnomeName ?? near.job.tag), title: near.job.title, occ: near.job.occ, workplace: nOcc?.placeName} : undefined,
    memory: deed ? {n: deed.n, topic: deed.topic, daysAway: day - deed.day} : undefined,
  };
}
