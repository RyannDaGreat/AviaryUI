import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "./lib/icons.json";  // the mdi icons the app uses (scripts/icons.mjs writes it: npm run icons after adding an icon)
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
import App from "./App.svelte";
import {loadArt} from "./data/stores/index.js";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests
await loadArt();  // product drawings are needed for the first paint
if (new URLSearchParams(location.search).get("seed") === "1") (await import("./lib/seed.js")).seedDemo();  // sample cart, wishlist and orders for audits
mount(App, {target: document.getElementById("app")});
immediateTooltips();
