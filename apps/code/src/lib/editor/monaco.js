/*
 * Monaco set-up: bundled workers, JS/TS language options (IntelliSense across workspace files, Node-like typings for the
 * terminal's runtime), and editor themes built from the kit's tokens. Import `monaco` from here, never from
 * "monaco-editor" directly, so the set-up always runs first.
 */
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import TsWorker from "monaco-editor/language/typescript/ts.worker.js?worker";
import JsonWorker from "monaco-editor/language/json/json.worker.js?worker";
import CssWorker from "monaco-editor/language/css/css.worker.js?worker";
import HtmlWorker from "monaco-editor/language/html/html.worker.js?worker";
import nodeTypes from "./node-types.d.ts?raw";
import {readTokens} from "../theme.svelte.js";

self.MonacoEnvironment = {
  /** Command. Make the worker Monaco asks for, by language label. */
  getWorker(_, label) {
    if (label === "typescript" || label === "javascript") return new TsWorker();
    if (label === "json") return new JsonWorker();
    if (["css", "scss", "less"].includes(label)) return new CssWorker();
    if (["html", "handlebars", "razor"].includes(label)) return new HtmlWorker();
    return new EditorWorker();
  },
};

const ts = monaco.typescript;
const compilerOptions = {
  target: ts.ScriptTarget.ESNext,  /* the enum of Monaco has no ES2022; an unknown name gives undefined, which TypeScript reads as ES5 */ module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.NodeJs,
  allowJs: true, checkJs: false, allowNonTsExtensions: true, esModuleInterop: true, jsx: ts.JsxEmit.Preserve,
  strict: true, noEmit: true, lib: ["es2023", "dom", "dom.iterable"],
};
for (const defaults of [ts.typescriptDefaults, ts.javascriptDefaults]) {
  defaults.setCompilerOptions(compilerOptions);
  defaults.setEagerModelSync(true);  // every open workspace model is part of the program, so imports between files resolve
  defaults.addExtraLib(nodeTypes, "file:///node_modules/@types/penguin-node/index.d.ts");
}
// Top-level await in scripts the terminal runs (1375), and "cannot redeclare" across unrelated demo scripts (2451) would
// be noise; the TypeScript runtime check stays otherwise strict.
ts.typescriptDefaults.setDiagnosticsOptions({diagnosticCodesToIgnore: [1375, 1378, 2451]});
ts.javascriptDefaults.setDiagnosticsOptions({noSemanticValidation: true, diagnosticCodesToIgnore: [1375, 1378]});

/* Syntax colours: one rich palette per mode, the same in every family (requirements: "rich, not flat, and consistent
   across theme families"); the editor surface, selection and lines come from the family's tokens. Hex without "#". */
const SYNTAX = {
  dark: {comment: "6f7d95", keyword: "c3a0ff", control: "ff8fb1", string: "b4d29e", number: "f0a45d", type: "6fd3e6", func: "82aaff",
    tag: "ff8a80", attribute: "ffcb6b", operator: "89ddff", regexp: "e8c26a", constant: "ffb070", variable: "dfe6f2", key: "8fc7ff", escape: "f3d38a"},
  light: {comment: "6a7385", keyword: "7a35c2", control: "b5246b", string: "286847", number: "b3500a", type: "08788c", func: "2556b0",
    tag: "b4283c", attribute: "8a5a00", operator: "0b6e99", regexp: "8f6a00", constant: "a14a00", variable: "1f2633", key: "1f5fa8", escape: "7a5600"},
};

/**
 * Pure function. Monarch token rules for one syntax palette.
 *
 * @param {Record<string, string>} p - A SYNTAX palette
 * @returns {{token: string, foreground?: string, fontStyle?: string}[]}
 *
 * @example syntaxRules(SYNTAX.dark).find(rule => rule.token === "comment") // {token: "comment", foreground: "6f7d95", fontStyle: "italic"}
 */
