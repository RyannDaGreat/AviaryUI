/**
 * Life stories, the town chronicle and the live log, written in plain sentences from the sim's event log (adapter.js EVENT) and its roster of people. Nothing is invented: a
 * sentence is either the event's own text (the sim wrote it) or a fixed template filled with the event's data and the actors' names, and a fact the sim did not log
 * (a person's loves beyond marriage, their feelings, a death's age when the birth was never logged) is left out, never guessed. The weights and wordings are mine, not approved by owner.
 *
 * Glossary: roster = {id: {name, born (sim day), alive, sex?}} of every person the sim ever had (queries.js roster), the one place names and birthdays live; life = the events a
 * person acted in, plus the deaths of their kin; score = how eventful a life was (sum of LIFE_WEIGHT over its events); notable = a score of at least NOTABLE_SCORE;
 * kin = parents, spouse and children, found from the "born" and "married" events.
 */
import {calendar} from "./calendar.js";
import {townOf} from "./townof.js";

/**
 * Query (throws when the event names a town the snapshot lacks). The name of the town an event happened in; undefined for an event with no town (a raid on the road, a caravan).
 * @example townNameOf({towns: [{id: 3, name: "Coldfield"}]}, 3) // "Coldfield"
 * @example townNameOf({towns: []}, undefined) // undefined
 */
const townNameOf = (snap, town) => (town === undefined ? undefined : townOf(snap, town).name);

/** How much each kind of event adds to a life's score. A kind not listed adds nothing (plan steps, speech and the like are the sim's bookkeeping, not a life's events). */
export const LIFE_WEIGHT = {
  married: 2, died: 1, job_change: 1, skill_milestone: 3, hired: 3, performance: 0.5, raid: 3, bandit_joined: 4, bandit_left: 2, trade_loss: 1, trader_broke: 3,
  caravan_arrived: 1, apprentice: 0.3, book_written: 4, book_read_gain: 1, recipe_learned: 1, fire_fought: 0.3, bounty_filled: 2, wall_decided: 3, town_founded: 4, newcomer_arrived: 1,
  moved: 1, escort_hired: 1, born: 0, kin_lost: 2, child_born: 1,
};
/**
 * How much drama each kind of event adds to a life, for the "most dramatic first" order: only danger, crime, ruin and loss count (a wedding, a master's rise and a book are events, not drama).
 * A kind that happens many times to one person counts by the square root of its times (ten fires are not ten times one fire), so a long calm life does not beat a short stormy one.
 * "violent_death" is a death of anything but old age. The sim holds no exile, feud or fortune (pauper to master) events yet, so those cannot count. All weights invented, not approved by owner.
 */
export const DRAMA_WEIGHT = {violent_death: 6, raid: 3, bandit_joined: 4, bandit_left: 2, trader_broke: 3, trade_loss: 1, promise_broken: 2, fire_fought: 2, kin_lost: 1};

/** What each dramatic kind says in words, given how many times it happened (wording invented, not approved by owner). */
const DRAMA_WORDS = {violent_death: () => "died by misfortune", raid: n => (n === 1 ? "a raid" : `${n} raids`), bandit_joined: () => "joined the bandits", bandit_left: () => "left the bandits", trader_broke: () => "a trader gone broke", trade_loss: n => (n === 1 ? "goods lost on a trip" : `goods lost on ${n} trips`), promise_broken: () => "a broken promise", fire_fought: n => (n === 1 ? "a fire fought" : `${n} fires fought`), kin_lost: n => `${n} kin lost`};

/**
 * Pure function. Why a life is dramatic, in words, heaviest first.
 * @param {Object<string, number>} counts - kind -> times @returns {string}
 * @example dramaWhy({raid: 2, fire_fought: 1, kin_lost: 3}) // "2 raids, a fire fought, 3 kin lost"
 * @example dramaWhy({}) // ""
 */
