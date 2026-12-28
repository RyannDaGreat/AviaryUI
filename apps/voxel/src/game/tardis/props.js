/**
 * Prop kinds of the Tardis (registered in finds/propkinds.js): the words and the flashing lamp of the outside box (`tardis_box`), and the moving light in the glass column of the console (`tardis_rotor`).
 * Blocks carry no letters, so the signs are pixel-painted nearest-neighbour textures on one merged mesh (four "CALL BOX" boards: one draw call), and the lamp is a second small mesh that flashes between two pixel textures.
 * Both follow the prop rules of finds/propkinds.js: built only near the player, `update(clock, dt, env)` every frame, `dispose` frees what is not a geometry.
 */
import * as THREE from "three";
import {LARGE, LARGE_SIGN, LARGE_LAMP} from "./box.js";
import {textPixels, leafArt, LEAF, LEAF_COLOURS} from "./pixels.js";

/** Distance from the player (blocks) within which each kind exists. */
export const BOX_RADIUS = 90, ROTOR_RADIUS = 60, SCREEN_RADIUS = 40;
/** Pixels per block: the game's tile size, so a pixel of a texture here is the same size as a pixel of a block's tile. */
const PX = 16;
/** Colours: the sign's letters, the lamp lit and dim, and the body blue of a leaf's edges and back. */
const LETTERS = "#f4f4ea", LAMP_ON = ["#fff4c0", "#ffe27a"], LAMP_DIM = ["#c99a3a", "#a87a28"], LEAF_EDGE = "#0f3f95";
/** The lamp flashes between lit and dim, with no blend (a hard step), this many times a second. */
const LAMP_HZ = 0.8;
/**
 * What each kind of box looks like to the props, in sixteenths of its footprint (front face drawn facing north: front is z 0): footprint width and depth, the sign board (across u0..u1, up y0..y1, how far
 * back its front stands) and the words on it, and the box the lamp's pulse covers. The large box's numbers come from box.js, so the model and the words stay on the same pixels.
 */
const LOOKS = {
  tardis: {w: 16, d: 16, sign: {u: [2, 14], y: [34, 40], plane: 0, lines: ["BOX"]}, lamp: [6, 47, 6, 10, 48, 10]},
  tardis_large: {w: LARGE.w, d: LARGE.w, sign: {u: LARGE_SIGN.u, y: LARGE_SIGN.y, plane: LARGE_SIGN.z, lines: ["CALL", "BOX"]}, lamp: LARGE_LAMP.prop},
};

/** Pure function. The yaw (radians) that turns a model facing -z to face world facing 0 n, 1 e, 2 s, 3 w. @example yawOfFacing(1) // -1.5707963267948966 */
const yawOfFacing = f => -f * Math.PI / 2;

/**
 * Command. A texture painted one pixel at a time from a list of lit pixels or rows of colour keys: a canvas of exactly w x h pixels, nearest-neighbour in both directions, no mipmaps, so nothing is
 * ever smoothed. `paint(ctx)` draws with fillRect of whole pixels only.
 *
 * @param {number} w @param {number} h - size in pixels
 * @param {(ctx: CanvasRenderingContext2D) => void} paint
 * @returns {THREE.CanvasTexture}
 */
function pixelTexture(w, h, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  paint(canvas.getContext("2d"));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.NearestFilter; texture.generateMipmaps = false;
  return texture;
}

/** Command. A leaf's picture (pixels.js leafArt) as a texture, 1 canvas pixel per leaf pixel. */
function leafTexture(handleRight) {
  const art = leafArt(handleRight);
  return pixelTexture(LEAF.w, LEAF.h, ctx => art.forEach((row, y) => [...row].forEach((key, x) => { ctx.fillStyle = LEAF_COLOURS[key]; ctx.fillRect(x, y, 1, 1); })));
}

/**
 * Command. The two leaves of a door, hinged at the outer edges, in a frame whose front is on -z and whose middle is at the origin (x across, y up from the sill). They are 7 by 30 pixels each (so two fill
 * the doorway), 1 pixel thick, and stand against the door plane, so shut they hide the opening, and swing outward (toward -z) as `door.angle` grows. `door` is the Door (door.js) the manager or the console
 * runtime steps. Every number is a whole pixel; the pictures are painted pixel by pixel (pixels.js) with nearest-neighbour filtering.
 *
 * @param {{angle: number}} door
 * @returns {{group: THREE.Group, material: THREE.Material, update: Function, dispose: Function}}
 */
