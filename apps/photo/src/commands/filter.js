// Filter commands: one per filter (opens its dialog) and Repeat last filter.
import {FILTERS, defaultParams} from "../engine/filters.js";
import {FilterSession} from "../engine/filterSession.js";
import {app, notify, openDialog} from "../state/app.svelte.js";


/**
 * Command (GPU). Run a filter on the active layer without a dialog, as one history step; reports a layer that cannot be filtered.
 *
 * @param {import("../state/editor.svelte.js").Editor} editor
 * @param {string} id - A key of FILTERS
 * @param {object} [params] - Defaults when omitted
 */
export function applyFilter(editor, id, params = defaultParams(FILTERS[id])) {
  let session;
  try { session = new FilterSession(editor, id); } catch (error) { return notify(error.message, "error"); }
  session.update(params);
  session.apply(FILTERS[id].label);
}

const filterCommands = Object.fromEntries(Object.entries(FILTERS).filter(([, filter]) => !filter.quick).map(([id, filter]) => [
  `filter.${id}`, {label: filter.label, icon: filter.icon, enabled: editor => Boolean(editor.active), run: () => openDialog("filter", {id})},
]));

export const FILTER_COMMANDS = {
  ...filterCommands,
  "filter.repeat": {label: "Repeat last filter", shortcut: "Mod+F", icon: "mdi:repeat", enabled: editor => Boolean(editor.active && app.lastFilter), run: editor => applyFilter(editor, app.lastFilter.id, app.lastFilter.params)},
};

