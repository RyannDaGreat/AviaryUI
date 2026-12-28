/**
 * Themed places: a place that flies a flag can have the people who live there dressed to match. This is a deliberate rule of the world, written down here and not an accident of
 * the dice: a village or a city that flies the Lesbian Pride Flag (flags/designs.js) is a place of women. Every gnome and every citizen of it is feminine, wears their hair long
 * and loose or in braids and buns, has no beard, wears a skirt most of the time and wears the colours of the flag (orange, rose and deep pink) in their hats; pointy hats are
 * twice as common there as elsewhere (the gnome signature, see fashion.js). Outside such places the split is a fair coin (appearance.js presentationOf).
 *
 * Only worlds of era 7 (world/era.js ERA_PRIDE) tag their people with a flag, so worlds made before it keep every gnome they had.
 */

/**
 * The themes by flag design key (flags/designs.js).
 *   presentation: every person is this presentation;
 *   pointyBoost: how much more common the pointy hats of the gnome signature are (a factor on their weights);
 *   hair: weights of hair styles (replace the usual ones);
 *   skirtShare: chance a person whose clothes allow it wears a skirt;
 *   palette: the flag colours worn in hats (paletteShare: chance a hat takes one).
 */
export const THEMES = {
  lesbian: {
    key: "lesbian", presentation: "feminine", pointyBoost: 2, skirtShare: 0.75, paletteShare: 0.7,
    palette: ["#d52d00", "#ff9a56", "#d362a4", "#a30262"],
    hair: {long: 30, braid: 20, ponytail: 14, bun: 14, pigtails: 8, curls: 8, bob: 6},
  },
};

/**
 * Pure function. The theme a flag design gives its place, or null.
 *
 * @param {string|null|undefined} flag - a flag design key
 * @returns {object|null}
 * @example themeOfFlag("lesbian").presentation // "feminine"
 * @example themeOfFlag("rainbow") // null
 * @example themeOfFlag(undefined) // null
 */
export const themeOfFlag = flag => THEMES[flag] ?? null;

/**
 * Pure function. The flag of a plan (a village's `flag`, or a city's plaza `flags`) that gives its place a theme, or undefined.
 *
 * @param {{flag?: string, flags?: string[]}} plan
 * @returns {string|undefined}
 * @example themedFlagOf({flag: "lesbian"}) // "lesbian"
 * @example themedFlagOf({flags: ["us", "rainbow", "lesbian", "bi"]}) // "lesbian"
 * @example themedFlagOf({flag: "us"}) // undefined
 */
export const themedFlagOf = plan => [plan.flag, ...(plan.flags ?? [])].find(f => f && THEMES[f]);
