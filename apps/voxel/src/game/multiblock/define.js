/**
 * Defines multiblock kinds: one item that spans several cells (doors, beds, big tables, tall lamps, gates, garage doors).
 * `defineMultiblock` is called while blocks.js is evaluated; it appends one block per (part, facing, state) and one item block per kind.
 * Everything that must survive a save, a chunk generated in a worker and a multiplayer edit lives in the block id: part, facing, variant, open.
 *
 * This file must not import blocks.js (blocks.js imports it). The tables it fills are read by `multiblock/manager.js` at run time.
 * The spec format is documented in agents/.scratchpad/voxel2/changes2.md under "multiblock".
 */
import {CELL, FACE_KEYS, boxCorners, cellOfPart, localBox, mirrorMotion, mirrorPiece, movePiece, sliceBox, turnCellBox, worldFaces} from "./geometry.js";

/** @type {Map<string, object>} kind key to kind */
export const KINDS = new Map();
/** @type {Array<object|undefined>} block id to {kind, part, pi, facing, variant, open}; filled as the blocks are defined */
const PART_INFO = [];
/** Seconds a door-like kind takes to open or close when its spec gives no `duration`. */
export const DEFAULT_DURATION = 0.25;

/** Query. What a block id is in a multiblock: null or {kind: key, part: [i, j, m], pi, facing, variant, open}. */
export const multiblockInfo = id => PART_INFO[id] ?? null;

/**
 * Query. Whether a block id is a part of a construct that moves (a door, a gate, a hatch): the test of the Frontier bodies' `doorAt` (a walker opens it) on a bare block grid with no multiblock manager.
 * @param {number} id @returns {boolean}
 * @example isMovingPart(0) // false (air)
 * @example isMovingPart(blocks.find(b => b.key.startsWith("door_oak:")).id) // true (a part of an oak door)
 */
export const isMovingPart = id => { const info = multiblockInfo(id); return !!info && !!KINDS.get(info.kind).moves; };
/** Query. A kind by key; throws for an unknown key. */
export function kindOf(key) {
  const k = KINDS.get(key);
  if (!k) throw new Error(`unknown multiblock kind ${key}`);
  return k;
}

/** Pure function. Index of part (i, j, m) in a kind's part list. @example partIndex([2, 2, 1], 1, 1, 0) // 3 */
export const partIndex = (size, i, j, m) => (m * size[1] + j) * size[0] + i;

/**
 * Pure function. The six tile names of one box slice from a face spec.
 *
 * @param {string|object} spec - a name for all six faces, or an object (keys front back left right top bottom; groups sides, faces; all); a value is a name,
 *   an array indexed by row j, or (i, j, m) => name
 * @param {number[]} cell - [i, j, m] of the slice in the definition frame
 * @returns {string[]} six names in face order (+x -x +y -y +z -z)
 *
 * @example faceNames("oak", [0, 0, 0]) // ["oak", "oak", "oak", "oak", "oak", "oak"]
 * @example faceNames({front: ["lo", "hi"], all: "edge"}, [0, 1, 0])[5] // "hi"
 */
export function faceNames(spec, cell) {
  const pick = v => (typeof v === "function" ? v(...cell) : Array.isArray(v) ? v[Math.min(cell[1], v.length - 1)] : v);
  if (typeof spec === "string") return Array(6).fill(spec);
  const group = {front: "faces", back: "faces", left: "sides", right: "sides", top: "sides", bottom: "sides"};
  return FACE_KEYS.map(key => {
    const v = spec[key] ?? spec[group[key]] ?? spec.all;
    if (v === undefined) throw new Error(`multiblock box has no tile for its ${key} face`);
    return pick(v);
  });
}

/**
 * Pure function. The pieces of one element for one variant: boxes cut at the cell borders, with faces and handle, mirrored for variant 1.
 *
 * @param {object} el - element {boxes, motion, handle, entityOnly}
 * @param {number} variant - 0 as written, 1 mirrored (hinge on the other side)
 * @param {number} width16 - footprint width in 16ths
 * @returns {Array<{b: number[], faces: string[], handle: number[], collide: boolean, light: number}>}
 */
function piecesOf(el, variant, width16) {
  const handle = el.handle === undefined ? [0, 0, 0] : typeof el.handle === "number" ? [el.handle, 0, 0] : el.handle;
  const out = [];
  for (const box of el.boxes) {
    for (const slice of sliceBox(box.b)) {
      let piece = {b: slice.b, whole: box.b, faces: faceNames(box.faces, slice.cell), handle, collide: !box.noCollide, light: box.light ?? 0};
      if (variant === 1) piece = mirrorPiece(piece, width16);
      out.push(piece);
    }
  }
  return out;
}

