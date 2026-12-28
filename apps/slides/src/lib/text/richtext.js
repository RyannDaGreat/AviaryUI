/**
 * Text bodies in the DOM: one renderer for every place text is drawn (TextBody and the in-place editor), shrink-to-fit
 * measurement, height measurement for "resize" autofit, and the mapping between DOM points and model positions
 * ({p, o}, see model/text.js). The DOM a body renders to:
 *
 *   .tb-content > .tb-p (one per paragraph) > [.tb-marker] .tb-run… [.tb-run.tb-filler]
 *
 * A filler holds a zero-width space so an empty line, or a line after a trailing "\n", has height and a caret spot;
 * it counts as no characters.
 */
import "./text.css";
import {listMarkers, runCss, paragraphCss, markerCss, boxCss, contentCss, isEmptyBody, paragraphText, styleAt, styleOf, normalizeRuns} from "../model/text.js";
import {resolveColor} from "../model/themes.js";

const FILLER = "\u200b";  // zero-width space: gives an empty line its height without adding a visible character
const MIN_SCALE = 0.01;  // shrink-to-fit stops here: PPTX's normAutofit fontScale holds 1% to 100%; past it the overflow shows
const FIT_STEPS = 9;  // binary-search steps: the scale is then within 0.15% of the best fit, finer than a pixel of text
const FIT_TOLERANCE = 0.5;  // CSS px of overflow still counted as fitting: sub-pixel line boxes round either way

/**
 * Command. Draw a text body into a .tb-content element (replaces its children).
 *
 * @param {HTMLElement} content - the .tb-content element
 * @param {object} body - text body (with defaults resolved, see inheritBody)
 * @param {object} theme - deck theme
 * @param {{prompt?: string|null, editable?: boolean}} [opts] - prompt: shown in muted colour when the body is empty;
 *   editable: draw for the editor (markers on empty list lines, markers not editable)
 */
export function renderBody(content, body, theme, {prompt = null, editable = false, fields = null} = {}) {
  const nodes = [];
  if (prompt && isEmptyBody(body)) {
    const p = body.paragraphs[0];
    const line = element("div", "tb-p", paragraphCss(p, body.defaults, null));
    const own = styleAt(p.runs, 0).color;  // (agent-design2) a prompt whose empty run was given a colour (a layout placeholder in master view) shows it
    const span = element("span", "tb-run tb-prompt", `${runCss(styleAt(p.runs, 0), body.defaults, theme)}; color: ${resolveColor(own ?? "muted", theme)}`);
    span.textContent = prompt;
    line.append(span);
    nodes.push(line);
  } else {
    const markers = listMarkers(body.paragraphs);
    body.paragraphs.forEach((p, i) => {
      const text = paragraphText(p);
      const marker = text || editable ? markers[i] : null;  // an empty list line shows its marker only while being edited
      const line = element("div", "tb-p", paragraphCss(p, body.defaults, marker));
      line.dataset.p = String(i);
      if (marker) {
        const mark = element("span", "tb-marker", markerCss(p, body.defaults, theme, marker));
        mark.textContent = marker;
        mark.setAttribute("aria-hidden", "true");
        if (editable) mark.contentEditable = "false";
        line.append(mark);
      }
      p.runs.forEach((r, index) => {
        if (!r.text) return;
        const span = element("span", "tb-run", runCss(r, body.defaults, theme));
        span.dataset.r = String(index);
        span.textContent = r.field && fields && !editable ? fieldText(r.field, fields, r.text) : r.text;  // (lead) a field run shows its live value outside the editor
        line.append(span);
      });
      if (!text || text.endsWith("\n")) {
        const filler = element("span", "tb-run tb-filler", runCss(p.runs[p.runs.length - 1] ?? {}, body.defaults, theme));
        filler.textContent = FILLER;
        line.append(filler);
      }
      nodes.push(line);
    });
  }
  content.replaceChildren(...nodes);
}

/**
 * Pure function. (lead) The text a field run shows: the slide's number, the slide count, or today's date; unknown
 * fields keep their stored text.
 *
 * @param {string} field - "slideNumber" | "slideCount" | "date"
 * @param {{slideNumber?: number, slideCount?: number, date?: string}} fields
 * @param {string} fallback - the run's stored text
 * @returns {string}
 *
 * @example fieldText("slideNumber", {slideNumber: 7}, "#") // "7"
 * @example fieldText("date", {}, "1 May") // "1 May"
 */
