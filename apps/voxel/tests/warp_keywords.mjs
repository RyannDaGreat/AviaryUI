// Warp keywords (owner msgs 298-300): the words a player types into Warp must find the thing. Runs the real search (warp/rank.js with the tags of warp/tags.js) over the real
// Places rows and demos of the shared world. A keyword fails when it finds nothing, or when none of the first TOP_N hits is what it is for.
// Also runs every `@example expr // result` of the warp files (the docstring examples), and checks that every row and demo carries tags.
// Run: node tests/warp_keywords.mjs     Exit code 1 when a check fails.
import {readFileSync} from "node:fs";
import "../src/game/universe/index.js"; // registers the atlas rows (the game imports it)
import {placeKindsIn, terrainFor} from "../src/game/places.js";
import {DEMO_GROUPS} from "../src/game/demos.js";
import {demoTargets} from "../src/game/warp/demos.js";
import * as rank from "../src/game/warp/rank.js";
import * as tags from "../src/game/warp/tags.js";
import * as text from "../src/game/warp/text.js";
import * as demosModule from "../src/game/warp/demos.js";
import {ONLINE_SEED} from "../src/game/net/net.js";

/** How many of the best hits a keyword may find its target among. A screenful of the Warp list. */
const TOP_N = 8;

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; if (!ok || process.env.VERBOSE) console.log(ok ? "ok  " : "FAIL", name, info); };

const places = placeKindsIn(terrainFor(ONLINE_SEED));
const all = [...places, ...demoTargets(DEMO_GROUPS, places)];
const top = word => rank.rankTargets(all, word).slice(0, TOP_N);
const text_of = t => `${t.id} ${t.label}`.toLowerCase();

/**
 * keyword -> a RegExp one of the first TOP_N hits must match (against "<id> <label>"). Words players try for what the owner asked for. A word with no regex only has to find something.
 * Features that are not built yet are not listed (mech suits, bowling alley and pool hall as places: tests/warp.mjs and the owner's list in agents/todo.md).
 */
