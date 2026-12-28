/** The open name prompt, if any; PromptDialog.svelte shows it. */
export const prompting = $state({current: null});

/**
 * Command. Asks for one line of text in a dialog. Resolves with the text, or null when cancelled.
 * @param {string} title accessible name of the dialog, also its label
 * @param {string} label short label before the field
 * @param {string} initial starting text
 * @returns {Promise<string|null>}
 */
export const promptText = (title, label, initial = "") => new Promise(resolve => { prompting.current = {title, label, initial, resolve}; });