export function fieldText(field, fields, fallback) {
  const value = fields[field];
  return value === undefined || value === null ? fallback : String(value);
}

/**
 * Query. Read paragraphs back from a rendered body that the browser changed itself (execCommand, spell check):
 * each text keeps the style of the run its span drew (data-r), a line keeps its paragraph's style (data-p), and a new
 * line copies the line before it. Fillers and markers are not text.
 *
 * @param {HTMLElement} content - the .tb-content
 * @param {object[]} paragraphs - the paragraphs it was drawn from
 * @returns {object[]}
 *
 * @example // parseBody(content, [{runs: [{text: "Hi", b: true}]}]) after the browser typed "!" -> [{runs: [{text: "Hi!", b: true}]}]
 */
export function parseBody(content, paragraphs) {
  const out = [];
  for (const line of content.children) {
    const base = line.dataset.p !== undefined ? paragraphs[Number(line.dataset.p)] : out[out.length - 1] ?? paragraphs[0];
    const runs = [];
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement.closest(".tb-marker")) continue;
      const span = node.parentElement.closest(".tb-run");
      const source = span?.dataset.r !== undefined ? base.runs[Number(span.dataset.r)] : runs[runs.length - 1] ?? styleAt(base.runs, 0);
      runs.push({...styleOf(source), text: node.data.replaceAll(FILLER, "")});
    }
    out.push({...base, runs: normalizeRuns(runs, styleAt(base.runs, 0))});
  }
  return out;
}

/**
 * Pure function (creates a detached node). An element with a class and inline style.
 *
 * @example // element("div", "tb-p", "text-align: left").className === "tb-p"
 */
function element(tag, className, style) {
  const node = document.createElement(tag);
  node.className = className;
  node.style.cssText = style;
  return node;
}

/**
 * Command. Shrink-to-fit: find the largest font scale (MIN_SCALE…1) at which the content fits the box's height, by
 * binary search on the --fit CSS variable (every size in runCss/paragraphCss scales with it), and leave it set.
 *
 * @param {HTMLElement} box - the .tb-box (its padding is the inset)
 * @param {HTMLElement} content - the .tb-content inside it
 * @returns {number} the scale
 *
 * @example // fitScale(box, content) === 0.72 for text that is 1.4x too tall
 */
export function fitScale(box, content) {
  const style = getComputedStyle(box);
  const available = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const fits = scale => { content.style.setProperty("--fit", String(scale)); return content.offsetHeight <= available + FIT_TOLERANCE; };
  if (!box.isConnected || box.clientHeight === 0 || fits(1)) return clearFit(content);
  if (!fits(MIN_SCALE)) return MIN_SCALE;
  let low = MIN_SCALE, high = 1;
  for (let step = 0; step < FIT_STEPS; step++) {
    const mid = (low + high) / 2;
    if (fits(mid)) low = mid; else high = mid;
  }
  content.style.setProperty("--fit", String(low));
  return low;
}

/** Command. Remove the shrink-to-fit scale from a .tb-content (text at full size). @returns {number} 1 */
export function clearFit(content) {
  content.style.removeProperty("--fit");
  return 1;
}

/**
 * Query (lays out an offscreen copy). The height a text body needs at a width: its text plus top and bottom padding,
 * as drawn for the editor (an empty body still has one line). Used by "resize" autofit.
 *
 * @param {object} body - text body with defaults resolved
 * @param {number} width - box width in slide units
 * @param {object} theme
 * @returns {number} slide units
 *
 * @example // measureHeight(textBody("Hello", {defaults: {size: 24}}), 480, theme) === 44.8 (one line of 24 × 1.2 + 8 + 8)
 */
export function measureHeight(body, width, theme) {
  const host = document.createElement("div");
  host.style.cssText = `position: fixed; left: 0; top: 0; width: ${width}px; height: 0; visibility: hidden; pointer-events: none; contain: layout style`;
  const box = element("div", "tb-box", boxCss(body));
  const content = element("div", "tb-content", contentCss(body));
  box.append(content);
  host.append(box);
  document.body.append(host);
  renderBody(content, body, theme, {editable: true});
  const [top, , bottom] = body.padding ?? [0, 0, 0, 0];
  const height = content.offsetHeight + top + bottom;
  host.remove();
  return height;
}