export const dramaWhy = counts => Object.entries(counts).filter(([k]) => DRAMA_WORDS[k]).sort(([ka, a], [kb, b]) => DRAMA_WEIGHT[kb] * Math.sqrt(b) - DRAMA_WEIGHT[ka] * Math.sqrt(a)).map(([k, n]) => DRAMA_WORDS[k](n)).join(", ");

/**
 * Pure function. Drama of one life from how many times each dramatic kind happened to it.
 * @param {Object<string, number>} counts - kind -> times @returns {number}
 * @example dramaOf({raid: 1, fire_fought: 4}) // 7
 * @example dramaOf({}) // 0
 */
export const dramaOf = counts => Object.entries(counts).reduce((sum, [kind, n]) => sum + (DRAMA_WEIGHT[kind] ?? 0) * Math.sqrt(n), 0);
/** A life of at least this score is notable (about three real events: a wedding, a trade changed, a master's rise). Not approved by owner. */
export const NOTABLE_SCORE = 5;

/**
 * What makes a life notable in the Stories list (invented, not approved by owner): drama of at least NOTABLE_DRAMA (several dangers, crimes or losses: for example a raid and a death in a
 * disaster, or an outlaw's turn and a broken trade), or at least NOTABLE_EVENTS events' worth of score (a very full life). Everyone else with events is still reachable with "Everyone".
 */
export const NOTABLE_DRAMA = 10, NOTABLE_EVENTS_SCORE = 75; // measured on the default Frontier after load: 511 lives with events, drama 95th percentile 10.6, score 99th percentile 78; so about 5 in 100 lives are notable

/**
 * Pure function. Whether a scored life is notable (NOTABLE_DRAMA or NOTABLE_EVENTS_SCORE).
 * @param {{score: number, drama: number}} life @returns {boolean}
 * @example isNotable({score: 6, drama: 15}) // true
 * @example isNotable({score: 6, drama: 3}) // false
 * @example isNotable({score: 90, drama: 0}) // true
 */
export const isNotable = life => life.drama >= NOTABLE_DRAMA || life.score >= NOTABLE_EVENTS_SCORE;

/** Kinds of event that are crimes (the person did or suffered one), feats, and trades, for the tags of a life. */
const TAGS = {crime: ["raid", "bandit_joined", "bandit_left", "promise_broken"], feat: ["skill_milestone", "book_written", "fire_fought", "wall_decided", "town_founded", "hired"], love: ["married"], loss: ["died", "kin_lost", "trade_loss", "trader_broke"], trade: ["caravan_arrived", "job_change"]};

/** Pure function. A person's pronoun for the sentence that starts with their name. @example pronoun("f") // "She" */
const pronoun = sex => (sex === "f" ? "She" : sex === "m" ? "He" : "They");
/** Pure function. A year and the age at that day, in words. @example whenText(1180, 1100, 12) // "Year 98, age 6" */
export function whenText(day, born, daysPerYear) {
  const year = calendar(day, daysPerYear).year;
  return born === undefined || born === null ? `Year ${year}` : `Year ${year}, age ${Math.max(0, Math.floor((day - born) / daysPerYear))}`;
}

/**
 * Pure function. Who is related to whom, from the "born" and "married" events: parents of each child, children of each parent, the spouse of each married person, and each death.
 * @param {object[]} events @returns {{parents: Object<number, number[]>, kids: Object<number, number[]>, spouse: Object<number, number[]>, death: Object<number, object>}}
 * @example relations([{kind: "born", actors: [3, 1, 2]}, {kind: "married", actors: [1, 2]}]).parents[3] // [1, 2]
 */
export function relations(events) {
  const parents = {}, kids = {}, spouse = {}, death = {};
  for (const e of events) {
    if (e.kind === "born") { parents[e.actors[0]] = e.actors.slice(1); for (const p of e.actors.slice(1)) (kids[p] ??= []).push(e.actors[0]); }
    else if (e.kind === "married") { (spouse[e.actors[0]] ??= []).push(e.actors[1]); (spouse[e.actors[1]] ??= []).push(e.actors[0]); }
    else if (e.kind === "died") death[e.actors[0]] = e;
  }
  return {parents, kids, spouse, death};
}

