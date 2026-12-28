/**
 * Warp search: ranks the places, demos and players a warp list can go to against what the player typed. Used by the Warp dialog and by `/warp`, so both find the same thing first.
 *
 * A word matches the start of a word (never the middle of a short one: "ant" is not "lantern"), a longer word may sit inside a word ("worm" in "glowworm"),
 * a plural matches its singular ("libraries" finds "library"), "roller coaster" matches "rollercoaster", and a small typo ("dinosor") still finds something, last.
 * Each target also carries search tags (tags.js): the common names, synonyms and category words players type ("ride", "backrooms", "linking book").
 */
import {tagsOf} from "./tags.js";
import {normalize} from "./text.js";

/**
 * Points a search word earns where it is found: as the first word of the name, at the start of the name, as a later whole word of the name, at the start of a later word,
 * inside the name, as a tag word the same as the word, at the start of a tag word, in the id, in the group, in the description, and last, one typo away from a word of the name or the tags.
 */
const SCORE = {nameFirst: 4.5, nameStart: 4, nameLater: 3.6, nameWord: 3.5, name: 3, tagExact: 3.2, tag: 2.5, id: 2, group: 1, blurb: 0.5, typo: 0.3, typoName: 0.4, short: 2.5};
/** Added once when the whole search, two words or more, stands in a row in the name or the tags ("linking book"). */
const PHRASE_BONUS = 1.5;
/** A word of at least this many letters may match inside another word, and a word of at least `TYPO_MIN` may be one typo away (two typos from `TYPO_TWO`). Shorter words match whole word starts only (too many false hits). */
const INSIDE_MIN = 4, TYPO_MIN = 5, TYPO_TWO = 9;

/**
 * Pure function. The words of a search text, lower case (see normalize).
 *
 * @example searchWords("  Glow  Worm ") // ["glow", "worm"]
 * @example searchWords("Level-0?") // ["level", "0"]
 * @example searchWords("") // []
 */
export const searchWords = text => normalize(text).split(" ").filter(Boolean);

/**
 * Pure function. A plural as its singular, else the word itself (words of three letters or fewer stay).
 *
 * @example singular("libraries") // "library"
 * @example singular("boxes") // "box"
 * @example singular("tanks") // "tank"
 * @example singular("glasses") // "glass"
 * @example singular("glass") // "glass"
 */
export function singular(word) {
  if (word.length <= 3 || word.endsWith("ss") || !word.endsWith("s")) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (/(xes|ches|shes|sses|zzes)$/.test(word)) return word.slice(0, -2);
  return word.slice(0, -1);
}

/**
 * Pure function. Whether two words are the same but for `limit` typos at most (a wrong, missing or extra letter, or two letters swapped).
 *
 * @example withinTypos("dinasaur", "dinosaur", 1) // true
 * @example withinTypos("zombe", "zombie", 1) // true
 * @example withinTypos("coaster", "coster", 1) // true
 * @example withinTypos("tank", "bank", 0) // false
 * @example withinTypos("castle", "cattle", 1) // true
 * @example withinTypos("castle", "canal", 2) // false
 */
export function withinTypos(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return false;
  let previous = Array.from({length: b.length + 1}, (_, j) => j), before = null; // rows of the edit distance table (with swaps)
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (before && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = previous; previous = row;
  }
  return previous[b.length] <= limit;
}

/** Query. The searchable form of a target: its texts normalized once (kept in `fieldsMemo`, keyed by the target object). */
const fieldsMemo = new WeakMap();
function fieldsOf(target) {
  let f = fieldsMemo.get(target);
  if (!f) {
    const label = normalize(target.label), tags = normalize(target.tags ?? tagsOf(target));
    f = {label, labelWords: label.split(" "), compact: label.replaceAll(" ", ""), tags, tagWords: tags.split(" ").filter(Boolean), id: normalize(target.id ?? ""), group: normalize(target.group ?? ""), blurb: normalize(target.blurb ?? "")};
    fieldsMemo.set(target, f);
  }
  return f;
}

/** Pure function. Whether a word starts a word of the text, or (long words) sits inside it. @example inWords("worm", "glowworm cave") // true  @example inWords("ant", "lantern city") // false */
const startsWord = (word, text) => text.startsWith(word) || text.includes(` ${word}`);
const inWords = (word, text) => startsWord(word, text) || (word.length >= INSIDE_MIN && text.includes(word));

