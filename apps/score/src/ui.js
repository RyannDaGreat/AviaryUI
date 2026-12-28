/**
 * Handles the commands use to open dialogs. Each dialog component fills in its own entry when it mounts, so commands never import components.
 */
export const dialogs = {
  /** Command. Open the New score dialog. */
  newScore: () => {},
  /** Command. Open the help dialog. */
  help: () => {},
  /** Command. Ask for one line of text. Resolves with the text, or null when cancelled. */
  prompt: async () => null,
};
