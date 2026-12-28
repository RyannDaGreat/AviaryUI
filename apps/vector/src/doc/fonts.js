/**
 * Fonts: the bundled typefaces (OFL fonts from @fontsource, latin subset, WOFF), their @font-face rules, synchronous
 * text metrics from the parsed font files (opentype.js), and text-to-outline conversion. Metrics come from the same
 * files the browser draws with, so boxes, exports and outlines agree with the screen.
 */
import opentype from "opentype.js";
import {pt} from "./model.js";
import {cubicAt, apply, isIdentity} from "./geom.js";
import inter_300 from "@fontsource/inter/files/inter-latin-300-normal.woff?url";
import inter_400 from "@fontsource/inter/files/inter-latin-400-normal.woff?url";
import inter_500 from "@fontsource/inter/files/inter-latin-500-normal.woff?url";
import inter_700 from "@fontsource/inter/files/inter-latin-700-normal.woff?url";
import inter_900 from "@fontsource/inter/files/inter-latin-900-normal.woff?url";
import inter_400i from "@fontsource/inter/files/inter-latin-400-italic.woff?url";
import inter_700i from "@fontsource/inter/files/inter-latin-700-italic.woff?url";
import space_grotesk_300 from "@fontsource/space-grotesk/files/space-grotesk-latin-300-normal.woff?url";
import space_grotesk_400 from "@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff?url";
import space_grotesk_500 from "@fontsource/space-grotesk/files/space-grotesk-latin-500-normal.woff?url";
import space_grotesk_700 from "@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff?url";
import playfair_display_400 from "@fontsource/playfair-display/files/playfair-display-latin-400-normal.woff?url";
import playfair_display_700 from "@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff?url";
import playfair_display_900 from "@fontsource/playfair-display/files/playfair-display-latin-900-normal.woff?url";
import playfair_display_400i from "@fontsource/playfair-display/files/playfair-display-latin-400-italic.woff?url";
import playfair_display_700i from "@fontsource/playfair-display/files/playfair-display-latin-700-italic.woff?url";
import fraunces_300 from "@fontsource/fraunces/files/fraunces-latin-300-normal.woff?url";
import fraunces_400 from "@fontsource/fraunces/files/fraunces-latin-400-normal.woff?url";
import fraunces_700 from "@fontsource/fraunces/files/fraunces-latin-700-normal.woff?url";
import fraunces_900 from "@fontsource/fraunces/files/fraunces-latin-900-normal.woff?url";
import fraunces_400i from "@fontsource/fraunces/files/fraunces-latin-400-italic.woff?url";
import dm_serif_display_400 from "@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff?url";
import dm_serif_display_400i from "@fontsource/dm-serif-display/files/dm-serif-display-latin-400-italic.woff?url";
import bebas_neue_400 from "@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff?url";
import pacifico_400 from "@fontsource/pacifico/files/pacifico-latin-400-normal.woff?url";
import jetbrains_mono_400 from "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff?url";
import jetbrains_mono_700 from "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff?url";
export const FONTS = [
  {family: "Inter", kind: "sans", faces: [{weight: 300, italic: false, url: inter_300}, {weight: 400, italic: false, url: inter_400}, {weight: 500, italic: false, url: inter_500}, {weight: 700, italic: false, url: inter_700}, {weight: 900, italic: false, url: inter_900}, {weight: 400, italic: true, url: inter_400i}, {weight: 700, italic: true, url: inter_700i}]},
  {family: "Space Grotesk", kind: "sans", faces: [{weight: 300, italic: false, url: space_grotesk_300}, {weight: 400, italic: false, url: space_grotesk_400}, {weight: 500, italic: false, url: space_grotesk_500}, {weight: 700, italic: false, url: space_grotesk_700}]},
  {family: "Playfair Display", kind: "serif", faces: [{weight: 400, italic: false, url: playfair_display_400}, {weight: 700, italic: false, url: playfair_display_700}, {weight: 900, italic: false, url: playfair_display_900}, {weight: 400, italic: true, url: playfair_display_400i}, {weight: 700, italic: true, url: playfair_display_700i}]},
  {family: "Fraunces", kind: "serif", faces: [{weight: 300, italic: false, url: fraunces_300}, {weight: 400, italic: false, url: fraunces_400}, {weight: 700, italic: false, url: fraunces_700}, {weight: 900, italic: false, url: fraunces_900}, {weight: 400, italic: true, url: fraunces_400i}]},
  {family: "DM Serif Display", kind: "serif", faces: [{weight: 400, italic: false, url: dm_serif_display_400}, {weight: 400, italic: true, url: dm_serif_display_400i}]},
  {family: "Bebas Neue", kind: "display", faces: [{weight: 400, italic: false, url: bebas_neue_400}]},
  {family: "Pacifico", kind: "script", faces: [{weight: 400, italic: false, url: pacifico_400}]},
  {family: "JetBrains Mono", kind: "mono", faces: [{weight: 400, italic: false, url: jetbrains_mono_400}, {weight: 700, italic: false, url: jetbrains_mono_700}]},
];

