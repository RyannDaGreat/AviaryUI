import "iconify-icon";
import {addCollection} from "iconify-icon";
import icons from "virtual:icons";
import "@fontsource/jetbrains-mono/latin-400.css";
import "maplibre-gl/dist/maplibre-gl.css";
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

addCollection(icons);  // only the icons the source uses (see vite.config.js): no runtime Iconify requests
const app = mount(App, {target: document.getElementById("app")});
immediateTooltips();

export default app;