/** Pure function. A person's name from the roster, or "someone". @example nameOf({1: {name: "Ann Fry"}}, 1) // "Ann Fry" */
export const nameOf = (roster, id) => roster[id]?.name ?? "someone";

/**
 * Pure function. One event as a sentence of a person's life (no year; see whenText).
 *
 * @param {object} e - the event @param {number} id - whose life @param {object} roster @param {{towns: Array<{name: string}>}} snap @param {object} rel - relations()
 * @returns {string}
 * @example lifeSentence({kind: "married", actors: [1, 2], text: "Ann Fry married Bo Fry"}, 1, {1: {name: "Ann Fry"}, 2: {name: "Bo Fry"}}, {towns: []}, {}) // "Married Bo Fry."
 * @example lifeSentence({kind: "job_change", actors: [1], town: 0, text: "x", data: {from: "idle", to: "smith"}}, 1, {}, {towns: [{id: 0, name: "Coldfield"}]}, {}) // "Took up work as a smith in Coldfield."
 * @example lifeSentence({kind: "caravan_arrived", actors: [1], text: "Ann Fry brought 5 fish from A to B"}, 1, {1: {name: "Ann Fry", sex: "f"}}, {towns: []}, {}) // "She brought 5 fish from A to B."
 */
export function lifeSentence(e, id, roster, snap, rel) {
  const town = townNameOf(snap, e.town), self = roster[id], d = e.data ?? {};
  switch (e.kind) {
    case "born": {
      if (e.actors[0] === id) { const ps = e.actors.slice(1).map(p => nameOf(roster, p)); return `Born in ${town}${ps.length ? `, child of ${ps.join(" and ")}` : ""}.`; }
      return `A child was born to them: ${nameOf(roster, e.actors[0])}.`;
    }
    case "married": return `Married ${nameOf(roster, e.actors.find(a => a !== id))}.`;
    case "died": return `Died in ${town}${d.cause ? ` (${d.cause})` : ""}.`;
    case "job_change": return d.from === "idle" ? `Took up work as a ${d.to} in ${town}.` : `Became a ${d.to} in ${town}, after working as a ${d.from}.`;
    case "skill_milestone": return `Reached ${d.job} skill ${d.level}.`;
    case "apprentice": return e.actors[0] === id ? `Went to learn the ${d.job}'s craft from ${nameOf(roster, d.master)}.` : `Took ${nameOf(roster, e.actors[0])} on to learn the ${d.job}'s craft.`;
    case "fire_fought": return `Helped fight a fire in ${town}${d.saved ? " and saved the workshop" : "; the workshop was lost"}.`;
    case "kin_lost": return `${nameOf(roster, e.actors[0])}, ${e.relation}, died${e.cause ? ` (${e.cause})` : ""}.`;
    case "bandit_joined": if (e.actors[0] !== id) return `${nameOf(roster, e.actors[0])} joined the bandits ${self?.sex === "f" ? "she" : self?.sex === "m" ? "he" : "they"} led.`;
    // falls through: the person's own joining is the event's text
    default: {
      const rest = self && e.text.startsWith(self.name) ? e.text.slice(self.name.length).replace(new RegExp(`^ of (${snap.towns.map(t => t.name).join("|")})`), "") : null; // "Ann Fry of Dunfell joined" -> "She joined"
      const text = rest !== null ? `${pronoun(self.sex)}${rest}` : e.text;
      return `${text}${/[.!?)]$/.test(text) ? "" : "."}`;
    }
  }
}

/**
 * Pure function. The events of one life in order: those the person acted in, plus the deaths of their parents, spouse and children (as "kin_lost" lines).
 * @param {object[]} events - full history (each with `index`) @param {number} id @param {object} rel - relations() @returns {object[]}
 */
