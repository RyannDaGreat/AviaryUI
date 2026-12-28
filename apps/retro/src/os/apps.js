/*
  The program registry. Every simulated program is a Svelte component loaded on first use. One entry per program:

    id        key used by os.launch(id) and by .app shortcut files (their data is the id)
    name      default name; `names` gives a per-skin name where the period system called it something else
    icon      icon name for os.icon() (see icons/index.js)
    load      () => import(component)
    size      default window size {w, h} in screen pixels (the client area below the title bar and menu bar)
    minSize   smallest size the user may resize to (a hard limit: below it the program's layout breaks)
    resizable false for fixed-size programs (calculator, games)
    single    true: launching again focuses the open window instead of opening another
    opens     file types (vfs.FILE_TYPES values) it opens; the first program that lists a type is its default
    group     where the Begin menu / Pebble menu lists it: "Accessories", "Games", "Multimedia", "System", or null (hidden)
    skins     skins it exists on; omitted = all
*/

export const APPS = [
  {id: "explorer", name: "Explorer", names: {pebble: "Finder"}, icon: "app-explorer", load: () => import("../apps/explorer/Explorer.svelte"),
    size: {w: 600, h: 340}, minSize: {w: 260, h: 160}, opens: ["folder"], group: "System"},
  {id: "jotter", name: "Jotter", names: {pebble: "ScribbleText"}, icon: "app-jotter", load: () => import("../apps/jotter/Jotter.svelte"),
    size: {w: 460, h: 320}, minSize: {w: 220, h: 120}, opens: ["text"], group: "Accessories"},
  {id: "doodle", name: "Doodle", names: {pebble: "PebblePaint"}, icon: "app-doodle", load: () => import("../apps/doodle/Doodle.svelte"),
    size: {w: 600, h: 440}, minSize: {w: 360, h: 260}, opens: ["image"], group: "Accessories"},
  {id: "calc", name: "Calculator", icon: "app-calc", load: () => import("../apps/calc/Calc.svelte"),
    size: {w: 260, h: 216}, resizable: false, group: "Accessories"},
  {id: "crevasse", name: "Crevasse", icon: "app-crevasse", load: () => import("../apps/games/Crevasse.svelte"),
    size: {w: 165, h: 208}, resizable: false, group: "Games"},
  {id: "toboggan", name: "Toboggan", icon: "app-toboggan", load: () => import("../apps/games/Toboggan.svelte"),
    size: {w: 480, h: 420}, minSize: {w: 300, h: 260}, group: "Games"},
  {id: "patience", name: "Patience", icon: "app-patience", load: () => import("../apps/games/Patience.svelte"),
    size: {w: 600, h: 430}, minSize: {w: 560, h: 380}, group: "Games"},
  {id: "player", name: "Tune Player", icon: "app-player", load: () => import("../apps/player/Player.svelte"),
    size: {w: 380, h: 260}, minSize: {w: 300, h: 200}, opens: ["tune"], group: "Multimedia"},
  {id: "control", name: "Control Panel", names: {pebble: "Control Panels"}, icon: "app-control", load: () => import("../apps/control/Control.svelte"),
    size: {w: 430, h: 200}, resizable: false, single: true, group: "System"},  // Control.svelte sets the height per page
  {id: "prompt", name: "Floe Prompt", icon: "app-prompt", load: () => import("../apps/prompt/Prompt.svelte"),
    size: {w: 560, h: 320}, minSize: {w: 300, h: 160}, group: "System", skins: ["floe95", "floe98", "floexb"]},
  {id: "navigator", name: "Waddle Navigator", icon: "app-navigator", load: () => import("../apps/navigator/Navigator.svelte"),
    size: {w: 620, h: 440}, minSize: {w: 360, h: 260}, opens: ["page", "link"], group: "Accessories"},
];

/** Pure function. The registry entry for an id, or undefined. Example: appById("calc").name // "Calculator" */
export function appById(id) {
  return APPS.find(app => app.id === id);
}

/**
 * Pure function. A program's name on a skin.
 *
 * Examples:
 *   appName(appById("jotter"), "pebble") // "ScribbleText"
 *   appName(appById("jotter"), "floe95") // "Jotter"
 */
export function appName(app, skin) {
  return app.names?.[skin] ?? app.name;
}

/** Pure function. Programs that exist on a skin. Example: appsFor("pebble").some(a => a.id === "prompt") // false */
export function appsFor(skin) {
  return APPS.filter(app => !app.skins || app.skins.includes(skin));
}

/**
 * Pure function. The default program for a file type on a skin, or undefined.
 *
 * Examples:
 *   appForType("text", "floe95").id // "jotter"
 *   appForType("unknown", "floe95") // undefined
 */
export function appForType(type, skin) {
  return appsFor(skin).find(app => app.opens?.includes(type));
}
