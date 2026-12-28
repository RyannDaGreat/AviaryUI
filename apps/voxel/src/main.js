import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "virtual:mdi-used";
import pixelIcons from "./ui/pixel-icons.json";
import "./aviary/themes/themes-base.css";
import "./aviary/themes/nocturne.css";
import "./aviary/themes/whiteboard.css";
import "./aviary/themes/graphite.css";
import "./aviary/themes/tide.css";
import "./aviary/themes/sandstone.css";
import "./aviary/themes/loam.css";
import "./aviary/base.css";
import "./aviary/bar/bar.css";
import "./ui/voxel.css";
import "./ui/vignettes.css";
import "./ui/signs.css";
import {mount} from "svelte";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";
import App from "./ui/App.svelte";
import {startHangWatch} from "./game/hangwatch/index.js";
import {VERSION} from "./version.js";

startHangWatch(VERSION); // first: a freeze while the page starts is caught too

addCollection(mdi);
addCollection(pixelIcons);  // the pixel twins replace the mdi icons of the same names (kit and game code keep their names)
const app = mount(App, {target: document.getElementById("app")});
immediateTooltips();
export default app;
