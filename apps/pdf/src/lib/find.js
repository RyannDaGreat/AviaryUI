/**
 * Find in document: scans every page's text for the phrase in `doc.find` and fills `doc.find.hits` as it goes, so the
 * results list and the page highlights appear before a long file is done.
 */
import {pageText, findAll, snippetOf, matchQuads, canvasMeasure} from "./search.js";

let latest = 0;  // each search takes a number; a newer one makes the older stop

/**
 * Command (reads the pages' text; writes doc.find). Search the whole document for doc.find.query.
 * A hit is {pageKey, position, quads, snippet: {before, hit, after}}; position is the page's place in the page list.
 *
 * @param {object} doc - PdfDoc
 * @returns {Promise<void>}
 */
export async function runFind(doc) {
  const mine = ++latest;
  const find = doc.find;
  find.hits = [];
  find.current = -1;
  if (!find.query.trim()) {
    find.busy = false;
    return;
  }
  find.busy = true;
  const hits = [];
  for (const [position, page] of doc.state.pages.entries()) {
    const content = await doc.textOf(page);
    if (mine !== latest) return;
    const {text, starts} = pageText(content.items);
    const matches = findAll(text, find.query, find);
    if (!matches.length) continue;
    const measure = canvasMeasure(content.styles);
    for (const match of matches) hits.push({pageKey: page.key, position, quads: matchQuads(content.items, starts, match, measure), snippet: snippetOf(text, match)});
    find.hits = [...hits];
    if (find.current < 0) find.current = 0;
  }
  if (mine === latest) find.busy = false;
}

/**
 * Pure function. The hit after (or before) the current one, wrapping around.
 *
 * @param {number} current - Current hit index (-1 for none)
 * @param {number} count - Number of hits
 * @param {number} step - 1 for next, -1 for previous
 * @returns {number} New index (-1 when there are no hits)
 *
 * @example stepHit(2, 3, 1) // 0
 * @example stepHit(0, 3, -1) // 2
 * @example stepHit(-1, 3, 1) // 0
 * @example stepHit(-1, 0, 1) // -1
 */
export function stepHit(current, count, step) {
  if (!count) return -1;
  return current < 0 ? (step > 0 ? 0 : count - 1) : (current + step + count) % count;
}
