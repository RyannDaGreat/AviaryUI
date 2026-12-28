/**
 * The touch pads: what the buttons are, by what the player is doing. Every pad button presses an existing action of input.js (the same actions the keys and
 * the mouse press), so the game has one input system and the pads are one more device for it. Sizes are in units (`--touch-unit`, the kit's square times the
 * Settings "Pad size"); `right` and `bottom` count from the corner on the side of the hand that uses the buttons (flipped for left-handed play).
 */

/** Edge length of a main button (units): jump, mine, place, sneak. 2 squares is about 13 mm on a phone at the default size, a comfortable thumb target. */
export const MAIN = 2;
/** Edge length of a side button (units). Deliberately not a whole square: the research gives 9 to 10 mm as the smallest reliable thumb target, and one square is 6 mm. */
export const SIDE = 1.5;
/** Gap between buttons and from the screen edge (units). */
export const GAP = 0.25;
/** Distance of the button block from the screen edge (units): clear of the rounded corners and of the thumb's own width. */
export const MARGIN = 0.5;
/** Distance of the menu row from the top edge (units): smaller than MARGIN, because a short phone screen has little room between this row and the side buttons. */
export const MARGIN_TOP = 0.25;

/** The control situations. "foot" is walking, swimming, flying and gliding. */
export const CONTEXTS = ["foot", "seat", "boat", "ground", "water", "air", "cart", "coaster"];

/**
 * Pure function. What the player is doing, from game facts.
 *
 * @param {{helmKind?: string|null, driving?: boolean, ride?: {coaster: boolean}|null, seated?: boolean, riding?: boolean, boating?: boolean}} s - `helmKind`: kind of the assembly whose helm the player holds; `driving`: a road vehicle (military/vehicles) is driven; `ride`: a rail cart (hud.ride); `seated`: on furniture; `riding`: pinned to a zip line or an animal
 * @returns {"foot"|"seat"|"boat"|"ground"|"water"|"air"|"cart"|"coaster"}
 *
 * @example controlContext({}) // "foot"
 * @example controlContext({helmKind: "plane"}) // "air"
 * @example controlContext({helmKind: "warship"}) // "water"
 * @example controlContext({helmKind: "drive", driving: true}) // "ground"
 * @example controlContext({ride: {coaster: true}}) // "coaster"
 * @example controlContext({seated: true}) // "seat"
 * @example controlContext({boating: true, riding: true}) // "boat"  (a rowboat pins the rider like a seat, but you row it: the stick rows, one button gets out)
 */
export function controlContext({helmKind = null, driving = false, ride = null, seated = false, riding = false, boating = false}) {
  if (boating) return "boat";
  if (ride) return ride.coaster ? "coaster" : "cart";
  if (driving) return "ground";
  if (helmKind) return AIR_KINDS.has(helmKind) ? "air" : WATER_KINDS.has(helmKind) ? "water" : "air"; // an unknown helm (a new craft) is a flying one: it has the most controls
  if (seated || riding) return "seat";
  return "foot";
}
/** Assembly kinds (`Assembly.kind`) flown and sailed; a helm of another kind is treated as flying (see controlContext). */
const AIR_KINDS = new Set(["plane", "airship", "balloon", "spaceship"]);
const WATER_KINDS = new Set(["boat", "warship", "submarine"]);

/**
 * A pad button.
 * @typedef {object} Pad
 * @property {string} id - unique among the pads
 * @property {string} label - the word under the icon, and the accessible name
 * @property {string} icon - an mdi icon name
 * @property {"hold"|"latch"|"tap"|"toggleFly"|"menu"|"actions"|"chat"|"pack"} how - hold: pressed while the finger is down; latch: a short tap turns it on or off, a long press holds it; tap: one press; the rest call the app
 * @property {string} [action] - the id of the action in input.js ACTIONS that hold, latch and tap press
 * @property {number} right - units from the hand's side edge to the button's near edge
 * @property {number} bottom - units from the bottom edge to the button's lower edge (negative `top` is used instead where `top` is set)
 * @property {number} [top] - units from the top edge (the menu row)
 * @property {number} size - edge length, units
 */

const pad = (id, label, icon, how, action, right, bottom, size) => ({id, label, icon, how, action, right, bottom, size});
const MAIN_STEP = MAIN + GAP;
/** The cells of the main block, bottom right: jump in the corner, mine above it, place beside it, sneak diagonal. */
const JUMP = [MARGIN, MARGIN], MINE = [MARGIN, MARGIN + MAIN_STEP], PLACE = [MARGIN + MAIN_STEP, MARGIN], SNEAK = [MARGIN + MAIN_STEP, MARGIN + MAIN_STEP];
/** The side buttons stand in a row above the main block (beside it they met the hotbar on a phone: the hotbar is nine squares wide and stays in the middle). */
const SIDE_BOTTOM = MARGIN + 2 * MAIN_STEP, SIDE_STEP = SIDE + GAP;
const side = (n, id, label, icon, how, action) => pad(id, label, icon, how, action, MARGIN + n * SIDE_STEP, SIDE_BOTTOM, SIDE);
/** The menu row along the top: from the hand's corner inward. */
const MENU_ROW = [["menu", "Menu", "mdi:menu"], ["actions", "More", "mdi:dots-grid"], ["chat", "Chat", "mdi:chat-outline"], ["pack", "Pack", "mdi:bag-personal-outline"]];
const menuRow = () => MENU_ROW.map(([how, label, icon], i) => ({...pad(how, label, icon, how, undefined, MARGIN + i * SIDE_STEP, 0, SIDE), top: MARGIN_TOP}));

