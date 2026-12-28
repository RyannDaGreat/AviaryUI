/**
 * The breadboard view's own editor state (tool, armed part, wire colour, camera, pinned net). It lives here, not in the view, so it survives switching to
 * another view and back. Reactive: components read and write `bbui` directly.
 */

/** Reactive state. armed: {symbol, rot, span, value?} while the place tool has a part in hand. pinnedNet: net name lit up from the inspector. */
export const bbui = $state({tool: "select", armed: null, wireColor: "yellow", view: "angled", pinnedNet: null});

/** Command. Switch tool; leaving the place tool puts the part down. @example setTool('wire') // bbui.tool === 'wire' */
export function setTool(tool) {
  bbui.tool = tool;
  if (tool !== "place") bbui.armed = null;
}

/** Command. Take a part from the tray into the hand and switch to the place tool. */
export function armPart(symbol, extra = {}) {
  bbui.armed = {symbol, rot: 0, span: undefined, ...extra};
  bbui.tool = "place";
}
