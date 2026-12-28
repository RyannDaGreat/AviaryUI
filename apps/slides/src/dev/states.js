/**
 * (agent-audit) Dev-only state hook for the style audit (agents/.scratchpad/slides/states.json). Imported by main.js only
 * when import.meta.env.DEV, so it never ships. Query parameters, all optional, applied in this order:
 *   demo=<id>          load a built-in demo (launch, ocean, coast, lesson)
 *   select=<kind>      go to the first slide holding an element of that kind and select it:
 *                      shape | table | chart | text (text = start typing into the first shape with text)
 *   ribbon=<tab id>    open a ribbon tab (home insert design transitions animations show arrange view)
 *   pane=<id>          open a side pane tab (format | animations)
 *   view=<view>        sorter | master | show | presenter
 *   dialog=<name>      shortcuts | chart | icons | ask
 * Example: /?nostart&demo=launch&select=chart&ribbon=insert&theme=dark&family=tide
 */
import {tick} from "svelte";
import {app, loadDeck} from "../lib/state/app.svelte.js";
import {DEMOS} from "../lib/demos/index.js";
import {startShow} from "../components/actions.js";
import {startTextEditing} from "../canvas/commands.svelte.js";
import {openMasterView} from "../design/design-commands.svelte.js";
import {showShortcuts} from "../components/dialogs.svelte.js";
import {elementDialogs} from "../elements/insert.svelte.js";
import {ask} from "../aviary/javascript/ask.svelte.js";

/**
 * Pure function. The first (slide index, element) whose element matches a predicate, scanning slides in order.
 *
 * @param {object} deck
 * @param {(el: object) => boolean} test
 * @returns {{index: number, element: object}|null}
 *
 * @example
 * // firstElement({slides: [{elements: [{type: "shape"}]}, {elements: [{type: "chart", id: "c"}]}]}, el => el.type === "chart")
 * // -> {index: 1, element: {type: "chart", id: "c"}}
 */
export function firstElement(deck, test) {
  for (const [index, slide] of deck.slides.entries()) {
    const element = slide.elements.find(test);
    if (element) return {index, element};
  }
  return null;
}

const KINDS = {
  shape: el => el.type === "shape" && !el.placeholder && !el.textbox && !el.text && !el.locked,
  table: el => el.type === "table",
  chart: el => el.type === "chart",
  text: el => el.type === "shape" && el.text?.paragraphs.some(p => p.runs.some(r => r.text)) && !el.locked,
};

/** Command. Select the first element of a kind (and for "text" start typing into it). @param {string} kind */
async function select(kind) {
  if (!KINDS[kind]) throw new Error(`dev states: unknown select kind "${kind}"`);
  const found = firstElement(app.deck, KINDS[kind]);
  if (!found) throw new Error(`dev states: no ${kind} element in this deck`);
  app.slideIndex = found.index;
  app.selection = [found.element.id];
  await tick();
  if (kind === "text") startTextEditing(found.element.id);
}

const DIALOGS = {
  shortcuts: () => showShortcuts(),
  chart: async () => { await select("chart"); elementDialogs.chart = app.selection[0]; },  // the editor needs its chart on the current slide
  icons: () => { elementDialogs.icons = true; },
  ask: () => { ask("Unsaved changes", "This deck has unsaved changes. Discard them?", [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Discard"}]); },
};

/** Command. Apply the query parameters described in the header. */
async function applyState() {
  const params = new URLSearchParams(location.search);
  if (params.has("demo")) {
    const demo = DEMOS.find(item => item.id === params.get("demo"));
    if (!demo) throw new Error(`dev states: unknown demo "${params.get("demo")}"`);
    loadDeck(await demo.build(), `${demo.name}.pslides`);
    await tick();
  }
  if (params.has("select")) await select(params.get("select"));
  if (params.has("ribbon")) app.ribbon = params.get("ribbon");
  if (params.has("pane")) app.pane = params.get("pane");
  const view = params.get("view");
  if (view === "master") openMasterView();
  else if (view === "show" || view === "presenter") startShow(app.slideIndex, view === "presenter");
  else if (view) app.view = view;
  await tick();
  if (params.has("dialog")) {
    const open = DIALOGS[params.get("dialog")];
    if (!open) throw new Error(`dev states: unknown dialog "${params.get("dialog")}"`);
    open();
  }
}

applyState();