/** Pure function. The points one form of a search word earns in a target's fields (0 when nowhere). */
function bestScore(word, f) {
  const short = word.length < INSIDE_MIN; // a short word as the start of a word is weak: "car" starts "carrier" and "carpet"
  if (f.labelWords[0] === word) return SCORE.nameFirst;
  if (!short && f.label.startsWith(word)) return SCORE.nameStart;
  if (f.labelWords.includes(word)) return SCORE.nameLater;
  if (!short && f.label.includes(` ${word}`)) return SCORE.nameWord;
  if (!short && (f.label.includes(word) || f.compact.includes(word))) return SCORE.name;
  if (f.tagWords.includes(word)) return SCORE.tagExact;
  if (short && startsWord(word, f.label)) return SCORE.short;
  if (inWords(word, f.tags)) return SCORE.tag;
  if (inWords(word, f.id)) return SCORE.id;
  if (inWords(word, f.group)) return SCORE.group;
  if (inWords(word, f.blurb)) return SCORE.blurb;
  return 0;
}

/** Pure function. SCORE.typoName when the word is within a typo of a word of the name, SCORE.typo of a word of the tags, else 0. */
function typoScore(word, f) {
  if (word.length < TYPO_MIN) return 0;
  const limit = word.length >= TYPO_TWO ? 2 : 1;
  const near = words => words.some(w => w.length >= INSIDE_MIN && withinTypos(word, w, limit));
  return near(f.labelWords) ? SCORE.typoName : near(f.tagWords) ? SCORE.typo : 0;
}

/**
 * Pure function. How well a target answers the words: 0 when any word is missing everywhere, otherwise the sum of the best score of each word
 * (the word and its singular both count), plus a bonus when two or more words stand together in the name or the tags.
 *
 * @param {{label: string, id?: string, group?: string, blurb?: string, tags?: string}} target - `tags` is added from tags.js when missing
 * @param {string[]} words - lower case (searchWords)
 * @param {boolean} [typos] - also count a word one typo away from a word of the name or the tags (rankTargets does this only when nothing matches without it)
 * @returns {number}
 *
 * @example scoreTarget({label: "Glowworm Cave", id: "place:deep_glowworm_cave", group: "The deep"}, ["glowworm"]) // 4.5
 * @example scoreTarget({label: "Vampire Castle", group: "Atlas", blurb: "A castle on a crag."}, ["crag"]) // 0.5
 * @example scoreTarget({label: "Dock", tags: ""}, ["dock", "boat"]) // 0
 * @example scoreTarget({label: "Lantern City", tags: ""}, ["ant"]) // 0  (inside a word, and short)
 * @example scoreTarget({label: "Library of Ages", tags: ""}, ["libraries"]) // 4.5  (the singular is the first word of the name)
 * @example scoreTarget({label: "Tide Pools", tags: "rock pools"}, ["tide", "pool"]) // 8
 * @example scoreTarget({label: "Zombie", tags: ""}, ["zombe"], true) // 0.4
 * @example scoreTarget({label: "Zombie", tags: ""}, ["zombe"]) // 0
 */
export function scoreTarget(target, words, typos = false) {
  const f = fieldsOf(target);
  let total = 0;
  for (const w of words) {
    const forms = [w, singular(w)];
    const best = Math.max(...forms.map(form => bestScore(form, f))) || (typos ? typoScore(w, f) : 0);
    if (!best) return 0;
    total += best;
  }
  const phrase = words.join(" ");
  if (words.length > 1 && (` ${f.label} `.includes(` ${phrase} `) || ` ${f.tags} `.includes(` ${phrase} `))) total += PHRASE_BONUS;
  return total;
}

/**
 * Pure function. The targets that answer a search, best first (ties keep their order). An empty search keeps every target in its order. When nothing matches as typed, a search is tried again forgiving one typo per word.
 *
 * @param {{label: string, id?: string, group?: string, blurb?: string, tags?: string}[]} targets
 * @param {string} query
 * @returns {object[]}
 *
 * @example rankTargets([{label: "Castle gate", id: "a"}, {label: "Vampire Castle", id: "b"}, {label: "Sky castle", id: "c"}], "castle").map(t => t.id) // ["a", "b", "c"]  (a name that starts with the word comes first)
 * @example rankTargets([{label: "Dock", id: "a"}, {label: "Pier", id: "b"}], "").map(t => t.id) // ["a", "b"]
 * @example rankTargets([{label: "Dock", id: "a"}], "tower") // []
 * @example rankTargets([{label: "Dock", id: "a", tags: "boat harbour"}], "boats").map(t => t.id) // ["a"]
 */
export function rankTargets(targets, query) {
  const words = searchWords(query);
  if (!words.length) return [...targets];
  const rank = typos => targets.map((t, order) => ({t, order, score: scoreTarget(t, words, typos)})).filter(r => r.score > 0).sort((a, b) => b.score - a.score || a.order - b.order).map(r => r.t);
  const exact = rank(false);
  return exact.length ? exact : rank(true); // a typo is forgiven only when nothing matches as typed ("plane" is not "place")
}