export function syntaxRules(p) {
  const rule = (token, foreground, fontStyle) => ({token, foreground, ...(fontStyle && {fontStyle})});
  return [
    rule("comment", p.comment, "italic"), rule("comment.doc", p.comment, "italic"),
    rule("keyword", p.keyword), rule("keyword.flow", p.control), rule("keyword.control", p.control), rule("storage", p.keyword),
    rule("string", p.string), rule("string.escape", p.escape), rule("string.key.json", p.key), rule("string.value.json", p.string),
    rule("number", p.number), rule("number.hex", p.number), rule("number.float", p.number),
    rule("regexp", p.regexp), rule("constant", p.constant), rule("predefined", p.func),
    rule("type", p.type), rule("type.identifier", p.type), rule("identifier", p.variable), rule("variable", p.variable),
    rule("variable.predefined", p.constant), rule("variable.parameter", p.variable),
    rule("delimiter", p.operator), rule("delimiter.bracket", p.variable), rule("operator", p.operator), rule("annotation", p.attribute),
    rule("tag", p.tag), rule("metatag", p.control), rule("attribute.name", p.attribute), rule("attribute.value", p.string),
    rule("attribute.value.number", p.number), rule("attribute.value.unit", p.number), rule("attribute.value.hex", p.number),
    rule("key", p.key), rule("namespace", p.type), rule("function", p.func), rule("entity.name.function", p.func),
    rule("keyword.md", p.keyword), rule("strong", p.variable, "bold"), rule("emphasis", p.variable, "italic"),
    rule("variable.source", p.func), rule("string.link", p.func, "underline"),
  ];
}

/**
 * Pure function. Mix two #rrggbb colours: `amount` of b into a (0 = a, 1 = b).
 *
 * @example mix("#000000", "#ffffff", 0.5) // "#808080"
 * @example mix("#102030", "#102030", 0.3) // "#102030"
 */
