/*
  The factory disk: one volume per system, pre-populated with demo documents, pictures, tunes and program shortcuts,
  plus each system's factory settings. Each family's computer looks lived-in, in its own period way.
*/
import {SKINS, SKIN_IDS} from "../os/skins.js";
import {defaultSettings} from "../os/settings.js";
import {mkdirNode, fileNode} from "../os/vfs.js";
import {TUNES} from "./tunes.js";
import {PICTURE_NAMES, picture, pictureOneBit} from "./pictures.js";
import {README, DOCUMENTS, POEM, TODO, RESUME} from "./documents.js";
import {WEB_PAGES} from "./web.js";

/** Pure function. A program shortcut file. Example: shortcut("Calculator", "calc").name // "Calculator.app" */
function shortcut(label, appId) {
  return fileNode(`${label}.app`, appId);
}

/** Near-pure function (paints pictures). Every demo picture, colour or one-bit. */
function pictures(oneBit) {
  return PICTURE_NAMES.map(name => fileNode(name, oneBit ? pictureOneBit(name) : picture(name)));
}

/** Pure function. The /Music folder: every tune. */
function music() {
  return mkdirNode("Music", Object.entries(TUNES).map(([name, text]) => fileNode(name, text)));
}

/** Pure function. The /Web folder Waddle Navigator reads its offline pages from. */
function web() {
  return mkdirNode("Web", Object.entries(WEB_PAGES).map(([name, html]) => fileNode(name, html)));
}

/** Pure function. The documents every Floe family keeps. */
function floeDocuments(extra = []) {
  return mkdirNode("Documents", [...Object.entries(DOCUMENTS).map(([name, text]) => fileNode(name, text)), ...extra]);
}

/** Near-pure function (paints pictures). Volumes per system. */
const VOLUMES = {
  floe95: () => mkdirNode("", [
    mkdirNode("Desktop", [
      fileNode("Read Me.txt", README(SKINS.floe95.name)),
      shortcut("Crevasse", "crevasse"),
      shortcut("Tune Player", "player"),
      shortcut("Doodle", "doodle"),
    ]),
    floeDocuments(),
    mkdirNode("Pictures", pictures(false)),
    music(),
    mkdirNode("Games", [shortcut("Crevasse", "crevasse"), shortcut("Toboggan", "toboggan"), shortcut("Patience", "patience")]),
    web(),
  ]),
  floe98: () => mkdirNode("", [
    mkdirNode("Desktop", [
      fileNode("Read Me.txt", README(SKINS.floe98.name)),
      shortcut("Waddle Navigator", "navigator"),
      shortcut("Floe Prompt", "prompt"),
      shortcut("Patience", "patience"),
      shortcut("Toboggan", "toboggan"),
    ]),
    floeDocuments([fileNode("To Do.txt", TODO)]),
    mkdirNode("Pictures", pictures(false)),
    music(),
    mkdirNode("Games", [shortcut("Crevasse", "crevasse"), shortcut("Toboggan", "toboggan"), shortcut("Patience", "patience")]),
    web(),
  ]),
  pebble: () => mkdirNode("", [
    mkdirNode("Desktop", [
      fileNode("Read Me.txt", README(SKINS.pebble.name)),
      mkdirNode("Games", [shortcut("Crevasse", "crevasse"), shortcut("Toboggan", "toboggan"), shortcut("Patience", "patience")]),
      mkdirNode("Art Studio", [shortcut("PebblePaint", "doodle"), ...pictures(true).slice(0, 3)]),
    ]),
    mkdirNode("Documents", [fileNode("Ode to the Ice.txt", POEM), fileNode("To Do.txt", TODO), fileNode("Letter to Grandma.txt", DOCUMENTS["Letter to Grandma.txt"])]),
    mkdirNode("Pictures", pictures(true)),
    music(),
    mkdirNode("Applications", [shortcut("ScribbleText", "jotter"), shortcut("PebblePaint", "doodle"), shortcut("Calculator", "calc"), shortcut("Tune Player", "player"), shortcut("Waddle Navigator", "navigator")]),
    web(),
  ]),
  floexb: () => mkdirNode("", [
    mkdirNode("Desktop", [
      fileNode("Read Me.txt", README(SKINS.floexb.name)),
      shortcut("Waddle Navigator", "navigator"),
      shortcut("Tune Player", "player"),
      shortcut("Toboggan", "toboggan"),
      mkdirNode("Holiday Photos", pictures(false).slice(0, 4)),
    ]),
    floeDocuments([fileNode("Resume.txt", RESUME), fileNode("To Do.txt", TODO)]),
    mkdirNode("Pictures", pictures(false)),
    music(),
    mkdirNode("Games", [shortcut("Crevasse", "crevasse"), shortcut("Toboggan", "toboggan"), shortcut("Patience", "patience")]),
    web(),
  ]),
};

/**
 * Near-pure function (paints pictures, reads the clock for file dates). A fresh factory disk {volumes, settings}.
 *
 * Examples:
 *   factoryDisk().volumes.floe95.kind // "dir"
 */
export function factoryDisk() {
  const volumes = {}, settings = {};
  for (const skin of SKIN_IDS) {
    volumes[skin] = VOLUMES[skin]();
    settings[skin] = defaultSettings(skin);
  }
  return {volumes, settings};
}
