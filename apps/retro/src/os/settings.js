/*
  Per-skin settings, stored in the disk image (disk.settings[skin]) so a saved disk keeps its desktop look.
  The control panel edits these; shells and the screen read them.

    wallpaper   {id, mode: "center"|"tile"|"stretch", image?: path}  id names a built-in wallpaper (wallpapers.js),
                "none" shows the plain desktop colour, "image" shows the picture file at `image`
    scheme      colour scheme id (schemes.js); `colors` overrides single tokens of it ({"--r-desktop": "#336699"})
    screen      {w, h} resolution, or null for the skin's default
    sounds      system sounds on or off
    dragFull    show window contents while dragging (false: drag an outline)
    screensaver {id, minutes}  id "none" turns it off
    clock24     24-hour clock in the tray / menu bar
    user        the account name shown at log-in and in menus
*/
import {SKINS} from "./skins.js";

/**
 * Near-pure function (new object each call). Factory settings for a skin.
 *
 * Examples:
 *   defaultSettings("pebble").wallpaper.id // "pebble-dither"
 *   defaultSettings("floe95").screen       // null
 */
export function defaultSettings(skin) {
  const wallpapers = {floe95: "floe-teal", floe98: "floe-shelf", pebble: "pebble-dither", floexb: "xb-glacier-bay"};
  return {
    wallpaper: {id: wallpapers[skin], mode: "stretch"},
    scheme: "default",
    colors: {},
    screen: null,
    sounds: true,
    dragFull: SKINS[skin].dragFull,
    screensaver: {id: "none", minutes: 5},
    clock24: false,
    user: "Pat",
  };
}
