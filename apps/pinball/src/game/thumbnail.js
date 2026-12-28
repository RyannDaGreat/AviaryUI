/*
  Table pictures for the table chooser: the painted playfield with every insert lit, drawn once into a small canvas.
*/
import {World} from "./physics.js";
import {TableRenderer} from "./render.js";

const THUMB_HEIGHT = 360;  // pixels; the chooser shows it smaller, so it stays sharp on dense screens
const cache = new Map();

/**
 * Command. A data URL picture of a table (cached by table id and name).
 * @param {object} raw  a table
 * @returns {string} PNG data URL
 */
export function thumbnail(raw) {
  const key = `${raw.id}|${raw.name}|${raw.parts?.length}`;
  if (cache.has(key)) return cache.get(key);
  const world = new World(raw);
  const renderer = new TableRenderer(world);
  const scale = THUMB_HEIGHT / world.table.height;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(world.table.width * scale);
  canvas.height = THUMB_HEIGHT;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  renderer.draw(ctx, {lights: new Map(), time: 0.2, scale, lightOverride: () => "on"});
  const url = canvas.toDataURL("image/png");
  cache.set(key, url);
  return url;
}
