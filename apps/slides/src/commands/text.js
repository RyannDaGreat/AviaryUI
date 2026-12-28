/**
 * Text commands: character and paragraph formatting. They format the selection while text is edited, or the whole text
 * of the selected shapes (lib/text/commands.js). Their keys work while typing (`typing: true`), so Ctrl+B bolds inside
 * the editor; the palette lists them, greyed when there is no text to format.
 */
import {FONTS} from "../lib/model/fonts.js";
import {FONT_SIZES} from "../lib/model/text.js";
import {textState, toggleStyle, setRunStyle, stepFontSize, clearFormatting, toggleBaseline, changeTextCase, toggleList, changeLevel, setAlign,
  setParagraphKey, setBodyKey} from "../lib/text/commands.js";
import {textSession} from "../lib/text/session.svelte.js";
import {when, slug} from "./predicates.js";

const hasText = c => c.text;
/** Pure function. The spec parts every text command shares: its keys work while typing, it needs text to format. */
const text = spec => ({typing: true, enabled: hasText, ...spec});
/** Query. A toggle's palette badge: On when the text has the style. */
const styleOn = key => () => textState()?.style[key] === true;

const CASES = [["sentence", "Sentence case."], ["lower", "lowercase"], ["upper", "UPPERCASE"], ["title", "Capitalize Each Word"], ["toggle", "tOGGLE cASE"]];
const SPACINGS = [[-3, "Very tight"], [-1.5, "Tight"], [0, "Normal"], [3, "Loose"], [6, "Very loose"]];  // slide units of letter spacing, as presentation programs offer
const LINE_SPACINGS = [1, 1.15, 1.2, 1.5, 2, 2.5, 3];
const VALIGNS = [["top", "Top"], ["middle", "Middle"], ["bottom", "Bottom"]];
const ALIGNS = [["left", "Align left", "L"], ["center", "Align centre", "E"], ["right", "Align right", "R"], ["justify", "Justify", "J"]];

