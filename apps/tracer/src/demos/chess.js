/**
 * Glass chess set: a mid-game position of clear and smoked glass Staunton pieces on a walnut board inlaid with
 * Carrara and Nero marble squares, shot from a low angle with a shallow depth of field on the white knight.
 */
import * as THREE from "three";
import {emptyDoc, material, object} from "../lib/scene/doc.js";

const SQUARE = 0.055;        // m: tournament squares are 5-6 cm
const SQUARE_GAP = 0.0006;   // m: the dark seam between inlaid squares
const TILE_THICKNESS = 0.004;  // m
const TILE_PROUD = 0.0002;   // m: squares stand a hair above the walnut, so the seams read as fine dark lines
const BORDER = 0.034;        // m: walnut border around the playing area
const BOARD_THICKNESS = 0.032; // m: a solid board, 3 cm thick
const BOARD_BEVEL = 0.004;   // m
const STRING_WIDTH = 0.002;  // m: brass stringing around the squares
const BOARD_TOP = BOARD_THICKNESS + TILE_PROUD;  // m: pieces stand here

/** The position, rank 8 first; uppercase = white (clear glass), lowercase = black (smoked glass), "." = empty. */
const POSITION = [  // a Nimzo-Indian middlegame, the black bishop pinning the hero knight; kept clear of the camera's line over c1-c2
  "r..q.rk.",
  "pp...pp.",
  "..n.pn..",
  "...p....",
  ".b.P....",
  "..N.PN..",
  ".P..QPP.",
  "R...K..R",
];
const PIECE_GENERATORS = {p: "chess-pawn", r: "chess-rook", n: "chess-knight", b: "chess-bishop", q: "chess-queen", k: "chess-king"};
const PIECE_NAMES = {p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king"};
const KNIGHT_TURN = 12;   // degrees: knights face across the camera's view, turned this much towards it, so their profile reads
const BISHOP_TURN = 35;   // degrees: the mitre slit seen three-quarter on, so it reads as a diagonal cut
const PIECE_WOBBLE = 8;   // degrees of variety, so the pieces do not look machine-placed
const HERO = "c3";                       // the white knight: the camera focuses on it
const HERO_SEGMENTS = 160;               // steps around for the hero piece (it fills the frame)
const NEAR_SEGMENTS = 112;               // pieces within NEAR_RANKS of the camera are seen sharp-ish
const FAR_SEGMENTS = 72;                 // the rest are blurred by the depth of field
const NEAR_RANKS = 3;

const CAMERA_DISTANCE = 0.44;   // m from the hero piece
const CAMERA_ELEVATION = 12;    // degrees above the board: low and dramatic, yet the squares still read
const CAMERA_AZIMUTH = 12;      // degrees from straight down the board (+Z), towards the h-file: over the empty c1 and c2
const HERO_AIM_HEIGHT = 0.03;   // m above the board: the focus point on the knight's head

/**
 * Pure function. Board coordinates of a square.
 *
 * Args:
 *   file (number): 0..7 for a..h
 *   rank (number): 1..8
 *
 * Returns:
 *   [x, z] in metres (rank 1 nearest +Z)
 *
 * Examples:
 *   >>> // squareCentre(0, 1) -> [-0.1925, 0.1925]
 */
function squareCentre(file, rank) {
  return [(file - 3.5) * SQUARE, (4.5 - rank) * SQUARE];
}

/**
 * Pure function. A small, repeatable twist for a square so the pieces do not look machine-placed.
 *
 * Examples:
 *   >>> // jitter(2, 3) -> a value in [-1, 1), the same every time
 */
function jitter(file, rank) {
  const s = Math.sin(file * 12.9898 + rank * 78.233) * 43758.5453;
  return 2 * (s - Math.floor(s)) - 1;
}

/**
 * Pure function. A piece's turn about Y (degrees) so its one-sided detail shows to the camera: knights' snouts (+X)
 * point across the view (white to the frame's right, black to the left, each turned KNIGHT_TURN towards the camera),
 * bishops show their mitre slit (+X) at BISHOP_TURN off the line of sight, kings face their cross (+Z) to the camera.
 * Round pieces get any turn.
 *
 * Args:
 *   kind (string): "p", "r", "n", "b", "q" or "k"
 *   side ("white"|"black")
 *   wobble (number): -1..1, a little variety
 *
 * Returns:
 *   number: degrees
 *
 * Examples:
 *   >>> // pieceTurn("n", "white", 0) -> 0 (with the camera at azimuth 12)
 *   >>> // pieceTurn("b", "black", 0) -> -43
 */
function pieceTurn(kind, side, wobble) {
  const right = CAMERA_AZIMUTH - KNIGHT_TURN;  // +X at turn = azimuth points to the frame's right
  if (kind === "n") return (side === "white" ? right : right + 180 + 2 * KNIGHT_TURN) + PIECE_WOBBLE * wobble;
  if (kind === "b") return CAMERA_AZIMUTH - 90 + BISHOP_TURN + PIECE_WOBBLE * wobble;  // turn = azimuth - 90 aims +X at the camera
  if (kind === "k") return CAMERA_AZIMUTH + PIECE_WOBBLE * wobble;
  return 180 * wobble;
}

/**
 * Pure function. The 64 inlaid marble squares: two stone variants per colour and four turns, so no two neighbours
 * show the same veining.
 *
 * Returns:
 *   SceneObject[]
 *
 * Examples:
 *   >>> // boardSquares().length -> 64
 */
function boardSquares() {
  const squares = [];
  for (let rank = 1; rank <= 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const [x, z] = squareCentre(file, rank), dark = (file + rank) % 2 === 1, variant = (file * 3 + rank * 5) % 2;
      const name = "abcdefgh"[file] + rank;
      squares.push(object({
        id: `sq_${name}`, name: `Square ${name}`, type: "box",
        params: {width: SQUARE - SQUARE_GAP, height: TILE_THICKNESS, depth: SQUARE - SQUARE_GAP, bevel: 0},
        position: [x, BOARD_TOP - TILE_THICKNESS / 2, z], rotation: [0, 90 * ((file + rank * 3) % 4), 0],
        material: `${dark ? "nero" : "carrara"}${variant + 1}`,
      }));
    }
  }
  return squares;
}

