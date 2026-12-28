// Cave folk, the second round (deep/folk/talk.js, festival.js, escort.js and their parts of runtime.js, mobs.js): what the folk say, Lantern Night, the escort job and the courier's step.
// A fake game, no browser.
//  - talk: every nook has eight lines, a round says each once, two camps of a nook do not tell them in step, the hour and the road add lines, a guard talks of its post;
//  - Lantern Night: one night in seven for each camp, after dark; the stall asks less, a trade counts twice, sparks rise, the bell rings a chord;
//  - escort: the offer says why it cannot; a courier steps out; arriving at the other post pays (at that camp's trader), once; its death, being left behind and a save are handled;
//  - the courier's step: follows, waits, catches up, fights when healthy and runs when hurt.
// Run: node tests/folk_events.mjs     Exit code 1 when a check fails.
import {Folk, sitePosition} from "../src/game/deep/folk/runtime.js";
import {CAMPS, ROLE_LINES, NOOK_IDS, siteId, campName, greeting, rotate, compassOf, roadLine, GUARD_LINES, GUARD_POST, FESTIVAL_LINES, NIGHT_LINES, isNight} from "../src/game/deep/folk/roles.js";
import {FESTIVAL_EVERY, FESTIVAL_ASK, FESTIVAL_PAY, FESTIVAL_POINTS, FESTIVAL_CHORD, festivalDay, isFestival} from "../src/game/deep/folk/festival.js";
import {escortCoins, nearestOther, arrived, escortMode, escortStep, ESCORT_MIN_BLOCKS, LOST_SECONDS, LOST_BLOCKS, FLEE_HEALTH} from "../src/game/deep/folk/escort.js";
import {KINDS} from "../src/game/mobs.js";
import {SOLDIER_TOUGHNESS} from "../src/game/alive/soldiers.js";
import {tradePoints} from "../src/game/shops/standing.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- talk ---------- */
const id = siteId(100, -260, 20), nook = "fossil_gallery", other = siteId(400, -260, 20);
check("every camp has eight different lines of its own, and every trade four", NOOK_IDS.every(n => CAMPS[n].lines.length === 8 && new Set(CAMPS[n].lines).size === 8) && Object.values(ROLE_LINES).every(l => l.length === 4));
check("every nook has a line for its guards, and the lines are all different overall", NOOK_IDS.every(n => GUARD_POST[n]) && new Set([...NOOK_IDS.flatMap(n => CAMPS[n].lines), ...Object.values(ROLE_LINES).flat()]).size >= 9 * 8);
for (const n of [3, 8, 12, 13]) check(`a round of ${n} lines says each once in ${n} turns`, new Set(Array.from({length: n}, (_, t) => rotate(n, id, t))).size === n);
const said = n => Array.from({length: n}, (_, t) => greeting(nook, 0, t + 1, {id}));
check("a stranger hears twelve different lines in twelve talks", new Set(said(12)).size === 12, String(new Set(said(12)).size));
const starts = new Set(Array.from({length: 30}, (_, i) => greeting(nook, 0, 1, {id: siteId(i, -260, 5)})));
check("camps of one nook do not start the round at the same line", starts.size >= 5, String(starts.size));
check("the first words to a stranger are a welcome by name, never to Unwelcome", greeting(nook, 0, 0, {id}) === `Welcome to ${campName(nook, id)}. Mind the lamps.` && greeting(nook, -5, 0, {id}).startsWith("Keep walking"));
check("at night the round holds the hour's lines too", new Set(Array.from({length: 40}, (_, t) => greeting(nook, 0, t + 1, {id, night: true}))).size > new Set(said(40)).size);
check("a Regular hears the Regular lines, a Trusted friend is thanked now and then", Array.from({length: 40}, (_, t) => greeting(nook, 20, t + 1, {id})).some(l => /kettle|know the way/.test(l)) && Array.from({length: 40}, (_, t) => greeting(nook, 50, t + 1, {id})).some(l => l.startsWith("You have been good")));
check("the road to a known camp is a line of the round", Array.from({length: 20}, (_, t) => greeting(nook, 0, t + 1, {id, road: {name: "Gear Shift", blocks: 240, toward: "north"}})).includes(roadLine({name: "Gear Shift", blocks: 240, toward: "north"})));
check("a guard talks of its post, with the camp's name", Array.from({length: 5}, (_, t) => greeting(nook, 0, t + 1, {id, guard: true})).some(l => l === GUARD_POST[nook]) && GUARD_LINES.some(l => l.includes("{camp}")) && greeting(nook, 0, 0, {id, guard: true}).length > 10);
check("on Lantern Night the round is the festival's", Array.from({length: 8}, (_, t) => greeting(nook, 0, t + 1, {id, festival: true})).every(l => FESTIVAL_LINES.includes(l)));
check("compass words and the dark hours", compassOf(0, -9) === "north" && compassOf(9, 0) === "east" && compassOf(0, 9) === "south" && compassOf(-9, 0) === "west" && compassOf(9, 9) === "south-east" && isNight(0.75) && !isNight(0.25) && NIGHT_LINES.length === 3);