const EXPECT = {
  "coaster": /coaster/, "roller coaster": /coaster/, "rollercoaster": /coaster/, "roller coasters": /coaster/, "rides": /coaster|park/, "ride": /coaster|park|rail|line/, "great coaster": /coaster:ridge/, "sky coaster": /coaster:sky|sky island coaster/,
  "wooden coaster": /coaster.wooden/, "wooden roller coaster": /coaster.wooden/, "timber coaster": /coaster.wooden/, "inverted coaster": /coaster.inverted/, "hanging coaster": /coaster.inverted/, "launch coaster": /coaster.launch/, "launched coaster": /coaster.launch/, "coaster with loops": /coaster/,
  "theme park": /themepark|coaster park/, "amusement park": /themepark|coaster park/, "ferris wheel": /themepark|coaster park/, "carousel": /themepark|coaster park/,
  "water park": /water park/, "waterpark": /water park/, "wave pool": /water park/, "lazy river": /water park/, "water slide": /water park/, "water slides": /water park/, "log flume": /water park/, "flume": /water park/,
  "haunted house": /haunted park/, "ghost train": /haunted park/, "haunted park": /haunted park/, "graveyard maze": /haunted park/, "dark ride": /haunted park/,
  "medieval fair": /medieval fair/, "jousting": /medieval fair/, "joust": /medieval fair/, "tavern": /medieval fair/, "renaissance faire": /medieval fair/,
  "space park": /space park/, "rocket drop": /space park/, "flying saucer": /space park/, "star tunnel": /space park/, "moon buggies": /space park/,
  "harvest fair": /harvest fair/, "hay maze": /harvest fair/, "tractor ride": /harvest fair/, "petting zoo": /harvest fair/, "county fair": /harvest fair/,
  "carnival": /carnival/, "circus": /carnival/, "big top": /carnival/, "funhouse": /carnival/, "clown": /carnival/, "trapeze": /carnival/,
  "go karts": /funfair|park|fair|carnival/, "go-karts": /funfair|park|fair|carnival/, "karting": /funfair|park|fair|carnival/, "funfair": /funfair|park|fair|carnival/, "fairground": /funfair|park|fair|carnival/,
  "arcade": /arcade/, "bowling": /bowling/, "billiards": /pool/, "pool table": /pool/, "arcades": /arcade/, "games": /arcade|themepark|coaster park/, "video games": /arcade/,
  "traffic": /city/, "taxi": /city/, "cars": /city|army|jeep|police/, "skyscraper": /city/,
  "tank": /tank/, "tanks": /tank/, "plane": /carrier|airbase|kestrel/, "planes": /carrier|airbase|kestrel/, "airport": /airbase|kestrel/, "airplane": /carrier|airbase|kestrel/, "jet": /carrier|airbase|kestrel/,
  "helicopter": /carrier|airbase|kestrel/, "carrier": /carrier/, "aircraft carrier": /carrier/, "airbase": /airbase/, "submarine": /carrier|longshore|harbo|pier/, "navy": /carrier|longshore/,
  "dino": /dino/, "dinosaur": /dino/, "dinosaurs": /dino/, "jurassic park": /dino/, "fossil": /fossil/, "fossils": /fossil/, "museum": /dino|fossil/, "dig site": /fossil/, "excavation": /fossil/, "amber": /fossil/, "dinosaur skeleton": /fossil/, "paleontology": /fossil/,
  "zombie": /zombie|fallen village|plague/, "zombies": /zombie|fallen|plague/, "zombie village": /fallen/, "virus": /plague|fallen|blight/, "infection": /plague|fallen|blight/, "plague": /plague|fallen|blight/, "blight": /blight/, "hospital": /clinic|plague|fallen|village|shop/, "clinic": /clinic|plague|fallen|shop/,
  "gold mine": /vein terraces/, "gold": /vein terraces/, "motherlode": /vein terraces/, "nugget": /vein terraces/, "magnet": /lodestone/, "magnetic": /lodestone/, "lodestone": /lodestone/, "magnet cave": /lodestone/,
  "cave": /cave|cavern|deep/, "caves": /cave|cavern|deep/, "camp": /camp/, "cave camp": /camp/, "mine": /mine/, "mines": /mine/, "miners": /mine|quarry/, "minecart": /mine|rail/,
  "boat": /boat|pier|harbo|dock/, "boats": /boat|pier|harbo|dock/, "sailing": /boat|sail|island|kettle|pier/, "portal": /portal/, "portals": /portal/, "portal gun": /testlab|test_facility|portal/,
  "ice skates": /gym_frost|frost rink/, "skating": /frost rink/, "ice rink": /frost rink/, "grenade": /combat|range|arena|gun|front/, "grenades": /combat|range|arena|gun|front/,
  "meteor": /meteor/, "meteors": /meteor/, "shooting star": /meteor|star/, "asteroid": /meteor|asteroid|launch/, "alien": /moon|crashed|cube|edge|pillar|alien/, "aliens": /moon|crashed|cube|edge|pillar|alien/, "moon man": /meteor|moon/,
  "moon": /moon/, "moon base": /moon/, "space": /space|moon|launch|station|hesper/, "space station": /station/, "spaceship": /launch|hesper|station|starship|spaceship/, "rocket": /launch|space/, "rover": /moon/,
  "cat": /\bcats?\b|village|countryside/, "cats": /\bcats?\b|village|countryside/, "kitten": /\bcats?\b|village|countryside/, "dog": /dog|wolf|village|countryside/, "wolf": /wolf|blizzard|countryside|frost/, "horse": /horse|countryside|stable|homestead/,
  "dungeon": /dungeon/, "dungeons": /dungeon/, "boss": /dungeon|front|dragon|vampire|ironhold/, "castle": /castle|keep/, "fortress": /citadel|ironhold|keep|castle/,
  "library": /librar/, "libraries": /librar/, "book": /librar|ages|book/, "books": /librar|ages|book/, "linking book": /ages:library|library of ages/, "link book": /ages:library|library of ages/, "linking books": /ages:library|library of ages/,
  "myst": /ages|age:/, "age": /ages|age:/, "ages": /ages|age:/, "puzzle": /test|ages|age:|chamber/, "puzzle age": /ages|age:/, "d'ni": /ages|age:/, "uru": /ages|age:/, "riven": /ages|age:/,
  "maze": /maze|glasshouse|gym_|archipelago/, "labyrinth": /maze|glasshouse|gym_|archipelago/, "hedge maze": /glasshouse|maze/, "haunted": /haunt|crypt|vampire|catacomb|landmark|ghost/, "ghost": /haunt|crypt|vampire|catacomb|ghost/, "spooky": /crypt|vampire|catacomb|backrooms|haunt/, "scary": /crypt|vampire|backrooms|zombie|fallen|dungeon/,
  "vampire": /vampire/, "dracula": /vampire/, "backrooms": /backrooms|yellowrooms/, "back rooms": /backrooms|yellowrooms/, "the backrooms": /backrooms|yellowrooms/, "liminal": /backrooms|yellowrooms|liminal/, "liminal space": /backrooms|yellowrooms|liminal/,
  "level 0": /yellowrooms|backrooms/, "yellow room": /backrooms|yellowrooms|yellow/, "yellow rooms": /backrooms|yellowrooms/, "noclip": /backrooms|yellowrooms/, "pool rooms": /pool/,
  "city": /city/, "town": /town/, "village": /village/, "farm": /farm/, "market": /market/, "shop": /shop|market|store/, "supermarket": /superstore|shop|market|mall/, "mall": /mall|superstore|arcade/, "store": /store|shop/,
  "sky island": /sky ?island|island/, "floating island": /floating|island/, "airship": /airship/, "balloon": /airship|sky|balloon/, "glider": /summit|mountain|airbase|skyraft/, "hang glider": /summit|mountain/, "waterfall": /fall/, "jetpack": /space|launch|outfitter|city/,
  "volcano": /dino|lava|underworld|volcano/, "lava": /lava|underworld|magma|cinder/, "nether": /cinder|underworld/, "underworld": /underworld/, "treasure": /treasure|vault|crypt|pirate/, "pirate": /pirate/, "pirates": /pirate/, "bandit": /bandit/, "dragon": /dragon/, "wizard": /wizard/, "witch": /wizard/, "magic": /wizard|ages|magic/,
  "gnome": /gnome|village|crossing/, "giant": /giant/, "giants": /giant/, "beanstalk": /beanstalk|giants/, "military": /army|military|front/, "army": /army|military|front/, "war": /front|army|military/, "campaign": /front/, "mission": /front/, "shooter": /front|arena|army|range/,
  "shoot": /arena|front|range|army/, "fight": /arena|front|dungeon|duel|gym/, "battle": /arena|front|gym|duel/, "arena": /arena/, "duel": /duel/, "pvp": /arena|duel/, "pokemon": /buddy|gym|dino/, "buddy": /buddy|gym|dino/, "capture": /dino|buddy|gym/,
  "trade": /market|shop|village|crossing/, "quest": /story|trail|front|ages|dungeon/, "explore": /explor|wonder|wild/, "relax": /scene|swing|bench|picnic|dock|hammock|garden|vignette/, "chill": /scene|swing|bench|picnic|dock|hammock|garden|vignette/,
  "fish": /pier|fish|dock/, "fishing": /pier|fish|dock/, "secret": /secret/, "hidden": /secret|hidden|ruin/, "lighthouse": /lighthouse/, "windmill": /windmill|mill/, "factory": /works|workshop|mill|steam/, "workshop": /workshop/, "laboratory": /test|lab/, "science": /test|lab/, "glados": /test|lab/,
  "stargate": /gate/, "ring gate": /gate/, "elevator": /elevator/, "train": /rail/, "railway": /rail/, "bridge": /bridge/, "hotel": /hotel/, "police": /police/, "festival": /festiv/, "fireworks": /festiv/, "music": /music|mall|walk/, "zoo": /safari/, "safari": /safari/,
  "garden": /garden/, "crystal": /crystal/, "mushroom": /mushroom|hollow|glowcap/, "glowworm": /glowworm/, "spider": /silk|warren|spider/, "monster": /dungeon|danger|bestiary|zombie|dragon|crypt|gym|buddy|rib halls/, "monsters": /dungeon|danger|bestiary|zombie|dragon|crypt|gym|buddy|rib halls/, "loot": /loot|treasure|vault|crypt|army|dungeon/,
  "roots": /root/, "pillars": /column/, "temple": /column|temple/, "hypostyle": /column/, "sarcophagus": /column/, "pharaoh": /column/, "mummy": /column/, "hieroglyph": /column/, "karnak": /column/, "root cave": /root/, "world tree": /root/, "giant roots": /root/, "treant": /root/, "ent": /root/, "sap": /root/,
  "weapon": /range|arena|gun|army|front/, "weapons": /range|arena|gun|army|front/, "gun": /gun|range|arena|front|army/, "guns": /gun|range|arena|front|army/, "mountain": /mountain/, "everest": /mountain|summit/, "salt mine": /salt/, "wieliczka": /salt/, "desert": /desert|oasis|sand|salt/, "snow": /snow|blizzard|frost/, "jungle": /jungle|mossgate|dino|bamboo|grove|vine|rainforest/,
  "ocean": /sea|tide|reef|low ?tide|harbo|pier/, "beach": /beach|shore|landing/, "underwater": /sunken|drowned|flooded|low ?tide|sea/, "sunken": /sunken|drowned|flooded/,
  "cube world": /cube|pillar|edge/, "planet": /moon|cube|launch|space|pillar/, "start": /start|spawn|fresh|wanderer/, "tutorial": /start|fresh|wanderer|spawn/, "spawn": /spawn|start|fresh|wanderer/, "demo": /./, "demos": /./,
};

