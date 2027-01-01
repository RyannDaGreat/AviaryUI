// Frontier v9 room at EVERY inflow (room2; switch room; NOT APPROVED BY THE OWNER; far only; default 0).
// RULE (the owner's EVERYTHING HAS A PLACE, the player's own full-inventory rule): room belongs to the PLACE. An item moves only into a household with room for it; what does not fit stays with the giver.
// Channels: gift (help.js moveFood, also work_pay), estate / bequest (sim.js kill), estate waiting, garden (sim.js garden), home bake (sim.js bakeLoaves), estate chain (estatechain.js), a death shrinking the room (here: settleShrink).
// Already capped by room.js (room1): own make (sim.js work, sideWork), purchase (economy.js fill). Neutral by construction: a listing withdrawn into the same household's store (heldAll counts the household's own listings).
// NOT capped (listed as follow-ups): a trader's cargo arriving on his stall (caravan_arrived), a tool delivered to its buyer (stack 1), loot seized from a camp, packs.js estate_settle (heir to heir), the near side's own moves.
// ESTATE WAITING (far books): goods of a dead person that fit no heir STAY in his own store (n.hold of a dead person: the dead person's house is a place), the dead person is listed in w.estateWait, and every day estateWaitDay
// offers them again to his living heirs (estateHeirs), or to the finder (estatechain.js finderOf) when none lives. There is no ownerless pool: nothing goes to the town's stock because of room.
import {GOODS, Q, ADULT_AGE} from "./data.js";
import {ageOf} from "./world.js";
import {roomOn, roomFree, packFree, roomNote, roomSurplus, slotsOf, stackOf, heldAll, roomStats} from "./room.js";
import {poolsOf, peopleOf, estateHeirs} from "./sim.js";
import {finderOf} from "./estatechain.js";
import {giveGoods, takeGoods} from "./hold.js";
import * as led from "./ledger.js";

/** Query. The household (pool) of a living person in a town, or undefined when the town's household list has none for him (the sim's own lists decide; a person it leaves out has no housemates). */
export const housePoolOf = (w, n) => (n.town >= 0 && n.alive ? poolsOf(w, peopleOf(w, n.town)).of.get(n.id) : undefined);

/**
 * Query. The household (pool) a living person belongs to today. Throws when the person is in no town's household list (a dead person, a bandit): nothing may be given to such a person under room.
 */
export function poolOfPerson(w, n) {
  const pool = housePoolOf(w, n);
  if (!pool) throw new Error("room: person " + n.id + " has no household to put goods in");
  return pool;
}

/**
 * Query. Centi-units of good g a living person can still take: his household's free room, or, when he has no household (a heir in no town's list: the owner's rule is that he has only his own pack), what his own pack can still take.
 * Throws for a dead person (nothing may be given to him).
 * @example roomFreeOf(w, ann, G.bread) // the free room of ann's household; for a traveller in no household: the free room of his pack (0 for a child)
 */
export function roomFreeOf(w, n, g) {
  if (!n.alive) throw new Error("room: person " + n.id + " is dead, so he cannot be given goods");
  const pool = housePoolOf(w, n);
  if (pool) return roomFree(w.towns[n.town], pool, g);
  return packFree(ageOf(w, n) >= ADULT_AGE, n.town >= 0 ? heldAll(w.towns[n.town], [n]) : Array.from(n.hold), g);
}

/**
 * Command (room2). The centi-units of q (good g) that go into receiver's household: all of it with room off, or when giver is of the same household (nothing enters it); else what fits. A refusal books one no_room event on `channel`. Mutates roomStats.
 * A receiver with no household has only his own pack to put goods in (roomFreeOf); what it cannot take is not taken and stays with the giver.
 * @param {object} w world @param {object} receiver person @param {number} g good @param {number} q centi-units offered @param {string} channel key of roomStats @param {object|null} giver person who gives (same household: no cap)
 * @example roomFit(w, ann, G.bread, 500, "gift", bob) // 500 with room, 0 (and roomStats.gift.bread += 1) when ann's household is full
 */
export function roomFit(w, receiver, g, q, channel, giver = null) {
  if (!roomOn() || !(q > 0)) return q;
  if (giver && housePoolOf(w, receiver)?.members.includes(giver)) return q;
  const fit = Math.min(q, roomFreeOf(w, receiver, g));
  if (fit < q) roomNote(channel, g);
  return fit;
}