/* ---------- Lantern Night ---------- */
const days = Array.from({length: 4 * FESTIVAL_EVERY}, (_, d) => d);
check("a camp has Lantern Night one night in seven, at midnight and not at noon", days.filter(d => isFestival(id, d, 0.75)).length === 4 && days.filter(d => isFestival(id, d, 0.25)).length === 0);
check("camps do not all celebrate on one night", new Set(Array.from({length: 40}, (_, i) => festivalDay(siteId(i * 7, -260, i)))).size >= 5);

/* ---------- the fake game ---------- */
const emitted = [], messages = [], sounds = [], sparks = [], mobs = [], spawned = [], removed = [];
const g = {
  say: t => messages.push(t), emit: (k, p) => emitted.push([k, p]), sound: (...a) => sounds.push(a), player: {body: {x: 100, y: -260, z: 20}}, timeOfDay: 0.25, particles: {add: (...a) => sparks.push(a)},
  mobs: {list: mobs, spawnPoints: new Map(), spawn: (kind, x, y, z, extra) => { const m = {kind, body: {x, y, z}, removed: false, ...extra}; spawned.push(m); mobs.push(m); return m; }, remove: m => { m.removed = true; removed.push(m); }},
};
let day = 0;
const folk = new Folk(g, () => day);
const trader = {folk: {id, nook}, shop: "folk_fossil_hunter", gnomeName: "Pip Mosscap", body: {x: 102, y: -260, z: 20}, kind: "gnome"};
const window = () => emitted.at(-1)[1], jobsFirst = () => window().offers.slice(0, 3).every(o => o.tag), row = tag => window().offers.find(o => o.tag === tag);

