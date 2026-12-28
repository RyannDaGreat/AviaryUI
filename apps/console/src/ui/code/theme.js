// The code editor's look, built only from Aviary theme tokens (CSS variables), so it follows every colour family in light
// and dark mode with no rebuild: the syntax colours are the --code-* tokens CodeEditor.svelte defines from the theme.
import {EditorView} from "@codemirror/view";
import {HighlightStyle, syntaxHighlighting} from "@codemirror/language";
import {tags as t} from "@lezer/highlight";

/** Syntax colours: each Lua role reads one --code-* token. */
export const floeHighlight = HighlightStyle.define([
  {tag: t.keyword, color: "var(--code-keyword)"},
  {tag: t.standard(t.variableName), color: "var(--code-api)"},
  {tag: t.definition(t.variableName), color: "var(--code-definition)"},
  {tag: [t.function(t.variableName), t.function(t.propertyName)], color: "var(--code-call)"},
  {tag: t.propertyName, color: "var(--code-property)"},
  {tag: t.namespace, color: "var(--code-namespace)"},
  {tag: t.number, color: "var(--code-number)"},
  {tag: [t.bool, t.null], color: "var(--code-atom)"},
  {tag: t.string, color: "var(--code-string)"},
  {tag: t.comment, color: "var(--code-comment)", fontStyle: "italic"},
  {tag: [t.operator, t.punctuation, t.paren, t.brace, t.squareBracket], color: "var(--code-operator)"},
  {tag: t.variableName, color: "var(--text)"},
]);