/**
 * Query. The run text nodes of a rendered paragraph, in order (fillers and markers excluded).
 *
 * @param {HTMLElement} line - a .tb-p
 * @returns {Text[]}
 */
function runTexts(line) {
  return [...line.querySelectorAll(".tb-run:not(.tb-filler)")].map(span => span.firstChild).filter(Boolean);
}

/**
 * Query. The model position of a DOM point inside a rendered body, or null when the point is outside it.
 *
 * @param {HTMLElement} content - the .tb-content
 * @param {Node} node
 * @param {number} offset
 * @returns {{p: number, o: number}|null}
 *
 * @example // domToPos(content, textNodeOf("llo"), 1) -> {p: 0, o: 3} for a paragraph "He" + "llo"
 */
export function domToPos(content, node, offset) {
  if (!content.contains(node)) return null;
  const lines = [...content.children];
  if (node === content) {
    if (offset >= lines.length) return {p: lines.length - 1, o: paragraphLength(lines[lines.length - 1])};
    return {p: offset, o: 0};
  }
  const line = (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement).closest(".tb-p");
  const p = lines.indexOf(line);
  const range = document.createRange();
  range.setStart(line, 0);
  range.setEnd(node, offset);
  let o = 0;
  for (const text of runTexts(line)) {
    if (text === node) return {p, o: o + offset};
    if (range.comparePoint(text, text.length) !== 0) break;  // this text ends after the point
    o += text.length;
  }
  return {p, o};
}

/**
 * Query. The number of characters a rendered paragraph holds.
 *
 * @param {HTMLElement} line
 * @returns {number}
 */
function paragraphLength(line) {
  return runTexts(line).reduce((sum, text) => sum + text.length, 0);
}

/**
 * Query. The DOM point of a model position in a rendered body. At a run boundary the point ends the earlier run;
 * at the end of a line ending in "\n" (or an empty line) it is in the filler, on the new line.
 *
 * @param {HTMLElement} content
 * @param {{p: number, o: number}} pos
 * @returns {{node: Node, offset: number}}
 *
 * @example // posToDom(content, {p: 0, o: 3}) -> {node: textNodeOf("llo"), offset: 1}
 */
export function posToDom(content, pos) {
  const line = content.children[Math.min(pos.p, content.children.length - 1)];
  const filler = line.querySelector(".tb-filler");
  const texts = runTexts(line);
  const length = texts.reduce((sum, text) => sum + text.length, 0);
  if (filler && pos.o >= length) return {node: filler.firstChild, offset: 0};
  let o = 0;
  for (const text of texts) {
    if (pos.o <= o + text.length) return {node: text, offset: pos.o - o};
    o += text.length;
  }
  return {node: line, offset: line.childNodes.length};
}

/**
 * Command. Put the document selection on a model selection {anchor, focus} inside a rendered body.
 *
 * @param {HTMLElement} content
 * @param {{anchor: object, focus: object}} selection
 */
export function selectRange(content, selection) {
  const a = posToDom(content, selection.anchor), f = posToDom(content, selection.focus);
  getSelection().setBaseAndExtent(a.node, a.offset, f.node, f.offset);
}

/**
 * Query. The model selection {anchor, focus} of the document selection, or null when it is not inside the body.
 *
 * @param {HTMLElement} content
 * @returns {{anchor: object, focus: object}|null}
 */
export function readSelection(content) {
  const sel = getSelection();
  if (!sel.rangeCount || !content.contains(sel.anchorNode) || !content.contains(sel.focusNode)) return null;
  return {anchor: domToPos(content, sel.anchorNode, sel.anchorOffset), focus: domToPos(content, sel.focusNode, sel.focusOffset)};
}

/**
 * Query. The model position under a point on screen (where a double-click landed), or null.
 *
 * @param {HTMLElement} content
 * @param {number} clientX
 * @param {number} clientY
 * @returns {{p: number, o: number}|null}
 */
export function posFromPoint(content, clientX, clientY) {
  const caret = document.caretPositionFromPoint?.(clientX, clientY);
  if (caret) return domToPos(content, caret.offsetNode, caret.offset);
  const range = document.caretRangeFromPoint?.(clientX, clientY);
  return range ? domToPos(content, range.startContainer, range.startOffset) : null;
}