/* festival at the stall */
day = festivalDay(id); g.timeOfDay = 0.75;
folk.talk(trader); folk.talk(trader);
const night = window(), shop = night.offers.filter(o => !o.tag);
day = (festivalDay(id) + 1) % FESTIVAL_EVERY; g.timeOfDay = 0.25;
folk.talk(trader);
const plain = window().offers.filter(o => !o.tag), ask = o => o.give[1] / o.get[1];
const sells = (o, p) => o.give[0] === "gnome_coin" && p.find(q => q.get[0] === o.get[0] && q.give[0] === "gnome_coin");
check("Lantern Night marks the stall down and the card says so", night.card.lines.some(l => /Lantern Night/.test(l)) && !window().card.lines.some(l => /Lantern Night/.test(l)));
const buysOf = (o, p) => o.get[0] === "gnome_coin" && p.find(q => q.give[0] === o.give[0] && q.get[0] === "gnome_coin");
check("on Lantern Night the stall sells for no more and buys for no less, and for some goods better (to a coin)", shop.filter(o => sells(o, plain)).every(o => o.give[1] <= sells(o, plain).give[1]) && shop.filter(o => buysOf(o, plain)).every(o => o.give[1] <= buysOf(o, plain).give[1] && o.get[1] >= buysOf(o, plain).get[1]) && shop.some(o => buysOf(o, plain) && o.give[1] < buysOf(o, plain).give[1]), `${FESTIVAL_ASK} ${FESTIVAL_PAY}`);
day = festivalDay(id); g.timeOfDay = 0.75;
folk.talk(trader);
const fest = window().offers.find(o => !o.tag && o.give[0] === "gnome_coin"), before = folk.standing(id);
fest.done();
const gain = folk.standing(id) - before;
day = (festivalDay(id) + 1) % FESTIVAL_EVERY; g.timeOfDay = 0.25;
folk.talk(trader);
const plainBuy = window().offers.find(o => !o.tag && o.give[0] === "gnome_coin" && o.get[0] === fest.get[0]), before2 = folk.standing(id);
plainBuy.done();
const plainGain = folk.standing(id) - before2;
check("a trade on Lantern Night counts FESTIVAL_POINTS times for standing", Math.abs(gain - FESTIVAL_POINTS * tradePoints(fest.give[1])) < 1e-9 && Math.abs(plainGain - tradePoints(plainBuy.give[1])) < 1e-9, `${gain.toFixed(2)} vs ${plainGain.toFixed(2)}`);
day = festivalDay(id); g.timeOfDay = 0.75;
mobs.length = 0; mobs.push(trader);
const rand = Math.random; Math.random = () => 0;
folk.update(1);
Math.random = rand;
check("on Lantern Night sparks of the camp's colour rise over the post", sparks.length >= 10 && sparks.every(s => s[2] === CAMPS[nook].glow && s[1][1] > 0), String(sparks.length));
check("the bell rings a chord of FESTIVAL_CHORD notes, one after another", sounds.length === FESTIVAL_CHORD.length && sounds.every((s, i) => s[0] === "caravan_bell" && s[4].delay > (i ? sounds[i - 1][4].delay : -1)), String(sounds.length));
check("the player is told of the night once", messages.filter(m => m.startsWith("Lantern Night at ")).length === 1);
folk.update(1);
check("and not told again that night", messages.filter(m => m.startsWith("Lantern Night at ")).length === 1);
g.timeOfDay = 0.25; sounds.length = 0; sparks.length = 0; Math.random = () => 0; folk.update(1); Math.random = rand;
check("by day: one note, no sparks", sounds.length === 1 && sparks.length === 0);

/* ---------- escort ---------- */
day = 0; g.timeOfDay = 0.25; messages.length = 0; mobs.length = 0; mobs.push(trader);
const stranger = new Folk(g, () => day);
stranger.talk(trader);
folk.talk(trader);
check("the jobs come first in the window: nest job, request, escort, then the goods", jobsFirst() && window().offers.slice(0, 3).map(o => o.tag).join() === "Nest job,Request,Escort" && !window().offers[3].tag);
check("with no other camp known the escort row says so", row("Escort").blocked() === "No other camp known yet" && /no other camp known/.test(window().card.lines.join("|")));
stranger.known.set(siteId(110, -260, 20), "magma_chamber");
stranger.talk(trader);
check("a camp 10 blocks away is no journey", row("Escort").blocked() === "No other camp known yet");
stranger.known.set(other, "magma_chamber");
stranger.talk(trader);
const escortRow = row("Escort"), distance = 300;
check("with a camp far enough known the row is open, free and names the way", escortRow.blocked() === "" && escortRow.give[1] === 0 && escortRow.get[1] === 0 && window().card.lines.some(l => /Escort: walk a courier to .*300 blocks east\. It pays 38 coins there\./.test(l)), window().card.lines.find(l => /^Escort/.test(l)));
check("the pay is a coin for each 8 blocks, at least 6", escortCoins(300) === 38 && escortCoins(40) === 6 && ESCORT_MIN_BLOCKS === 40);
escortRow.done();
const courier = spawned.at(-1);
check("taking it sends out a courier: a guard of the camp, with the way in its record, beside the trader toward the player", courier?.guard === true && courier.folk.id === id && courier.escort.to === other && courier.escort.coins === 38 && Math.hypot(courier.body.x - trader.body.x, courier.body.z - trader.body.z) < 2 && courier.body.x < trader.body.x, JSON.stringify(courier?.escort));
check("it has a name, and says it follows", !!courier.gnomeName && messages.at(-1).includes(courier.gnomeName) && messages.at(-1).includes("300 blocks east"));
stranger.talk(trader);
check("only one escort at a time", row("Escort").blocked() === "An escort is under way");
stranger.talk(courier);
check("talking to the courier shows a card, no offers, the blocks to go", window().offers.length === 0 && /courier/.test(window().card.title) && window().card.lines.some(l => /blocks to go/.test(l)), window().card.lines.join(" | "));

