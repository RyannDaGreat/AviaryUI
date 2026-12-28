import "iconify-icon";
import {addIcons} from "./icons.js";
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

addIcons();
const target = document.getElementById("app");
if (import.meta.env.DEV && new URLSearchParams(location.search).has("bare")) {
  import("./dev/Bare.svelte").then(module => mount(module.default, {target}));
} else {
  mount(App, {target});
  immediateTooltips();
}
