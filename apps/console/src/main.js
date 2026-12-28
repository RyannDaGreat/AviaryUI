import "iconify-icon";
import {addCollection} from "iconify-icon";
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

// Bundled icons, no runtime Iconify API requests: the full set while developing, the used subset in the build
// (src/icons.json, written by tools/icons.mjs at every build start).
addCollection(import.meta.env.DEV ? (await import("@iconify-json/mdi/icons.json")).default : (await import("./icons.json")).default);
const target = document.getElementById("app");
const gallery = new URLSearchParams(location.search).has("gallery");  // dev-only kit gallery, for auditing the kit copy
if (gallery && import.meta.env.DEV) import("./dev/Gallery.svelte").then(({default: Gallery}) => mount(Gallery, {target}));
else mount(App, {target});
immediateTooltips();
