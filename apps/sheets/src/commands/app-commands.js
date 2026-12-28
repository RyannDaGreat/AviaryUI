/**
 * The kit's command registry for Penguin Sheets: every catalog command (so Ctrl/Cmd+K finds each menu action with its
 * shortcut), every demo, and the shortcut bar's context hints. Keys the grid's own handler (grid/keys.js) already does are
 * listed for the palette and the bar but not dispatched twice: the keyboard context carries `viaKey`, which turns them off.
 */
import {createRegistry} from "../aviary/javascript/commands.js";
import {CATALOG, HINTS, NEEDS} from "./catalog.js";
import {runCommand} from "./registry.js";
import {DEMOS} from "../demos/index.js";

/** Menus whose commands still work while a cell is being edited; the rest act on cells and wait for the edit to end. */
const WORKS_WHILE_EDITING = new Set(["file", "view"]);

/**
 * Query. What the palette and the shortcut bar need to know now. Reads the controller's reactive state.
 *
 * @param {object} app - the Controller
 * @returns {{editing: boolean, range: boolean, chart: boolean, find: boolean}}
 *
 * @example commandContext(app) // {editing: false, range: false, chart: false, find: false} on a fresh sheet
 */
export function commandContext(app) {
  const g = app.range;
  return {editing: !!app.edit, range: g.r1 !== g.r2 || g.c1 !== g.c2 || app.selection.ranges.length > 1, chart: !!app.selectedChart, find: app.findOpen};
}

/**
 * Query. The shortcut bar's word for a catalog command in this context, or false for none (it never shows while editing,
 * or with a chart selected, where other keys matter more).
 */
const barText = (command, context) => (command.bar && !context.editing && !context.chart && !context.find ? command.bar : false);

/**
 * Command. Make the registry for an app. Call once; add the app's other commands (appearance) with `register`.
 *
 * @param {object} app - the Controller
 * @returns {ReturnType<typeof createRegistry>}
 */
export function createAppCommands(app) {
  const commands = createRegistry();
  commands.register(...HINTS.map(h => ({id: h.id, label: h.label, keys: h.keys, native: true, when: h.when})));  // first, so the bar leads with what the user is doing
  const seen = new Set();
  const catalog = CATALOG.filter(c => !seen.has(c.id) && seen.add(c.id));  // clearFormats sits in two menus
  commands.register(...catalog.map(c => ({
    id: c.id, label: c.label, group: c.group, icon: c.icon, keys: c.keys, aliases: c.aliases, typing: c.own,
    hint: context => barText(c, context),
    enabled: context => !context.modal && !(context.viaKey && c.keys && !c.own) && (!context.editing || WORKS_WHILE_EDITING.has(c.menu)) && (!c.needs || NEEDS[c.needs](app)),
    state: c.id === "gridlines" ? () => app.sheet.gridlines : c.id === "formulas" ? () => app.wb.showFormulas : c.id === "filter" ? () => !!app.sheet.filter : undefined,
    run: () => runCommand(app, c.id),
  })));
  commands.register(...DEMOS.map(d => ({id: `demo:${d.id}`, label: d.name, group: "Demos", icon: d.icon, hint: false, enabled: context => !context.modal, run: () => runCommand(app, `demo:${d.id}`)})));
  return commands;
}