export const FAMILY_NAMES = FONTS.map(f => f.family);
export const MIN_TEXT_SIZE = Number.EPSILON;  // text size must be above 0: a zero size has no glyphs to measure
const GENERIC = {sans: "sans-serif", serif: "serif", display: "sans-serif", script: "cursive", mono: "monospace"};
const parsed = new Map();  // face url → opentype.Font

/**
 * Pure function. The bundled face closest to the requested family, weight and style (unknown families use Inter).
 *
 * Examples:
 *     >>> nearestFace("Inter", 650, false).weight
 *     700
 */
export function nearestFace(family, weight = 400, italic = false) {
  const fam = FONTS.find(f => f.family === family) ?? FONTS[0];
  const styled = fam.faces.filter(f => f.italic === Boolean(italic));
  const pool = styled.length ? styled : fam.faces;
  return pool.reduce((best, f) => (Math.abs(f.weight - weight) < Math.abs(best.weight - weight) ? f : best), pool[0]);
}

/**
 * Pure function. The CSS font-family list for a family, with its generic fallback.
 *
 * Examples:
 *     >>> cssFamily("Pacifico")
 *     "'Pacifico', cursive"
 */
export function cssFamily(family) {
  const fam = FONTS.find(f => f.family === family);
  return `'${family.replace(/'/g, "")}', ${GENERIC[fam?.kind] ?? "sans-serif"}`;
}

/**
 * Pure function. @font-face rules for every bundled face, with `src` from urlFor(face).
 *
 * Examples:
 *     >>> fontFaceCss(f => f.url).includes("@font-face")
 *     true
 */
export function fontFaceCss(urlFor = face => face.url) {
  return FONTS.flatMap(fam => fam.faces.map(face =>
    `@font-face{font-family:'${fam.family}';font-weight:${face.weight};font-style:${face.italic ? "italic" : "normal"};src:url("${urlFor(face)}") format("woff");font-display:block}`)).join("\n");
}

/**
 * Command. Adds the @font-face rules to the page, parses every face for metrics and waits until the browser has
 * them too. Call once before the first render. Throws if a font file cannot be fetched or parsed.
 */
export async function installFonts() {
  const style = document.createElement("style");
  style.textContent = fontFaceCss();
  document.head.append(style);
  const faces = FONTS.flatMap(fam => fam.faces.map(face => ({fam, face})));
  await Promise.all(faces.map(async ({fam, face}) => {
    const response = await fetch(face.url);
    if (!response.ok) throw new Error(`Font ${fam.family} ${face.weight} failed to load: HTTP ${response.status}`);
    parsed.set(face.url, opentype.parse(await response.arrayBuffer()));
    await document.fonts.load(`${face.italic ? "italic " : ""}${face.weight} 16px '${fam.family}'`);
  }));
}

/**
 * Query (reads the parsed fonts). The opentype font for a text node.
 *
 * Examples:
 *     >>> // fontFor({font: "Inter", weight: 400}).unitsPerEm → 2048
 */
export function fontFor(n) {
  const face = nearestFace(n.font, n.weight, n.italic);
  const font = parsed.get(face.url);
  if (!font) throw new Error(`Font ${n.font} is not loaded yet (installFonts() must finish first).`);
  return font;
}

/** Pure function. The lines of a text node. Examples: >>> lines({text: "a\nb"}) → ["a", "b"] */
export const lines = n => String(n.text).split("\n");

/** Pure function. Letter spacing in px for a text node (spacing is in thousandths of an em). Examples: >>> letterSpacing({spacing: 100, size: 20}) → 2 */
export const letterSpacing = n => (n.spacing ?? 0) * n.size / 1000;

/**
 * Query (reads the parsed fonts). Glyphs of a line with their x offsets (kerning and letter spacing applied), and the
 * line's advance width.
 *
 * Returns:
 *     {glyphs: [{glyph, x, advance}], width}
 *
 * Examples:
 *     >>> // layoutLine(font, "AV", 32, 0).width → 41.2
 */
