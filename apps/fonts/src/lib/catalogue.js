/**
 * The font catalogue: every bundled Google Fonts family (name, category, designers, scripts, styles, licence, files).
 * Entry shape (scripts/build-catalogue.mjs): {id, name, cat: sans|serif|display|handwriting|mono, designers: string[],
 * added: "YYYY-MM-DD", pop: popularity rank (1 = most used), subsets: string[] (scripts), subset: the bundled script,
 * styles: every style the family has ("400", "700i"), axes: {wght: [min, max]}|null, lic, files: {styleKey: file}, bytes}.
 * Style keys: "400" = weight 400 upright, "700i" = weight 700 italic, "var" = variable-weight upright, "vari" = variable-weight italic.
 */

export const DATA_URL = "./data/";
export const CATEGORIES = [
  {value: "sans", label: "Sans"}, {value: "serif", label: "Serif"}, {value: "display", label: "Display"},
  {value: "handwriting", label: "Handwriting"}, {value: "mono", label: "Mono"},
];
export const LICENCE_NAMES = {"OFL-1.1": "SIL Open Font Licence 1.1", "Apache-2.0": "Apache Licence 2.0", "UFL-1.0": "Ubuntu Font Licence 1.0"};
export const LICENCE_URLS = {"OFL-1.1": "https://openfontlicense.org/", "Apache-2.0": "https://www.apache.org/licenses/LICENSE-2.0", "UFL-1.0": "https://ubuntu.com/legal/font-licence"};
const UNKNOWN_DESIGNER = "Google Fonts contributors";
const WEIGHT_NAMES = {100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black"};

/** Command. Fetches and indexes the catalogue. Throws if it cannot be loaded (the caller shows the error).
 * @returns {Promise<{families: object[], byId: Map<string, object>, designers: string[], scripts: string[], generated: string}>} */
export async function loadCatalogue() {
  const response = await fetch(`${DATA_URL}catalogue.json`);
  if (!response.ok) throw new Error(`catalogue.json: HTTP ${response.status}`);
  const {families, generated} = await response.json();
  for (const family of families) family.designers = family.designers.length ? family.designers : [UNKNOWN_DESIGNER];
  const designers = new Map(), scripts = new Map();
  for (const family of families) {
    for (const designer of family.designers) designers.set(designer, (designers.get(designer) ?? 0) + 1);
    for (const script of family.subsets) scripts.set(script, (scripts.get(script) ?? 0) + 1);
  }
  const byCount = map => [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name);
  return {families, byId: new Map(families.map(family => [family.id, family])), designers: byCount(designers), scripts: byCount(scripts), generated};
}

/** Pure function. Weight and italic of a style key.
 * @example parseKey("700i") // {weight: 700, italic: true}
 * @example parseKey("var") // {weight: null, italic: false}  (a variable file covers a range)
 */
export function parseKey(key) {
  if (key === "var" || key === "vari") return {weight: null, italic: key === "vari"};
  return {weight: parseInt(key, 10), italic: key.endsWith("i")};
}

/** Pure function. Human name of a style key. @example styleName("700i") // "Bold Italic" */
export const styleName = key => {
  const {weight, italic} = parseKey(key);
  return `${WEIGHT_NAMES[weight] ?? "Variable"}${italic ? " Italic" : ""}`.replace("Regular Italic", "Italic");
};

/** Pure function. The style keys a family's bundled files cover: a variable file covers every weight of its slant.
 * @example bundledStyles({styles: ["400", "700", "400i"], files: {var: "x"}}) // Set {"400", "700"}
 */
export function bundledStyles(entry) {
  const covered = new Set();
  for (const key of Object.keys(entry.files)) {
    if (key === "var" || key === "vari") { for (const style of entry.styles) if (style.endsWith("i") === (key === "vari")) covered.add(style); }
    else covered.add(key);
  }
  return covered;
}

/** Pure function. Number of styles a family has. */
export const styleCount = entry => entry.styles.length;

/** Pure function. Designers as one line. @example designerLine({designers: ["A", "B"]}) // "A, B" */
export const designerLine = entry => entry.designers.join(", ");

/** Pure function. Google Fonts page of a family. */
export const googleUrl = entry => `https://fonts.google.com/specimen/${encodeURIComponent(entry.name).replace(/%20/g, "+")}`;

/** Pure function. Weight range [min, max] a family's variable file covers, or null. */
export const weightRange = entry => entry.files.var ? entry.axes.wght : null;

/** Pure function. "1 style" / "2 styles". @example plural(1, "style") // "1 style" @example plural(3, "style") // "3 styles" */
export const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;
