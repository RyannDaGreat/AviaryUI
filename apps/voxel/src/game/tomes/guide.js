/**
 * The Field Guide page of the books: one entry for each book of catalog.js. An entry is a "?" until the book has been found, then it shows
 * what the book is and what is in it. The page is the Field Guide's section "books" (sundries/fieldguide.js, ui/FieldGuide.svelte).
 */
import {TOMES, KINDS, itemKeyOf} from "./catalog.js";

/**
 * Pure function. The entries of the books page.
 *
 * @returns {{key: string, name: string, icon: string, blurb: string, facts: string[]}[]} `icon` is the item key of the book's picture
 * @example bookEntries()[0].key // "recipes_hand"
 * @example bookEntries().find(e => e.key === "lore_sky").facts[0] // "A book of lore"
 */
export const bookEntries = () => TOMES.map(t => ({key: t.id, name: t.title, icon: itemKeyOf(t.id), blurb: t.blurb, facts: [`A ${KINDS[t.kind].name.toLowerCase()}`, "Right click it in the pack to read it"]}));
