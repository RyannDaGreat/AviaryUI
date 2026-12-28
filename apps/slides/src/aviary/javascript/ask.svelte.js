/** The open question, if any; Ask.svelte shows it. */
export const question = $state({current: null});

/**
 * Command. Asks one question in a modal and resolves with the chosen button's value, or null for Escape and the close button.
 * The last choice is the main action and has focus, so Enter picks it; a choice valued "cancel" sits at the far left.
 *
 * @param {string} title - Title bar text.
 * @param {string} text - The question.
 * @param {Array<{value: string, label: string}>} choices - Buttons in order; the main action last.
 * @returns {Promise<string|null>}
 *
 * @example await ask("Name taken", "query_2 is already a tab name.", [{value: "cancel", label: "Cancel name"}, {value: "ok", label: "OK"}]) // "ok"
 */
export const ask = (title, text, choices) => new Promise(resolve => { question.current = {title, text, choices, resolve}; });
