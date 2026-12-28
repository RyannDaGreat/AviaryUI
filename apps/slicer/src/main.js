import "iconify-icon";
import {addCollection} from "iconify-icon";
import "@fontsource/jetbrains-mono/400.css";
import icons from "./icons.generated.js";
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
import {mount} from "svelte";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";
import App from "./App.svelte";

addCollection(icons);  // the few dozen icons the source names (scripts/icons.mjs): no runtime Iconify API requests
mount(App, {target: document.getElementById("app")});
immediateTooltips();
