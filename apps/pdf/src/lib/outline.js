/**
 * Outlines (bookmarks). A source's outline is read once from pdf.js into plain trees; the document's outline is derived
 * from the sources and the current page list, so it follows reorders, deletions and merges, in the side pane and in the
 * saved file alike.
 *
 * Node: {title: string, page: number|null, url: string|null, children: Node[]}. In a source's tree, `page` is the 0-based
 * page index in that source; in a document outline it is the 0-based position in the document's page list.
 */

/**
 * Query (asks pdf.js to resolve destinations). A source's outline as plain nodes.
 *
 * @param {object} pdf - PDFDocumentProxy
 * @returns {Promise<object[]>} Node[] with source page indices
 */
export async function readOutline(pdf) {
  const items = await pdf.getOutline();
  if (!items) return [];
  const walk = async list => Promise.all(list.map(async item => ({
    title: item.title || "Untitled",
    page: item.url ? null : await pageOfDest(pdf, item.dest),
    url: item.url ?? null,
    children: await walk(item.items ?? []),
  })));
  return walk(items);
}

/**
 * Query. The 0-based page index of an outline destination: an explicit array (first element a page reference), or a
 * named destination pdf.js resolves. A destination pdf.js cannot resolve gives null, and says so in the console.
 *
 * @param {object} pdf - PDFDocumentProxy
 * @param {string|Array|null} dest - Destination
 * @returns {Promise<number|null>}
 */
export async function pageOfDest(pdf, dest) {
  const explicit = typeof dest === "string" ? await pdf.getDestination(dest) : dest;
  if (!Array.isArray(explicit)) return null;
  const target = explicit[0];
  if (Number.isInteger(target)) return target;
  try {
    return await pdf.getPageIndex(target);
  } catch (error) {
    console.warn("Penguin PDF: an outline entry points at a page pdf.js cannot find:", error.message);
    return null;
  }
}

/**
 * Pure function. The outline of a document: each source's tree with its page indices turned into positions in `pages`;
 * entries whose page was deleted are dropped (their children move up). With several sources, each source's entries sit
 * under one entry named after the file.
 *
 * @param {Map<string, {name: string, outline: object[]}>} sources - Source id → source
 * @param {{src: string, index: number}[]} pages - The document's pages in order
 * @returns {object[]} Node[] with document positions
 *
 * @example
 * const sources = new Map([["s", {name: "a.pdf", outline: [{title: "One", page: 0, url: null, children: []}, {title: "Two", page: 1, url: null, children: []}]}]]);
 * documentOutline(sources, [{src: "s", index: 1}, {src: "s", index: 0}]).map(n => [n.title, n.page]) // [["One", 1], ["Two", 0]]
 * documentOutline(sources, [{src: "s", index: 1}]).map(n => [n.title, n.page]) // [["Two", 0]]
 */
export function documentOutline(sources, pages) {
  const position = new Map();
  pages.forEach((page, i) => { if (!position.has(`${page.src}:${page.index}`)) position.set(`${page.src}:${page.index}`, i); });
  const order = [...new Set(pages.map(p => p.src))];
  const trees = order.map(id => ({id, tree: remap(sources.get(id).outline, id, position)})).filter(entry => entry.tree.length);
  if (trees.length <= 1) return trees[0]?.tree ?? [];
  return trees.map(({id, tree}) => ({
    title: sources.get(id).name.replace(/\.pdf$/i, ""), page: firstPage(tree), url: null, children: tree,
  }));
}

/**
 * Pure function. A tree with page indices replaced by positions; unreachable pages drop their entry, keeping the children.
 *
 * @param {object[]} nodes - Source nodes
 * @param {string} src - Source id
 * @param {Map<string, number>} position - "src:index" → position
 * @returns {object[]}
 */
function remap(nodes, src, position) {
  return nodes.flatMap(node => {
    const children = remap(node.children, src, position);
    const page = node.page === null ? null : position.get(`${src}:${node.page}`) ?? null;
    if (node.page !== null && page === null) return children;
    if (page === null && !node.url && !children.length) return [];
    return [{...node, page, children}];
  });
}

/**
 * Pure function. The first page position found in a tree, depth first (null when there is none).
 *
 * @param {object[]} nodes - Nodes
 * @returns {number|null}
 *
 * @example firstPage([{page: null, children: [{page: 4, children: []}]}]) // 4
 */
export function firstPage(nodes) {
  for (const node of nodes) {
    const found = node.page ?? firstPage(node.children);
    if (found !== null) return found;
  }
  return null;
}

/**
 * Pure function. Every node of a tree flattened in reading order, with its depth.
 *
 * @param {object[]} nodes - Nodes
 * @param {number} [depth] - Depth of the first level
 * @returns {{node: object, depth: number}[]}
 *
 * @example flattenOutline([{title: "A", children: [{title: "B", children: []}]}]).map(e => [e.node.title, e.depth]) // [["A", 0], ["B", 1]]
 */
export function flattenOutline(nodes, depth = 0) {
  return nodes.flatMap(node => [{node, depth}, ...flattenOutline(node.children, depth + 1)]);
}