for (const [word, expected] of Object.entries(EXPECT)) {
  const hits = top(word);
  check(`"${word}" finds something`, hits.length > 0, "nothing");
  if (hits.length) check(`"${word}" finds the right thing in the first ${TOP_N}`, hits.some(h => expected.test(text_of(h)) || expected.test(h.label.toLowerCase())), hits.map(h => h.label).join(" | "));
}

/* common ways to type the same thing give the same first hit */
const SAME = [["back rooms", "backrooms"], ["linking book", "linking books"], ["dinosaur", "dinosaurs"], ["aircraft carrier", "aircraft carriers"], ["library", "libraries"]];
for (const [a, b] of SAME) check(`"${a}" and "${b}" agree on the first hit`, top(a)[0]?.id === top(b)[0]?.id, `${top(a)[0]?.label} vs ${top(b)[0]?.label}`);
/* a typo still finds it */
for (const [typo, expected] of [["dinasaur", /dino/], ["rolercoaster", /coaster/], ["zombi", /zombie|fallen|plague/], ["libary", /librar/], ["backroms", /backrooms|yellowrooms/], ["catsle", /castle/]])
  check(`typo "${typo}" still finds it`, top(typo).some(h => expected.test(text_of(h))), top(typo).map(h => h.label).join(" | ") || "nothing");
