<!--
  MathField — one editable, pretty-printed math expression (a MathLive <math-field>), styled from the theme tokens.
  Emits LaTeX on every edit. Enter, arrows past the ends and Backspace in an empty field are reported so the list can
  move between rows like a calculator.
-->
<script module>
  import {MathfieldElement} from "mathlive";

  MathfieldElement.fontsDirectory = new URL("mathlive-fonts/", document.baseURI).href;  // bundled KaTeX fonts, served next to the page (works from a subfolder)
  MathfieldElement.soundsDirectory = null;  // a calculator should be quiet

  /** Inline shortcuts: Desmos-style words typed as letters become functions, Greek letters and relations. */
  const SHORTCUTS = {
    mean: "\\operatorname{mean}", median: "\\operatorname{median}", total: "\\operatorname{total}", length: "\\operatorname{length}",
    stdev: "\\operatorname{stdev}", sort: "\\operatorname{sort}", unique: "\\operatorname{unique}", join: "\\operatorname{join}",
    count: "\\operatorname{count}", polygon: "\\operatorname{polygon}", distance: "\\operatorname{distance}", midpoint: "\\operatorname{midpoint}",
    nCr: "\\operatorname{nCr}", nPr: "\\operatorname{nPr}", sign: "\\operatorname{sign}", floor: "\\operatorname{floor}", ceil: "\\operatorname{ceil}",
    round: "\\operatorname{round}", mod: "\\operatorname{mod}", abs: "\\operatorname{abs}", for: "\\operatorname{for}", hypot: "\\operatorname{hypot}",
    sqrt: "\\sqrt{#?}", cbrt: "\\sqrt[3]{#?}", nthroot: "\\sqrt[#?]{#?}", int: "\\int_{#?}^{#?}", sum: "\\sum_{#?}^{#?}", prod: "\\prod_{#?}^{#?}",
    log: "\\log",  // MathLive's own "log" is \log_{#?}, which a typed log(100) cannot fill
    theta: "\\theta", phi: "\\phi", tau: "\\tau", alpha: "\\alpha", beta: "\\beta", pi: "\\pi",
    "<=": "\\le", ">=": "\\ge",
  };
</script>

<script>
  let {value = "", label = "Expression", placeholder = "", readonly = false, onchange, onenter, onmove, onbackspaceempty, onfocus, onblur} = $props();
  let field;

  /** Command. Focuses the field, with the caret at the end (or the start when `atStart`). */
  export function focus(atStart = false) {
    field?.focus();
    field?.executeCommand(atStart ? "moveToMathfieldStart" : "moveToMathfieldEnd");
  }

  /** Command. Inserts LaTeX at the caret (templates from the Insert menu), then reports the change. */
  export function insert(latex) {
    field.focus();
    field.executeCommand(["insert", latex, {selectionMode: "placeholder", format: "latex"}]);
    onchange?.(field.value);
  }

  /** Command. Configures a newly mounted field (MathLive options are properties, set after mount). */
  function setup(node) {
    node.smartFence = true;
    node.smartSuperscript = true;
    node.mathVirtualKeyboardPolicy = "manual";
    node.inlineShortcuts = {...node.inlineShortcuts, ...SHORTCUTS};
    node.menuItems = [];
    node.value = value;
    node.addEventListener("move-out", event => { if (onmove) { event.preventDefault(); onmove(event.detail.direction); } });
  }

  $effect(() => {  // an outside change (undo, a slider, a demo) replaces the text; the user's own edit already matches it
    if (field && field.value !== value) field.value = value;
  });

  /** Command. Calculator keys: Enter adds a row; Backspace in an empty field removes it. */
  function keydown(event) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); onenter?.(); }
    else if (event.key === "Backspace" && !field.value) { event.preventDefault(); onbackspaceempty?.(); }
  }
</script>

<math-field
  bind:this={field}
  use:setup
  class="math"
  role="textbox"
  tabindex="0"
  aria-label={label}
  read-only={readonly || undefined}
  placeholder={placeholder}
  oninput={() => onchange?.(field.value)}
  onkeydowncapture={keydown}
  onfocusin={() => onfocus?.()}
  onfocusout={() => onblur?.()}
></math-field>

<style>
  .math {
    display: block;
    width: var(--full);
    min-height: var(--math-min-height);
    padding: var(--math-padding);
    border: var(--zero);
    outline: none;
    background: transparent;
    color: var(--text);
    font-size: var(--math-font-size);
    --caret-color: var(--accent);
    --primary-color: var(--accent);
    --selection-background-color: var(--selection);
    --selection-color: var(--text);
    --contains-highlight-background-color: color-mix(in srgb, var(--accent) 10%, transparent);
    --smart-fence-color: var(--muted);
    --placeholder-color: var(--muted);
  }
  .math::part(menu-toggle), .math::part(virtual-keyboard-toggle) { display: none; }
  .math::part(content) { padding: var(--zero); }
</style>