/**
 * Command (room2; sim.js kill, switch room, an heir exists). The dead person's goods go to the heirs as bequeath does, each heir taking what his household has room for; what fits no heir stays in the dead person's store
 * (listed in w.estateWait). The goods that wait are counted against the dead person's house (waitIfGoods). Mutates the stores, w.estateWait, roomStats and the ledger (kind "bequest" as before).
 */
export function bequeathRoom(w, t, n, heirs) {
  for (let g = 0; g < GOODS.length; g++) {
    const share = Math.floor(n.hold[g] / heirs.length);
    heirs.forEach((p, i) => {
      const q = roomFit(w, p, g, share + (i === 0 ? n.hold[g] - share * heirs.length : 0), "estate");
      if (q > 0) { takeGoods(w, t, n, g, q, "bequest"); giveGoods(w, t, p, g, q, "bequest"); led.handOver(w, "bequest", g, q, n, p); }
    });
  }
  waitIfGoods(w, n);
}

/**
 * Command (room4; sim.js kill, before alive is cleared). Records the house a dying person leaves behind: n.house = {town, ids of his housemates, himself left out}; the dead person's waiting goods sit in it.
 * Mutates n.house. Throws for a person with no town.
 */
export function leaveHouse(w, n) {
  if (!(n.town >= 0)) throw new Error("room: person " + n.id + " dies in no town, so he leaves no house");
  const pool = housePoolOf(w, n);
  n.house = {town: n.town, ids: pool ? pool.members.filter(m => m !== n).map(m => m.id) : (n.house?.ids ?? []).filter(i => i !== n.id)};
}

/**
 * Command (room4). A dead person whose store still holds goods waits in his house: he is listed in w.estateWait and a placed entry (owner = him, ids = his housemates, q = his own store array) is in his town's t.placed,
 * so the goods count against that house's room (heldAll). Mutates w.estateWait and t.placed (both made on first use).
 */
export function waitIfGoods(w, n) {
  if (!n.hold.some(q => q > 0) || (w.estateWait ??= []).includes(n.id)) return;
  w.estateWait.push(n.id);
  (w.towns[n.house.town].placed ??= []).push({owner: n.id, ids: n.house.ids, q: n.hold, dead: true});
}

/**
 * Pure function (room4). Whether a person moved out of his house: his recorded house ({town, ids}) has none of his old housemates in `memberIds` (the household he is in now).
 * @example movedOut({id: 1, house: {town: 0, ids: [1, 2]}}, new Set([1, 5])) // true (housemate 2 is not with him: he moved, or 2 died or left)
 * @example movedOut({id: 1, house: {town: 0, ids: [1, 2]}}, new Set([1, 2, 3])) // false
 * @example movedOut({id: 1}, new Set([1])) // false (no recorded house yet)
 */
export const movedOut = (n, memberIds) => !!n.house && !n.house.ids.some(i => i !== n.id && memberIds.has(i));

/**
 * Command (room4). Puts q centi-units (good g) of owner's store into the placed surplus of the house `old` ({t, pool}): the goods stay HIS (custody p<id>, no ledger event; the ledger audit counts the entries under the owner) and fill that house's room (heldAll).
 * Mutates owner.hold and old.t.placed (made on first use). One entry per owner and house.
 */
function placeAt(owner, old, g, q) {
  const ids = old.pool.members.map(m => m.id), key = ids.join(","), list = old.t.placed ??= [];
  let e = list.find(x => !x.dead && x.owner === owner.id && x.ids.join(",") === key);
  if (!e) list.push(e = {owner: owner.id, ids, q: GOODS.map(() => 0)});
  takeGoods(undefined, old.t, owner, g, q, "move"); e.q[g] += q;
}

/**
 * Command (room4). Day start of the day-end rule: every placed entry follows the household that now lives in its house: ids = the members of the household that holds the first of its old ids who still lives in its town, so each entry fills exactly ONE household's room
 * (a house that split would count it twice). An entry whose old housemates all left is in an empty house, which no household counts: a living owner takes his goods home (his own house then counts them); a dead person's goods are booked as a break
 * ("a dead person's goods in an empty house"). `homes`: Map person id -> {t, pool}. Mutates e.ids, the owner's store and roomStats.breaks.
 */