/* on the way: not there yet, then left behind too long */
for (let i = 0; i < 10; i++) stranger.update(0.1);
check("on the way nothing ends", stranger.escort !== null && removed.length === 0);
courier.body.x = 100; g.player.body.x = 100 + LOST_BLOCKS + 5;
for (let t = 0; t < LOST_SECONDS - 1; t++) stranger.update(1);
check("left behind for less than LOST_SECONDS is not lost", stranger.escort !== null);
stranger.update(2);
check("left behind for LOST_SECONDS the courier goes back and the job is lost", stranger.escort === null && removed.includes(courier) && messages.at(-1).includes("lost you"));
check("a lost job can be taken again (it was not filled)", !stranger.filled.has(courier.escort?.key ?? "x") && (stranger.talk(trader), row("Escort").blocked() === ""));

/* the courier falls */
g.player.body.x = 100;
row("Escort").done();
const second = spawned.at(-1);
check("the second courier is a new one", second !== courier && stranger.escort.mob === second);
second.provoked = 0; stranger.onDeath(second);
check("a courier killed by a creature ends the job without a penalty", stranger.escort === null && messages.at(-1).includes("has fallen") && stranger.standing(id) === 0);

/* delivered */
stranger.talk(trader);
row("Escort").done();
const third = spawned.at(-1), post = sitePosition(other);
third.body = {x: post[0] + 20, y: post[1], z: post[2]};
stranger.update(0.1);
check("20 blocks off the post is not there", stranger.escort !== null);
third.body = {x: post[0] + 3, y: post[1], z: post[2] - 2};
stranger.update(0.1);
check("at the post the job is done: the courier joins that camp, standing rises at its own camp, the pay waits", stranger.escort === null && third.escort === null && third.folk.id === other && stranger.owed.get(other).coins === 38 && stranger.standing(id) > 0 && messages.at(-1).includes("38 coins"), messages.at(-1));
const there = {folk: {id: other, nook: "magma_chamber"}, shop: "folk_mole_miner", gnomeName: "Hob", body: {x: post[0] + 2, y: post[1], z: post[2]}, kind: "gnome"};
stranger.talk(there);
const pay = row("Escort pay"), p0 = stranger.standing(other);
check("the other camp's trader has the pay as an offer: open, coins out", pay && pay.blocked() === "" && pay.get[1] === 38 && pay.give[1] === 0);
pay.done();
check("paid once, and it earns standing there", pay.blocked() === "Done" && stranger.owed.size === 0 && stranger.standing(other) > p0);
stranger.talk(trader);
check("the same escort is not offered again at the first camp this period", row("Escort").blocked() === "Done");
check("nor is the pay at the other camp", (stranger.talk(there), row("Escort pay") === undefined));

