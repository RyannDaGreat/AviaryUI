/**
 * The Armory of the Front (weapons/armory.js has the stock and prices): the credits a finished mission pays, the keeper who stands on the beach at the start of the
 * Front, and the keeper on the deck of each friendly carrier. A keeper is a gnome with the shop "armory" (trades.js `SHOPS`), so the ordinary trade window opens.
 */
import {ITEM, items} from "../items.js";
import {SEA} from "../constants.js";
import {ANCHORAGES, SHIP} from "../fleet/place.js";
import {CREDIT, creditsFor, offerOf} from "../weapons/armory.js";
import {FRONT_AGE} from "./age.js";
import {A3, CARRIER} from "./act3.js";
import {A4} from "./act4.js";
import {centreZ} from "./route.js";

/** The keeper's spot on the beach, just inland of the surf where you land (x east along the Front, z across it). */
export const BEACH_KEEPER = {x: 22, z: 4};
/** The keeper's spot on a carrier's deck: u along the ship, v across it, on the line the deck crew stands on (fleet/place.js CREW_POSTS), clear of every crew post. */
export const DECK_KEEPER = {u: -25, v: 6};
/** The keeper shows up when the player is this near (blocks), like the deck crew. */
const KEEPER_NEAR = 100;
/** Seconds between looks for a missing deck keeper. */
export const DECK_LOOK_PERIOD = 2;

/**
 * Pure function. The spawn row of the beach keeper.
 * @param {(x: number, z: number) => number} groundAt - ground height of the Front's generator
 * @example beachKeeperRow(() => 43) // {kind: "gnome", shop: "armory", x: 22, y: 44, z: 4}
 */
export const beachKeeperRow = groundAt => ({kind: "gnome", shop: "armory", x: BEACH_KEEPER.x, y: groundAt(BEACH_KEEPER.x, BEACH_KEEPER.z) + 1, z: BEACH_KEEPER.z});

/** Act III: the keeper at the start of each mission stands this far (blocks) along the road and to the side of its middle; the carrier's deck crew (a keeper, three marines): [blocks from the deck's west end, offset from the middle]. */
const ACT3_KEEPER = {along: 14, side: 7};
const CARRIER_KEEPER = [20, 6], CARRIER_MARINES = [[30, -5], [58, 4], [76, -3]];

/**
 * Pure function. The spawn rows Act III adds: an Armory keeper beside the road at the start of each of its six missions, and on the carrier's flight deck a keeper and three marines (the
 * Vanguard crew: soldiers shoot at them, they shoot back).
 * @param {(x: number, z: number) => number} groundAt - ground height of the Front's generator
 * @example actThreeRows(() => 43).filter(r => r.kind === "gnome").length // 7
 * @example actThreeRows(() => 43).filter(r => r.kind === "marine").length // 3
 */
export const actThreeRows = groundAt => {
  const keeper = (x, z, y) => ({kind: "gnome", shop: "armory", x, y, z});
  const starts = Object.values(A3).map(x0 => { const x = x0 + ACT3_KEEPER.along, z = Math.round(centreZ(x)) + ACT3_KEEPER.side; return keeper(x, z, groundAt(x, z) + 1); });
  const deck = CARRIER.deckY + 1, onDeck = ([u, v]) => ({x: CARRIER.x0 + u, z: Math.round(centreZ(CARRIER.x0 + u)) + v});
  return [...starts, {...keeper(0, 0, deck), ...onDeck(CARRIER_KEEPER)}, ...CARRIER_MARINES.map(m => ({kind: "marine", y: deck, ...onDeck(m)}))];
};

/**
 * Pure function. The spawn rows Act IV adds: an Armory keeper beside the road at the start of each of its three missions (the same place as Act III's).
 * @param {(x: number, z: number) => number} groundAt - ground height of the Front's generator
 * @example actFourRows(() => 43).length // 3
 * @example actFourRows(() => 43)[0].shop // "armory"
 */
export const actFourRows = groundAt => Object.values(A4).map(x0 => { const x = x0 + ACT3_KEEPER.along, z = Math.round(centreZ(x)) + ACT3_KEEPER.side; return {kind: "gnome", shop: "armory", x, y: groundAt(x, z) + 1, z}; });

