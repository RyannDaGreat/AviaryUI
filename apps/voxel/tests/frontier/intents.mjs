// Frontier proposals ledger tool: reads what villagers said they wanted that the sim cannot express, sorts it into verbs the sim already
// has and NEW verbs, and keeps the ledger agents/reports/frontier_proposals.json (verb, the primitive it would need, how many distinct
// villagers and runs raised it, one quote, status). A proposal is built only after it recurs across villagers and has an in-world cause.
// Run: node tests/frontier/intents.mjs --events <events.json> [--events ...] --run <label>      (unexpressed_intent events of a run)
//      node tests/frontier/intents.mjs --wants <wants.txt> --run <label>                         (play-through lines "C <day> <role> W: <text> | P: ...")
//      node tests/frontier/intents.mjs --lines <file.txt> --run <label>                          (one intent per line, villager = the line number: interview answers)
// Add --ledger <path> to use another ledger file. Texts that match no verb are printed as UNCLASSIFIED: extend VERBS below (that is the review step).
// This measurement tool lives here, not in tests/*.mjs, so the default test lists do not run it.
import {readFileSync, writeFileSync, existsSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const DEFAULT_LEDGER = join(REPO_ROOT, "agents", "reports", "frontier_proposals.json");

/**
 * Verb table. kind "known": the sim already has this verb (policy and possession options: work, apprentice, trade, scout, move, rest, talk, projects).
 * kind "new": the sim has no such verb; `primitive` is the smallest thing it would need. Order matters: the first matching verb wins, so
 * the specific new verbs come before the broad known ones.
 */
export const VERBS = [
  {id: "festival", kind: "new", primitive: "festival as a choice: attend a named event in a town, with a chosen household or friends, costing coin and days", re: /fireworks (night|show)|festival|\bfair\b|see the fireworks|watch .*fireworks|the show\b/i},
  {id: "ask_master_to_take_me_on", kind: "new", primitive: "request and offer protocol: ask a named master to take me on (answer depends on trust and a fee), instead of only the master list the policy reads", re: /(take|takes) me on|never had the nerve to ask|ask .* (master|baker|smith) |nobody has offered to teach|someone who will take me|master .* (to )?take|find a master/i},
  {id: "save_with_spouse", kind: "new", primitive: "a shared household purse or a joint project with the spouse (a project with two owners)", re: /(put|save|saving)[^.]* (together|with (my )?(wife|husband|spouse))|(me and|and me) .* put by|together .* coin/i},
  {id: "own_particular_thing", kind: "new", primitive: "ownership of a named thing (a boat, a cart, a piece of land) that can be bought, patched and passed on", re: /(my own|own) (boat|cart|land|house|piece of land)|boat patched|bigger piece of land|a piece of land|buy .* (boat|cart)|\bpatched\b/i},
  {id: "visit_far_kin", kind: "new", primitive: "travel for a social purpose (visit named kin in another town) with a cost and a deadline, and word sent ahead", re: /(go|going) (and )?see (my )?(\w+ )?(sister|brother|daughter|son|mother|father|kin)|see (my )?\w+( \w+)? in (her|his|their) town|get word to|visit (my|her|his)/i},
  {id: "be_invited", kind: "new", primitive: "invitations: one person asks another to a thing, and the answer matters (company, a share of an event)", re: /invit|someone to hold my arm|with someone\b|go out to people together|asked to come/i},
  {id: "buy_gift", kind: "new", primitive: "gifts as goods: buy a named thing for a named person, which changes the tie", re: /buy [A-Za-z]+ something|a gift|a present|something for the winter|buy .* for (him|her|them|Lina|the children)/i},
  {id: "keepsake", kind: "new", primitive: "keepsake objects that a person keeps, gives, loses or inherits", re: /keepsake|heirloom|token of|remind(s)? me of|something to remember|\bI keep (my|the|a|Milo|Otto)|to pass (it )?(down|on)/i},
  {id: "pet", kind: "new", primitive: "pets: a living companion that belongs to a household", re: /\b(pet|dog|cat|puppy|kitten|hound|sheepdog|horse|ox)\b/i},
  {id: "theft", kind: "new", primitive: "taking goods or coin from a named person or store without consent, with detection, a law and a tie cost", re: /steal|\bsnatch|pick(ing)? (his|her|their|a) pocket|take .* without (asking|paying)/i},
  {id: "burglary", kind: "new", primitive: "entering a home or store to take goods (needs ownership of goods and houses, locks, watch)", re: /burgl|break(ing)? in|sneak into/i},
  {id: "rally", kind: "new", primitive: "rallying a crowd: calling people together for a purpose (protest, defence, a vote), with a result that depends on who comes", re: /rally|gather (the|all) (town|people|neighbo)|call (a|the) (meeting|crowd)|stand together|speak to the (town|crowd)/i},
  {id: "improve_workplace", kind: "new", primitive: "upgrade a workplace (a second hearth, a bigger workshop) as a project of the worker, with materials and a cost", re: /second hearth|forge running|workshop built up|build (up )?(the|my) (forge|workshop|oven)/i},
  {id: "ask_for_house", kind: "new", primitive: "a request to the town for a house: a place in a queue or an empty house given to a named household (the answer depends on need, who has put labour or coin in, and the town's say), instead of homes() handing the lowest free house to whoever has none", re: /waiting list|front of the line|assign us|(ask|go to) .*(council|town hall|treasury).*(house|plot|planks)|empty houses?|given to my/i},
  {id: "claim_by_labour", kind: "new", primitive: "a claim on the thing you helped build: the household that put its labour or coin into a house gets it (a named owner of the house, not the next free number)", re: /in exchange for the key|for a share of the wages|offer to (work|put) .*(build|walls)|house go to the ones who built/i},
  {id: "temporary_shelter", kind: "new", primitive: "a temporary shelter (a barn, a shed, a lean-to) a household can sleep in, with the cost of the materials, while its house is built", re: /\bbarn\b|empty shed|\bshed\b|\btent\b|lean-?to/i},
  {id: "stop_work_and_rest", kind: "known", sim: "rest option", re: /stop work and rest|to rest\b|rest from work|sit down somewhere/i},
  {id: "build_own_shelter", kind: "known", sim: "selfBuild: a household with no bed raises its own cabin from wood it cuts (sim.js selfBuild); the villager did not know of it", re: /fell and saw|raise a (small )?shelter|build (my|a) (own )?(shelter|hut|cabin)/i},
  {id: "learn_trade", kind: "known", sim: "work / apprentice options", re: /learn (the |a )?(trade|craft|baking|fishing)|take up (work|a trade)|trade that pays|sawyer work|quarry or the smithy|baker.s (trade|craft)|learn (to )?\w+/i},
  {id: "trade_run", kind: "known", sim: "trade / scout options", re: /carry (a )?(bigger )?(load|goods)|real profit|market in|see (its|what) .*(fetch|sold for)|sold for|true prices|fresh prices|prices (there|in)|guesses about prices|see (its|the) market/i},
  {id: "move_house", kind: "known", sim: "move option", re: /move (house|the household)|find work in|new town/i},
  {id: "make_friends", kind: "known", sim: "talk command and the befriend project", re: /friends|proper talk|ask .* more about|get closer to/i},
  {id: "save_money", kind: "known", sim: "saving is a part of projects (raise, workshop, tools)", re: /put(ting)? by|save|saving|earn enough|coin to pay/i},
];

/** Pure function. The verb of a text (first matching VERBS entry) or null. @example verbOf("I want to see my Sanne in her town").id // "visit_far_kin" */
export function verbOf(text) { return VERBS.find(v => v.re.test(text)) || null; }

/** Pure function. Parses `--name value` pairs; a flag may repeat (values collect in an array). @example parseFlags(["--run", "a", "--events", "x"]) // {run: ["a"], events: ["x"]} */
export function parseFlags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith("--") || argv[i + 1] === undefined) throw new Error("bad argument near " + argv[i] + " (expected --name value)");
    (out[argv[i].slice(2)] ||= []).push(argv[i + 1]);
  }
  return out;
}