function reanchor(w, homes) {
  for (const t of w.towns) for (const e of t.placed ?? []) {
    const host = e.ids.map(i => homes.get(i)).find(h => h && h.t === t);
    if (host) { e.ids = host.pool.members.map(m => m.id); continue; }
    if (!e.dead) { e.q.forEach((q, g) => { giveGoods(w, t, w.npcs[e.owner], g, q, "move"); e.q[g] = 0; }); continue; } // a living owner's goods come home with him (his own house may be over its room then: counted there, as a break); fetchPlaced drops the empty entry
    const b = roomStats.breaks["a dead person's goods in an empty house"] ??= {events: 0, units: 0};
    b.events++; b.units += e.q.reduce((s, q) => s + q, 0) / Q;
  }
}

/**
 * Command (room4). Every living owner takes back what his house today has room for from the placed surplus he left in his old house (all of it when that is his house again). Entries left empty are dropped.
 * `homes`: Map person id -> {t, pool} of today's households. Mutates the owners' stores and t.placed.
 */
function fetchPlaced(w, homes) {
  for (const t of w.towns) {
    if (!t.placed) continue;
    for (const e of t.placed) {
      if (e.dead) continue;
      const o = w.npcs[e.owner], home = homes.get(o.id);
      if (!home) continue;
      const same = e.ids.some(i => homes.get(i)?.pool === home.pool);
      for (let g = 0; g < GOODS.length; g++) { const q = same ? e.q[g] : Math.min(e.q[g], roomFree(home.t, home.pool, g)); if (q > 0) { e.q[g] -= q; giveGoods(w, t, o, g, q, "move"); } }
    }
    t.placed = t.placed.filter(e => e.dead || e.q.some(q => q > 0));
  }
}

/**
 * Query (room4). Centi-units of each good a household holds over its room (roomSurplus of everything it holds: stores, listings, placed surplus), whole slots cut from the biggest heap.
 * @example surplusOf({claims: [[]]}, {members: [{id: 1, hold: [6400]}], adults: []}) // [0] with room for it
 */
const surplusOf = (t, pool) => roomSurplus(heldAll(t, pool.members), GOODS.map((_, g) => stackOf(g)), slotsOf(pool.adults.length));

/**
 * Command (room4). The household `home` ({t, pool}) is over its room: the goods of those who moved in leave for their OLD house (placeAt) up to its free room. What still does not fit is NOT hidden: it stays where it is, counts against this house, and is booked as a break in roomStats.breaks[cause] = {events (good-days), units (unit-days)}.
 * Causes: moved to another town / regrouped within the town, each with "old house full" (the old house has no room) or "old house gone" (no old housemate lives there); "a dead person's goods wait in this house (estate)"; "still over since an earlier day";
 * "no mover holds it, but the household was regrouped today"; "same household as yesterday" (room shrank or an inflow nobody capped). The house is the household (its members): the sim's house numbers rotate every day (homes()), so they name no place. Mutates stores, t.placed, roomStats.
 */
function shed(homes, home) {
  const {t, pool} = home, ids = new Set(pool.members.map(m => m.id)), out = surplusOf(t, pool), again = pool.members.every(m => m.house?.over && m.house.ids.join() === [...ids].join());
  for (let g = 0; g < GOODS.length; g++) {
    const estate = (t.placed ?? []).some(e => e.dead && e.q[g] > 0 && e.ids.some(i => ids.has(i)));
    let left = out[g], cause = again ? "still over since an earlier day (same household, no mover holds it)" : estate ?"a dead person's goods wait in this house (estate)" : pool.members.some(m => m.house && m.house.ids.join() !== [...ids].join()) ? "no mover holds it, but the household was regrouped today" : "same household as yesterday (room shrank or an uncapped inflow)";
    for (const m of pool.members) {
      if (!(left > 0) || !(m.hold[g] > 0) || !movedOut(m, ids)) continue;
      const other = m.house.ids.find(i => i !== m.id && homes.has(i) && homes.get(i).t.id === m.house.town), old = other === undefined ? undefined : homes.get(other);
      const q = old ? Math.min(left, m.hold[g], roomFree(old.t, old.pool, g)) : 0;
      if (q > 0) { placeAt(m, old, g, q); left -= q; }
      if (left > 0) cause = (m.house.town === t.id ? "regrouped within the town" : "moved to another town") + (old ? ": old house full" : ": old house gone (no old housemate lives there)");
    }
    if (left > 0) { const b = roomStats.breaks[cause] ??= {events: 0, units: 0}; b.events++; b.units += left / Q; roomNote("shrink", g); }
  }
}

