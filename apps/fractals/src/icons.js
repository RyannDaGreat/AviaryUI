import {addIcon} from "iconify-icon";
import {ICONS, WIDTH, HEIGHT} from "./icon-data.js";

/** Command. Registers every bundled icon with iconify-icon under the "mdi:" prefix. No network request is ever made. */
export function addIcons() {
  for (const [name, data] of Object.entries(ICONS)) addIcon(`mdi:${name}`, {width: WIDTH, height: HEIGHT, ...data});
}
