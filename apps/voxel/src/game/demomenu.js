/**
 * The rows of the Demos menu. The default order is the date each demo was added, newest first (demodates.js), so a demo that is new since your last visit is at
 * the top (owner msg 295). The categories (demos.js DEMO_GROUPS) are an option: "Group by category" lists them under their section headers instead.
 * The choice is kept in localStorage (per browser).
 */
import {DEMO_ADDED} from "./demodates.js";

/** The two orders of the menu. */
export const DEMO_ORDERS = ["date", "group"];
const STORAGE_KEY = "penguin-voxel.demoOrder";
/** Sorts after every real date: the sort key of a demo with no row in the table. */
const NEWEST = "9999";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** The value of the row that switches the order (a menu row, not a demo). */
export const ORDER_ROW = "demo-order";

/**
 * Pure function. The demos sorted by date added, newest first. A demo with no date counts as the newest (it was added after the table was written), and equal times
 * keep the order they were given in.
 *
 * @param {{id: string}[]} demos
 * @param {Record<string, string>} [added] - id to "YYYY-MM-DD HH:MM"
 * @returns {{id: string}[]}
 * @example newestFirst([{id: "a"}, {id: "b"}, {id: "c"}], {a: "2026-12-01 10:00", b: "2026-12-03 09:00", c: "2026-12-03 09:00"}).map(d => d.id) // ["b", "c", "a"]
 * @example newestFirst([{id: "a"}, {id: "new"}], {a: "2026-12-01 10:00"}).map(d => d.id) // ["new", "a"]
 */
export function newestFirst(demos, added = DEMO_ADDED) {
  const when = d => added[d.id] ?? NEWEST;
  return demos.map((d, i) => [d, i]).sort(([a, i], [b, j]) => when(b).localeCompare(when(a)) || i - j).map(([d]) => d);
}

/**
 * Pure function. A short date for a menu row.
 *
 * @param {string|undefined} when - "YYYY-MM-DD HH:MM"
 * @returns {string} "Dec 25", or "" when there is no date
 * @example dayLabel("2026-12-25 08:14") // "Dec 25"
 * @example dayLabel(undefined) // ""
 */
export const dayLabel = when => when ? `${MONTHS[+when.slice(5, 7) - 1]} ${+when.slice(8, 10)}` : "";

/**
 * Pure function. The menu rows (the shape of the aviary Dropdown items). Warp and Play online come first, then the order switch, then the demos: in "date" order
 * one flat list, newest first, each row with its day; in "group" order under the section headers, each section newest first.
 *
 * @param {[string, {id: string, name: string}[]][]} groups - demos.js DEMO_GROUPS
 * @param {"date"|"group"} order
 * @param {Record<string, string>} [added]
 * @returns {{value: string, label: string, section?: string, day?: string}[]}
 * @example demoRows([["A", [{id: "x", name: "X"}]]], "date", {x: "2026-12-25 08:14"}).at(-1) // {value: "x", label: "X", day: "Dec 25"}
 * @example demoRows([["A", [{id: "x", name: "X"}]]], "group", {}).at(-1).section // "A"
 */
export function demoRows(groups, order, added = DEMO_ADDED) {
  const lead = [{value: "places", label: "Warp (places and players)"}, {value: "online", label: "Play online"},
    {value: ORDER_ROW, label: order === "date" ? "Group by category" : "Sort by date added"}];
  const row = (d, section) => ({value: d.id, label: d.name, day: dayLabel(added[d.id]), ...(section ? {section} : {})});
  if (order === "group") return [...lead, ...groups.flatMap(([section, demos]) => newestFirst(demos, added).map(d => row(d, section)))];
  return [...lead, ...newestFirst(groups.flatMap(([, demos]) => demos), added).map(d => row(d))];
}

/**
 * Query. The saved order of the menu; "date" when none is saved.
 * @returns {"date"|"group"}
 */
export function loadDemoOrder() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return DEMO_ORDERS.includes(saved) ? saved : "date";
  } catch (err) { console.error("Penguin Voxel: could not read the Demos order:", err); return "date"; }
}

/** Command. Saves the order of the menu to localStorage. */
export function saveDemoOrder(order) {
  try { localStorage.setItem(STORAGE_KEY, order); } catch (err) { console.error("Penguin Voxel: could not save the Demos order:", err); }
}

/* ---------------- Featured, Recent and search (owner msgs 295, 313: the Vampire Castle ranked 74 of 205 in date order and was buried; "I always go through the demos to find things") ---------------- */

/** Demos pinned at the top of the menu: the ones the owner went looking for (the Vampire Castle, the massive coaster, the arcade, the linking books, the backrooms) and the big first-time sights. */
export const FEATURED_PICKS = ["vampire_castle", "great_coaster", "arcade", "ages", "yellowrooms", "dragon_crag", "dino_valley", "wanderer"];
/** The newest demos listed in Featured too, so a visitor sees what is new without sorting. A menu row is a bar half-high and the window holds about twelve, so the pinned part stays a screenful. */
export const FEATURED_NEWEST = 4;
/** The demos you last played that Recent lists (the same screenful reason). */
export const RECENT_KEPT = 3;
const RECENT_KEY = "penguin-voxel.recentDemos";
/** The rows `demoRows` puts first: Warp, Play online, the order switch. */
const LEAD_ROWS = 3;
/** Menu rows that are labels, not choices. */
export const FEATURED_LABEL = "label:featured", RECENT_LABEL = "label:recent";

