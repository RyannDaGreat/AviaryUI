/*
  Per-skin components. Each skin has a Shell (desktop + taskbar or menu bar, rendering the windows snippet it is
  given) and a TitleBar (the window title bar, with its buttons). Skin CSS lives beside them and is imported here.

    floe95, floe98   floe/   (95-style and 98-style: one shell, floe.css tells them apart)
    floexb           xb/     (2000s-style shell; title bars are floe/TitleBar restyled by xb.css)
    pebble           pebble/ (classic-Mac-style global menu bar)
*/
import FloeShell from "./floe/Shell.svelte";
import FloeTitleBar from "./floe/TitleBar.svelte";
import XbShell from "./xb/Shell.svelte";
import PebbleShell from "./pebble/Shell.svelte";
import PebbleTitleBar from "./pebble/TitleBar.svelte";
import "../os/ui/retro.css";
import "./floe/floe.css";
import "./xb/xb.css";
import "./pebble/pebble.css";

export const SHELLS = {floe95: FloeShell, floe98: FloeShell, floexb: XbShell, pebble: PebbleShell};
export const TITLE_BARS = {floe95: FloeTitleBar, floe98: FloeTitleBar, floexb: FloeTitleBar, pebble: PebbleTitleBar};
