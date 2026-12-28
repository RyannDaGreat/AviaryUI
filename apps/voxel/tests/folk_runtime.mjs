// Cave folk at run time (deep/folk/runtime.js): the trade window of a trader, the standing, the request, the nest job, a murder, the save, the bell. A fake game, no browser.
// Run: node tests/folk_runtime.mjs     Exit code 1 when a check fails.
import {Folk, nestOf, sitePosition, BELL_RANGE, NEST_RADIUS} from "../src/game/deep/folk/runtime.js";
import {CAMPS, siteId, nestJobOf, requestOf, ROLE_LINES} from "../src/game/deep/folk/roles.js";
import {KINDS} from "../src/game/mobs.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {isSoldier} from "../src/game/alive/soldiers.js";
import {MURDER_PENALTY} from "../src/game/shops/standing.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const id = siteId(100, -260, 20), nook = "fossil_gallery";
const said = [], emitted = [], sounds = [], mobs = [];
const g = {world: {terrain: {era: 0}}, say: t => said.push(t), emit: (k, p) => emitted.push([k, p]), sound: (...a) => sounds.push(a), player: {body: {x: 100, z: 20}}, timeOfDay: 0.25, particles: {add: () => {}}, mobs: {list: mobs, spawnPoints: new Map()}};
const folk = new Folk(g, () => 0);
const trader = {folk: {id, nook}, shop: "folk_fossil_hunter", gnomeName: "Pip Mosscap", body: {x: 102, z: 20}, kind: "gnome"};
const guard = {folk: {id, nook}, shop: null, gnomeName: "Bram Hobb", body: {x: 98, z: 22}, kind: "gnome", guard: true};
const lastPayload = () => emitted.at(-1)[1];

folk.talk(trader);
const win = lastPayload(), tags = win.offers.map(o => o.tag).filter(Boolean);
check("a trader opens a trade window with its role as the shop", emitted.at(-1)[0] === "trade" && win.shop === "Fossil-hunter", win.shop);
check("the window holds sells, buys, a request and a nest job", win.offers.length >= 9 && tags.includes("Request") && tags.includes("Nest job"), tags.join());
check("the card names the person and the camp, and says the standing", /Pip Mosscap, Fossil-hunter of /.test(win.card.title) && win.card.lines.some(l => /Standing with .*: Stranger/.test(l)));
check("the first words to a stranger are a welcome by the camp's name", win.card.lines[0].startsWith('"Welcome to '));
folk.talk(trader);
check("after that a line of the nook or of the trade", [...CAMPS[nook].lines, ...ROLE_LINES.fossil_hunter].some(l => lastPayload().card.lines[0].includes(l)), lastPayload().card.lines[0]);

folk.talk(guard);
check("a guard only talks: no offers, a card", lastPayload().offers.length === 0 && /guard of /.test(lastPayload().card.title));
check("a guard of a camp is a soldier whatever the hash says", isSoldier({spawnKey: "gnome:98,-260,22", guard: true}));

/* trading earns points, a better standing lowers the ask */
const buy = win.offers.find(o => o.give[0] === "gnome_coin" && !o.tag), before = folk.standing(id);
buy.done();
check("a trade earns standing points", folk.standing(id) > before, `${before} -> ${folk.standing(id)}`);
folk.points.set(id, 120);
const rich = lastPayload() && (folk.talk(trader), lastPayload());
const ask = o => o.give[1] / o.get[1];
check("at Friend the shelf asks less (or the same on a cheap good) and a back shelf appears", rich.offers.some(o => o.tag === "Back shelf") && ask(rich.offers.find(o => o.get[0] === buy.get[0] && !o.tag)) <= ask(buy));
folk.points.set(id, 0);

/* the request: one fill per period, pays the coins and the job points */
folk.talk(trader);
const req = lastPayload().offers.find(o => o.tag === "Request"), r = requestOf(id, "fossil_hunter", 0);
check("the request is the day's request, paid above the shop price", req.give[0] === r.item && req.give[1] === r.n && req.get[1] === r.coins);
check("a request can be filled once", req.blocked() === "" && (req.done(), req.blocked() === "Done") && folk.standing(id) >= 3);