/**
 * Pure function. The buttons for what the player is doing.
 *
 * @param {string} context - from controlContext
 * @param {{creative?: boolean, flying?: boolean, ammo?: boolean}} state - `creative` the creative mode (the Fly button shows); `flying` flying now (jump and sneak are Up and Down); `ammo` a gun is held (the Reload button shows)
 * @returns {Pad[]}
 *
 * @example padsFor("foot", {}).map(p => p.id) // ["jump", "mine", "place", "sneak", "ride", "menu", "actions", "chat", "pack"]
 * @example padsFor("foot", {flying: true, creative: true}).find(p => p.id === "jump").label // "Up"
 * @example padsFor("air", {}).find(p => p.id === "mine").label // "Fire"
 * @example padsFor("coaster", {}).map(p => p.id) // ["sneak", "menu", "actions", "chat", "pack"]
 */
export function padsFor(context, {creative = false, flying = false, ammo = false, photo = false} = {}) {
  const [jr, jb] = JUMP, [mr, mb] = MINE, [pr, pb] = PLACE, [sr, sb] = SNEAK;
  const menu = menuRow();
  if (photo) { // photo mode hides the interface: four buttons along the top, the stick and the look drag still work
    return [["photoSnap", "Save", "mdi:camera"], ["photoBlurLess", "Sharper", "mdi:blur-off"], ["photoBlurMore", "Blurrier", "mdi:blur"], ["photo", "Done", "mdi:close"]]
      .map(([action, label, icon], i) => ({...pad(action, label, icon, "tap", action, MARGIN + i * SIDE_STEP, 0, SIDE), top: MARGIN_TOP}));
  }
  if (context === "coaster") return [pad("sneak", "Get out", "mdi:exit-run", "tap", "sneak", jr, jb, MAIN), ...menu]; // the train runs on its own: one button
  if (context === "cart") return [pad("sneak", "Get out", "mdi:exit-run", "tap", "sneak", jr, jb, MAIN), pad("back", "Brake", "mdi:car-brake-alert", "hold", "back", pr, pb, MAIN), pad("forward", "Push", "mdi:arrow-up-bold", "hold", "forward", mr, mb, MAIN), ...menu];
  if (context === "boat") return [pad("sneak", "Get out", "mdi:exit-run", "tap", "sneak", jr, jb, MAIN), ...menu]; // the stick rows (forward, turn); Sneak climbs out
  if (context === "seat") return [pad("sneak", "Stand up", "mdi:human-handsup", "tap", "sneak", jr, jb, MAIN), pad("place", "Use", "mdi:hand-pointing-right", "tap", "use", pr, pb, MAIN), ...menu];
  const vehicle = context === "ground" || context === "water" || context === "air";
  const labels = {
    foot: {jump: flying ? "Up" : "Jump", mine: "Mine", place: "Place", sneak: flying ? "Down" : "Sneak"},
    ground: {jump: "Hop", mine: "Fire", place: "Get out", sneak: "Handbrake"},
    water: {jump: "Jump", mine: "Fire", place: "Let go", sneak: "Sneak"},
    air: {jump: "Climb", mine: "Fire", place: "Let go", sneak: "Dive"},
  }[context];
  const out = [
    pad("jump", labels.jump, flying ? "mdi:arrow-up-bold" : context === "air" ? "mdi:airplane-takeoff" : "mdi:arrow-up-bold-circle-outline", "hold", "jump", jr, jb, MAIN),
    pad("mine", labels.mine, context === "foot" ? "mdi:pickaxe" : "mdi:target", "hold", "attack", mr, mb, MAIN),
    pad("place", labels.place, context === "foot" ? "mdi:cube-outline" : "mdi:hand-pointing-right", "hold", "use", pr, pb, MAIN),
    pad("sneak", labels.sneak, flying || context === "air" ? "mdi:arrow-down-bold" : "mdi:human-handsdown", flying || vehicle ? "hold" : "latch", "sneak", sr, sb, MAIN),
  ];
  if (context === "air") out.push(side(0, "boost", "Boost", "mdi:rocket-launch-outline", "hold", "sprint"));
  if (context === "foot") out.push(side(0, "ride", "Ride", "mdi:car", "tap", "vehicle"));
  if (context === "foot" && creative) out.push(side(1, "fly", "Fly", "mdi:airplane", "toggleFly"));
  if (context === "foot" && ammo) out.push(side(creative ? 2 : 1, "reload", "Reload", "mdi:reload", "tap", "reload"), side(creative ? 3 : 2, "wheel", "Weapons", "mdi:pistol", "drag", "weaponWheel"));
  return [...out, ...menu];
}

