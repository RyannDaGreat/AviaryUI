/**
 * Gathers every command list into the one registry (registry.svelte.js). Import this once, before the app mounts
 * (main.js). The order below is the palette's blank-search order after recent commands, and the shortcut bar's order.
 */
import {commands, define} from "./registry.svelte.js";
import {SLIDE} from "./slides.js";
import {EDIT, ARRANGE} from "./edit.js";
import {TEXT} from "./text.js";
import {INSERT, TABLE} from "./insert.js";
import {SHOW_START, SHOW_RUNNING} from "./show.js";
import {VIEW, FILE, HELP, DEMO, COLOURS, RIBBON} from "./shell.js";
import {DESIGN, TRANSITION, ANIMATION} from "./design.js";

/** Each list with the group name the palette shows before every label ("Slide: New slide"). */
const GROUPS = [["Slide", SLIDE], ["Edit", EDIT], ["Text", TEXT], ["Arrange", ARRANGE], ["Insert", INSERT], ["Show", SHOW_START], ["Show", SHOW_RUNNING], ["View", VIEW], ["File", FILE],
  ["Design", DESIGN], ["Transition", TRANSITION], ["Animation", ANIMATION], ["Table", TABLE], ["Help", HELP], ["Demo", DEMO], ["Colours", COLOURS], ["Ribbon", RIBBON]];

commands.register(...GROUPS.flatMap(([group, specs]) => specs.map(spec => define({group, ...spec}))));
