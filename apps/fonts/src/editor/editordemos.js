/**
 * The two editor demos. Each one drives the same store actions the editor's buttons call (open, add glyph, transform, commit an
 * outline, set kerning, rename the family), so everything they make can be undone step by step and exports like any other edit.
 *
 *   "edited-variant": a bundled open-licence library font, plus four alternates under ss01, new metrics, kerning pairs and a new family name.
 *   "from-scratch":   a new font, "Penguin Hand", drawn letter by letter from lines, quadratic curves and cubic curves.
 */
import {app, say} from "../state.svelte.js";
import {editor} from "./store.svelte.js";
import * as D from "./fontdoc.js";
import * as P from "./pathmodel.js";

// ---- demo 1: edited font ---------------------------------------------------------------------------------------------

const VARIANT_FONT_ID = "abril-fatface", VARIANT_STYLE = "400";  // a bundled open-licence display face (OFL-1.1) with strong, simple shapes
const VARIANT_FEATURE = "ss01";
const VARIANT_SUFFIX = "Penguin Variant";
const VARIANT_PREVIEW_TEXT = "Gaze at the yellow eagle";
const LEAN_DEGREES = 14;                     // alternates lean forward by this angle
const WIDEN = 1.06;                          // and are this much wider
const ADVANCE_EXTRA = 40;                    // so the alternate's advance grows by this many font units
const DESCENDER_EXTRA = 60;                  // the descender line of the variant moves this far down
const TAIL_DROP = 70, TAIL_SHIFT = 35;       // y.alt: its lowest points move down and right by these units (a longer tail)
const TAIL_BAND = 120;                       // "lowest points": on-curve points within this many units of the glyph's bottom
const SPACE_EXTRA = 30;                      // the variant has a wider space
const VARIANT_KERNING = [["A", "V", -70], ["T", "o", -90], ["W", "a", -50], ["Y", "o", -80], ["r", "a", -25]];  // [left, right, units]
const ALTERNATE_LETTERS = ["a", "g", "y", "e"];

/**
 * Query. Keys of the on-curve points of the current glyph whose y is within `band` of the glyph's lowest on-curve point.
 * @example // lowestKeys(editor.contours, 120) // ["0:4", "0:5"]
 */
function lowestKeys(contours, band) {
  const onPoints = contours.flatMap((contour, ci) => contour.pts.map((point, pi) => ({point, key: P.nodeKey(ci, pi)})).filter(({point}) => point.t === P.ON));
  const bottom = Math.min(...onPoints.map(({point}) => point.y));
  return onPoints.filter(({point}) => point.y <= bottom + band).map(({key}) => key);
}

/** Query. Index of the glyph for a character; throws if the font lacks it. */
function indexOfLetter(char) {
  const index = D.indexOfChar(editor.doc, char.codePointAt(0));
  if (index < 0) throw new Error(`The demo font has no glyph for ${char}.`);
  return index;
}

/** Command. Opens the library font and makes the four alternates, the metrics, the kerning and the new name. */
async function editedVariant() {
  const entry = app.catalogue?.byId.get(VARIANT_FONT_ID);
  if (!entry) throw new Error(`The font library has no ${VARIANT_FONT_ID} yet (is the catalogue loaded?).`);
  await editor.openLibrary(entry, VARIANT_STYLE);
  for (const letter of ALTERNATE_LETTERS) {
    editor.selectGlyph(indexOfLetter(letter));
    const advance = editor.glyph.advance;
    editor.makeAlternate(VARIANT_FEATURE);  // a copy named <letter>.alt that replaces <letter> under ss01; it is now the current glyph
    if (letter === "y") {
      editor.selection = new Set(lowestKeys(editor.contours, TAIL_BAND));
      editor.commitContours(P.moveSelected(editor.contours, editor.selection, TAIL_SHIFT, -TAIL_DROP), "Longer tail");
      editor.selection = new Set();
    }
    editor.transform({sx: WIDEN, shear: LEAN_DEGREES}, "Lean and widen");
    editor.setAdvance(Math.round(advance * WIDEN) + ADVANCE_EXTRA);
  }
  editor.setMeta({descender: editor.doc.meta.descender - DESCENDER_EXTRA}, "Deeper descender line");
  editor.selectGlyph(D.indexOfName(editor.doc, D.SPACE));
  editor.setAdvance(editor.glyph.advance + SPACE_EXTRA);
  for (const [left, right, value] of VARIANT_KERNING) if (D.indexOfName(editor.doc, left) >= 0 && D.indexOfName(editor.doc, right) >= 0) editor.setKern(left, right, value);
  editor.setFamily(`${entry.name} ${VARIANT_SUFFIX}`);
  editor.selectGlyph(D.indexOfName(editor.doc, "a.alt"));
  editor.tab = "glyph";
  editor.setPreview({text: VARIANT_PREVIEW_TEXT, mode: "browser", feature: VARIANT_FEATURE});
  say(`${editor.doc.meta.names.fontFamily}: four alternates (${VARIANT_FEATURE}), new metrics and ${VARIANT_KERNING.length} kerning pairs.`);
}

// ---- demo 2: a font from scratch -------------------------------------------------------------------------------------