export function lifeEvents(events, id, rel) {
  const own = events.filter(e => LIFE_WEIGHT[e.kind] !== undefined && e.actors.includes(id));
  const kin = [["parent", rel.parents[id] ?? []], ["spouse", rel.spouse[id] ?? []], ["child", rel.kids[id] ?? []]];
  const lost = kin.flatMap(([relation, ids]) => ids.flatMap(k => (rel.death[k] && rel.death[k].actors[0] !== id ? [{...rel.death[k], kind: "kin_lost", relation, actors: [k, id], cause: rel.death[k].data?.cause}] : [])));
  return [...own, ...lost].sort((a, b) => a.day - b.day || (a.index ?? 0) - (b.index ?? 0));
}

/** Kinds whose runs (the same kind, one after another in a life) are told as one line, with the plural wording of each. */
const RUN_WORDS = {
  caravan_arrived: (items, spd) => {
    const goods = {}; let net = 0, known = true;
    for (const i of items) { goods[i.data.good] = (goods[i.data.good] ?? 0) + (i.data.qty ?? 0); if (typeof i.data.profit === "number") net += i.data.profit; else known = false; }
    const top = Object.entries(goods).sort((a, b) => b[1] - a[1]).map(([g]) => g).slice(0, RUN_GOODS);
    return `Made ${items.length} trading trips (${top.join(", ")})${known ? `, ${net >= 0 ? "earning" : "losing"} ${Math.abs(Math.round(net))} coin in all` : ""}.`;
  },
  fire_fought: items => `Helped fight ${items.length} fires (${items.filter(i => i.data.saved).length} saved the workshop).`,
  apprentice: items => `Took on ${items.length} apprentices.`,
};
/** Goods named in a run of trading trips (a line, not a ledger; the trips themselves stay in the line's `items`). */
const RUN_GOODS = 3;

/**
 * Pure function. Joins runs of the same kind (two or more in a row) into one line; the lines joined stay in `items`.
 * @param {Array<{kind: string, data?: object, own?: boolean, year: number, day: number, text: string, when: string}>} lines @param {number} spd - days per year
 * @returns {object[]}
 * @example groupRuns([{kind: "fire_fought", data: {saved: true}, year: 1, when: "Year 1", text: "a"}, {kind: "fire_fought", data: {saved: false}, year: 3, when: "Year 3", text: "b"}], 12)[0].text // "Helped fight 2 fires (1 saved the workshop)."
 */
export function groupRuns(lines, spd) {
  const out = [];
  for (const l of lines) {
    const last = out.at(-1);
    if (RUN_WORDS[l.kind] && last && last.kind === l.kind && last.items && !(l.kind === "apprentice" && l.own !== last.own)) last.items.push(l);
    else out.push(RUN_WORDS[l.kind] ? {...l, items: [l]} : l);
  }
  return out.map(l => {
    if (!l.items) return l;
    if (l.items.length < 2) return {...l, items: undefined};
    const a = l.items[0], z = l.items.at(-1);
    return {...l, text: RUN_WORDS[l.kind](l.items, spd), when: a.year === z.year ? a.when : `Years ${a.year} to ${z.year}`, count: l.items.length, year: a.year};
  });
}

/**
 * Pure function. The whole story of a person as the player reads it.
 *
 * @param {object[]} events @param {object} roster @param {number} id @param {{day: number, daysPerYear: number, towns: object[]}} snap
 * @returns {{id: number, name: string, alive: boolean, age: number|null, lines: Array<{year: number, when: string, text: string, kind: string, tags: string[], people: number[], town: number}>, kin: {parents: object[], spouse: object[], children: object[]}}}
 * @example lifeStory([{kind: "born", day: 0, town: 0, actors: [1], text: "Ann was born in A"}], {1: {name: "Ann Fry", born: 0, alive: true}}, 1, {day: 24, daysPerYear: 12, towns: [{id: 0, name: "A"}]}).lines[0].text // "Born in A."
 */