export function mix(a, b, amount) {
  const channel = (hex, at) => parseInt(hex.slice(1 + 2 * at, 3 + 2 * at), 16);
  return "#" + [0, 1, 2].map(at => Math.round(channel(a, at) * (1 - amount) + channel(b, at) * amount).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. The Monaco colour map for a family's tokens (#rrggbb values; ARGB suffixes add alpha).
 *
 * @param {Record<string, string>} t - Token values: --background, --panel, --raised, --text, --muted, --accent, --line, --strong-line, --hover, --selection
 * @returns {Record<string, string>}
 *
 * @example editorColors({"--background": "#0e1117", "--panel": "#151a23", "--raised": "#1c222d", "--text": "#e4e8f0", "--muted": "#98a3b8", "--accent": "#7aa2f7", "--line": "#2b3443", "--strong-line": "#45536a", "--hover": "#26334c", "--selection": "#283651"})["editor.background"] // "#0e1117"
 */
export function editorColors(t) {
  const bg = t["--background"], panel = t["--panel"], text = t["--text"], accent = t["--accent"];
  const ALPHA_SOFT = "40", ALPHA_FAINT = "22";  // two-digit hex alpha: find matches and bracket pairs over the text
  return {
    "editor.background": bg, "editor.foreground": text, "editorCursor.foreground": accent,
    "editor.lineHighlightBackground": mix(bg, text, 0.045), "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": t["--selection"], "editor.inactiveSelectionBackground": mix(bg, t["--selection"], 0.6),
    "editor.selectionHighlightBackground": accent + ALPHA_FAINT, "editor.wordHighlightBackground": accent + ALPHA_FAINT,
    "editor.findMatchBackground": "#f5d90a" + ALPHA_SOFT, "editor.findMatchBorder": "#e2c200", "editor.findMatchHighlightBackground": "#f5d90a" + ALPHA_FAINT,
    "editorLineNumber.foreground": mix(bg, t["--muted"], 0.6), "editorLineNumber.activeForeground": text,
    "editorIndentGuide.background1": mix(bg, t["--line"], 0.7), "editorIndentGuide.activeBackground1": t["--strong-line"],
    "editorWhitespace.foreground": t["--line"], "editorRuler.foreground": t["--line"],
    "editorGutter.background": bg, "editorBracketMatch.background": accent + ALPHA_FAINT, "editorBracketMatch.border": t["--strong-line"],
    "editorWidget.background": panel, "editorWidget.border": t["--strong-line"], "editorWidget.foreground": text,
    "editorSuggestWidget.background": panel, "editorSuggestWidget.border": t["--strong-line"], "editorSuggestWidget.selectedBackground": t["--selection"],
    "editorSuggestWidget.highlightForeground": accent, "editorSuggestWidget.focusHighlightForeground": accent,
    "editorHoverWidget.background": panel, "editorHoverWidget.border": t["--strong-line"],
    "input.background": bg, "input.border": t["--line"], "input.foreground": text, "inputOption.activeBorder": accent,
    "focusBorder": t["--strong-line"], "list.hoverBackground": t["--hover"], "list.activeSelectionBackground": t["--selection"],
    "list.activeSelectionForeground": text, "list.highlightForeground": accent, "list.focusBackground": t["--selection"],
    "minimap.background": bg, "minimapSlider.background": t["--strong-line"] + ALPHA_SOFT, "minimapSlider.hoverBackground": t["--strong-line"] + "66",
    "scrollbar.shadow": "#00000000", "scrollbarSlider.background": t["--strong-line"] + "55", "scrollbarSlider.hoverBackground": t["--strong-line"] + "88",
    "scrollbarSlider.activeBackground": accent + "88", "editorOverviewRuler.border": t["--line"],
    "diffEditor.insertedTextBackground": "#3fb95026", "diffEditor.removedTextBackground": "#f8514926",
    "diffEditor.insertedLineBackground": "#3fb95018", "diffEditor.removedLineBackground": "#f8514918", "diffEditor.border": t["--line"],
    "peekView.border": accent, "peekViewEditor.background": panel, "peekViewResult.background": panel, "peekViewTitle.background": panel,
    "editorError.foreground": "#e5534b", "editorWarning.foreground": "#d29922", "editorInfo.foreground": accent,
    "editorStickyScroll.background": bg, "editorStickyScrollHover.background": t["--hover"], "editorStickyScroll.shadow": "#00000033",
    "menu.background": panel, "menu.foreground": text, "menu.selectionBackground": t["--selection"], "menu.border": t["--strong-line"],
    "quickInput.background": panel, "pickerGroup.foreground": accent, "widget.shadow": "#00000040",
  };
}

const TOKEN_NAMES = ["--background", "--panel", "--raised", "--text", "--muted", "--accent", "--line", "--strong-line", "--hover", "--selection"];

/**
 * Command. Define and apply the Monaco theme for the current family and mode (reads the CSS tokens on <html>).
 *
 * @param {"light" | "dark"} mode
 */
export function applyEditorTheme(mode) {
  const tokens = readTokens(TOKEN_NAMES);
  monaco.editor.defineTheme("penguin", {base: mode === "dark" ? "vs-dark" : "vs", inherit: true, rules: syntaxRules(SYNTAX[mode]), colors: editorColors(tokens)});
  monaco.editor.setTheme("penguin");
}

/**
 * Command. Switch bracket pair colours on or off for every open model. The editor option of the same name is not enough:
 * Monaco reads it into each model once, from its own configuration, so a live change needs the model option.
 *
 * @param {boolean} enabled
 */
export function applyBracketColors(enabled) {
  for (const model of monaco.editor.getModels()) model.updateOptions({bracketColorizationOptions: {enabled, independentColorPoolPerBracketType: false}});
}

let hoverAnchor = null;
/**
 * Command. Keep Monaco's tooltips working after an editor is disposed. Monaco builds every tooltip (find widget buttons,
 * the diff toolbar, the minimap slider) from the instantiation service of the editor created last; once that editor is
 * disposed, the next tooltip throws "InstantiationService has been disposed". A detached editor created after each dispose
 * takes over that role and stays alive until the next call.
 */
export function keepTooltipsAlive() {
  const previous = hoverAnchor;
  hoverAnchor = monaco.editor.create(document.createElement("div"), {model: null});
  previous?.dispose();
}

/** The font settings every editor shares (code face from the kit tokens). */
export function editorFont() {
  const {"--font-code": family} = readTokens(["--font-code"]);
  const CODE_FONT_SIZE = 13.5, CODE_LINE_HEIGHT = 21;  // px: Monaco takes numbers; 1.55 line spacing reads well in JetBrains Mono
  return {fontFamily: family, fontSize: CODE_FONT_SIZE, lineHeight: CODE_LINE_HEIGHT, fontLigatures: true};
}

export {monaco};