export function makeDoorLeaves(door) {
  const w = LEAF.w / PX, h = LEAF.h / PX, t = 1 / PX, textures = [leafTexture(true), leafTexture(false)];
  const edge = new THREE.MeshBasicMaterial({color: LEAF_EDGE}), faces = textures.map(map => new THREE.MeshBasicMaterial({map}));
  const geometry = new THREE.BoxGeometry(w, h, t), group = new THREE.Group(), hinges = [];
  [1, -1].forEach((side, i) => { // +x is the viewer's left: that leaf is hinged at +x, its free edge toward the middle; the picture's handle is on the free edge
    const hinge = new THREE.Group(), leaf = new THREE.Mesh(geometry, [edge, edge, edge, edge, edge, faces[i]]); // BoxGeometry's groups: +x, -x, +y, -y, +z, -z (the front, toward -z, is the last)
    hinge.position.set(side * w, h / 2, -t / 2);
    leaf.position.x = -side * w / 2;
    hinge.add(leaf); group.add(hinge); hinges.push([hinge, side]);
  });
  return {
    group, material: faces[0],
    update() { const a = door?.angle ?? 0; for (const [hinge, side] of hinges) hinge.rotation.y = -side * a; },
    dispose() { textures.forEach(x => x.dispose()); edge.dispose(); faces.forEach(x => x.dispose()); geometry.dispose(); },
  };
}

/**
 * Pure function. The quads of the sign's words, in the box's own frame (front on -z, the middle of the footprint at the origin, base at y = 0): one on each of the four sides, a pixel proud of the board,
 * every corner on a whole pixel. Winding faces outward.
 *
 * @param {{w: number, d: number, sign: {u: number[], y: number[], plane: number}}} look - an entry of LOOKS
 * @returns {{positions: number[], uvs: number[], indices: number[]}}
 * @example signQuads(LOOKS.tardis).indices.length // 24 (four quads, two triangles each)
 * @example signQuads(LOOKS.tardis).positions.every(v => Number.isInteger(v * 16)) // true (on the pixel grid)
 */
