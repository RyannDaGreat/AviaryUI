import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "virtual:mdi-subset";
import "@fontsource/jetbrains-mono/400.css";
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

addCollection(mdi);  // only the icons the source names (vite.config.js): no runtime Iconify API requests, no 3 MB set

const view = new URLSearchParams(location.search).get("view");
const load = {
  nodetest: () => import("./dev/NodeTest.svelte"),
  gallery: () => import("./dev/Gallery.svelte"),
}[view] ?? (() => import("./App.svelte"));

load().then(module => {
  mount(module.default, {target: document.getElementById("app")});
  immediateTooltips();
});
