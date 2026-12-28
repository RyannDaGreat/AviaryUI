/**
 * Links of a page (a contents entry that jumps to a page, a web address). Read once per source from pdf.js annotation data
 * into plain objects, hit-tested in PDF points, followed by actions.js.
 *
 * Link: {id: string (the annotation's object id in its file, "12R"), rect: [x1, y1, x2, y2] in PDF points (y up),
 * page: number|null (0-based page index in its source), url: string|null}
 */
import {pageOfDest} from "./outline.js";

/**
 * Query (asks pdf.js to resolve destinations). The links of one page.
 *
 * @param {object} pdf - PDFDocumentProxy
 * @param {object[]} list - pdf.js annotation data of the page (page.getAnnotations())
 * @returns {Promise<object[]>} Link[]: only links that lead somewhere (a page that resolved, or an address)
 */
export async function readLinks(pdf, list) {
  const links = await Promise.all(list.filter(a => a.subtype === "Link").map(async a => ({
    id: a.id, rect: a.rect, url: a.url ?? null, page: a.url ? null : await pageOfDest(pdf, a.dest ?? null),
  })));
  return links.filter(link => link.url || link.page !== null);
}

/**
 * Pure function. The link under a point (the first one listed when they overlap).
 *
 * @param {{rect: number[]}[]} links - Links of a page
 * @param {number[]} point - [x, y] in PDF points, y up
 * @returns {object|undefined} The link, or undefined when the point is on none
 *
 * @example linkAt([{rect: [0, 0, 10, 10], page: 2}], [5, 5]).page // 2
 * @example linkAt([{rect: [0, 0, 10, 10], page: 2}], [20, 5]) // undefined
 */
export const linkAt = (links, [x, y]) => links.find(({rect: [x1, y1, x2, y2]}) => x >= x1 && x <= x2 && y >= y1 && y <= y2);

/**
 * Pure function. The object number and generation behind a pdf.js annotation id.
 *
 * @param {string} id - pdf.js id: "12R" (generation 0) or "12R3" (generation 3)
 * @returns {{num: number, gen: number}}
 *
 * @example parseObjectId("12R") // {num: 12, gen: 0}
 * @example parseObjectId("40R2") // {num: 40, gen: 2}
 */
export function parseObjectId(id) {
  const match = /^(\d+)R(\d*)$/.exec(id);
  if (!match) throw new Error(`"${id}" is not an object id like 12R.`);
  return {num: Number(match[1]), gen: Number(match[2] || 0)};
}
