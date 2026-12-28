/* Entity types: things placed on the grid that move, react or mark a place. A placed entity is a plain object
   {id, type, x, y, ...props} with x, y in tiles (the tile its bottom-left sits in). Each type lists its editable props;
   the inspector builds its fields from them, so a new prop needs no UI code.
   SEMANTIC BINDING: entity-types (art.js sprites, engine.js behaviours, demos/*.js) */

import {TILE, ENEMY_GRAVITY} from "./constants.js";

export const KEY_COLORS = ["gold", "teal", "rose", "violet"];

/*
 * The two maxes that stay, with their reason. physics.js moves a body at most one tile per step and checks only the tile at its leading edge, so a body
 * that moves TILE px or more in one step can pass through a wall (tunnelling).
 *  - A hopper leaves the ground at sqrt(2 * ENEMY_GRAVITY * height * TILE) px per step: under TILE while height < TILE / (2 * ENEMY_GRAVITY) = 26.7 tiles.
 *  - A platform follows offset = range * (1 - cos(phase)) / 2 with a period of 2 * range / speed steps, so its fastest step is pi / 2 * speed px: under TILE
 *    while speed < 2 * TILE / pi = 10.19. (Rounded down to the prop's step of 0.25.)
 */
const HOPPER_MAX_HEIGHT = Math.floor(TILE / (2 * ENEMY_GRAVITY));
const PLATFORM_MAX_SPEED = Math.floor(4 * 2 * TILE / Math.PI) / 4;

/** Prop schemas: number {min, max?, step}, choice {options}, toggle, text. A number prop with no max has none; a min is where the prop stops meaning anything (0 wide). Hop height and platform speed keep a max (see HOPPER_MAX_HEIGHT and PLATFORM_MAX_SPEED). */
const DIR = {key: "dir", label: "Facing", kind: "choice", options: ["left", "right"], default: "left"};
const COLOR = {key: "color", label: "Colour", kind: "choice", options: KEY_COLORS, default: "gold"};

export const ENTITY_TYPES = [
  {type: "start", label: "Start", group: "Markers", w: 1, h: 1, unique: true, props: []},
  {type: "goal", label: "Goal igloo", group: "Markers", w: 2, h: 2, unique: true, props: []},
  {type: "checkpoint", label: "Checkpoint", group: "Markers", w: 1, h: 2, props: []},
  {type: "sign", label: "Sign", group: "Markers", w: 1, h: 1, props: [{key: "text", label: "Text", kind: "text", default: "Hello!"}]},

  {type: "herring", label: "Herring (grow)", group: "Power-ups", w: 1, h: 1, props: []},
  {type: "frost", label: "Frost charm (snowballs)", group: "Power-ups", w: 1, h: 1, props: []},
  {type: "wing", label: "Wing charm (double jump)", group: "Power-ups", w: 1, h: 1, props: []},
  {type: "shard", label: "Aurora shard (invincible)", group: "Power-ups", w: 1, h: 1, props: []},
  {type: "gem", label: "Star gem (bonus)", group: "Power-ups", w: 1, h: 1, props: []},

  {type: "waddler", label: "Waddler seal", group: "Enemies", w: 1, h: 1, props: [DIR, {key: "ledges", label: "Turns at ledges", kind: "toggle", default: false}]},
  {type: "spikeback", label: "Spikeback urchin", group: "Enemies", w: 1, h: 1, props: [DIR]},
  {type: "hopper", label: "Hopper hare", group: "Enemies", w: 1, h: 1, props: [DIR, {key: "height", label: "Hop height", kind: "number", min: 1, max: HOPPER_MAX_HEIGHT, step: 1, default: 3}]},
  {type: "flutter", label: "Flutter puffin", group: "Enemies", w: 1, h: 1, props: [{key: "axis", label: "Flies", kind: "choice", options: ["x", "y"], default: "x"}, {key: "range", label: "Range", kind: "number", min: 1, step: 1, default: 4}]},
  {type: "icicle", label: "Falling icicle", group: "Enemies", w: 1, h: 1, props: []},
  {type: "cannon", label: "Snow cannon", group: "Enemies", w: 1, h: 1, props: [DIR, {key: "interval", label: "Seconds", kind: "number", min: 1, step: 0.5, default: 3}]},
  {type: "charger", label: "Charger walrus", group: "Enemies", w: 2, h: 2, props: [DIR]},

  {type: "spring", label: "Spring", group: "Gadgets", w: 1, h: 1, props: [{key: "power", label: "Power", kind: "choice", options: ["normal", "super"], default: "normal"}]},
  {type: "platform", label: "Moving platform", group: "Gadgets", w: 3, h: 1, props: [
    {key: "width", label: "Width", kind: "number", min: 1, step: 1, default: 3},
    {key: "axis", label: "Moves", kind: "choice", options: ["x", "y"], default: "x"},
    {key: "range", label: "Range", kind: "number", min: 1, step: 1, default: 4},
    {key: "speed", label: "Speed", kind: "number", min: 0.25, max: PLATFORM_MAX_SPEED, step: 0.25, default: 1},
  ]},
  {type: "key", label: "Key", group: "Gadgets", w: 1, h: 1, props: [COLOR]},
  {type: "door", label: "Locked door", group: "Gadgets", w: 1, h: 2, props: [COLOR]},
];

export const ENTITY_BY_TYPE = Object.fromEntries(ENTITY_TYPES.map(entry => [entry.type, entry]));
export const ENTITY_GROUPS = [...new Set(ENTITY_TYPES.map(entry => entry.group))];

/**
 * Pure function. A new placed entity of a type at a tile, with every prop at its default.
 *
 * @param {string} type - An ENTITY_TYPES type
 * @param {number} x - Tile column of its bottom-left tile
 * @param {number} y - Tile row of its bottom-left tile
 * @param {number} id - Unique id within the level
 * @returns {object}
 *
 * @example makeEntity("spring", 4, 10, 7) // {id: 7, type: "spring", x: 4, y: 10, power: "normal"}
 */
export function makeEntity(type, x, y, id) {
  const info = ENTITY_BY_TYPE[type];
  if (!info) throw new Error(`Unknown entity type "${type}"`);
  return {id, type, x, y, ...Object.fromEntries(info.props.map(prop => [prop.key, prop.default]))};
}

/**
 * Pure function. The tile rectangle an entity covers: its bottom-left tile is (x, y), it grows right and up.
 * A platform's width prop sets its width.
 *
 * @returns {{x: number, y: number, w: number, h: number}} - x, y: top-left tile; w, h in tiles
 *
 * @example entityRect({type: "door", x: 3, y: 9}) // {x: 3, y: 8, w: 1, h: 2}
 * @example entityRect({type: "platform", x: 1, y: 5, width: 4}) // {x: 1, y: 5, w: 4, h: 1}
 */
export function entityRect(entity) {
  const info = ENTITY_BY_TYPE[entity.type];
  const w = entity.type === "platform" ? entity.width : info.w;
  return {x: entity.x, y: entity.y - info.h + 1, w, h: info.h};
}