export const TEXT = [
  text({id: "bold", label: "Bold", icon: "mdi:format-bold", keys: ["Mod", "B"], state: styleOn("b"), hint: when(c => c.editingText, "Bold"), run: () => toggleStyle("b", "Bold")}),
  text({id: "italic", label: "Italic", icon: "mdi:format-italic", keys: ["Mod", "I"], state: styleOn("i"), hint: when(c => c.editingText, "Italic"), run: () => toggleStyle("i", "Italic")}),
  text({id: "underline", label: "Underline", icon: "mdi:format-underline", keys: ["Mod", "U"], state: styleOn("u"), hint: when(c => c.editingText, "Underline"), run: () => toggleStyle("u", "Underline")}),
  text({id: "strikethrough", label: "Strikethrough", icon: "mdi:format-strikethrough-variant", keys: ["Mod", "Shift", "X"], state: styleOn("s"), hint: false, run: () => toggleStyle("s", "Strikethrough")}),
  text({id: "grow-font", label: "Grow font", icon: "mdi:format-font-size-increase", keys: ["Mod", "Shift", ">"], aliases: [["Mod", "Shift", "."]], hint: false, run: () => stepFontSize(1)}),
  text({id: "shrink-font", label: "Shrink font", icon: "mdi:format-font-size-decrease", keys: ["Mod", "Shift", "<"], aliases: [["Mod", "Shift", ","]], hint: false, run: () => stepFontSize(-1)}),
  // Ctrl+] and Ctrl+[ also size text, but only while it is typed: on a selected shape they are Bring forward and Send backward (edit.js).
  text({id: "grow-font-bracket", label: "Grow font", keys: ["Mod", "]"], when: c => c.editingText, palette: false, hint: false, run: () => stepFontSize(1)}),
  text({id: "shrink-font-bracket", label: "Shrink font", keys: ["Mod", "["], when: c => c.editingText, palette: false, hint: false, run: () => stepFontSize(-1)}),
  text({id: "superscript", label: "Superscript", icon: "mdi:format-superscript", keys: ["Mod", "."], state: () => textState()?.style.baseline === "sup", hint: false, run: () => toggleBaseline("sup")}),
  text({id: "subscript", label: "Subscript", icon: "mdi:format-subscript", keys: ["Mod", ","], state: () => textState()?.style.baseline === "sub", hint: false, run: () => toggleBaseline("sub")}),
  text({id: "clear-formatting", label: "Clear formatting", icon: "mdi:format-clear", keys: ["Mod", "Space"], aliases: [["Mod", "\\"]], hint: false, run: clearFormatting}),
  ...ALIGNS.map(([value, label, key]) => text({id: `align-text-${value}`, label, icon: `mdi:format-align-${value}`, keys: ["Mod", key], state: () => textState()?.align === value, hint: false, run: () => setAlign(value)})),
  text({id: "bullets", label: "Bullets", icon: "mdi:format-list-bulleted", keys: ["Mod", "Shift", "L"], aliases: [["Mod", "Shift", "8"], ["Mod", "Shift", "*"]], state: () => textState()?.list === "bullet",
    hint: when(c => c.editingText, "Bullets"), run: () => toggleList("bullet")}),
  text({id: "numbering", label: "Numbering", icon: "mdi:format-list-numbered", keys: ["Mod", "Shift", "7"], aliases: [["Mod", "Shift", "&"]], state: () => textState()?.list === "number", hint: false, run: () => toggleList("number")}),
  text({id: "increase-level", label: "Increase list level", icon: "mdi:format-indent-increase", keys: ["Alt", "Shift", "ArrowRight"], hint: false, run: () => changeLevel(1)}),
  text({id: "decrease-level", label: "Decrease list level", icon: "mdi:format-indent-decrease", keys: ["Alt", "Shift", "ArrowLeft"], hint: false, run: () => changeLevel(-1)}),
  // Tab in the editor indents a list item, or types a tab; Shift+Tab outdents a list item (else focus moves on, as in any page).
  {id: "tab-in-text", label: "Indent list item (or tab)", keys: ["Tab"], typing: true, keyWhen: c => c.focus === "editor", when: c => c.editor, palette: false, hint: false,
    run: () => textState()?.list ? changeLevel(1) : textSession.editor.insert("\t")},
  {id: "outdent-in-text", label: "Outdent list item", keys: ["Shift", "Tab"], typing: true, keyWhen: c => c.focus === "editor" && textState()?.list !== null, when: c => c.editor, palette: false, hint: false,
    run: () => changeLevel(-1)},
  ...CASES.map(([mode, label]) => text({id: `case-${mode}`, label: `Change case: ${label}`, icon: "mdi:format-letter-case", typing: false, run: () => changeTextCase(mode)})),
  ...SPACINGS.map(([value, label]) => text({id: `spacing-${slug(label)}`, label: `Character spacing: ${label}`, icon: "mdi:format-letter-spacing", typing: false,
    state: () => (textState()?.style.spacing ?? 0) === value ? "Active" : undefined, run: () => setRunStyle("spacing", value || null, "Character spacing")})),
  ...LINE_SPACINGS.map(value => text({id: `line-spacing-${value}`, label: `Line spacing ${value.toFixed(2)}`, icon: "mdi:format-line-spacing", typing: false,
    state: () => textState()?.lineHeight === value ? "Active" : undefined, run: () => setParagraphKey("lineHeight", value, "Line spacing")})),
  ...VALIGNS.map(([value, label]) => text({id: `vertical-align-${value}`, label: `Vertical alignment: ${label}`, icon: `mdi:format-vertical-align-${value === "middle" ? "center" : value}`, typing: false,
    state: () => textState()?.vAlign === value ? "Active" : undefined, run: () => setBodyKey("Vertical alignment", "vAlign", value)})),
  text({id: "word-wrap", label: "Word wrap", icon: "mdi:wrap", typing: false, state: () => textState()?.wrap !== false, run: () => setBodyKey("Word wrap", "wrap", textState()?.wrap === false ? undefined : false)}),
  ...FONT_SIZES.map(size => text({id: `font-size-${size}`, label: `Font size ${size}`, icon: "mdi:format-size", typing: false,
    state: () => textState()?.style.size === size ? "Active" : undefined, run: () => setRunStyle("size", size, "Font size")})),
  ...FONTS.map(font => text({id: `font-${slug(font.family)}`, label: `Font: ${font.family}`, icon: "mdi:format-font", typing: false,
    state: () => textState()?.style.font === font.family ? "Active" : undefined, run: () => setRunStyle("font", font.family, "Font")})),
  text({id: "font-heading", label: "Font: theme heading font", icon: "mdi:format-font", typing: false, state: () => textState()?.style.font === "heading" ? "Active" : undefined, run: () => setRunStyle("font", "heading", "Font")}),
  text({id: "font-body", label: "Font: theme body font", icon: "mdi:format-font", typing: false, state: () => textState()?.style.font === "body" ? "Active" : undefined, run: () => setRunStyle("font", "body", "Font")}),
];
