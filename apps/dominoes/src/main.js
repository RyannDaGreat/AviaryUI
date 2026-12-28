import "iconify-icon";
import {addCollection} from "iconify-icon";
import {mount} from "svelte";
import icons from "./icons.json";  // only the icons this app uses (tools/icons.mjs): no runtime Iconify API requests
import "./aviary/themes/themes-base.css";
import "./aviary/themes/nocturne.css";
import "./aviary/themes/whiteboard.css";
import "./aviary/themes/graphite.css";
import "./aviary/themes/tide.css";
import "./aviary/themes/sandstone.css";
import "./aviary/themes/loam.css";
import "./aviary/base.css";
import "./aviary/bar/bar.css";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";
import App from "./App.svelte";

addCollection(icons);
const app = mount(App, {target: document.getElementById("app")});
immediateTooltips();
export default app;
