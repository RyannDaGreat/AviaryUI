/**
 * Saving: turns a document (its pages, form values, properties and the source files they come from; see ../model.js) into
 * PDF bytes with pdf-lib.
 *
 * The result is a new file. Its pages are copied from the sources (one copy call per source per round, so links between
 * copied pages keep working), their rotation, form values and annotations are applied, the outline is rebuilt for the new
 * page order, and everything no page reaches is dropped, so a deleted page's content is not left inside the file.
 */
import {PDFDocument, PDFName, PDFString, PDFHexString, PDFNumber, PDFArray, PDFDict, PDFRef, PDFStream, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, degrees} from "pdf-lib";
import {annotAppearance, annotRect, FONT_RESOURCE, GSTATE_RESOURCE} from "./appearance.js";
import {isoToPdfDate} from "./dates.js";
import {documentOutline} from "../outline.js";
import {parseObjectId} from "../links.js";

const PRODUCER = "Penguin PDF";
const PRINT_FLAG = 4;  // annotation flag "Print" (PDF 32000 Table 165): the annotation is drawn when printed
const SUBTYPE = {highlight: "Highlight", underline: "Underline", strikeout: "StrikeOut", note: "Text", freetext: "FreeText", ink: "Ink", rect: "Square", ellipse: "Circle", line: "Line", stamp: "Stamp"};
const ARROW_ENDING = "OpenArrow";

const name = text => PDFName.of(text);
const LINK_PAGE = name("PenguinLinkPage");  // private key on an internal link: the source page index it leads to, carried through copyPages so retargetLinks can point it at the copy of that page

/**
 * Pure function (builds objects in `ctx`, registers nothing). A PDF text string.
 * @param {string} text - Any text
 * @returns {object} PDFString (ASCII) or PDFHexString (UTF-16, for anything else)
 */
const textString = text => /^[\x20-\x7e]*$/.test(text) ? PDFString.of(text) : PDFHexString.fromText(text);

/**
 * Command (registers objects in `ctx`). The /AP /N form XObject of an annotation.
 *
 * @param {object} ctx - PDFContext
 * @param {object} annot - Annot
 * @returns {object} PDFRef of the form XObject
 */
function appearanceStream(ctx, annot) {
  const {ops, bbox, fonts, gstate} = annotAppearance(annot);
  const gs = {Type: "ExtGState", CA: gstate.CA, ca: gstate.ca, ...(gstate.BM ? {BM: gstate.BM} : {})};
  const resources = {ExtGState: {[GSTATE_RESOURCE]: gs}};
  if (fonts.length) {
    resources.Font = Object.fromEntries(fonts.map(face => [FONT_RESOURCE[face], {Type: "Font", Subtype: "Type1", BaseFont: face, Encoding: "WinAnsiEncoding"}]));
  }
  return ctx.register(ctx.stream(ops, {Type: "XObject", Subtype: "Form", BBox: bbox, Resources: resources}));
}

/**
 * Command (registers objects in `ctx`). The annotation dictionary of a model Annot, with its appearance.
 * The keys mirror what importAnnots.js reads, so a saved annotation comes back as the same Annot.
 *
 * @param {object} ctx - PDFContext
 * @param {object} annot - Annot
 * @param {object} pageRef - PDFRef of the page it sits on
 * @returns {object} PDFRef of the annotation
 */