/**
 * Command (room4; sim.js dayOf, last thing before the ledger audit, switch room). Day end: 1) every owner fetches placed surplus his house has room for; 2) every household over its room sends its movers' goods back to their old houses (shed), else it counts a break;
 * 3) every living person's house is recorded (n.house); 4) the day's placed units are booked in roomStats.placed. Households are formed from a fresh list per town (the cached people index can be stale after a late move). Mutates what the steps mutate.
 */
export function roomDayEnd(w) {
  const homes = new Map(), all = [];
  for (const t of w.towns) if (t.alive) for (const pool of poolsOf(w, w.living.filter(n => n.alive && n.town === t.id)).all) { const h = {t, pool}; all.push(h); for (const m of pool.members) homes.set(m.id, h); }
  reanchor(w, homes); fetchPlaced(w, homes);
  for (const h of all) shed(homes, h);
  for (const {t, pool} of all) { const ids = pool.members.map(m => m.id), over = surplusOf(t, pool).some(q => q > 0); for (const m of pool.members) m.house = {town: t.id, ids, over}; }
  noteDay(w);
}

/** Command (room4). Books the day's placed units (centi-units of all goods in t.placed): movers' goods and dead persons' goods apart; roomStats.placed = {days, moverSum, moverMax, estateSum, estateMax} (units). Mutates roomStats. */
function noteDay(w) {
  const p = roomStats.placed, unitsOf = dead => w.towns.reduce((s, t) => s + (t.placed ?? []).filter(e => !!e.dead === dead).reduce((a, e) => a + e.q.reduce((x, y) => x + y, 0), 0), 0) / Q;
  const mover = unitsOf(false), estate = unitsOf(true);
  p.days++; p.moverSum += mover; p.estateSum += estate; p.moverMax = Math.max(p.moverMax, mover); p.estateMax = Math.max(p.estateMax, estate);
}

/** Command (room4; sim.js kill, switch room). A dying person's placed surplus in other houses comes back into his store, so the estate goes the way his other goods go. Mutates his store and t.placed. */
export function placedToStore(w, n) {
  for (const t of w.towns) {
    if (!t.placed) continue;
    for (const e of t.placed) if (!e.dead && e.owner === n.id) e.q.forEach((q, g) => { giveGoods(w, t, n, g, q, "move"); e.q[g] = 0; });
    t.placed = t.placed.filter(e => e.dead || e.owner !== n.id);
  }
}

/**
 * Command (room2; sim.js, once a day with the switch on). Offers every waiting dead person's goods again: to his living heirs, equal shares, each taking what fits; with no living heir to the adult who finds them (finderOf). Goods that still fit nobody stay.
 * A dead person with an empty store leaves w.estateWait. Booked quietly (no new no_room event: the refusal was booked at the death). Mutates the stores, w.estateWait and the ledger (kind "estate_wait_to").
 */
export function estateWaitDay(w) {
  if (!w.estateWait?.length) return;
  for (const n of w.estateWait.map(id => w.npcs[id])) {
    let people = n.town >= 0 && w.towns[n.town].alive ? estateHeirs(w, n) : [];
    if (!people.length && n.town >= 0 && w.towns[n.town].alive) { const f = finderOf(w, n.town, n.home, n.id); people = f ? [f] : []; }
    for (let g = 0; g < GOODS.length && people.length; g++) {
      const share = Math.floor(n.hold[g] / people.length);
      people.forEach((p, i) => {
        const offer = share + (i === 0 ? n.hold[g] - share * people.length : 0), pool = !(offer > 0) ? null : housePoolOf(w, p), inHouse = pool && n.house.ids.some(id => pool.members.some(m => m.id === id)); // goods that stay in the house they already fill take no new room
        const q = !(offer > 0) ? 0 : inHouse ? offer : Math.min(offer, roomFreeOf(w, p, g)); // an heir with no household has only his pack
        if (q > 0) { takeGoods(w, w.towns[n.town], n, g, q, "estate"); giveGoods(w, w.towns[n.town], p, g, q, "estate"); led.handOver(w, "estate_wait_to", g, q, n, p); }
      });
    }
  }
  w.estateWait = w.estateWait.filter(id => w.npcs[id].hold.some(q => q > 0));
  for (const t of w.towns) if (t.placed) t.placed = t.placed.filter(e => !e.dead || w.estateWait.includes(e.owner)); // the entry of an estate that is settled goes
}