const SCRATCH_FAMILY = "Penguin Hand";
const SCRATCH_PREVIEW_TEXT = "PENGUIN";
const SIDE_BEARING = 60;           // left and right side bearing of every drawn letter, in font units (1000 per em)
const LETTER_SLOTS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const SCRATCH_KERNING = [["P", "E", -30], ["A", "N", 25], ["N", "G", -20], ["U", "I", 15]];
const A_SHIFT = SIDE_BEARING - 20;  // the A outline below starts at x = 20; this moves it to the shared side bearing

/** Pure function. A closed contour from short point lists: `[x, y]` is an on-curve point, `[x, y, "q"]` a quadratic control, `[x, y, "c"]` a cubic control. @example contourOf([[0, 0], [50, 90, "q"], [100, 0]]).pts.map(p => p.t).join() // "on,q,on" */
const contourOf = entries => ({closed: true, pts: entries.map(([x, y, t = P.ON]) => P.pt(x, y, t))});

// Outlines in font units, baseline 0, cap height 700, stroke about 110. Cubic curves (c) shape the P bowl, G and U; quadratic (q) curves the P and A counters and the E's rounded arms.
const LETTERS = {
  P: [
    [[60, 0], [60, 700], [310, 700], [450, 700, "c"], [510, 620, "c"], [510, 500], [510, 380, "c"], [450, 300, "c"], [310, 300], [170, 300], [170, 0]],
    [[170, 590], [300, 590], [400, 590, "q"], [400, 500], [400, 410, "q"], [300, 410], [170, 410]],
  ],
  E: [[[60, 0], [60, 700], [410, 700], [470, 700, "q"], [470, 640], [470, 600], [170, 600], [170, 420], [400, 420], [400, 320], [170, 320], [170, 100], [470, 100], [470, 60], [470, 0, "q"], [410, 0]]],
  N: [[[60, 0], [60, 700], [170, 700], [470, 270], [470, 700], [580, 700], [580, 0], [470, 0], [170, 430], [170, 0]]],
  G: [[[600, 540], [560, 650, "c"], [450, 700, "c"], [330, 700], [160, 700, "c"], [40, 560, "c"], [40, 350], [40, 140, "c"], [160, 0, "c"], [330, 0], [450, 0, "c"], [540, 30, "c"], [620, 110],
    [620, 370], [340, 370], [340, 270], [510, 270], [510, 170], [460, 130, "c"], [400, 110, "c"], [330, 110], [220, 110, "c"], [150, 210, "c"], [150, 350], [150, 490, "c"], [220, 590, "c"], [330, 590],
    [400, 590, "c"], [460, 570, "c"], [500, 520]]],
  U: [[[60, 700], [60, 260], [60, 100, "c"], [160, 0, "c"], [310, 0], [460, 0, "c"], [560, 100, "c"], [560, 260], [560, 700], [450, 700], [450, 260], [450, 160, "c"], [400, 100, "c"], [310, 100],
    [220, 100, "c"], [170, 160, "c"], [170, 260], [170, 700]]],
  I: [[[60, 0], [60, 700], [170, 700], [170, 0]]],
  A: [
    [[20, 0], [300, 700], [410, 700], [690, 0], [575, 0], [520, 140], [190, 140], [135, 0]],
    [[260, 240], [450, 240], [400, 430], [355, 540, "q"], [310, 430]],
  ],
};

/** Command. Draws one letter into the current glyph through the editor's outline commit, sets its side bearings, and fixes contour directions (outer counter-clockwise, counters clockwise). */
function drawLetter(letter) {
  editor.selectGlyph(indexOfLetter(letter));
  const shift = letter === "A" ? A_SHIFT : 0;
  const drawn = LETTERS[letter].map(contourOf);
  editor.commitContours(P.translateContours(P.fixDirections(drawn), shift, 0), `Draw ${letter}`);
  editor.setRsb(SIDE_BEARING);
}

/** Command. Starts the font "Penguin Hand", adds A to Z as empty slots, and draws P, E, N, G, U, I and A. */
function fromScratch() {
  editor.newFont(SCRATCH_FAMILY);
  editor.addGlyphs(LETTER_SLOTS);
  for (const letter of Object.keys(LETTERS)) drawLetter(letter);
  for (const [left, right, value] of SCRATCH_KERNING) editor.setKern(left, right, value);
  editor.selectGlyph(indexOfLetter("G"));
  editor.tab = "glyph";
  editor.setPreview({text: SCRATCH_PREVIEW_TEXT, mode: "live", feature: ""});
  say(`${SCRATCH_FAMILY}: P, E, N, G, U, I and A drawn with lines and curves; the other letters are empty slots.`);
}

/**
 * Command. Opens a demo in the editor (replaces the open font). Throws with a plain message when it cannot.
 * @param {"edited-variant"|"from-scratch"} id
 * @example // await runDemo("from-scratch") // the editor shows Penguin Hand with P E N G U I A drawn
 */
export async function runDemo(id) {
  if (id === "edited-variant") await editedVariant();
  else if (id === "from-scratch") fromScratch();
  else throw new Error(`There is no editor demo called "${id}" (use "edited-variant" or "from-scratch").`);
  editor.markClean();  // a demo is not the user's work: it can be rebuilt, so leaving the page needs no warning (the undo history is kept)
}