export function layoutLine(font, string, size, spacing) {
  const scale = size / font.unitsPerEm;
  const glyphs = font.stringToGlyphs(string);
  let x = 0;
  const out = glyphs.map((glyph, i) => {
    const kern = i + 1 < glyphs.length ? font.getKerningValue(glyph, glyphs[i + 1]) * scale : 0;
    const advance = (glyph.advanceWidth ?? 0) * scale;
    const item = {glyph, x, advance};
    x += advance + kern + spacing;
    return item;
  });
  return {glyphs: out, width: Math.max(0, x - (glyphs.length ? spacing : 0))};
}

/** Pure function. x offset of a line for its anchor. Examples: >>> anchorShift("middle", 100) → -50 */
export const anchorShift = (align, width) => (align === "middle" ? -width / 2 : align === "end" ? -width : 0);

/**
 * Query (reads the parsed fonts). The local box of a text node: line advances by its alignment, from the first
 * line's ascender to the last line's descender. Text on a path: its guide's box grown by the font size.
 *
 * Examples:
 *     >>> // measureText(text(0, 40, "Hi", {size: 32})) → {x1: 0, y1: 9, x2: 28.4, y2: 48}
 */
export function measureText(n) {
  const font = fontFor(n), scale = n.size / font.unitsPerEm;
  if (n.onPath) {
    const ps = n.onPath.subpaths.flatMap(sp => sp.pts);
    if (!ps.length) return {x1: 0, y1: 0, x2: 0, y2: 0};
    const xs = ps.map(p => p.x), ys = ps.map(p => p.y);
    return {x1: Math.min(...xs) - n.size, y1: Math.min(...ys) - n.size, x2: Math.max(...xs) + n.size, y2: Math.max(...ys) + n.size};
  }
  const ls = lines(n), spacing = letterSpacing(n);
  let x1 = Infinity, x2 = -Infinity;
  for (const line of ls) {
    const w = layoutLine(font, line, n.size, spacing).width, s = anchorShift(n.align, w);
    x1 = Math.min(x1, n.x + s); x2 = Math.max(x2, n.x + s + Math.max(w, 1));
  }
  const ascender = font.ascender * scale, descender = font.descender * scale;
  return {x1, y1: n.y - ascender, x2, y2: n.y + (ls.length - 1) * n.size * n.leading - descender};
}

/**
 * Pure function. Converts opentype path commands to subpaths (quadratics raised to cubics).
 *
 * Examples:
 *     >>> commandsToSubpaths([{type: "M", x: 0, y: 0}, {type: "L", x: 1, y: 0}, {type: "Z"}])[0].closed
 *     true
 */
export function commandsToSubpaths(commands) {
  const out = [];
  let cur = null;
  /** Query. The last point of the subpath being built (reads `cur`, which changes as commands are read). */
  const last = () => cur.pts[cur.pts.length - 1];
  for (const c of commands) {
    if (c.type === "M") { cur = {closed: false, pts: [pt(c.x, c.y)]}; out.push(cur); }
    else if (c.type === "L") cur.pts.push(pt(c.x, c.y));
    else if (c.type === "C") { const p = last(); p.ox = c.x1; p.oy = c.y1; cur.pts.push({x: c.x, y: c.y, ix: c.x2, iy: c.y2, ox: c.x, oy: c.y, k: "corner"}); }
    else if (c.type === "Q") {
      const p = last();
      p.ox = p.x + 2 / 3 * (c.x1 - p.x); p.oy = p.y + 2 / 3 * (c.y1 - p.y);
      cur.pts.push({x: c.x, y: c.y, ix: c.x + 2 / 3 * (c.x1 - c.x), iy: c.y + 2 / 3 * (c.y1 - c.y), ox: c.x, oy: c.y, k: "corner"});
    } else if (c.type === "Z" && cur) {
      cur.closed = true;
      const first = cur.pts[0], end = last();
      if (cur.pts.length > 1 && Math.abs(first.x - end.x) < 1e-6 && Math.abs(first.y - end.y) < 1e-6) {  // the closing point repeats the first
        first.ix = end.ix; first.iy = end.iy; cur.pts.pop();
      }
    }
  }
  return out.filter(sp => sp.pts.length > 1);
}

/**
 * Pure function. An arc-length table of subpaths, for placing glyphs along a path.
 *
 * Returns:
 *     {length, at(s) → {x, y, angle}}   angle in radians
 *
 * Examples:
 *     >>> arcTable([{closed: false, pts: [pt(0, 0), pt(10, 0)]}]).length
 *     10
 */