export function lifeStory(events, roster, id, snap) {
  const rel = relations(events), me = roster[id] ?? {}, spd = snap.daysPerYear;
  const tagsOf = kind => Object.keys(TAGS).filter(t => TAGS[t].includes(kind));
  const lines = groupRuns(lifeEvents(events, id, rel).map(e => ({data: e.data, own: e.actors[0] === id, year: calendar(e.day, spd).year, day: e.day, when: whenText(e.day, me.born, spd), text: lifeSentence(e, id, roster, snap, rel), kind: e.kind, tags: tagsOf(e.kind), people: e.actors.filter(a => a !== id && roster[a]), town: e.town})), spd);
  const link = ids => [...new Set(ids)].filter(k => roster[k]).map(k => ({id: k, name: roster[k].name, alive: roster[k].alive}));
  return {id, name: nameOf(roster, id), alive: me.alive !== false, age: me.born === undefined ? null : Math.floor(((me.alive === false ? rel.death[id]?.day ?? snap.day : snap.day) - me.born) / spd),
    lines, kin: {parents: link(rel.parents[id] ?? []), spouse: link(rel.spouse[id] ?? []), children: link(rel.kids[id] ?? [])}};
}

/**
 * Pure function. How eventful every life was, most eventful first, for the list of notable lives. Counted from the events alone (a death of kin counts too).
 *
 * @param {object[]} events @param {object} roster @param {{day: number, daysPerYear: number, towns: object[]}} snap
 * @returns {Array<{id: number, name: string, score: number, alive: boolean, age: number|null, job: string|null, town: number|null, tags: string[], summary: string}>}
 * @example scoreLives([{kind: "married", day: 1, town: 0, actors: [1, 2]}, {kind: "skill_milestone", day: 2, town: 0, actors: [1], data: {job: "musician", level: 30}}], {1: {name: "A B"}, 2: {name: "C D"}}, {day: 3, daysPerYear: 12, towns: [{id: 0, name: "T"}]})[0].score // 5
 */
export function scoreLives(events, roster, snap) {
  const rel = relations(events), score = {}, dramaKinds = {}, tags = {}, jobs = {}, towns = {}, bump = (id, kind, w) => { score[id] = (score[id] ?? 0) + w; (tags[id] ??= new Set()); for (const t of Object.keys(TAGS)) if (TAGS[t].includes(kind)) tags[id].add(t); };
  for (const e of events) {
    if (LIFE_WEIGHT[e.kind] === undefined) continue;
    for (const a of e.actors) {
      if (!roster[a]) continue;
      const w = e.kind === "born" ? (e.actors[0] === a ? 0 : LIFE_WEIGHT.child_born) : LIFE_WEIGHT[e.kind]; // a birth is an event of the parents' lives; the child's own birth adds nothing
      if (w) bump(a, e.kind, w);
      const dk = e.kind === "died" ? (e.data?.cause && e.data.cause !== "old age" ? "violent_death" : null) : DRAMA_WEIGHT[e.kind] && e.kind !== "born" ? e.kind : null;
      if (dk) { const c = (dramaKinds[a] ??= {}); c[dk] = (c[dk] ?? 0) + 1; }
      if (e.kind === "job_change") jobs[a] = e.data.to;
      towns[a] = e.town;
    }
    if (e.kind === "died") { const who = e.actors[0], mourners = [...(rel.parents[who] ?? []), ...(rel.kids[who] ?? []), ...(rel.spouse[who] ?? [])]; for (const k of mourners) if (roster[k]) { bump(k, "kin_lost", LIFE_WEIGHT.kin_lost); const c = (dramaKinds[k] ??= {}); c.kin_lost = (c.kin_lost ?? 0) + 1; } }
  }
  const spd = snap.daysPerYear;
  return Object.entries(score).filter(([, s]) => s >= NOTABLE_SCORE).map(([id, s]) => {
    const me = roster[id], death = rel.death[id], age = me.born === undefined ? null : Math.floor(((death ? death.day : snap.day) - me.born) / spd), t = towns[id];
    const bits = [jobs[id] ? `${jobs[id]}` : null, t !== undefined ? `of ${townNameOf(snap, t)}` : null, death ? `died${age !== null ? ` at ${age}` : ""}${death.data?.cause ? ` (${death.data.cause})` : ""}` : age !== null ? `aged ${age}` : null].filter(Boolean);
    return {id: +id, name: me.name, score: Math.round(s * 10) / 10, drama: Math.round(dramaOf(dramaKinds[id] ?? {}) * 10) / 10, dramaWhy: dramaWhy(dramaKinds[id] ?? {}), alive: me.alive !== false, age, job: jobs[id] ?? null, town: t ?? null, tags: [...tags[id]], summary: bits.join(", ")};
  }).sort((a, b) => b.score - a.score || a.id - b.id);
}

