/**
 * The line picker of the villager talks (owner: "villagers should have things to say about their day dynamically", Breath of the Wild depth).
 * Pure functions over a table of line templates (talk/lines.js) and a flat `facts` object of REAL state (talk/facts.js). Nothing here knows
 * the game, so the node tests can throw random facts at it.
 *
 * A template is `[text, if?, not?]`:
 *   text   words with slots `{key}` (filled from facts; a template whose slot is empty or missing is not eligible, so no slot ever leaks) and
 *          inline alternates `{one|two|three}` (one is picked at random each time)
 *   if     conditions that must hold: `{key: "value"}`, `{key: ["a", "b"]}` (any of), `{key: true}` (truthy), `{key: false}` (falsy or missing)
 *   not    the same, but none may hold
 * More conditions make a line more specific, and a specific line is picked more often than a generic one that would also fit.
 */

/** Pure function. A 32-bit FNV-1a hash of a text: the stable id of a template (editing a line's words gives it a new id). @example lineId("a") === lineId("a") // true */
export function lineId(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

/**
 * Pure function. Whether one condition holds for a fact value.
 *
 * @param {*} want - a string, a list of strings (any of), true (truthy) or false (falsy or missing)
 * @param {*} have - the fact's value
 * @example holds("rain", "rain") // true
 * @example holds(["rain", "storm"], "clear") // false
 * @example holds(true, 0) // false
 * @example holds(false, undefined) // true
 */
export function holds(want, have) {
  if (want === true) return Boolean(have);
  if (want === false) return !have;
  return Array.isArray(want) ? want.includes(have) : want === have;
}

/**
 * Pure function. Whether a template's conditions hold for the facts.
 *
 * @param {{if: object, not: object}} t @param {object} facts
 * @example conditionsHold({if: {phase: "day"}, not: {job: "baker"}}, {phase: "day", job: "smith"}) // true
 * @example conditionsHold({if: {phase: "day"}, not: {job: "baker"}}, {phase: "day", job: "baker"}) // false
 */
export const conditionsHold = (t, facts) => Object.entries(t.if).every(([k, v]) => holds(v, facts[k])) && !Object.entries(t.not).some(([k, v]) => holds(v, facts[k]));

/**
 * Pure function. The value of a slot key in the facts. A key that starts with a capital letter is the value of the same key in lower case, capitalised
 * (`{Place}` is `place` with a capital first letter, for the start of a sentence).
 *
 * @param {object} facts @param {string} key
 * @returns {string|undefined}
 * @example slotValue({place: "a quarry"}, "Place") // "A quarry"
 * @example slotValue({place: "a quarry"}, "place") // "a quarry"
 * @example slotValue({}, "Place") // undefined
 */
export function slotValue(facts, key) {
  if (!/^[A-Z]/.test(key)) return facts[key] ? String(facts[key]) : undefined;
  const v = facts[key[0].toLowerCase() + key.slice(1)];
  return v ? String(v)[0].toUpperCase() + String(v).slice(1) : undefined;
}

/** Pattern of one `{...}` group in a text. */
const GROUP = /\{([^{}]*)\}/g;

/**
 * Pure function. The slot keys of a template text (alternates are not slots).
 *
 * @param {string} text
 * @returns {string[]}
 * @example slotsOf("Hello {name}, nice {day|morning}. Welcome to {town}.") // ["name", "town"]
 */
export const slotsOf = text => [...text.matchAll(GROUP)].map(m => m[1]).filter(g => !g.includes("|"));

/**
 * Pure function. A text with its slots filled and its alternates chosen. A slot whose fact is empty is left as it is (the caller checks `slotsOf` first).
 *
 * @param {string} text @param {object} facts @param {() => number} rand - a number in [0, 1)
 * @returns {string}
 * @example fill("Hi {name}, {nice|good} to see you.", {name: "Pip"}, () => 0) // "Hi Pip, nice to see you."
 * @example fill("Hi {name}, {nice|good} to see you.", {name: "Pip"}, () => 0.9) // "Hi Pip, good to see you."
 */
export const fill = (text, facts, rand) => text.replace(GROUP, (whole, g) => g.includes("|") ? pickOne(g.split("|"), rand) : slotValue(facts, g) ?? whole);

/** Pure function. One item of a list. @example pickOne(["a", "b"], () => 0.7) // "b" */
export const pickOne = (list, rand) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

/**
 * Pure function. Compiles a table of `[text, if, not]` rows for one topic into templates with an id, a topic, conditions and a weight.
 *
 * @param {string} topic @param {Array<[string, object?, object?]>} rows
 * @returns {Array<{id: string, topic: string, text: string, if: object, not: object, slots: string[], weight: number}>}
 * @example compile("day", [["Hello.", {phase: "day"}]])[0].weight // 2
 * @example compile("day", [["Hi {name}."]])[0].slots // ["name"]
 */
export const compile = (topic, rows) => rows.map(([text, cond = {}, not = {}]) => ({id: lineId(text), topic, text, if: cond, not, slots: slotsOf(text), weight: 1 + Object.keys(cond).length}));

/**
 * Pure function. The templates of a list that fit the facts: conditions hold and every slot has a fact.
 *
 * @param {Array<object>} templates (from `compile`) @param {object} facts
 * @example eligible(compile("t", [["Hi {name}."], ["Hello."]]), {}).length // 1
 * @example eligible(compile("t", [["Hi {name}."], ["Hello."]]), {name: "Pip"}).length // 2
 */
export const eligible = (templates, facts) => templates.filter(t => conditionsHold(t, facts) && t.slots.every(s => slotValue(facts, s)));

/**
 * Pure function. One template picked by weight, preferring those not said yet. When everything eligible was said, the said ones come back (the oldest first).
 *
 * @param {Array<object>} fit - eligible templates @param {string[]} said - ids said before, oldest first @param {() => number} rand
 * @returns {object|null} null when nothing fits
 * @example pickTemplate([{id: "a", weight: 1}, {id: "b", weight: 1}], ["a"], () => 0).id // "b"
 * @example pickTemplate([{id: "a", weight: 1}], ["a"], () => 0).id // "a"
 * @example pickTemplate([], [], () => 0) // null
 */
export function pickTemplate(fit, said, rand) {
  if (!fit.length) return null;
  const fresh = fit.filter(t => !said.includes(t.id));
  const pool = fresh.length ? fresh : [fit.reduce((a, b) => said.indexOf(b.id) < said.indexOf(a.id) ? b : a)]; // all said: the one said longest ago
  let r = rand() * pool.reduce((sum, t) => sum + t.weight, 0);
  for (const t of pool) { r -= t.weight; if (r < 0) return t; }
  return pool[pool.length - 1];
}

/** Words that mean a slot or a value leaked into a line. */
const LEAK = /[{}]|undefined|NaN|\[object|null/;

/**
 * Pure function. Whether a finished line is fit to show: not empty, no slot braces, no "undefined".
 *
 * @param {string} line
 * @example isCleanLine("Hello there.") // true
 * @example isCleanLine("Hello {name}.") // false
 * @example isCleanLine("  ") // false
 */
export const isCleanLine = line => line.trim().length > 0 && !LEAK.test(line);

/**
 * Pure function. A line of a topic for the facts: the template picked, and its text filled. Returns null when no template fits.
 *
 * @param {Array<object>} templates - compiled templates of the topic @param {object} facts @param {string[]} said - ids said before, oldest first @param {() => number} rand
 * @returns {{id: string, text: string}|null}
 *
 * @example const t = compile("day", [["Rain again, {name}.", {weather: "rain"}], ["Fine day."]]);
 * pickLine(t, {weather: "rain", name: "Pip"}, [], () => 0).text // "Rain again, Pip."
 * @example pickLine(t, {weather: "clear"}, [], () => 0).text // "Fine day."
 * @example pickLine(t, {weather: "rain"}, [], () => 0).text // "Fine day." (the first line needs a name; with none it is not eligible, so no empty slot is ever shown)
 */
export function pickLine(templates, facts, said, rand) {
  const t = pickTemplate(eligible(templates, facts), said, rand);
  if (!t) return null;
  const text = fill(t.text, facts, rand);
  if (!isCleanLine(text)) throw new Error(`talk: the line "${t.text}" came out as "${text}"`);
  return {id: t.id, text};
}

/**
 * Pure function. One line picked by priority: the tiers are in order of importance, the first tier that has a line fitting the facts that was not said before wins, and
 * only when every fitting line of every tier was said does the line said longest ago come back. So an opening is the most relevant thing there is to say, never a chain of
 * lines, and the same line does not come twice in a row.
 *
 * @param {Array<Array<object>>} tiers - compiled templates, most important tier first @param {object} facts @param {string[]} said - ids said before, oldest first @param {() => number} rand
 * @returns {{id: string, text: string}|null} null when no tier fits
 * @example const tiers = [compile("t", [["Meteors!", {meteor: true}]]), compile("t", [["Rain.", {wet: true}], ["Hello."]])];
 * pickByTier(tiers, {meteor: true, wet: true}, [], () => 0).text // "Meteors!"
 * @example pickByTier(tiers, {meteor: true, wet: true}, [lineId("Meteors!")], () => 0).text // "Rain." (the top line was said, the next tier has a fresh one)
 * @example pickByTier(tiers, {}, [], () => 0).text // "Hello."
 */
export function pickByTier(tiers, facts, said, rand) {
  const fit = tiers.map(tier => eligible(tier, facts));
  const fresh = fit.find(list => list.some(t => !said.includes(t.id)));
  if (fresh) return pickLine(fresh, facts, said, rand);
  const all = fit.flat();
  if (!all.length) return null;
  return pickLine([all.reduce((a, b) => said.lastIndexOf(b.id) < said.lastIndexOf(a.id) ? b : a)], facts, said, rand);
}