/**
 * The guns the Armory keeper sells once a mission is done: [mission id, gun key, credits]. Act IV's weapon rewards: a quiet long rifle for the camp, a rocket repeater for the airfield
 * and the anti-materiel rifle for the night raid. The price is a mission's pay at rank B, a little over (weapons/armory.js creditsFor: 30 credits times 1 + 0.2 per mission index).
 */
export const GUN_UNLOCKS = [["lifeline", "suppressed_sniper", 150], ["kestrel", "repeater_rockets", 200], ["blackout", "anti_materiel_rifle", 260]];

/**
 * Pure function. The offers of the unlocked guns for a list of finished missions (the trade window's `{give, get}`).
 * @param {string[]} done - ids of the missions done
 * @example unlockedOffers(["lifeline"]) // [{give: ["supply_credit", 150], get: ["suppressed_sniper", 1]}]
 * @example unlockedOffers([]) // []
 */
export const unlockedOffers = done => GUN_UNLOCKS.filter(([id]) => done.includes(id)).map(([, gun, credits]) => offerOf([gun, 1, credits]));

/**
 * Query. The ids of the missions the player has done: the Front Age's runtime while you are in it, else the shared world's Front part (its saved state; nothing before the Front was ever visited).
 * @param {object} g - the game @returns {string[]}
 */
export const missionsDone = g => (g.ages?.id === FRONT_AGE.id ? g.ages.run?.state?.done : g.vast?.front?.toJSON()?.done) ?? [];

/**
 * Query. The extra offers of an Armory keeper: the guns that finished missions unlocked (interact.js adds them to the trade window of a keeper with the shop "armory").
 * @param {object} g - the game
 */
export const armoryUnlocks = g => unlockedOffers(missionsDone(g));

/**
 * Pure function. The line said when a mission that unlocks a gun is done, or null.
 * @param {string} missionId
 * @example unlockLine("kestrel") // "Armory: the Rocket Repeater is on sale for 200 Supply Credits"
 * @example unlockLine("landing") // null
 */
export function unlockLine(missionId) {
  const row = GUN_UNLOCKS.find(([id]) => id === missionId);
  return row ? `Armory: the ${items[ITEM[row[1]]].name} is on sale for ${row[2]} Supply Credits` : null;
}

/**
 * Command. Pays the credits of the mission just finished to the pack (the rest drops at your feet), and says so. Run when a mission ends (hooks.js `onAnyMissionEnd`).
 * @param {object} rt - the FrontRuntime: `last` is the result {rank, ...} of the attempt just finished, `state.mission` the mission's index
 */
export function payCredits(rt) {
  const g = rt.g, b = g.player.body, n = creditsFor(rt.last.rank, rt.state.mission), left = g.inventory.add(ITEM[CREDIT], n);
  if (left) g.drops.spawn({id: ITEM[CREDIT], n: left}, [b.x, b.y + 1, b.z]);
  rt.say(`Rank ${rt.last.rank}: ${n} Supply Credits. Spend them at an Armory`);
}

/**
 * Command. Makes the Armory keeper of each friendly carrier near the player when none stands there (after the deck crew, fleet/runtime.js `placeCrew`).
 * @param {object} game @returns {number} keepers made
 */
export function placeDeckKeepers(game) {
  const b = game.player.body, mobs = game.mobs, y = SEA + SHIP.deckH + 1;
  let made = 0;
  for (const a of ANCHORAGES) {
    if (a.enemy) continue;
    const x = a.x + DECK_KEEPER.u, z = a.z + DECK_KEEPER.v;
    if (Math.hypot(b.x - x, b.z - z) > KEEPER_NEAR || !game.world.getBlock(Math.floor(x), y - 1, Math.floor(z))) continue;
    if (mobs.list.some(m => m.shop === "armory" && m.home[0] === x && m.home[1] === z)) continue;
    mobs.spawn("gnome", x, y, z, {home: [x, z], shop: "armory"});
    made++;
  }
  return made;
}