/**
 * Pure function. The notable lives in the order a player chose: "drama" (the most dramatic first: danger, crime and loss, DRAMA_WEIGHT) or "events" (the most events first, the scoreLives order).
 * @param {Array<{score: number, drama: number, id: number}>} lives @param {"drama"|"events"} order @returns {object[]} a new array
 * @example sortLives([{id: 1, score: 9, drama: 0}, {id: 2, score: 5, drama: 7}], "drama").map(l => l.id) // [2, 1]
 * @example sortLives([{id: 1, score: 9, drama: 0}, {id: 2, score: 5, drama: 7}], "events").map(l => l.id) // [1, 2]
 */
export const sortLives = (lives, order) => [...lives].sort((a, b) => order === "drama" ? b.drama - a.drama || b.score - a.score || a.id - b.id : b.score - a.score || a.id - b.id);

/** Kinds that go into a town's chronicle (what a town would write down) and the words for the yearly counts. */
const CHRONICLE_KINDS = ["hazard", "raid", "camp_formed", "camp_cleared", "building_done", "wall_done", "road_done", "stage_change", "town_founded", "town_abandoned", "festival", "bounty_filled", "book_written", "skill_milestone", "hired", "moved", "newcomer_arrived", "fire_fought", "building_destroyed", "wall_decided"];

/**
 * Pure function. A town's chronicle: for each year, newest first, the counts of births, deaths and weddings and the sim's own text for each big event.
 *
 * @param {object[]} events @param {number} townId @param {{day: number, daysPerYear: number}} snap
 * @returns {Array<{year: number, births: number, deaths: number, marriages: number, items: Array<{index: number, text: string, kind: string}>}>}
 * @example chronicle([{kind: "born", day: 1, town: 0, actors: [1], text: "x"}, {kind: "hazard", day: 2, town: 0, actors: [], text: "A tornado tore through A", index: 5}], 0, {day: 20, daysPerYear: 12})[1]
 *   // {year: 0, births: 1, deaths: 0, marriages: 0, items: [{index: 5, text: "A tornado tore through A", kind: "hazard"}]}
 */
export function chronicle(events, townId, snap) {
  const years = new Map();
  for (const e of events) {
    if (e.town !== townId) continue;
    const born = e.kind === "born", died = e.kind === "died", wed = e.kind === "married", item = CHRONICLE_KINDS.includes(e.kind) && !(e.kind === "festival" && e.data?.phase !== "show");
    if (!(born || died || wed || item)) continue;
    const y = calendar(e.day, snap.daysPerYear).year, row = years.get(y) ?? {year: y, births: 0, deaths: 0, marriages: 0, items: []};
    if (born) row.births++; else if (died) row.deaths++; else if (wed) row.marriages++; else row.items.push({index: e.index, text: e.text, kind: e.kind});
    years.set(y, row);
  }
  const first = calendar(snap.day, snap.daysPerYear).year;
  return [...years.values()].filter(r => r.year <= first).sort((a, b) => b.year - a.year);
}