export function signQuads(look) {
  const positions = [], uvs = [], indices = [], {sign} = look, w = (sign.u[1] - sign.u[0]) / PX, h = (sign.y[1] - sign.y[0]) / PX;
  const cx = ((sign.u[0] + sign.u[1]) / 2 - look.w / 2) / PX, cy = (sign.y[0] + sign.y[1]) / 2 / PX, z = (sign.plane - look.d / 2 - 1) / PX;
  for (let side = 0; side < 4; side++) {
    const c = Math.cos(-side * Math.PI / 2), s = Math.sin(-side * Math.PI / 2), base = positions.length / 3;
    // corners seen from outside the front: left-bottom has +x (the viewer looks toward +z, so their left is +x)
    for (const [dx, dy, u, v] of [[0.5, -0.5, 0, 0], [-0.5, -0.5, 1, 0], [-0.5, 0.5, 1, 1], [0.5, 0.5, 0, 1]]) {
      const x = cx + dx * w;
      positions.push(x * c + z * s, cy + dy * h, -x * s + z * c);
      uvs.push(u, v);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return {positions: positions.map(v => Math.round(v * PX * 1e6) / 1e6 / PX), uvs, indices};
}

/** Command. A texture of the sign's words: the board's pixel size, letters on transparent ground (pixels.js textPixels). */
function signTexture(look) {
  const w = look.sign.u[1] - look.sign.u[0], h = look.sign.y[1] - look.sign.y[0], lit = textPixels(look.sign.lines, w, h);
  return pixelTexture(w, h, ctx => { ctx.fillStyle = LETTERS; for (const [x, y] of lit) ctx.fillRect(x, y, 1, 1); });
}

/** Command. A 2 x 2 pixel texture of the lamp in one state: a lighter and a darker pixel in a checker. */
function lampTexture([light, dark]) {
  return pixelTexture(2, 2, ctx => { ctx.fillStyle = light; ctx.fillRect(0, 0, 2, 2); ctx.fillStyle = dark; ctx.fillRect(0, 0, 1, 1); ctx.fillRect(1, 1, 1, 1); });
}

/**
 * Command. The words, the door leaves and the lamp of a Tardis box. spec: {x, y, z (the anchor cell, base of the box), f (facing of the front: 0 n, 1 e, 2 s, 3 w), kind ("tardis" or "tardis_large"),
 * centre ({x, z}: the middle of the footprint, boxes.js centreOf), door (the Door)}. The lamp flashes with a hard step between two pixel textures (no fade, no blend); the words are drawn pixel by pixel.
 * @returns {{group: THREE.Group, update: Function, dispose: Function}}
 */
export function makeTardisBox(spec) {
  const look = LOOKS[spec.kind ?? "tardis"];
  if (!look) throw new Error(`tardis props: no look for the kind "${spec.kind}"`);
  const texture = signTexture(look), {positions, uvs, indices} = signQuads(look), geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const wordsMaterial = new THREE.MeshBasicMaterial({map: texture, transparent: true, alphaTest: 0.5, side: THREE.FrontSide}); // alphaTest: a pixel is there or it is not
  const lampOn = new THREE.MeshBasicMaterial({map: lampTexture(LAMP_ON)}), lampDim = new THREE.MeshBasicMaterial({map: lampTexture(LAMP_DIM)});
  const [x0, y0, z0, x1, y1, z1] = look.lamp, lamp = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) / PX, (y1 - y0) / PX, (z1 - z0) / PX), lampOn);
  lamp.position.set(((x0 + x1) / 2 - look.w / 2) / PX, (y0 + y1) / 2 / PX, ((z0 + z1) / 2 - look.d / 2) / PX);
  const group = new THREE.Group();
  group.position.set(spec.centre?.x ?? spec.x + 0.5, spec.y, spec.centre?.z ?? spec.z + 0.5);
  group.rotation.y = yawOfFacing(spec.f);
  group.add(new THREE.Mesh(geometry, wordsMaterial), lamp);
  const leaves = makeDoorLeaves(spec.door); // the door's leaves: shut they stand across the doorway and swing open as the manager's Door (door.js) opens
  leaves.group.position.z = -look.d / 2 / PX; group.add(leaves.group);
  return {
    group, lit: leaves.material,
    update(clock) { lamp.material = Math.sin(clock * LAMP_HZ * 2 * Math.PI) >= 0 ? lampOn : lampDim; leaves.update(); },
    dispose() { texture.dispose(); wordsMaterial.dispose(); lampOn.map.dispose(); lampDim.map.dispose(); lampOn.dispose(); lampDim.dispose(); lamp.geometry.dispose(); geometry.dispose(); leaves.dispose(); },
  };
}

/** Rows (blocks) the moving light travels up and down in the glass column, how fast it moves at rest (turns per second), and the rings on it. */
const ROTOR = {travel: 2.2, rate: 0.12, rings: 3, ringGap: 0.7, radius: 0.13, ringRadius: 0.3};
/**
 * Command. The time rotor's moving light: a glowing rod with brass rings that rises and falls in the glass column. spec: {x, y, z (middle of the column's base), state: {speed, glow}}
 * (`state` is shared with the runtime: `speed` multiplies the rate, `glow` is 0..1).
 */
export function makeTardisRotor(spec) {
  const group = new THREE.Group(), inner = new THREE.Group();
  group.position.set(spec.x, spec.y, spec.z);
  const rodMaterial = new THREE.MeshBasicMaterial({color: 0xcfe8ff, transparent: true, opacity: 0.85, depthWrite: false});
  const ringMaterial = new THREE.MeshBasicMaterial({color: 0xd9b45a});
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(ROTOR.radius, ROTOR.radius, ROTOR.travel + 1.2, 12), rodMaterial);
  inner.add(rod);
  const geometries = [rod.geometry];
  for (let i = 0; i < ROTOR.rings; i++) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(ROTOR.ringRadius, ROTOR.ringRadius, 0.08, 16), ringMaterial);
    ring.position.y = (i - (ROTOR.rings - 1) / 2) * ROTOR.ringGap;
    inner.add(ring); geometries.push(ring.geometry);
  }
  group.add(inner);
  let phase = 0;
  return {
    group,
    update(clock, dt) {
      const s = spec.state ?? {speed: 1, glow: 0.4};
      phase += dt * ROTOR.rate * s.speed * 2 * Math.PI;
      inner.position.y = 0.5 * ROTOR.travel * (1 + Math.sin(phase));
      rodMaterial.opacity = 0.55 + 0.4 * s.glow;
      rodMaterial.color.setRGB(0.8 + 0.2 * s.glow, 0.9 + 0.1 * s.glow, 1);
    },
    dispose() { rodMaterial.dispose(); ringMaterial.dispose(); for (const g of geometries) g.dispose(); },
  };
}

