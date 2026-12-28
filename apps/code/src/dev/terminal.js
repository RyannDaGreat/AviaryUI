// Dev-only harness for the terminal: /src/dev/terminal.html?theme=dark&family=nocturne
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
import "../aviary/themes/themes-base.css";
import "../aviary/themes/nocturne.css";
import "../aviary/themes/whiteboard.css";
import "../aviary/themes/graphite.css";
import "../aviary/themes/tide.css";
import "../aviary/themes/sandstone.css";
import "../aviary/base.css";
import {mount} from "svelte";
import TerminalHarness from "./TerminalHarness.svelte";

mount(TerminalHarness, {target: document.getElementById("app")});