/**
 * Pure function. The pieces of POSITION as generator objects; detail falls off with distance from the camera.
 *
 * Returns:
 *   SceneObject[]
 *
 * Examples:
 *   >>> // pieces().length -> 24
 */
function pieces() {
  const out = [];
  POSITION.forEach((row, index) => {
    const rank = 8 - index;
    [...row].forEach((letter, file) => {
      if (letter === ".") return;
      const kind = letter.toLowerCase(), side = letter === kind ? "black" : "white", square = "abcdefgh"[file] + rank;
      const segments = square === HERO ? HERO_SEGMENTS : rank <= NEAR_RANKS ? NEAR_SEGMENTS : FAR_SEGMENTS;
      const turn = pieceTurn(kind, side, jitter(file, rank));
      const [x, z] = squareCentre(file, rank);
      out.push(object({
        id: `${side[0]}${kind}_${square}`, name: `${side === "white" ? "White" : "Black"} ${PIECE_NAMES[kind]} ${square}`, type: "generator",
        params: {name: PIECE_GENERATORS[kind], segments}, position: [x, BOARD_TOP, z], rotation: [0, turn, 0],
        material: side === "white" ? "clear" : "smoked",
      }));
    });
  });
  return out;
}

/**
 * Pure function. The document rotation (Euler XYZ degrees) that turns a light (which shines down its -Y) at a target,
 * keeping its width edge level.
 *
 * Args:
 *   position ([x, y, z]): where the light hangs, m
 *   target ([x, y, z]): what it shines at, m
 *
 * Returns:
 *   [rx, ry, rz] degrees
 *
 * Examples:
 *   >>> // aimAt([0, 1, 0], [0, 0, 0]) -> [0, 0, 0] (straight down, the default)
 *   >>> // aimAt([0, 0, -1], [0, 0, 0]) -> [90, 0, 180] (shining towards +Z)
 */
export function aimAt(position, target) {
  const down = new THREE.Vector3().subVectors(new THREE.Vector3(...target), new THREE.Vector3(...position)).normalize();
  const yAxis = down.clone().negate();
  const xAxis = new THREE.Vector3(0, 1, 0).cross(yAxis);
  if (xAxis.lengthSq() < 1e-12) xAxis.set(1, 0, 0);  // straight up or down: any level width edge will do
  xAxis.normalize();
  const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis);
  const euler = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis), "XYZ");
  return [euler.x, euler.y, euler.z].map(angle => Math.round(THREE.MathUtils.radToDeg(angle) * 100) / 100);
}

/**
 * Pure function. The camera: low over the board, aimed at and focused exactly on the hero knight.
 *
 * Returns:
 *   document camera
 *
 * Examples:
 *   >>> // heroCamera().focusDistance -> 0.44 (the distance to the knight)
 */
function heroCamera() {
  const [x, z] = squareCentre("abcdefgh".indexOf(HERO[0]), Number(HERO[1]));
  const target = [x, BOARD_TOP + HERO_AIM_HEIGHT, z];
  const elevation = CAMERA_ELEVATION * Math.PI / 180, azimuth = CAMERA_AZIMUTH * Math.PI / 180;
  const position = [target[0] + CAMERA_DISTANCE * Math.cos(elevation) * Math.sin(azimuth), target[1] + CAMERA_DISTANCE * Math.sin(elevation), target[2] + CAMERA_DISTANCE * Math.cos(elevation) * Math.cos(azimuth)];
  return {position, target, focalLength: 85, fStop: 4, focusDistance: CAMERA_DISTANCE, apertureBlades: 7, dof: true};
}

