// Plain titles (owner msg 300: "we have X at home names ... have gotta be replaced with WHAT THEY ARE"). Three checks:
//  1. no title in the Places rows, the Demos menu (names and sections), the Warp atlas rows or a Backrooms title card is a knock-off name from FORBIDDEN;
//  2. everything in the Backrooms (the Liminal places rows, the Backrooms demos, every level's title card and notebook page) says "Backrooms";
//  3. the old names still work as search words: each ALIAS finds its place among the first TOP_N hits of the real Warp search.
// Run: node tests/names295.mjs     Exit code 1 when a check fails.
import "../src/game/universe/index.js"; // registers the atlas rows (the game imports it)
import {placeKinds, placeKindsIn, terrainFor} from "../src/game/places.js";
import {DEMO_GROUPS} from "../src/game/demos.js";
import {demoTargets} from "../src/game/warp/demos.js";
import * as rank from "../src/game/warp/rank.js";
import {LEVEL_IDS, levelCard} from "../src/game/liminal/guide/levels.js";
import {mapOf, pageOf} from "../src/game/liminal/guide/notebook.js";
import {Notebook} from "../src/game/liminal/guide/notebook.js";
import {ONLINE_SEED} from "../src/game/net/net.js";

/** The in-universe stand-in names that must not be a title any more: what each one stood for is in the comment. */
const FORBIDDEN = [
  [/lucky mile/i, "Las Vegas"], [/nookery/i, "IKEA"], [/lantern city/i, "Big City"], [/highfield/i, "Military Airbase"],
  [/halcyon lattice/i, "Underground Station"], [/vesper keep/i, "Castle"], [/skyraft/i, "Floating Island with Waterfall"],
  [/the lantern lands(?! \(main world\))/i, "The Lantern Lands (main world)"], [/^the yellow rooms$/i, "Backrooms: Level 0"],
];
/** word typed into Warp -> a RegExp one of the first TOP_N hits must match (against "<id> <label>"). */
const ALIASES = {
  "lucky mile": /luckymile|lucky_mile|vegas/i, "luckymile": /luckymile|lucky_mile|vegas/i, "grand tick": /luckymile|lucky_mile|vegas/i, "vegas": /luckymile|lucky_mile|vegas/i, "las vegas": /luckymile|lucky_mile|vegas/i,
  "nookery": /superstore|ikea/i, "ikea": /superstore|ikea/i, "superstore": /superstore|ikea/i,
  "backrooms": /backrooms/i, "yellow rooms": /backrooms|yellowrooms/i, "level 0": /backrooms|yellowrooms/i,
  "lantern city": /big city|\bcity\b/i, "vesper keep": /castle|keep/i, "halcyon lattice": /lattice|underground station/i,
  "highfield": /airbase/i, "highfield airbase": /airbase/i, "skyraft": /skyraft|floating island/i, "nether": /cinder|underworld/i, "the lantern lands": /main world|lantern lands/i,
};
/** How many of the best hits an alias may find its target among: a screenful of the Warp list (as tests/warp_keywords.mjs). */
const TOP_N = 8;

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; if (!ok || process.env.VERBOSE) console.log(ok ? "ok  " : "FAIL", name, info); };

const places = placeKinds(), shown = placeKindsIn(terrainFor(ONLINE_SEED));
const demos = DEMO_GROUPS.flatMap(([, list]) => list);
const titles = [
  ...places.map(k => ["Places row", `${k.id}`, k.label]),
  ...DEMO_GROUPS.map(([section]) => ["Demo section", section, section]),
  ...demos.flatMap(d => [["Demo name", d.id, d.name], ["Demo world name", d.id, d.spec?.name ?? d.name]]),
  ...LEVEL_IDS.map(id => ["Level card", id, `${levelCard(id).kicker} ${levelCard(id).name}`]),
];
for (const [re, instead] of FORBIDDEN) {
  const hits = titles.filter(([, , title]) => re.test(title));
  check(`no title is "${re.source}" (say "${instead}")`, hits.length === 0, hits.map(([kind, id, title]) => `${kind} ${id}: ${title}`).join("; "));
}

check("every Places row has a label and a group", places.every(k => k.label && k.group));
check("the shown Warp rows include IKEA and Las Vegas", shown.some(k => k.label === "IKEA") && places.some(k => /^Las Vegas/.test(k.label)));

const liminalRows = places.filter(k => k.group === "Liminal places"), backroomsDemos = DEMO_GROUPS.find(([name]) => /backrooms/i.test(name))[1];
check("there are Backrooms rows and demos to check", liminalRows.length > 50 && backroomsDemos.length > 15, `${liminalRows.length} rows, ${backroomsDemos.length} demos`);
check("every Liminal places row says Backrooms", liminalRows.every(k => /backrooms/i.test(k.label)), liminalRows.filter(k => !/backrooms/i.test(k.label)).map(k => k.label).join("; "));
check("every Backrooms demo says Backrooms", backroomsDemos.every(d => /backrooms/i.test(d.name)), backroomsDemos.filter(d => !/backrooms/i.test(d.name)).map(d => d.name).join("; "));
check("every level's title card says Backrooms", LEVEL_IDS.every(id => /^Backrooms: Level \d$/.test(levelCard(id).kicker)), LEVEL_IDS.map(id => levelCard(id).kicker).join(", "));
const nb = new Notebook(null);
check("a level's notebook page says Backrooms", LEVEL_IDS.every(id => !pageOf(nb, id) || /^Backrooms: /.test(pageOf(nb, id).kicker)));

const all = [...places, ...demoTargets(DEMO_GROUPS, places)];
for (const [word, want] of Object.entries(ALIASES)) {
  const top = rank.rankTargets(all, word).slice(0, TOP_N);
  check(`searching "${word}" finds ${want}`, top.some(t => want.test(`${t.id} ${t.label}`)), top.map(t => t.label).join(" | "));
}
console.log(failed ? `${failed} failed` : "plain titles: ok");
process.exit(failed ? 1 : 0);