/* a short word is not found inside another word */
check(`"ant" is not found inside "Lantern"`, !rank.rankTargets([{label: "Lantern City", tags: ""}], "ant").length);

/* the owner: "the Ikea needs to be searchable by Ikea": every Nookery superstore row and demo is found by these words, in the Warp list, Find / locate and the Demos search (all use rank.rankTargets) */
for (const word of ["ikea", "IKEA", "Ikea", "ikea store", "furniture store", "furniture", "superstore", "showroom"]) {
  const ids = top(word).map(h => h.id);
  for (const id of ["superstore", "superstore_basement", "superstore_backrooms"])
    check(`"${word}" finds ${id}`, all.some(t => t.id === id) && rank.rankTargets(all, word).slice(0, 20).some(h => h.id === id), ids.join(" | "));
}
const demoSearch = demoTargets(DEMO_GROUPS, []); // the Demos search box on the title screen searches these (ui/Title.svelte)
check('Demos search "ikea" finds the Superstore demo', rank.rankTargets(demoSearch, "ikea").some(h => h.demo && /superstore/.test(h.id + h.label.toLowerCase())), rank.rankTargets(demoSearch, "ikea").map(h => h.label).join(" | ") || "nothing");

/* every row and every demo carries tags (a new group of rows, or a new demo section, needs a rule in tags.js) */
const untagged = all.filter(t => !tags.tagsOf(t));
check(`every row and demo has tags (${all.length})`, untagged.length === 0, untagged.slice(0, 8).map(t => `${t.id} [${t.group}${t.section ? ` / ${t.section}` : ""}]`).join(", "));
check("demos are in the search", all.some(t => t.demo) && top("zombie night").some(t => t.demo));
check("a demo with the name of a row is listed once (the row)", !all.some(t => t.demo && places.some(p => text.normalize(p.label) === text.normalize(t.label))));

/* the docstring examples: `@example expr // result` in each warp file, run for real (the result after // must read as JSON, else the example is skipped) */
const scope = {...rank, ...tags, ...text, ...demosModule};
for (const file of ["rank.js", "tags.js", "text.js", "demos.js"]) {
  const source = readFileSync(new URL(`../src/game/warp/${file}`, import.meta.url), "utf8");
  for (const [, expr, expected] of source.matchAll(/@example (.+?) \/\/ (\S[^\n]*?)(?:\s{2,}\(.*)?$/gm)) {
    let want; try { want = JSON.parse(expected.replace(/;$/, "")); } catch { continue; }
    const got = new Function(...Object.keys(scope), `return (${expr});`)(...Object.values(scope));
    check(`${file} example ${expr.slice(0, 70)}`, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}

console.log(failed ? `${failed} check(s) failed` : `warp keywords: all pass (${Object.keys(EXPECT).length} keywords, ${all.length} targets)`);
process.exit(failed ? 1 : 0);
