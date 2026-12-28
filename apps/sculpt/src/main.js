import "iconify-icon";
import {addIcon} from "iconify-icon";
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
import {ICONS} from "./lib/icons.generated.js";
import App from "./App.svelte";

for (const [name, icon] of Object.entries(ICONS)) addIcon(`mdi:${name}`, icon);  // bundled, one by one: no runtime Iconify API requests

const app = mount(App, {target: document.getElementById("app")});
immediateTooltips();
export default app;