function annotRef(ctx, annot, pageRef) {
  const dict = ctx.obj({
    Type: "Annot", Subtype: SUBTYPE[annot.type], Rect: annotRect(annot), F: PRINT_FLAG, P: pageRef,
    NM: textString(annot.id), T: textString(annot.author ?? ""), M: PDFString.of(isoToPdfDate(annot.modified || new Date().toISOString())),
    CA: annot.opacity,
  });
  const set = (key, value) => dict.set(name(key), ctx.obj(value));
  if (annot.type !== "freetext") set("C", annot.color);
  if (annot.contents) set("Contents", textString(annot.contents));
  switch (annot.type) {
    case "highlight": case "underline": case "strikeout":
      set("QuadPoints", annot.quads.flat());
      break;
    case "note":
      set("Name", "Comment");
      set("Open", annot.open);
      break;
    case "freetext": {
      const [r, g, b] = annot.color;
      set("Contents", textString(annot.text));
      set("DA", PDFString.of(`/Helv ${annot.fontSize} Tf ${r} ${g} ${b} rg`));
      if (annot.fill) set("C", annot.fill);
      break;
    }
    case "ink":
      set("InkList", annot.paths);
      set("BS", {Type: "Border", W: annot.width});
      break;
    case "rect": case "ellipse":
      set("BS", {Type: "Border", W: annot.width});
      if (annot.fill) set("IC", annot.fill);
      break;
    case "line":
      set("L", annot.points);
      set("LE", ["None", annot.arrow ? ARROW_ENDING : "None"]);
      set("BS", {Type: "Border", W: annot.width});
      break;
    case "stamp":
      set("Name", annot.label.replace(/\s+/g, ""));
      break;
  }
  dict.set(name("AP"), ctx.obj({N: appearanceStream(ctx, annot)}));
  return ctx.register(dict);
}

/**
 * Command (mutates the page). Append annotations to a page's /Annots.
 *
 * @param {object} doc - PDFDocument
 * @param {object} page - PDFPage
 * @param {object[]} annots - Annots
 */
function addAnnots(doc, page, annots) {
  if (!annots.length) return;
  const ctx = doc.context;
  let list = page.node.lookup(name("Annots"));
  if (!(list instanceof PDFArray)) {
    list = ctx.obj([]);
    page.node.set(name("Annots"), list);
  }
  for (const annot of annots) list.push(annotRef(ctx, annot, page.ref));
}

/**
 * Command (mutates the source document; reports what it could not set). Writes the user's form values into a source
 * document's fields and makes their appearances.
 *
 * @param {object} doc - PDFDocument of one source
 * @param {{[fieldName: string]: string|boolean|string[]}} values - The user's values
 * @param {string[]} warnings - Collects a message for each value that could not be written
 */
function applyForm(doc, values, warnings) {
  const form = doc.getForm();
  for (const [fieldName, value] of Object.entries(values)) {
    try {
      const field = form.getFieldMaybe(fieldName);
      if (!field) throw new Error("the file has no such field");
      // instanceof, not constructor.name: the production build renames classes
      if (field instanceof PDFTextField) field.setText(value || undefined);
      else if (field instanceof PDFCheckBox) value ? field.check() : field.uncheck();
      else if (field instanceof PDFRadioGroup) value ? field.select(value) : field.clear();
      else if (field instanceof PDFDropdown) value ? field.select(value) : field.clear();
      else if (field instanceof PDFOptionList) value.length ? field.select(value) : field.clear();
      else throw new Error("this kind of field cannot be filled in");
    } catch (error) {
      warnings.push(`Field "${fieldName}" was not saved: ${error.message}`);
    }
  }
  form.updateFieldAppearances();
}

/**
 * Query. The top-most field dictionary above a widget (the one with no /Parent).
 * @param {object} widget - PDFDict of a widget annotation
 * @returns {{ref: object|null, dict: object}} the field's reference (null when it is the widget itself, inline) and dict
 */
function fieldRoot(widget) {
  let ref = null, dict = widget;
  for (let parent = dict.get(name("Parent")); parent; parent = dict.get(name("Parent"))) {
    ref = parent instanceof PDFRef ? parent : ref;
    dict = dict.lookup(name("Parent"), PDFDict);
  }
  return {ref, dict};
}

/**
 * Command (mutates the output document). Makes an /AcroForm for the form fields whose widgets were copied onto the pages.
 * Two sources with a root field of the same name get distinct names (pdf-lib copies fields, not the form).
 *
 * @param {object} doc - Output PDFDocument
 * @returns {number} How many root fields were registered
 */
