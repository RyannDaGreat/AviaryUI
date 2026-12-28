import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "virtual:mdi-icons";  // only the icons the source mentions (vite-icons.js)
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-700.css";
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

addCollection(mdi);  // bundled icons: no runtime Iconify API requests
mount(App, {target: document.getElementById("app")});
immediateTooltips();