/** Editor chrome: surfaces, gutter, cursor, selection, matches, tooltips and the completion list, all from tokens. */
const chrome = EditorView.theme({
  "&": {height: "var(--full)", color: "var(--text)", backgroundColor: "var(--panel)", fontSize: "var(--code-font-size-now)"},
  "&.cm-focused": {outline: "none"},
  ".cm-scroller": {fontFamily: "var(--font-code)", lineHeight: "var(--code-line-height)", letterSpacing: "normal", fontVariantLigatures: "none"},  // "==" stays two characters, as typed
  ".cm-content": {padding: "var(--code-pad) var(--zero)", caretColor: "var(--accent)"},
  ".cm-line": {padding: "var(--zero) var(--text-inset)"},
  ".cm-cursor, .cm-dropCursor": {borderLeft: "var(--code-caret-width) solid var(--accent)"},
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection": {backgroundColor: "var(--selection)"},
  ".cm-activeLine": {backgroundColor: "var(--code-active-line)"},
  ".cm-gutters": {backgroundColor: "var(--panel)", color: "var(--muted)", border: "none", borderRight: "var(--line-width) solid var(--line)"},
  ".cm-lineNumbers .cm-gutterElement": {padding: "var(--zero) var(--space-small) var(--zero) var(--space-medium)", minWidth: "var(--code-gutter-min)"},
  ".cm-activeLineGutter": {backgroundColor: "var(--code-active-line)", color: "var(--text)"},
  ".cm-gutterElement.cm-floe-error-gutter": {backgroundColor: "var(--code-error-gutter)", color: "var(--color-error)"},
  ".cm-floe-error-line": {backgroundColor: "var(--code-error-line)"},
  ".cm-floe-error-note": {marginLeft: "var(--space-large)", color: "var(--color-error)", fontFamily: "var(--font-interface)", fontSize: "var(--font-size-small)", letterSpacing: "normal"},
  ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": {backgroundColor: "var(--code-bracket)", outline: "var(--line-width) solid var(--code-bracket-line)"},
  ".cm-nonmatchingBracket, &.cm-focused .cm-nonmatchingBracket": {backgroundColor: "var(--code-error-line)"},
  ".cm-searchMatch": {backgroundColor: "var(--code-match)"},
  ".cm-searchMatch.cm-searchMatch-selected": {backgroundColor: "var(--code-match-current)", outline: "var(--line-width) solid var(--color-query)"},
  ".cm-selectionMatch": {backgroundColor: "var(--code-selection-match)"},
  ".cm-panels": {backgroundColor: "var(--panel)", color: "var(--text)", zIndex: "var(--code-panel-layer)"},  // over the editor bar at rest (the find bar shares its line), under it while one of its controls is raised
  // While the find bar raises a control, the whole panel is the raised bar layer, as the kit raises a bar: over the split
  // handle at the pane's edge, so the control's frame shows on all four sides.
  // (One selector per rule: CodeMirror's theme splits selectors at commas, even inside :is().)
  ".cm-panels:has(button.theme-control:hover:not(:disabled))": {zIndex: "var(--raised-bar-layer)"},
  ".cm-panels:has(button.theme-control:focus:not(:disabled))": {zIndex: "var(--raised-bar-layer)"},
  ".cm-panels:has(.joined-control:hover)": {zIndex: "var(--raised-bar-layer)"},
  ".cm-panels-top": {borderBottom: "none"},  // the search bar draws its own bar lines (Aviary toolbar)
  ".cm-panel.floe-search": {padding: "var(--zero)", position: "static"},
  // Tooltips (hover help, signature hint, completion): the app's tooltip surface, one strong line, square corners.
  ".cm-tooltip": {backgroundColor: "var(--tooltip-background)", color: "var(--text)", border: "var(--tooltip-border)", borderRadius: "var(--zero)", fontFamily: "var(--font-interface)", fontSize: "var(--font-size-normal)"},
  ".cm-tooltip.cm-tooltip-autocomplete > ul": {fontFamily: "var(--font-code)", fontSize: "var(--code-list-font-size)", maxHeight: "var(--code-list-height)", minWidth: "var(--code-list-width)"},
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": {height: "var(--menu-row-height)", lineHeight: "var(--menu-row-height)", padding: "var(--menu-padding)", display: "flex", alignItems: "center", gap: "var(--space-small)"},
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {backgroundColor: "var(--accent)", color: "var(--accent-contrast)"},
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected] .cm-completionDetail": {color: "var(--accent-contrast)"},
  ".cm-completionLabel": {flex: "none"},
  ".cm-completionMatchedText": {textDecoration: "none", color: "var(--accent)"},
  "li[aria-selected] .cm-completionMatchedText": {color: "var(--accent-contrast)"},
  ".cm-completionDetail": {marginLeft: "auto", paddingLeft: "var(--space-medium)", color: "var(--muted)", fontStyle: "normal", overflow: "hidden", textOverflow: "ellipsis"},
  ".cm-completionIcon": {display: "none"},  // the kind shows as the row's detail text and colour, not an emoji-like glyph
  ".cm-tooltip.cm-completionInfo": {padding: "var(--zero)", maxWidth: "var(--code-doc-width)"},
  ".cm-tooltip-hover, .cm-tooltip.floe-signature": {padding: "var(--zero)"},
  ".cm-tooltip-section:not(:first-child)": {borderTop: "var(--line-width) solid var(--line)"},
  ".cm-tooltip .cm-tooltip-arrow": {display: "none"},
  // A help card (docs.js): code-font signature, plain help, highlighted example on the editor surface.
  ".floe-doc": {padding: "var(--space-small) var(--space-medium)", maxWidth: "var(--code-doc-width)", letterSpacing: "normal"},
  ".floe-doc-sig": {fontFamily: "var(--font-code)", fontSize: "var(--code-list-font-size)", color: "var(--code-api)"},
  ".floe-doc-sig b": {fontWeight: "normal", color: "var(--accent-contrast)", backgroundColor: "var(--accent)", padding: "var(--zero) var(--line-width)"},
  ".floe-doc-help": {marginTop: "var(--space-small)", color: "var(--text)", whiteSpace: "normal"},
  ".floe-doc-example": {margin: "var(--space-small) calc(-1 * var(--space-medium)) calc(-1 * var(--space-small))", padding: "var(--space-small) var(--space-medium)",
    borderTop: "var(--line-width) solid var(--line)", backgroundColor: "var(--panel)", fontFamily: "var(--font-code)", fontSize: "var(--code-list-font-size)", whiteSpace: "pre"},
});

/** Extensions for the editor's look. */
export const floeTheme = [chrome, syntaxHighlighting(floeHighlight)];
