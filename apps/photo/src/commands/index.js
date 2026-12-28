// All table commands in one object. A command is
// {label, shortcut?: "Shift+Mod+N" (Mod = Ctrl, or Cmd on a Mac keyboard), alsoShortcuts?: [...], icon?, run(editor),
//  enabled?(editor), noDocument?: true (runs without an open document), checked?(editor) (a toggle's state),
//  bar?: true | string | fn (a hint in the bottom shortcut bar), when?(context)}.
// registry.js turns each into a kit registry command; menus and the palette read it from there.
import {LAYER_COMMANDS} from "./layer.js";
import {EDIT_COMMANDS} from "./edit.js";
import {VIEW_COMMANDS} from "./view.js";
import {FILE_COMMANDS} from "./file.js";
import {SELECT_COMMANDS} from "./select.js";
import {IMAGE_COMMANDS} from "./image.js";
import {FILTER_COMMANDS} from "./filter.js";
import {ADJUST_COMMANDS} from "./adjust.js";

export const COMMANDS = {...FILE_COMMANDS, ...EDIT_COMMANDS, ...IMAGE_COMMANDS, ...LAYER_COMMANDS, ...ADJUST_COMMANDS, ...SELECT_COMMANDS, ...FILTER_COMMANDS, ...VIEW_COMMANDS};