/**
 * Command. Defines a multiblock kind and appends its blocks to the registry.
 *
 * @param {{def: Function, registerTile: Function, faceTileNames: Function}} api - blocks.js helpers
 * @param {object} spec - see changes2.md "multiblock"
 * @returns {object} the kind (also in `KINDS`)
 */
export function defineMultiblock(api, spec) {
  const {def, registerTile} = api;
  if (KINDS.has(spec.key)) throw new Error(`duplicate multiblock kind ${spec.key}`);
  const [w, h, d] = spec.size;
  if (![w, h, d].every(n => Number.isInteger(n) && n >= 1)) throw new Error(`${spec.key}: size must be whole cells`);
  const inMask = (i, j, m) => !spec.cells || spec.cells(i, j, m);
  if (!inMask(0, 0, 0)) throw new Error(`${spec.key}: part (0, 0, 0) must be inside the footprint (it is the anchor)`);
  const variants = spec.variants ?? (spec.mirror ? 2 : 1);
  const elements = spec.elements.map(e => ({...e}));
  const moves = elements.some(e => e.motion && e.motion.type !== "spin");
  const kind = {
    key: spec.key, name: spec.name, spec, size: [w, h, d], variants, moves, spins: elements.some(e => e.motion?.type === "spin"),
    duration: spec.duration ?? DEFAULT_DURATION, sfx: spec.sfx ?? null, pair: !!spec.pair, auto: spec.auto ?? null, item: spec.item ?? spec.key,
    parts: [], base: [], ids: [], itemId: -1,
  };
  for (let m = 0; m < d; m++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (inMask(i, j, m)) kind.parts.push({i, j, m, pi: partIndex(kind.size, i, j, m)});
  const slotOfPi = new Map(kind.parts.map((p, n) => [p.pi, n]));
  const color = spec.color ?? "#808080";
  const layerOf = name => registerTile(name, spec.tileColors?.[name] ?? color);

  // pieces per variant at the base pose, with the motion of their element (mirrored with the variant)
  for (let v = 0; v < variants; v++) {
    kind.base[v] = elements.flatMap((el, ei) => {
      const motion = v === 1 ? mirrorMotion(el.motion ?? null, w * CELL) : el.motion ?? null;
      return piecesOf(el, v, w * CELL).map(p => ({...p, element: ei, motion, entityOnly: !!el.entityOnly}));
    });
    for (const p of kind.base[v]) for (const c of boxCorners(p.b)) {
      if (c.some((x, k) => x < -1e-4 || x > [w, h, d][k] * CELL + 1e-4)) throw new Error(`${spec.key}: a box leaves the footprint`);
    }
  }
  kind.layerOf = layerOf;
  // tiles of entity-only pieces (revolving wings) appear in no block, so register every tile of every piece for every facing here
  for (const pieces of kind.base) for (const p of pieces) for (let f = 0; f < 4; f++) worldFaces(p.faces, p.handle, f).forEach(n => layerOf(n));

  /** Pure function. Boxes (cell-local, turned for facing f, with tile layers) and collision boxes of every part for one variant and open state. */
  const modelOf = (v, open, f) => {
    const perPart = new Map(kind.parts.map(p => [p.pi, {boxes: [], collide: [], light: 0}]));
    for (const piece of kind.base[v]) {
      if (piece.entityOnly) continue;
      const moved = open ? movePiece(piece, piece.motion) : piece;
      if (moved.b[4] - moved.b[1] < 1e-4) continue; // a rolled up part that left nothing in this cell
      for (const slice of sliceBox(moved.b)) {
        const [i, j, m] = slice.cell, pi = partIndex(kind.size, i, j, m);
        if (!perPart.has(pi)) throw new Error(`${spec.key}: a box of an element lies outside the footprint mask at cell ${i},${j},${m}`);
        const names = worldFaces(moved.faces, moved.handle, f), turned = turnCellBox(localBox(slice.b, slice.cell), (4 - f) % 4);
        const entry = perPart.get(pi);
        const model = [...turned.box, names.map(n => layerOf(n))];
        if (entry.boxes.some(other => other.join("|") === model.join("|"))) continue; // two pieces that coincide (a slid leaf over a filler) draw once
        entry.boxes.push(model);
        if (piece.collide) entry.collide.push(turned.box);
        entry.light = Math.max(entry.light, piece.light);
      }
    }
    return perPart;
  };

  const alpha = spec.alpha ?? null;
  const base = {
    hardness: spec.hardness ?? 1, tool: spec.tool ?? "axe", sound: spec.sound ?? "wood", cat: spec.cat ?? "build", color,
    desc: spec.desc, late: true, ...(spec.flags ?? {}), // late: items.js leaves the block item to nature/items.js, so no older item id moves
  };
  const iconTile = spec.iconTile ?? kind.base[0].flatMap(p => p.faces).find(Boolean)?.replace("*", "a");
  if (!iconTile) throw new Error(`${spec.key}: no tile found for the icon`);

  // the item block: the whole model squeezed into one cell (icon, hand, drop); never placed
  {
    const scale = CELL / Math.max(w, h, d) / CELL, lift = [(1 - w * scale) / 2 * CELL, 0, (1 - d * scale) / 2 * CELL];
    const boxes = kind.base[0].filter(p => !p.entityOnly).map(p => {
      const s = [0, 1, 2].map(k => p.b[k] * scale + lift[k]).concat([0, 1, 2].map(k => p.b[k + 3] * scale + lift[k]));
      return [...s, worldFaces(p.faces, p.handle, 0).map(n => layerOf(n))];
    });
    kind.itemId = def(spec.key, spec.name, iconTile, {
      ...base, shape: "box", boxes, solid: false, opaque: false, alpha, lightBlock: 0, mbItem: spec.key, place: "mb", item: kind.item, noItem: spec.ownItem || (spec.item !== undefined && spec.item !== spec.key), // ownItem: the kind registers its item itself, last in items.js, so no saved item id moves
    });
  }

  // one block per (part, facing, state)
  const stateCount = variants * (moves ? 2 : 1);
  for (let s = 0; s < stateCount; s++) {
    const v = moves ? s >> 1 : s, open = moves ? s & 1 : 0;
    kind.ids[s] = [];
    for (let f = 0; f < 4; f++) {
      kind.ids[s][f] = [];
      const model = modelOf(v, open, f);
      for (const p of kind.parts) {
        const entry = model.get(p.pi), flags = spec.partFlags?.(p.i, p.j, p.m) ?? {};
        const full = entry.boxes.length === 1 && entry.boxes[0].slice(0, 6).join() === "0,0,0,16,16,16" && !alpha;
        const o = {
          ...base, shape: "box", boxes: entry.boxes, solid: entry.collide.length > 0, collide: entry.collide.length ? entry.collide : null, opaque: full, alpha,
          light: Math.max(spec.light ?? 0, entry.light), noItem: true, item: kind.item, ...flags,
        };
        if (spec.attach === "floor" && p.j === 0) o.attached = "floor";
        if (spec.attach === "ceiling" && p.j === h - 1) o.attached = "ceiling";
        if (spec.attach === "wall" && p.m === d - 1) { o.attached = "wall"; o.facing = f; }
        if (!full && entry.boxes.length) o.lightBlock = 0;
        const id = def(`${spec.key}:${p.i}.${p.j}.${p.m}:${f}:${s}`, spec.name, iconTile, o);
        kind.ids[s][f][slotOfPi.get(p.pi)] = id;
        PART_INFO[id] = {kind: spec.key, part: [p.i, p.j, p.m], pi: p.pi, slot: slotOfPi.get(p.pi), facing: f, variant: v, open};
      }
    }
  }
  KINDS.set(spec.key, kind);
  return kind;
}

/**
 * Pure function. Block id of one part of a kind.
 *
 * @param {object} kind
 * @param {number} slot - index into `kind.parts`
 * @param {number} facing
 * @param {number} variant
 * @param {number} open - 0 or 1 (always 0 for kinds that do not move)
 */
export function idOf(kind, slot, facing, variant, open) {
  const s = kind.moves ? variant * 2 + open : variant;
  return kind.ids[s][facing][slot];
}

/**
 * Pure function. Every cell a construct takes and the block id to write there.
 *
 * @param {object|string} kind - kind or key
 * @param {number} x @param {number} y @param {number} z - world cell of part (0, 0, 0)
 * @param {number} facing - world facing the front points to
 * @param {number} [variant] - 0 or 1 (hinge side)
 * @param {number} [open] - 0 closed, 1 open
 * @returns {Array<[number, number, number, number]>} [x, y, z, id]
 */
export function partsOf(kind, x, y, z, facing, variant = 0, open = 0) {
  const k = typeof kind === "string" ? kindOf(kind) : kind;
  return k.parts.map((p, slot) => [...cellOfPart([x, y, z], facing, [p.i, p.j, p.m]), idOf(k, slot, facing, variant, k.moves ? open : 0)]);
}