export default {
  id: "chess",
  name: "Glass chess",
  description: "Clear and smoked glass pieces on a marble board, shallow focus",
  order: 2,
  /**
   * Pure function. The glass chess document.
   *
   * Returns:
   *   object: document
   *
   * Examples:
   *   >>> // build().objects.length -> 64 squares + 24 pieces + board, stringing, table and lights
   */
  build() {
    const doc = emptyDoc();
    const playing = 8 * SQUARE, boardWidth = playing + 2 * BORDER;
    doc.name = "Glass chess";
    doc.camera = heroCamera();
    doc.world = {...doc.world, preset: "studio", intensity: 0.25, rotation: 20, background: "color", backgroundColor: "#060607"};
    doc.render = {...doc.render, bounces: 10, transmissiveBounces: 16, exposure: 0.85, toneMapping: "agx", lightsVisible: false};
    doc.materials = [
      material({id: "clear", name: "Clear glass", color: "#ffffff", transmission: 1, roughness: 0, ior: 1.52, thickness: 0.03, attenuationColor: "#e3f2ec", attenuationDistance: 0.3}),
      material({id: "smoked", name: "Smoked glass", color: "#ffffff", transmission: 1, roughness: 0, ior: 1.52, thickness: 0.03, attenuationColor: "#6f5d4e", attenuationDistance: 0.045}),
      material({id: "carrara1", name: "Carrara marble", color: "#d8d2c8", roughness: 0.06, clearcoat: 0.6, clearcoatRoughness: 0.03, pattern: {name: "marble", scale: 1, color2: "#8e8882", seed: 1}}),
      material({id: "carrara2", name: "Carrara marble 2", color: "#d4cfc6", roughness: 0.06, clearcoat: 0.6, clearcoatRoughness: 0.03, pattern: {name: "marble", scale: 1, color2: "#9a948c", seed: 2, veins: 2, turbulence: 6}}),
      material({id: "nero1", name: "Nero marble", color: "#221f21", roughness: 0.06, clearcoat: 0.6, clearcoatRoughness: 0.03, pattern: {name: "marble", scale: 1, color2: "#c9c3ba", seed: 3, sharpness: 0.035}}),
      material({id: "nero2", name: "Nero marble 2", color: "#1e1c1e", roughness: 0.06, clearcoat: 0.6, clearcoatRoughness: 0.03, pattern: {name: "marble", scale: 1, color2: "#b9b2a8", seed: 4, veins: 2, sharpness: 0.03, turbulence: 7}}),
      material({id: "walnut", name: "Walnut", color: "#5e3b22", roughness: 0.45, clearcoat: 1, clearcoatRoughness: 0.04, pattern: {name: "wood", scale: 1, color2: "#22120a", rings: 22}}),
      material({id: "brass", name: "Brass", color: "#e3b76c", metalness: 1, roughness: 0.22}),
      material({id: "table", name: "Black felt", color: "#0b0b0c", roughness: 0.95}),
    ];
    const stringing = (id, name, width, depth, x, z) => object({id, name, type: "box", params: {width, height: TILE_THICKNESS, depth, bevel: 0}, position: [x, BOARD_TOP - TILE_THICKNESS / 2 - TILE_PROUD / 2, z], material: "brass"});
    const light = (id, name, params, position, target) => object({id, name, type: "light", params: {shape: "rect", ...params}, position, rotation: aimAt(position, target)});
    const edge = playing / 2 + STRING_WIDTH / 2 + SQUARE_GAP, length = playing + 2 * STRING_WIDTH + 2 * SQUARE_GAP;
    doc.objects = [
      object({id: "table", name: "Table", type: "plane", params: {width: 2, height: 2}, rotation: [-90, 0, 0], material: "table"}),
      object({id: "board", name: "Board", type: "box", params: {width: boardWidth, height: BOARD_THICKNESS, depth: boardWidth, bevel: BOARD_BEVEL}, position: [0, BOARD_THICKNESS / 2, 0], material: "walnut"}),
      stringing("str_n", "Stringing north", length + STRING_WIDTH * 2, STRING_WIDTH, 0, -edge),
      stringing("str_s", "Stringing south", length + STRING_WIDTH * 2, STRING_WIDTH, 0, edge),
      stringing("str_w", "Stringing west", STRING_WIDTH, length, -edge, 0),
      stringing("str_e", "Stringing east", STRING_WIDTH, length, edge, 0),
      ...boardSquares(),
      ...pieces(),
      light("key", "Key softbox", {width: 0.9, height: 0.6, color: "#fff3e4", intensity: 4}, [-0.7, 0.9, 0.5], [0, 0.03, 0]),
      light("rim", "Warm rim", {width: 1.2, height: 0.25, color: "#ffc98f", intensity: 10}, [0.15, 0.45, -0.9], [0, 0.05, 0]),
      light("fill", "Cool fill", {width: 0.5, height: 0.8, color: "#dfe9ff", intensity: 2}, [0.9, 0.4, 0.4], [0, 0.05, 0]),
    ];
    return doc;
  },
};