/* saves */
stranger.owed.set(id, {key: "k", coins: 9});
const saved = JSON.parse(JSON.stringify(stranger.toJSON())), again = new Folk(g, () => day); again.start(saved);
check("the camps known and the pay owed survive a save, an escort under way does not", again.known.get(other) === "magma_chamber" && again.owed.get(id).coins === 9 && again.escort === null);
const old = new Folk(g, () => day); old.start({points: {}, filled: [], nest: {}});
check("a save from the first round loads with no known camps", old.known.size === 0 && old.owed.size === 0);
const found = new Folk(g, () => day);
g.mobs.spawnPoints.set("gnome:1,2,3", {kind: "gnome", folk: {id: other, nook: "magma_chamber"}}); g.mobs.spawnPoints.set("gnome:4,5,6", {kind: "gnome"});
found.update(6);
check("camps are learned from the spawn points the generator reports", found.known.size === 1 && found.known.get(other) === "magma_chamber");

/* the Unwelcome are not escorted */
const bad = new Folk(g, () => day); bad.known.set(other, "magma_chamber"); bad.points.set(id, -40); bad.talk(trader);
check("an Unwelcome player is not trusted with an escort", row("Escort").blocked() === "They do not trust you");

/* ---------- pure rules ---------- */
const where = s => s.slice(5).split(",").map(Number);
check("nearestOther takes the nearest camp far enough, not itself", nearestOther(new Map([[id, "a"], [other, "b"], [siteId(1000, -260, 20), "c"]]), id, sitePosition(id), where)?.id === other && nearestOther(new Map([[id, "a"]]), id, sitePosition(id), where) === null);
check("arrived: flat and up or down", arrived({x: 3, y: -260, z: 4}, [0, -260, 0]) && !arrived({x: 3, y: -240, z: 4}, [0, -260, 0]) && !arrived({x: 30, y: -260, z: 4}, [0, -260, 0]));
check("escortMode: follow, wait, catch up, fight, flee", escortMode(null, 1, 6) === "follow" && escortMode(null, 1, 2) === "wait" && escortMode(null, 1, 20) === "catch_up" && escortMode(5, 1, 3) === "fight" && escortMode(5, FLEE_HEALTH - 0.01, 3) === "flee");

/* ---------- the courier's step ---------- */
const walks = [], foe = {body: {x: 10, z: 0}, def: {hostile: true}, health: 5};
const stepFor = (health, dist, threat) => {
  walks.length = 0;
  const m = {body: {x: 0, z: 0}, def: {speed: 2, health: KINDS.gnome.health}, health, home: [50, 50], state: "idle", guardFoe: foe};
  const go = escortStep({m, mobs: {grid: {nearest: () => threat}}, dist, toP: 1.5, walk: (yaw, s) => walks.push([yaw, s])});
  return {go, m, walks: [...walks]};
};
const full = KINDS.gnome.health * SOLDIER_TOUGHNESS;
let r = stepFor(full, 20, null);
check("far from you the courier walks toward you at a hurried pace and its home goes with it", r.go && r.walks[0][0] === 1.5 && r.walks[0][1] > 2 * 1.5 && r.m.home[0] === 0);
r = stepFor(full, 6, null);
check("near you it follows at a plain pace", r.go && r.walks[0][1] > 2 && r.walks[0][1] < 2 * 1.5);
r = stepFor(full, 2, null);
check("beside you it stands and faces you", r.go && r.walks[0][1] === 0 && r.m.state === "idle");
r = stepFor(full, 4, foe);
check("with a creature in sight and good health it leaves the fight to the soldier step", r.go === false && r.walks.length === 0 && r.m.home[0] === 50);
r = stepFor(full * (FLEE_HEALTH - 0.05), 4, foe);
check("hurt, it runs from the creature, away from it, and drops its fight", r.go && r.walks[0][0] === Math.atan2(10, 0) && r.walks[0][1] > 2 && r.m.guardFoe === null);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all folk event checks passed");