/* the nest job: counts kills near the camp, opens its pay when full, pays once */
const nest = nestOf(BIOMES.find(b => b.id === nook), KINDS), job = nestJobOf(id, nest, 0);
check("a nest job names a hostile creature of the nook", nest.length > 0 && nest.some(n => n.kind === job.mob) && KINDS[job.mob].hostile, job.mob);
folk.talk(trader);
const pay = lastPayload().offers.find(o => o.tag === "Nest job");
check("the nest pay is closed while the nest stands", /still to clear/.test(pay.blocked()), pay.blocked());
const kill = (kind, x = 100, z = 20, provoked = 1) => folk.onDeath({kind, provoked, body: {x, z}});
kill("zombie"); kill(job.mob, 100 + NEST_RADIUS + 5, 20); kill(job.mob, 100, 20, 0);
check("a wrong creature, a kill far away and a creature nobody struck do not count", folk.nest.get(id).got === 0);
for (let i = 0; i < job.count; i++) kill(job.mob);
check("each kill near the camp counts, and the last says so", folk.nest.get(id).got === job.count && said.some(s => /Nest cleared/.test(s)));
const points = folk.standing(id);
check("the pay opens when the nest is clear, pays once, and earns the points of a job", pay.blocked() === "" && (pay.done(), pay.blocked() === "Done") && folk.standing(id) > points);
folk.talk(trader);
check("the same job is not offered again the same day", lastPayload().offers.find(o => o.tag === "Nest job").blocked() === "Done");

/* a murder, the save, the bell */
const level = folk.standing(id);
folk.onDeath({...trader, provoked: 3});
check("killing a person of the camp costs MURDER_PENALTY", Math.abs(level - folk.standing(id) - MURDER_PENALTY) < 1e-9, `${level} -> ${folk.standing(id)}`);
folk.onDeath({...trader, provoked: 0});
check("a person who died of something else costs nothing", Math.abs(level - folk.standing(id) - MURDER_PENALTY) < 1e-9);
const hostile = (x, z) => ({def: {hostile: true}, health: 5, body: {x, z}});
mobs.push(hostile(guard.body.x + 1, guard.body.z));
folk.onDeath({...guard, provoked: 3});
check("a guard a hostile creature stands next to when it falls was not killed by the player", Math.abs(level - folk.standing(id) - MURDER_PENALTY) < 1e-9);
mobs.length = 0; mobs.push(hostile(guard.body.x + 12, guard.body.z));
folk.onDeath({...guard, provoked: 3});
check("with the creature far away it was the player", Math.abs(level - folk.standing(id) - 2 * MURDER_PENALTY) < 1e-9);
mobs.length = 0;
const saved = JSON.parse(JSON.stringify(folk.toJSON())), again = new Folk(g, () => 0); again.start(saved);
check("points, filled requests and the nest job survive a save", Math.abs(again.standing(id) - folk.standing(id)) < 0.01 && again.filled.has(req.key) && again.nest.get(id).got === job.count);
const old = new Folk(g, () => 0); old.start(undefined);
check("a save from before the cave folk loads empty", old.points.size === 0 && old.nest.size === 0);
check("sitePosition reads a site id", sitePosition(id).join() === "100,-260,20");

mobs.push(trader, guard, {...trader, folk: {id, nook: "magma_chamber"}, body: {x: 100 + BELL_RANGE + 5, z: 20}});
const rand = Math.random; Math.random = () => 0;
folk.update(1);
Math.random = rand;
check("a trader in range rings its camp's bell, a guard and a far trader do not", sounds.length === 1 && sounds[0][0] === "caravan_bell", String(sounds.length));

// Every camp nook opens a window without throwing (a throw would repeat every frame while the use button is held); a nook with no hostile land creature
// (ember_orchard, clay_beds, sinter_springs) has no nest row and no nest line, and the request and escort rows remain.
for (const n of Object.keys(CAMPS)) {
  const emptyNest = nestOf(BIOMES.find(b => b.id === n), KINDS).length === 0, f = new Folk(g, () => 0);
  f.talk({folk: {id: siteId(40, -300, 40), nook: n}, shop: "folk_" + CAMPS[n].role, gnomeName: "Test", body: {x: 42, z: 40}, kind: "gnome"});
  const w = lastPayload(), rows = w.offers.filter(o => o.tag === "Nest job").length, line = w.card.lines.some(l => l.startsWith("Nest job"));
  check(`camp nook ${n}: window opens, nest row only with a nest`, rows === (emptyNest ? 0 : 1) && line === !emptyNest && w.offers.some(o => o.tag === "Request") && w.offers.some(o => o.tag === "Escort"), `nest=${!emptyNest}`);
}
check("takeNest is null for ember_orchard (the nook that threw)", new Folk(g, () => 0).takeNest(id, "ember_orchard") === null);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all folk runtime checks passed");
