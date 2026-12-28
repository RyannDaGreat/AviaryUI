/**
 * Command. Keeps a key press inside a text field, so typing a letter or digit never reaches the app's shortcuts. A press
 * with Ctrl or Cmd held still travels on, so Ctrl/Cmd+K opens the command palette from any field; the registry itself
 * ignores every other shortcut while a field has the focus.
 *
 * @param {KeyboardEvent} event - A keydown inside an input
 *
 * @example keepTyping(new KeyboardEvent("keydown", {key: "a"})) // stops it: "a" stays in the field
 * @example keepTyping(new KeyboardEvent("keydown", {key: "k", ctrlKey: true})) // lets it through: the palette opens
 */
export function keepTyping(event) {
  if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
}
