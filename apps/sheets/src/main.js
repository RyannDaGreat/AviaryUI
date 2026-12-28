import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "virtual:mdi-icons";
import "./aviary/themes/themes-base.css";
import "./aviary/themes/nocturne.css";
import "./aviary/themes/whiteboard.css";
import "./aviary/themes/graphite.css";
import "./aviary/themes/tide.css";
import "./aviary/themes/sandstone.css";
import "./aviary/themes/loam.css";
import "./aviary/base.css";
import "./aviary/bar/bar.css";
import "./fonts.js";
import "./app.css";
import {mount} from "svelte";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";
import {applyPrefs} from "./lib/prefs.js";
import App from "./App.svelte";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests
applyPrefs();
mount(App, {target: document.getElementById("app")});
immediateTooltips();
