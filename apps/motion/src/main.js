import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "@iconify-json/mdi/icons.json";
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
import Gallery from "./lib/Gallery.svelte";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests
// Dev-only routes: ?gallery mounts the kit gallery for the audit; ?lab=<name> mounts src/lib/dev/<name>Lab.svelte (engine test benches).
const LABS = import.meta.env.DEV ? import.meta.glob("./lib/dev/*Lab.svelte", {eager: true}) : {};
const query = new URLSearchParams(location.search);
const lab = import.meta.env.DEV && query.get("lab");
const root = import.meta.env.DEV && query.has("gallery") ? Gallery : lab ? LABS[`./lib/dev/${lab}Lab.svelte`]?.default : App;
if (!root) throw new Error(`No lab named "${lab}" in src/lib/dev/`);
mount(root, {target: document.getElementById("app")});
if (import.meta.env.DEV) import("./lib/store.svelte.js").then(store => { window.__motion = store; });  // dev-only handle for puppeteer checks
immediateTooltips();
