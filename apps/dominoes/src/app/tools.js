/** Build tools: what each is called, its icon, its key, and the one-line hint shown while it is active. */

/**
 * `gesture` says how the pointer is used: "point" (click places, a drag turns it), "drag" (press, drag, release),
 * "path" (freehand), "pick" (click an existing item). Tool ids match generators.js `buildPiece`.
 */
export const TOOLS = [
  {id: "select", label: "Select", icon: "mdi:cursor-default", key: "v", gesture: "pick", hint: "Click a group to select it, drag to move it. Q and E turn it, arrows nudge it, Delete removes it."},
  {id: "domino", label: "Single tile", icon: "mdi:rectangle-outline", key: "d", gesture: "point", hint: "Click to stand a tile. Drag to choose which way it falls."},
  {id: "line", label: "Line", icon: "mdi:vector-line", key: "l", gesture: "drag", hint: "Drag a straight line of tiles. Hold Shift to snap the angle."},
  {id: "path", label: "Draw path", icon: "mdi:gesture", key: "p", gesture: "path", hint: "Draw freehand. Tiles are laid at even spacing along your stroke."},
  {id: "curve", label: "Curve", icon: "mdi:vector-curve", key: "c", gesture: "drag", hint: "Drag from start to end. The bend number sets how far it arcs."},
  {id: "spiral", label: "Spiral", icon: "mdi:weather-hurricane", key: "s", gesture: "drag", hint: "Drag from the centre outward to set the size."},
  {id: "circle", label: "Circle", icon: "mdi:circle-outline", key: "o", gesture: "drag", hint: "Drag from the centre outward to set the radius."},
  {id: "split", label: "Split", icon: "mdi:source-fork", key: "y", gesture: "drag", hint: "Drag to lay a trunk that forks into branches."},
  {id: "stairs", label: "Stairs", icon: "mdi:stairs-up", key: "t", gesture: "drag", hint: "Drag to lay stairs. Direction up or down is the second number."},
  {id: "bridge", label: "Bridge", icon: "mdi:bridge", key: "b", gesture: "drag", hint: "Drag to span a bridge: stairs up, a deck on pillars, stairs down."},
  {id: "wall", label: "Picture wall", icon: "mdi:image-area", key: "w", gesture: "point", hint: "Click to place a picture made of tiles. It shows after it falls. Drag to turn it."},
  {id: "ball", label: "Ball", icon: "mdi:tennis-ball", key: "g", gesture: "point", hint: "Click to place a ball. It waits until you press Start."},
  {id: "ramp", label: "Ramp", icon: "mdi:slope-downhill", key: "m", gesture: "drag", hint: "Drag from the bottom toward the top. A ball waits at the top."},
  {id: "pendulum", label: "Pendulum", icon: "mdi:metronome", key: "u", gesture: "point", hint: "Click to hang a pendulum. Drag to choose the swing direction."},
  {id: "bell", label: "Bell", icon: "mdi:bell", key: "n", gesture: "point", hint: "Click to hang a bell. It rings when a tile hits it."},
  {id: "erase", label: "Erase", icon: "mdi:eraser", key: "x", gesture: "pick", hint: "Click a group to remove it."},
];

export const TOOL_BY_ID = Object.fromEntries(TOOLS.map(t => [t.id, t]));
export const TOOL_BY_KEY = Object.fromEntries(TOOLS.map(t => [t.key, t.id]));

/** Tools that place something new (everything except the two that pick existing items). */
export const isPlacing = id => TOOL_BY_ID[id].gesture !== "pick";
