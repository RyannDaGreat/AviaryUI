/**
 * The one data path of the sign reader. Anything in the world that has words on it (a sign block, a shop sign, a finger post, a street plate, a
 * storekeeper, a vehicle with a name) has a method `getSignText()` that returns a plain record, or null when it has no words. Every consumer (the hover
 * prompt, the reading view, the read-aloud button, the legibility test) works from that one record, so the reading view always shows the exact string the
 * sign shows.
 *
 * A sign record: {style, lines, icon?, edit?, colors?}
 *   style   one of layout.js STYLES (the look of the board), "mob" for a person, "vehicle" for a machine
 *   lines   the words, one string per line, exactly as the world draws them
 *   icon    an item key whose picture stands on the sign (a shop's emblem), or null
 *   edit    {x, y, z} of a sign block the player may rewrite, or null
 *   colors  {bg, fg, edge} when the board has its own colours instead of its style's (shop fronts), or null
 */

/** Picture (an mdi icon id) that stands for each sign style when the sign has no picture of its own. */
export const STYLE_PICTURE = {sign: "mdi:sign-text", plaque: "mdi:card-text-outline", warning: "mdi:alert", chalk: "mdi:sign-direction", screen: "mdi:monitor", mob: "mdi:storefront", vehicle: "mdi:car"};
/** Picture of the hover prompt: an eye, "look here". */
export const PROMPT_PICTURE = "mdi:eye";

/**
 * Pure function. The lines of a sign's words: one string per line, in order, trailing empty lines dropped. Takes the text as one string with newlines or as a list.
 *
 * @param {string|string[]} text
 * @returns {string[]}
 *
 * @example linesOf("FERRY TERMINAL\nBOATS EVERY FEW MINUTES") // ["FERRY TERMINAL", "BOATS EVERY FEW MINUTES"]
 * @example linesOf(["HI", "", ""]) // ["HI"]
 */
export function linesOf(text) {
  const lines = (Array.isArray(text) ? text : String(text).split("\n")).map(String);
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  return lines;
}

/**
 * Pure function. A sign record from the parts a source knows.
 *
 * @param {{style?: string, text?: string, lines?: string[], icon?: string|null, edit?: object|null, colors?: object|null}} p
 * @returns {{style: string, lines: string[], icon: string|null, edit: object|null, colors: object|null}}
 *
 * @example makeSign({style: "warning", text: "CHECKPOINT\nPAPERS READY"}) // {style: "warning", lines: ["CHECKPOINT", "PAPERS READY"], icon: null, edit: null, colors: null}
 */
export function makeSign({style = "sign", text, lines, icon = null, edit = null, colors = null}) {
  return {style, lines: linesOf(lines ?? text ?? ""), icon, edit, colors};
}

/**
 * Pure function. The text of a sign as a person would say it: sentence case (a speech voice spells out some capital words), one sentence per line.
 *
 * @param {string[]} lines
 * @returns {string}
 *
 * @example spokenText(["FERRY TERMINAL", "BOATS EVERY FEW MINUTES"]) // "Ferry terminal. Boats every few minutes."
 * @example spokenText(["DO NOT GO DOWN!", "THE LAMPS STILL BURN"]) // "Do not go down! The lamps still burn."
 */
export function spokenText(lines) {
  return lines.filter(l => l.trim()).map(l => {
    const s = l.trim().toLowerCase().replace(/^./, c => c.toUpperCase());
    return /[.!?]$/.test(s) ? s : s + ".";
  }).join(" ");
}

/**
 * Pure function. What the reading view shows: a big title (the first line), then the other lines, the picture and the words to speak.
 *
 * @param {{style: string, lines: string[], icon: string|null}} sign - a sign record
 * @returns {{title: string, rest: string[], picture: string, icon: string|null, spoken: string}}
 *
 * @example viewOf({style: "sign", lines: ["BAKERY"], icon: "bread"}) // {title: "BAKERY", rest: [], picture: "mdi:sign-text", icon: "bread", spoken: "Bakery."}
 */
export function viewOf(sign) {
  const [title = "", ...rest] = sign.lines;
  return {title, rest, picture: STYLE_PICTURE[sign.style] ?? STYLE_PICTURE.sign, icon: sign.icon, spoken: spokenText(sign.lines)};
}

/**
 * Query. The sign record of anything that has words on it, or null: the one place every consumer reads text from.
 *
 * @param {{getSignText?: () => object|null}|null|undefined} thing - a block's decor, a prop, a creature, an assembly
 * @returns {object|null}
 *
 * @example getSignText({getSignText: () => makeSign({text: "HI"})}).lines // ["HI"]
 * @example getSignText({}) // null
 */
export function getSignText(thing) {
  const sign = thing?.getSignText?.() ?? null;
  return sign && sign.lines.length ? sign : null;
}