function transplantForm(doc) {
  const ctx = doc.context;
  const roots = new Map();  // field ref (or widget ref) → dict
  for (const page of doc.getPages()) {
    const annots = page.node.lookup(name("Annots"));
    if (!(annots instanceof PDFArray)) continue;
    annots.asArray().forEach((entry, i) => {
      const widget = annots.lookup(i);
      if (!(widget instanceof PDFDict) || widget.lookup(name("Subtype"))?.toString() !== "/Widget") return;
      const {ref, dict} = fieldRoot(widget);
      if (!dict.has(name("FT")) && !dict.has(name("Kids"))) return;  // a widget with no field above it is not a form field
      roots.set(ref ?? entry, dict);
    });
  }
  if (!roots.size) return 0;
  const form = doc.getForm();
  const fields = form.acroForm.dict.lookup(name("Fields"), PDFArray);
  const used = new Set();
  for (const [ref, dict] of roots) {
    let title = dict.lookup(name("T"));
    const base = title?.decodeText?.() ?? "field";
    let unique = base, n = 2;
    while (used.has(unique)) unique = `${base}_${n++}`;
    used.add(unique);
    if (unique !== base || !title) dict.set(name("T"), textString(unique));
    fields.push(ref);
  }
  return roots.size;
}

/**
 * Command (mutates a loaded source document). Tags every internal link with the source page it leads to, as pdf.js
 * resolved it (named destinations too). pdf-lib copies a link's page reference as a stray copy of the page, not as the
 * page copied into the output, so retargetLinks needs the index to point it at the right page.
 *
 * @param {object} doc - PDFDocument of one source
 * @param {object[][]} links - source.links: per source page, Link[] (links.js)
 */
function tagLinks(doc, links) {
  for (const link of links.flat()) {
    if (link.page === null) continue;
    const {num, gen} = parseObjectId(link.id);
    const dict = doc.context.lookup(PDFRef.of(num, gen));
    if (!(dict instanceof PDFDict)) throw new Error(`The link ${link.id} could not be found in the file, so it cannot be kept.`);
    dict.set(LINK_PAGE, PDFNumber.of(link.page));
  }
}

/**
 * Command (mutates the output document). Points each tagged internal link at the copy of its target page in the output
 * (the first copy, when a page appears twice) and removes the tag. A link whose target page is not in the output keeps
 * its stray destination, which dropDeadLinks then removes.
 *
 * @param {object} doc - Output PDFDocument
 * @param {{src: string, index: number}[]} pages - The document's pages in output order
 */
function retargetLinks(doc, pages) {
  doc.getPages().forEach((copy, i) => {
    const annots = copy.node.lookup(name("Annots"));
    if (!(annots instanceof PDFArray)) return;
    annots.asArray().forEach((entry, k) => {
      const link = annots.lookup(k);
      if (!(link instanceof PDFDict) || !link.has(LINK_PAGE)) return;
      const index = link.lookup(LINK_PAGE, PDFNumber).asNumber();
      link.delete(LINK_PAGE);
      const position = pages.findIndex(p => p.src === pages[i].src && p.index === index);
      if (position < 0) return;
      const action = link.lookup(name("A"));
      const holder = link.has(name("Dest")) || !(action instanceof PDFDict) ? link : action;
      const key = holder === link ? name("Dest") : name("D");
      const old = holder.lookup(key);
      const rest = old instanceof PDFArray ? old.asArray().slice(1) : [name("Fit")];  // keep an explicit destination's position and zoom
      holder.set(key, doc.context.obj([doc.getPages()[position].ref, ...rest]));
    });
  });
}

/**
 * Command (mutates the output document). Removes link annotations whose destination is not a page of the document
 * (a link to a page the user deleted, or a named destination that was not copied), so they do not drag stray pages in.
 *
 * @param {object} doc - Output PDFDocument
 */
