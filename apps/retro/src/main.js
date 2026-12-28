import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "./chrome/mdi-subset.json";  // only the icons the chrome uses (scripts/mdi-subset.mjs)
import "@fontsource/vt323";
import "./fonts/fonts.css";  // the systems' pixel fonts (scripts/build-fonts.mjs) and Floe XB Sans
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
import {mount} from "svelte";
import App from "./App.svelte";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests
const target = document.getElementById("app");
const gallery = import.meta.env.DEV && new URLSearchParams(location.search).has("gallery");  // dev only: the kit gallery, for checks/
if (gallery) import("./dev/Gallery.svelte").then(module => mount(module.default, {target}));
else mount(App, {target});
immediateTooltips();