/** The scanner picture: pixels of its canvas, its size in blocks, the picture's redraws per second, (its radius is SCREEN_RADIUS). */
const SCREEN = {w: 320, h: 200, blocks: [2.9, 1.9], fps: 10};
/** Hills of the scanner's landscape: (height share, wave length, speed, colour) from far to near. */
const HILLS = [[0.42, 0.9, 0.2, "#4d6f8f"], [0.33, 1.7, 0.4, "#3f7a52"], [0.22, 2.6, 0.8, "#2f6a3c"]];
/** The real ground (state.horizon, runtime.js `horizon`): the eye's height above the box's feet in blocks, the picture's blocks of height per pixel row, where the door's own level is drawn (share of the height from the top), and the colours of sea, near land and far land. */
const EYE_BLOCKS = 1.6, ROW_BLOCKS = 0.45, DOOR_LEVEL = 0.72, SEA_COLOUR = "#2f5f93", LAND_NEAR = "#2f6a3c", LAND_FAR = "#5d8a68";

/**
 * Pure function. How bright the daylight is at an hour of the world's day (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight, as the game's clock), 0 night to 1 noon.
 *
 * @example daylight(0.25) // 1
 * @example daylight(0.75) // 0
 */
export const daylight = hour => Math.max(0, Math.min(1, 0.5 + 0.7 * Math.sin((hour - 0.0) * 2 * Math.PI)));

/**
 * Command. Draws the real ground outside the door as a stack of silhouettes, far to near: each sample of the horizon (the ground's height above the box's feet at that distance along the view)
 * is a column across the picture whose top is its height seen from the eye, so a hill, a cliff or the sea in front of the door is where it really is. Draws on `ctx` (the scanner canvas).
 *
 * @param {CanvasRenderingContext2D} ctx @param {{h: number, sea: boolean}[]} horizon - nearest first
 */
function paintHorizon(ctx, horizon) {
  const {w, h} = SCREEN, level = h * DOOR_LEVEL, n = horizon.length;
  for (let i = n - 1; i >= 0; i--) { // far to near, so near ground covers far
    const {h: rise, sea} = horizon[i], near = 1 - i / n, top = level - (rise - EYE_BLOCKS) / ROW_BLOCKS * (0.35 + 0.65 * near) * (h / 100);
    ctx.fillStyle = sea ? SEA_COLOUR : near > 0.5 ? LAND_NEAR : LAND_FAR; ctx.globalAlpha = sea ? 1 : 0.55 + 0.45 * near;
    ctx.fillRect(0, Math.max(0, Math.min(h, top)), w, h);
  }
  ctx.globalAlpha = 1;
}

