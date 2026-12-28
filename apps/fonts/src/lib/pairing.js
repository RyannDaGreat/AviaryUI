/**
 * Heading + body pairing: classic pairs, and a scored suggestion for any heading font.
 * The rules are the ones working designers use: contrast between the two (serif against sans), a body face that reads well
 * (not display or handwriting, several weights, a real italic), a popular and well-tested body face, a shared designer as a bonus.
 */

export const CLASSIC_PAIRS = [
  ["playfair-display", "source-sans-3"], ["lora", "montserrat"], ["merriweather", "open-sans"], ["abril-fatface", "lato"],
  ["oswald", "merriweather"], ["raleway", "lora"], ["cormorant-garamond", "work-sans"], ["dm-serif-display", "dm-sans"],
  ["bebas-neue", "libre-baskerville"], ["space-grotesk", "ibm-plex-serif"], ["fraunces", "inter"], ["archivo-black", "pt-serif"],
  ["young-serif", "manrope"], ["bodoni-moda", "libre-franklin"], ["syne", "spectral"], ["alfa-slab-one", "karla"],
];
export const BODY_CATEGORIES = ["sans", "serif"];
const MIN_BODY_STYLES = 4;       // a body face needs at least regular, italic and bold, and some room for emphasis
const POPULARITY_SPAN = 2000;    // popularity ranks beyond this score nothing (rank 1 = most used)
const SCORE = {contrast: 3, displayHeading: 2, popularity: 2, sameDesigner: 1.5, sameFamilyName: -4, italicBonus: 0.5, shuffleNoise: 1.2};

/** Pure function. The first word of a family name: "Noto Sans JP" -> "noto". @example firstWord("Noto Sans JP") // "noto" */
const firstWord = name => name.split(/[\s-]+/)[0].toLowerCase();

/**
 * Pure function. Score of a body candidate for a heading family; null when it cannot be a body face.
 * @example score({cat: "serif", designers: ["A"], name: "Lora", subsets: ["latin"], styles: ["400", "700", "400i", "700i"], files: {}, pop: 10}, {cat: "sans", designers: ["B"], name: "Inter", subsets: ["latin"], styles: ["400", "700", "400i", "700i"], files: {}, pop: 5}) > 3 // true
 */
export function score(heading, body) {
  if (!BODY_CATEGORIES.includes(body.cat) || body.id === heading.id) return null;
  if (body.styles.length < MIN_BODY_STYLES || !body.subsets.includes(heading.subset)) return null;
  let total = 0;
  if (heading.cat !== body.cat) total += SCORE.contrast;
  if (["display", "handwriting"].includes(heading.cat)) total += SCORE.displayHeading;
  total += SCORE.popularity * Math.max(0, 1 - body.pop / POPULARITY_SPAN);
  if (body.designers.some(name => heading.designers.includes(name))) total += SCORE.sameDesigner;
  if (firstWord(heading.name) === firstWord(body.name)) total += SCORE.sameFamilyName;
  if (body.styles.some(style => style.endsWith("i"))) total += SCORE.italicBonus;
  return total;
}

/**
 * Pure function. Best body faces for a heading font, best first. `noise` (0..1 per candidate, from `random`) shuffles near-ties; pass () => 0 for a stable order.
 * @param {object} heading - Catalogue entry
 * @param {object[]} families - All catalogue entries
 * @param {number} count - How many to return
 * @param {() => number} random - A random source in [0, 1)
 * @returns {object[]}
 */
export function suggestBodies(heading, families, count, random = () => 0) {
  return families
    .map(body => ({body, total: score(heading, body)}))
    .filter(each => each.total !== null)
    .map(each => ({...each, total: each.total + SCORE.shuffleNoise * random()}))
    .sort((a, b) => b.total - a.total)
    .slice(0, count)
    .map(each => each.body);
}
