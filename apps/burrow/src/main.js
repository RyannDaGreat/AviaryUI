import "iconify-icon";
import {addCollection} from "iconify-icon";
import icons from "./icons.json";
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

addCollection(icons);  // only the icons the source uses: no runtime Iconify API requests
const params = new URLSearchParams(location.search);
const root = document.getElementById("app");

if (params.get("view") === "rendertest") {
  import("./dev/rendertest.js").then(m => m.run(root));
} else {
  import("./ui/boot.js").then(m => m.boot(root));
}
immediateTooltips();