/** Command. Draws one frame of the scanner: dark when idle, a landscape under the home world's sky for "outside", a swirl for "flight". */
function paintScreen(ctx, state, t) {
  const {w, h} = SCREEN;
  ctx.fillStyle = "#06090d"; ctx.fillRect(0, 0, w, h);
  if (state.mode === "flight") {
    for (let i = 0; i < 28; i++) {
      const r = ((i * 9 + t * 60) % 250), a = 0.8 - r / 300;
      ctx.strokeStyle = `rgba(${120 + i * 4},${180 - i * 2},255,${Math.max(0.05, a)})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(w / 2 + Math.sin(t * 1.3 + i * 0.2) * 14, h / 2 + Math.cos(t * 1.1 + i * 0.3) * 10, r * 1.3, r * 0.8, t * 0.4 + i * 0.1, 0, 2 * Math.PI); ctx.stroke();
    }
  } else if (state.mode === "outside") {
    const day = daylight(state.hour), sky = ctx.createLinearGradient(0, 0, 0, h * 0.7);
    sky.addColorStop(0, `rgb(${20 + 90 * day},${30 + 140 * day},${60 + 175 * day})`); sky.addColorStop(1, `rgb(${40 + 180 * day},${50 + 160 * day},${80 + 120 * day})`);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    const angle = (state.hour - 0.0) * 2 * Math.PI;
    ctx.fillStyle = day > 0.3 ? "#fff2b0" : "#dfe6f5"; ctx.beginPath(); ctx.arc(w / 2 + Math.cos(angle) * w * 0.4, h * 0.55 - Math.sin(angle) * h * 0.45, 14, 0, 2 * Math.PI); ctx.fill();
    if (state.horizon) paintHorizon(ctx, state.horizon);
    else for (const [height, wave, speed, colour] of HILLS) {
      ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * (1 - height) - 14 * Math.sin(x / w * wave * 6 + speed * 3) - 7 * Math.sin(x / w * wave * 15 + 1));
      ctx.lineTo(w, h); ctx.fill();
    }
    ctx.fillStyle = `rgba(0,0,0,${0.55 * (1 - day)})`; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f2f4f8"; ctx.font = "bold 16px monospace"; ctx.textAlign = "left"; ctx.fillText(state.name || "OUTSIDE", 10, 20);
  } else {
    ctx.fillStyle = "#2f4a3c"; ctx.font = "bold 14px monospace"; ctx.textAlign = "center"; ctx.fillText("SCANNER", w / 2, h / 2);
  }
  ctx.fillStyle = "rgba(0,0,0,0.25)"; for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  ctx.fillStyle = "rgba(220,255,230,0.04)"; ctx.fillRect(0, (t * 40) % h, w, 6); // a slow bar of light moving down
}

/**
 * Command. The scanner's picture, a canvas plane in front of the screen blocks on the east wall. It is a drawn picture (a landscape under the real sky time of the world outside, or a
 * swirl in flight), not a camera view of the outside. spec: {x, y, z (middle of the plane), state: {mode: "idle"|"outside"|"flight", name, hour, t}}.
 */
export function makeTardisScanner(spec) {
  const canvas = document.createElement("canvas");
  canvas.width = SCREEN.w; canvas.height = SCREEN.h;
  const ctx = canvas.getContext("2d"), texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({map: texture, toneMapped: false}), plane = new THREE.Mesh(new THREE.PlaneGeometry(...SCREEN.blocks), material);
  plane.position.set(spec.x, spec.y, spec.z); plane.rotation.y = -Math.PI / 2; // faces west, into the room
  const group = new THREE.Group(); group.add(plane);
  let since = Infinity;
  return {
    group,
    update(clock, dt) { since += dt; if (since < 1 / SCREEN.fps) return; since = 0; paintScreen(ctx, spec.state, spec.state.t); texture.needsUpdate = true; },
    dispose() { texture.dispose(); material.dispose(); plane.geometry.dispose(); },
  };
}

/** How far from the player (blocks) the inside door's leaves exist. */
const DOOR_RADIUS = 40;
/**
 * Command. The leaves of the door inside the console room. spec: {x, y, z (the wall cell the door stands in, y the sill), f (facing of the door's room side: 0 n, 1 e, 2 s, 3 w), door}.
 * The group is the cell's middle with the front toward `f`, so the leaves stand on the face of the cell (half a block out from its middle).
 */
export function makeTardisDoor(spec) {
  const leaves = makeDoorLeaves(spec.door), group = new THREE.Group();
  leaves.group.position.z = -0.5; group.add(leaves.group);
  group.position.set(spec.x + 0.5, spec.y, spec.z + 0.5);
  group.rotation.y = yawOfFacing(spec.f);
  return {group, lit: leaves.material, update() { leaves.update(); }, dispose() { leaves.dispose(); }};
}

/** The kinds to add to PROP_KINDS in finds/propkinds.js. */
export const TARDIS_PROP_KINDS = {
  tardis_box: {radius: BOX_RADIUS, make: makeTardisBox},
  tardis_rotor: {radius: ROTOR_RADIUS, make: makeTardisRotor},
  tardis_door: {radius: DOOR_RADIUS, make: makeTardisDoor},
  tardis_scanner: {radius: SCREEN_RADIUS, make: makeTardisScanner},
};