function dropDeadLinks(doc) {
  const alive = new Set(doc.getPages().map(p => p.ref));
  for (const page of doc.getPages()) {
    const annots = page.node.lookup(name("Annots"));
    if (!(annots instanceof PDFArray)) continue;
    const keep = annots.asArray().filter((entry, i) => {
      const dict = annots.lookup(i);
      if (!(dict instanceof PDFDict) || dict.lookup(name("Subtype"))?.toString() !== "/Link") return true;
      const action = dict.lookup(name("A"));
      const target = dict.get(name("Dest")) ?? (action instanceof PDFDict && action.lookup(name("S"))?.toString() === "/GoTo" ? action.get(name("D")) : undefined);
      if (target === undefined) return true;  // a URI or other action: stays
      const array = target instanceof PDFRef ? doc.context.lookup(target) : target;
      return array instanceof PDFArray && alive.has(array.get(0));
    });
    if (keep.length !== annots.size()) page.node.set(name("Annots"), doc.context.obj(keep));
  }
}

/**
 * Command (mutates the output document). Removes the entries of every page's /Annots that point at an object that no longer
 * exists. pdf-lib's flatten deletes the form widgets but leaves their references in the pages' /Annots (a flattened copy
 * of the application demo had 29), which strict readers report as damage.
 *
 * @param {object} doc - Output PDFDocument
 */
function dropMissingAnnots(doc) {
  for (const page of doc.getPages()) {
    const annots = page.node.lookup(name("Annots"));
    if (!(annots instanceof PDFArray)) continue;
    const keep = annots.asArray().filter(entry => !(entry instanceof PDFRef) || doc.context.lookup(entry) !== undefined);
    if (keep.length === annots.size()) continue;
    if (keep.length) page.node.set(name("Annots"), doc.context.obj(keep));
    else page.node.delete(name("Annots"));
  }
}

/**
 * Command (mutates the output document). Writes an outline.
 *
 * @param {object} doc - Output PDFDocument
 * @param {object[]} nodes - documentOutline() result (page = position in the document)
 */
function writeOutline(doc, nodes) {
  if (!nodes.length) return;
  const ctx = doc.context;
  const pages = doc.getPages();
  const rootRef = ctx.nextRef();
  const build = (list, parentRef) => {
    const refs = list.map(() => ctx.nextRef());
    list.forEach((node, i) => {
      const dict = ctx.obj({Title: textString(node.title), Parent: parentRef});
      if (i > 0) dict.set(name("Prev"), refs[i - 1]);
      if (i < list.length - 1) dict.set(name("Next"), refs[i + 1]);
      if (node.page !== null) dict.set(name("Dest"), ctx.obj([pages[node.page].ref, name("Fit")]));
      else if (node.url) dict.set(name("A"), ctx.obj({S: "URI", URI: PDFString.of(node.url)}));
      if (node.children.length) {
        const kids = build(node.children, refs[i]);
        dict.set(name("First"), kids[0]);
        dict.set(name("Last"), kids.at(-1));
        dict.set(name("Count"), PDFNumber.of(countAll(node.children)));
      }
      ctx.assign(refs[i], dict);
    });
    return refs;
  };
  const top = build(nodes, rootRef);
  ctx.assign(rootRef, ctx.obj({Type: "Outlines", First: top[0], Last: top.at(-1), Count: countAll(nodes)}));
  doc.catalog.set(name("Outlines"), rootRef);
}

/**
 * Pure function. How many nodes a tree holds.
 * @param {object[]} nodes - Nodes
 * @returns {number}
 * @example countAll([{children: [{children: []}]}, {children: []}]) // 3
 */
const countAll = nodes => nodes.reduce((sum, node) => sum + 1 + countAll(node.children), 0);

/**
 * Command (deletes objects from the output document). Drops every object nothing reachable from the file's root, info or
 * encryption points at: copied pages the user deleted, and pages that only a dropped link reached.
 *
 * @param {object} doc - PDFDocument
 * @returns {number} How many objects were dropped
 */
function collectGarbage(doc) {
  const ctx = doc.context;
  const seen = new Set();
  const stack = [ctx.trailerInfo.Root, ctx.trailerInfo.Info].filter(Boolean);
  while (stack.length) {
    const object = stack.pop();
    if (object instanceof PDFRef) {
      if (seen.has(object)) continue;
      seen.add(object);
      stack.push(ctx.lookup(object));
    } else if (object instanceof PDFArray) stack.push(...object.asArray());
    else if (object instanceof PDFDict) stack.push(...object.values());
    else if (object instanceof PDFStream) stack.push(object.dict);
  }
  let dropped = 0;
  for (const [ref] of ctx.enumerateIndirectObjects()) {
    if (!seen.has(ref)) { ctx.delete(ref); dropped += 1; }
  }
  return dropped;
}