/**
 * Pure function. The pinned part of the menu: a "Featured" label, the newest demos and the picks (each once), then a "Recent" label and the demos last played. Label rows are disabled.
 *
 * @param {{id: string, name: string}[]} demos - every demo
 * @param {string[]} recent - ids of the demos last played, newest first
 * @param {Record<string, string>} [added]
 * @returns {{value: string, label: string, disabled?: boolean, kind?: string, icon?: string, day?: string}[]}
 * @example pinnedRows([{id: "a", name: "A"}, {id: "b", name: "B"}], ["b"], {a: "2026-12-01 10:00", b: "2026-12-02 10:00"}).map(r => r.value) // ["label:featured", "b", "a", "label:recent", "b"]
 */
export function pinnedRows(demos, recent, added = DEMO_ADDED, picks = FEATURED_PICKS) {
  const byId = new Map(demos.map(d => [d.id, d])), row = (d, kind) => ({value: d.id, label: d.name, icon: d.icon, day: dayLabel(added[d.id]), kind});
  const featured = [...newestFirst(demos, added).slice(0, FEATURED_NEWEST), ...picks.map(id => byId.get(id)).filter(Boolean)];
  const unique = secondAndThird([...new Map([...featured, ...SECOND_AND_THIRD.map(id => byId.get(id)).filter(Boolean)].map(d => [d.id, d])).values()]); // the Frontier demos are always here, second and third
  const lately = recent.map(id => byId.get(id)).filter(Boolean);
  return [{value: FEATURED_LABEL, label: "Featured", disabled: true, kind: "label", icon: "mdi:star"}, ...unique.map(d => row(d, "featured")),
    ...(lately.length ? [{value: RECENT_LABEL, label: "Recent", disabled: true, kind: "label", icon: "mdi:history"}, ...lately.map(d => row(d, "recent"))] : [])];
}

/**
 * Pure function. The whole menu: Warp, Play online and the order switch (`demoRows` leads), then the pinned part, then every demo in the chosen order.
 *
 * @param {[string, {id: string, name: string}[]][]} groups @param {"date"|"group"} order @param {string[]} recent
 * @example menuRows([["A", [{id: "x", name: "X"}]]], "date", [], {x: "2026-12-25 08:14"}).map(r => r.value) // ["places", "online", "demo-order", "label:featured", "x", "x"]
 */
export function menuRows(groups, order, recent, added = DEMO_ADDED) {
  const rows = demoRows(groups, order, added);
  const list = rows.slice(LEAD_ROWS); // in the sections the Frontier demos stay in theirs
  return [...rows.slice(0, LEAD_ROWS), ...pinnedRows(groups.flatMap(([, demos]) => demos), recent, added), ...(order === "date" ? secondAndThird(list, SECOND_AND_THIRD, r => r.value) : list)];
}

/**
 * Pure function. The menu rows that answer a search: the demos ranked by the Warp matcher (warp/rank.js, with the tags of warp/tags.js), flat, best first. An empty search keeps all rows.
 *
 * @param {{value: string, label: string}[]} rows - the demo rows of the menu @param {string} query
 * @param {(targets: object[], query: string) => object[]} rank - `rankTargets`
 * @param {object[]} targets - the demos as Warp targets (warp/demos.js `demoTargets`), each with `demo`
 */
export function searchRows(rows, query, rank, targets) {
  if (!query.trim()) return rows;
  const byId = new Map(rows.filter(r => !r.kind).map(r => { const {section, ...flat} = r; return [r.value, flat]; }));
  return rank(targets, query).map(t => byId.get(t.demo.id)).filter(Boolean);
}

/** Query. The demos last played, newest first (a list of ids kept in localStorage). */
export function loadRecentDemos() {
  try { const saved = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); return Array.isArray(saved) ? saved : []; }
  catch (err) { console.error("Penguin Voxel: could not read the recent demos:", err); return []; }
}

/** Pure function. A recent list after playing a demo: it goes first, once, and the list keeps RECENT_KEPT. @example pushRecent(["a", "b", "c"], "b") // ["b", "a", "c"] */
export const pushRecent = (recent, id) => [id, ...recent.filter(r => r !== id)].slice(0, RECENT_KEPT);

/** Command. Saves the recent list to localStorage. */
export function saveRecentDemos(recent) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch (err) { console.error("Penguin Voxel: could not save the recent demos:", err); }
}

/** The ids that come second and third on the start screen (owner msg: "Frontier should probably be the second and third options"): The Frontier, then The Frontier: Varied Land. */
export const SECOND_AND_THIRD = ["frontier", "frontier-land"];

/**
 * Pure function. A demo list with the SECOND_AND_THIRD demos moved to the second and third place; the first demo stays first and the rest keep their order.
 *
 * @param {object[]} demos
 * @param {string[]} [ids]
 * @param {(d: object) => string} [idOf] - the id of an item (menu rows keep it in `value`)
 * @returns {object[]}
 * @example secondAndThird([{id: "home"}, {id: "x"}, {id: "frontier-land"}, {id: "frontier"}]).map(d => d.id) // ["home", "frontier", "frontier-land", "x"]
 * @example secondAndThird([{value: "a"}, {value: "frontier"}], SECOND_AND_THIRD, r => r.value).map(r => r.value) // ["a", "frontier"]
 */
export function secondAndThird(demos, ids = SECOND_AND_THIRD, idOf = d => d.id) {
  const [first, ...rest] = demos, moved = ids.map(id => rest.find(d => idOf(d) === id)).filter(Boolean);
  return [first, ...moved, ...rest.filter(d => !moved.includes(d))];
}