/** The words of the sim's event for a person who reaches master rank (v6 to v8: plan_done, "became a master smith (skill 70)"). */
export const MASTER_WORDS = /became a master /;
/** Kinds shown in the live log as they happen (each reads as one line; the rest of the sim's events are bookkeeping). */
export const LIVE_KINDS = ["born", "died", "married", "caravan_arrived", "raid", "camp_formed", "camp_cleared", "hazard", "building_done", "festival", "skill_milestone", "town_founded", "wall_done", "fire_fought", "building_destroyed", "moved", "newcomer_arrived", "bandit_joined", "book_written", "stage_change", "plan_done"];

/** Kinds whose first actor is the person the line is about (a link to their story); the others (a fire, a wall, a raid on a town) link to the town. */
const PERSON_KINDS = ["born", "died", "married", "caravan_arrived", "skill_milestone", "bandit_joined", "newcomer_arrived", "book_written", "raid", "plan_done"];

/**
 * What a v9 payment event ("X paid Y 7 coin for input") was for, in plain words, by the sim's tag for it (v9/economy.js payOut). The words are mine, not approved by the owner.
 * An unlisted tag is left as the sim wrote it.
 */
export const PAID_WORDS = {
  input: "materials for their work", comfort: "household comforts", ticket: "a ticket to a show", upkeep: "goods for the household", upkeep_works: "goods to keep the town's food works going",
  material: "building materials", wage_builder: "wages for building", wage_scribe: "wages as a scribe", wage_guard: "wages as a guard", food: "food", cargo: "a caravan's cargo",
  festival: "fireworks for the festival", start: "a start in life", gift: "a gift", repay: "paying back a debt", loan: "a loan", tool_order: "a tool made to order", trip: "a visit", hearth: "firewood",
};
const PAID_TAIL = new RegExp(` paid (.+) (\\d+) coin for (${Object.keys(PAID_WORDS).join("|")})((?: \\(\\d+ deals\\))?)$`);

/**
 * Pure function. A sim event's text for a player: "(paid 15)" said who paid nothing; it is what the trader's goods cost them at the town they came from; a v9 payment says what it was for (PAID_WORDS).
 * @param {string} text
 * @returns {string}
 * @example plainEvent("Ann Fry brought 12 fish from Coldfield to Reedmere and sold it for 40 coin (paid 30)") // "Ann Fry brought 12 fish from Coldfield to Reedmere and sold it for 40 coin (they bought it for 30)"
 * @example plainEvent("Hana Stone was born in Ashglade") // "Hana Stone was born in Ashglade"
 * @example plainEvent("Wren Esker paid Ada Reed 2 coin for comfort") // "Wren Esker paid Ada Reed 2 coin for household comforts"
 * @example plainEvent("Piet Gale paid Finn Kettle 7 coin for input (3 deals)") // "Piet Gale paid Finn Kettle 7 coin for materials for their work (3 deals)"
 */
export const plainEvent = text => text.replace(/\(paid (\d+)\)/, "(they bought it for $1)").replace(PAID_TAIL, (_, payee, coin, what, deals) => ` paid ${payee} ${coin} coin for ${PAID_WORDS[what]}${deals}`);

/**
 * Pure function. One live log line for an event, or null when the kind is not for the log. `person` is the person the line is about (its link), `town` the event's town.
 * @param {object} e @returns {{index: number, day: number, text: string, kind: string, person: number|null, town: number}|null}
 * @example liveLine({kind: "born", day: 5, town: 0, index: 9, actors: [3, 1, 2], text: "Hana Stone was born in Ashglade"}).person // 3
 * @example liveLine({kind: "plan_step", day: 5, town: 0, actors: [], text: "x"}) // null
 */
export function liveLine(e) {
  if (!LIVE_KINDS.includes(e.kind) || (e.kind === "festival" && e.data?.phase !== "show") || (e.kind === "plan_done" && !MASTER_WORDS.test(e.text))) return null; // of the goals a person reaches the log tells only the master rank
  return {index: e.index, day: e.day, text: plainEvent(e.text), kind: e.kind, person: PERSON_KINDS.includes(e.kind) ? e.actors[0] ?? null : null, town: e.town, from: e.kind === "moved" ? e.data?.from ?? null : null};
}