/**
 * Pure function. For each page, how many earlier pages show the same source page (0 for the first use).
 *
 * @param {{src: string, index: number}[]} pages - Pages
 * @returns {number[]}
 *
 * @example occurrences([{src: "a", index: 0}, {src: "a", index: 0}, {src: "b", index: 0}, {src: "a", index: 0}]) // [0, 1, 0, 2]
 */
export function occurrences(pages) {
  const count = new Map();
  return pages.map(page => {
    const key = `${page.src}:${page.index}`;
    const n = count.get(key) ?? 0;
    count.set(key, n + 1);
    return n;
  });
}

/**
 * Query (parses the source files; builds the output in memory). The bytes of a PDF made from the document's pages.
 *
 * @param {{pages: object[], forms: object, info: object}} state - DocState (model.js); pass a state with only some of the
 *   pages to save those alone (extract, split)
 * @param {Map<string, {name: string, bytes: Uint8Array, outline: object[], encrypted: boolean}>} sources - Source id → source
 * @param {{flatten?: boolean}} [options] - flatten: draw form fields into the pages and remove them
 * @returns {Promise<{bytes: Uint8Array, warnings: string[]}>} warnings: values or things that could not be saved, each said plainly
 */
export async function writePdf(state, sources, {flatten = false} = {}) {
  if (!state.pages.length) throw new Error("There are no pages to save.");
  const warnings = [];
  const used = [...new Set(state.pages.map(p => p.src))];
  for (const id of used) {
    if (sources.get(id).encrypted) throw new Error(`"${sources.get(id).name}" is password protected. Saving needs the password removed first, which this app cannot do.`);
  }
  const loaded = new Map(await Promise.all(used.map(async id => {
    const doc = await PDFDocument.load(sources.get(id).bytes, {updateMetadata: false});
    const values = state.forms[id];
    if (values && Object.keys(values).length) applyForm(doc, values, warnings);
    tagLinks(doc, sources.get(id).links);
    return [id, doc];
  })));

  const out = await PDFDocument.create({updateMetadata: false});
  const rounds = occurrences(state.pages);
  const copies = new Map();  // "src:index:round" → PDFPage
  for (let round = 0; round <= Math.max(...rounds); round++) {
    for (const id of used) {
      const indices = [...new Set(state.pages.filter((p, i) => p.src === id && rounds[i] === round).map(p => p.index))].sort((a, b) => a - b);
      if (!indices.length) continue;
      const pages = await out.copyPages(loaded.get(id), indices);
      indices.forEach((index, i) => copies.set(`${id}:${index}:${round}`, pages[i]));
    }
  }
  state.pages.forEach((page, i) => {
    const copy = copies.get(`${page.src}:${page.index}:${rounds[i]}`);
    copy.setRotation(degrees((copy.getRotation().angle + page.rotate) % 360));
    out.addPage(copy);
  });
  out.getPages().forEach((copy, i) => addAnnots(out, copy, state.pages[i].annots));

  retargetLinks(out, state.pages);
  dropDeadLinks(out);
  transplantForm(out);
  if (flatten) {
    out.getForm().flatten({updateFieldAppearances: false});
    dropMissingAnnots(out);
  }
  writeOutline(out, documentOutline(sources, state.pages));

  const {title, author, subject, keywords} = state.info;
  out.setTitle(title ?? "");
  out.setAuthor(author ?? "");
  out.setSubject(subject ?? "");
  out.setKeywords(keywords ? keywords.split(/\s*,\s*/).filter(Boolean) : []);
  out.setProducer(PRODUCER);
  out.setCreator(PRODUCER);
  out.setModificationDate(new Date());

  collectGarbage(out);
  return {bytes: await out.save({updateFieldAppearances: false}), warnings};
}
