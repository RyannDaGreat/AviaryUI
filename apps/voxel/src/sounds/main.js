import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "virtual:mdi-used";
import pixelIcons from "../ui/pixel-icons.json";
import "../aviary/themes/themes-base.css";
import "../aviary/themes/nocturne.css";
import "../aviary/themes/whiteboard.css";
import "../aviary/themes/graphite.css";
import "../aviary/themes/tide.css";
import "../aviary/themes/sandstone.css";
import "../aviary/themes/loam.css";
import "../aviary/base.css";
import "../aviary/bar/bar.css";
import "../ui/voxel.css";
import "./sounds.css";
import {mount} from "svelte";
import {immediateTooltips} from "../aviary/javascript/tooltips.js";
import Sounds from "./Sounds.svelte";
import {THEME_KEY} from "./view.js";

/** The page's own look: the game's colour family, dark or light as the viewer last chose, else as the system prefers. */
const FAMILY = "loam";

/**
 * Query (reads storage and the system setting). The theme to start with. A browser that blocks storage gets the system setting; the
 * reason goes to the console.
 *
 * @returns {"dark"|"light"}
 */
function startTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch (err) {
    console.error("Sound listing: the saved theme could not be read", err);
  }
  return matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

Object.assign(document.documentElement.dataset, {family: FAMILY, theme: startTheme(), uiScale: "2"});
addCollection(mdi);
addCollection(pixelIcons);
mount(Sounds, {target: document.getElementById("app")});
immediateTooltips();