export function arcTable(subpaths) {
  const STEPS = 64;  // samples per segment: smooth glyph placement on tight curves
  const samples = [];
  let total = 0, prev = null;
  for (const sp of subpaths.slice(0, 1)) {  // like SVG textPath: text runs along the first subpath
    const ps = sp.pts, count = sp.closed ? ps.length : ps.length - 1;
    for (let i = 0; i < count; i++) {
      const p = ps[i], q = ps[(i + 1) % ps.length];
      const s = [{x: p.x, y: p.y}, {x: p.ox, y: p.oy}, {x: q.ix, y: q.iy}, {x: q.x, y: q.y}];
      for (let k = i === 0 ? 0 : 1; k <= STEPS; k++) {
        const c = cubicAt(s, k / STEPS);
        if (prev) total += Math.hypot(c.x - prev.x, c.y - prev.y);
        samples.push({x: c.x, y: c.y, s: total});
        prev = c;
      }
    }
  }
  return {
    length: total,
    at(s) {
      if (samples.length < 2) return null;
      if (s < 0 || s > total) return null;
      let lo = 0, hi = samples.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid].s < s) lo = mid; else hi = mid; }
      const a = samples[lo], b = samples[hi], f = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
      return {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: Math.atan2(b.y - a.y, b.x - a.x)};
    },
  };
}

/**
 * Query (reads the parsed fonts). A text node's glyph outlines as subpaths in its local coordinates (its own matrix
 * not applied). Text on a path places each glyph at its centre's distance along the guide, rotated to the tangent,
 * starting at `onPath.offset` percent of the guide (as SVG textPath does); glyphs past the end are dropped.
 *
 * Examples:
 *     >>> // textToSubpaths(text(0, 40, "A")).length → 2
 */
export function textToSubpaths(n) {
  const font = fontFor(n), spacing = letterSpacing(n);
  const out = [];
  if (n.onPath) {
    const table = arcTable(n.onPath.subpaths);
    const line = lines(n).join(" ");
    const layout = layoutLine(font, line, n.size, spacing);
    const start = table.length * (n.onPath.offset ?? 0) / 100 + anchorShift(n.align, layout.width);
    for (const g of layout.glyphs) {
      const at = table.at(start + g.x + g.advance / 2);
      if (!at) continue;
      const glyphPath = g.glyph.getPath(-g.advance / 2, 0, n.size);
      const c = Math.cos(at.angle), s = Math.sin(at.angle);
      const m = [c, s, -s, c, at.x, at.y];
      out.push(...transformCommands(glyphPath.commands, m));
    }
    return out;
  }
  lines(n).forEach((line, i) => {
    const layout = layoutLine(font, line, n.size, spacing);
    const x0 = n.x + anchorShift(n.align, layout.width), y = n.y + i * n.size * n.leading;
    for (const g of layout.glyphs) out.push(...commandsToSubpaths(g.glyph.getPath(x0 + g.x, y, n.size).commands));
  });
  return out;
}

/** Pure function. Glyph commands transformed by m, as subpaths. */
function transformCommands(commands, m) {
  if (isIdentity(m)) return commandsToSubpaths(commands);
  /** Pure function. A point through matrix m: (x, y) -> {x, y}. @example // m = [1, 0, 0, 1, 5, 7]: t(1, 1) // {x: 6, y: 8} */
  const t = (x, y) => apply(m, x, y);
  return commandsToSubpaths(commands.map(c => {
    const o = {...c};
    if ("x" in c) Object.assign(o, (({x, y}) => ({x, y}))(t(c.x, c.y)));
    if ("x1" in c) { const p = t(c.x1, c.y1); o.x1 = p.x; o.y1 = p.y; }
    if ("x2" in c) { const p = t(c.x2, c.y2); o.x2 = p.x; o.y2 = p.y; }
    return o;
  }));
}

/**
 * Query (reads the parsed fonts). A text node converted to a compound path with the same style and matrix
 * ("Create outlines").
 *
 * Examples:
 *     >>> // outlineText(textNode).type → "path"
 */
export function outlineText(n) {
  const {text, font, size, weight, italic, spacing, leading, align, onPath, x, y, ...rest} = n;
  return {...rest, type: "path", fillRule: "nonzero", subpaths: textToSubpaths(n), name: n.name === "Text" ? String(n.text).slice(0, 24) : n.name};
}