/**
 * Pure function. The actions of ACTIONS that no pad button or the sheet "More" shortcut presses itself: the sheet lists every action not on a pad, so a game
 * action never needs a keyboard (tests/touch295.mjs checks that every action is reachable). Slots are the hotbar; look, move and the pad actions are on the pads.
 *
 * @param {{id: string, label: string}[]} actions - ACTIONS
 * @param {Pad[]} pads - the pads on screen
 * @returns {{id: string, label: string}[]}
 *
 * @example sheetActions([{id: "jump", label: "J"}, {id: "lamp", label: "L"}], padsFor("foot", {})).map(a => a.id) // ["lamp"]
 */
export const sheetActions = (actions, pads) => {
  const onPads = new Set(pads.map(p => p.action).filter(Boolean));
  return actions.filter(a => !onPads.has(a.id) && !SHEET_SKIPS.has(a.id) && !a.id.startsWith("slot"));
};
/** Actions with a better place than the sheet: moving is the stick; the hotbar is tapped; the pause card, Pack and chat have pad buttons; fullscreen is the app's own tile (Actions.svelte EXTRA). */
const SHEET_SKIPS = new Set(["forward", "back", "left", "right", "inventory", "chat", "fullscreen", "photoSnap", "photoBlurLess", "photoBlurMore"]); // photo mode has its own pads

/**
 * Pure function. The pads with the player's own positions: `layout` maps a pad id to `{right, bottom}` or `{right, top}` (units, as in Pad).
 *
 * @param {Pad[]} pads - from padsFor
 * @param {Object<string, {right: number, bottom?: number, top?: number}>} layout - Settings `touchLayout`
 * @returns {Pad[]}
 *
 * @example applyLayout([{id: "jump", right: 0.5, bottom: 0.5, size: 2}], {jump: {right: 3, bottom: 1}})[0].right // 3
 * @example applyLayout([{id: "jump", right: 0.5, bottom: 0.5, size: 2}], {}).length // 1  (no entry: the default place)
 * @example applyLayout([{id: "menu", right: 0.5, bottom: 0, top: 0.25, size: 1.5}], {menu: {right: 2, bottom: 0, top: 1}})[0].top // 1
 */
export const applyLayout = (pads, layout) => pads.map(p => layout[p.id] ? {...p, ...layout[p.id]} : p);

/**
 * Pure function. Where a pad stands after a finger dragged it. Positions snap to the grid of GAP units, so a moved layout keeps the same rhythm as the
 * default one. The pad is kept on the screen: a pad dropped off the edge could not be dragged back (only Reset would bring it home).
 *
 * @param {Pad} pad - the pad as it stood when the drag began
 * @param {{x: number, y: number}} move - finger movement since the drag began, px (x right, y down)
 * @param {{unit: number, width: number, height: number, handed: "right"|"left"}} view - `unit` px per unit; screen size px; `handed` the side the buttons count from
 * @returns {{right: number, bottom: number, top?: number}}
 *
 * @example movePad({right: 0.5, bottom: 0.5, size: 2}, {x: -80, y: -40}, {unit: 40, width: 800, height: 400, handed: "right"}) // {right: 2.5, bottom: 1.5}
 * @example movePad({right: 0.5, bottom: 0.5, size: 2}, {x: -80, y: -40}, {unit: 40, width: 800, height: 400, handed: "left"}) // {right: 0, bottom: 1.5}  (the left hand counts from the left edge: moving left is toward 0)
 * @example movePad({right: 0.5, bottom: 0, top: 0.25, size: 1.5}, {x: 0, y: 40}, {unit: 40, width: 800, height: 400, handed: "right"}) // {right: 0.5, bottom: 0, top: 1.25}
 * @example movePad({right: 0.5, bottom: 0.5, size: 2}, {x: 4000, y: 0}, {unit: 40, width: 800, height: 400, handed: "right"}).right // 0  (stops at the edge)
 */
export function movePad(pad, move, {unit, width, height, handed}) {
  const snap = v => Math.round(v / GAP) * GAP;
  const sideDir = handed === "right" ? -1 : 1; // moving right shrinks `right` when counted from the right edge
  const across = width / unit - pad.size, up = height / unit - pad.size;
  const right = Math.min(across, Math.max(0, snap(pad.right + sideDir * move.x / unit)));
  if (pad.top !== undefined) return {right, bottom: pad.bottom, top: Math.min(up, Math.max(0, snap(pad.top + move.y / unit)))};
  return {right, bottom: Math.min(up, Math.max(0, snap(pad.bottom - move.y / unit)))};
}
