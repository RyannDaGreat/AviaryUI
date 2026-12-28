import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "@iconify-json/mdi/icons.json";
import "./aviary/themes/themes-base.css";
import "./aviary/themes/nocturne.css";
import "./aviary/themes/whiteboard.css";
import "./aviary/themes/graphite.css";
import "./aviary/themes/tide.css";
import "./aviary/themes/sandstone.css";
import "./aviary/themes/loam.css";
import "./aviary/base.css";
import "./aviary/bar/bar.css";
import "./app.css";
import "./lib/model/fonts.js";
import {mount} from "svelte";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";
import {installCommands} from "./commands/registry.svelte.js";
import "./commands/index.svelte.js";
import {toast} from "./lib/state/app.svelte.js";
import Root from "./Root.svelte";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests
installCommands();  // before the app mounts, so its keys come before the canvas's typing-starts-editing listener
mount(Root, {target: document.getElementById("app")});
immediateTooltips();
if (import.meta.env.DEV) import("./dev/states.js");  // (agent-audit) ?demo=&select=&ribbon=&pane=&view=&dialog= for the style audit; never shipped

// Errors fail loudly: every uncaught error or rejected promise shows in the status bar (and stays in the console).
addEventListener("error", event => toast(`Error: ${event.message}`, "error"));
addEventListener("unhandledrejection", event => toast(`Error: ${event.reason?.message ?? event.reason}`, "error"));
