/*
  The simulated systems. Every name here is original; each one is described by its period style, never by a real
  product name. A skin is a whole design: its shell (taskbar or menu bar), title bars, controls, fonts, sounds and boot.

  Fields:
    id          key used everywhere (data-skin on the screen root, disk.volumes[id], disk.settings[id])
    name        shown in the simulated system ("Floe 95")
    style       how the outer app describes it ("95-style desktop")
    era         year shown in the boot manager
    screen      default resolution {w, h}; the control panel may change it (settings.screen)
    shell       "taskbar" (bottom bar with a Begin button) or "menubar" (global menu bar at the top)
    insets      screen edges the shell covers, so maximized windows fill the rest
    path        how paths show: {drive} or {volume} (see vfs.displayPath)
    dragFull    default for "show window contents while dragging" (false draws an outline, as the period did)
*/

export const SKINS = {
  floe95: {
    id: "floe95", name: "Floe 95", style: "95-style desktop", era: "1995",
    screen: {w: 800, h: 600}, shell: "taskbar", insets: {top: 0, right: 0, bottom: 28, left: 0},
    path: {drive: "C:"}, dragFull: false,
  },
  floe98: {
    id: "floe98", name: "Floe 98", style: "98-style desktop", era: "1998",
    screen: {w: 800, h: 600}, shell: "taskbar", insets: {top: 0, right: 0, bottom: 28, left: 0},
    path: {drive: "C:"}, dragFull: false,
  },
  pebble: {
    id: "pebble", name: "Pebble System 7", style: "classic-Mac-style desktop", era: "1993",
    screen: {w: 640, h: 480}, shell: "menubar", insets: {top: 20, right: 0, bottom: 0, left: 0},
    path: {volume: "Pebble HD"}, dragFull: false,
  },
  floexb: {
    id: "floexb", name: "Floe XB", style: "2000s-style desktop", era: "2001",
    screen: {w: 1024, h: 768}, shell: "taskbar", insets: {top: 0, right: 0, bottom: 30, left: 0},
    path: {drive: "C:"}, dragFull: true,
  },
};

export const SKIN_IDS = Object.keys(SKINS);

/** Resolutions the display settings offer (the period's common modes). */
export const RESOLUTIONS = [{w: 640, h: 480}, {w: 800, h: 600}, {w: 1024, h: 768}];