/** Pure function. Intents from play-through want lines "C <day> <role> W: <text> | P: ...". @example wantsOf("C 387 guard W: I want a boat. | P: x") // [{who: "guard", text: "I want a boat."}] */
export function wantsOf(text) {
  return text.split("\n").map(l => l.match(/^C \d+ (.+?) W: (.*?)( \| P:.*)?$/)).filter(Boolean).map(m => ({who: m[1], text: m[2]}));
}

/** Pure function. Intents from a run's events (kind unexpressed_intent): who = person id. */
export function intentsOf(events) { return events.filter(e => e.kind === "unexpressed_intent").map(e => ({who: "person " + e.data.person, text: e.data.text, at: e.data.at})); }

/** Pure function. The clauses of a text, one want each (split at sentence ends, semicolons, ", and I want" and "but"). @example clausesOf("I want a boat, and I want to rest.").length // 2 */
export function clausesOf(text) { return text.split(/[.;]\s|,? and (?=I |to )|,? but /).map(c => c.trim()).filter(c => c.length > 3); }

/** Command. Adds one intent seen in run `run` to the ledger object: each clause counts for its verb (the entry is created on first sight); returns the verb ids found (empty: unclassified). */
export function addIntent(ledger, intent, run) {
  const found = [];
  for (const clause of clausesOf(intent.text)) {
    const v = verbOf(clause);
    if (!v) continue;
    const e = (ledger.entries[v.id] ||= {verb: v.id, kind: v.kind, ...(v.kind === "new" ? {primitive: v.primitive, status: "proposed", reason: ""} : {sim: v.sim}), villagers: [], runs: [], quote: clause, count: 0});
    const key = run + ":" + intent.who;
    if (!e.villagers.includes(key)) e.villagers.push(key);
    if (!e.runs.includes(run)) e.runs.push(run);
    e.count++;
    found.push(v.id);
  }
  return found;
}
/** Query. Plain-words summary of a ledger: one line per verb, new verbs first, most villagers first. */
export function summary(ledger) {
  return Object.values(ledger.entries).sort((a, b) => (a.kind === "new" ? 0 : 1) - (b.kind === "new" ? 0 : 1) || b.villagers.length - a.villagers.length)
    .map(e => e.kind.toUpperCase().padEnd(5) + e.verb.padEnd(26) + " villagers " + String(e.villagers.length).padEnd(3) + " runs " + e.runs.length + " " + (e.status || "") + "  \"" + (e.quote || "").slice(0, 80) + "\"").join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const f = parseFlags(process.argv.slice(2)), path = f.ledger ? resolve(f.ledger[0]) : DEFAULT_LEDGER, run = (f.run || [])[0];
  if (!run) throw new Error("--run <label> is required (it counts how many runs raised a verb)");
  const ledger = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {note: "Frontier proposals ledger (report section 25.4). Build a new verb only after it recurs across villagers and has an in-world cause.", entries: {}};
  const intents = [...(f.events || []).flatMap(p => intentsOf(JSON.parse(readFileSync(p, "utf8")).events ?? JSON.parse(readFileSync(p, "utf8")))), ...(f.wants || []).flatMap(p => wantsOf(readFileSync(p, "utf8"))), ...(f.lines || []).flatMap(p => readFileSync(p, "utf8").split("\n").filter(Boolean).map((text, i) => ({who: "line " + (i + 1), text: text.replace(/^\d+\. /, "")})))];
  const lost = intents.filter(i => addIntent(ledger, i, run).length === 0);
  writeFileSync(path, JSON.stringify(ledger, null, 1) + "\n");
  console.log(intents.length + " intents, " + lost.length + " UNCLASSIFIED (extend VERBS in tests/frontier/intents.mjs), ledger " + path);
  for (const l of lost) console.log("UNCLASSIFIED " + l.who + ": " + l.text);
  console.log(summary(ledger));
}
