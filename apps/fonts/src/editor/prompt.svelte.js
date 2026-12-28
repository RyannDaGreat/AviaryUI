/** The open text question, if any; Prompt.svelte shows it. */
export const prompting = $state({current: null});

/**
 * Command. Asks for one line of text in a modal. Resolves with the text, or null for Cancel, Escape and an outside click.
 *
 * @param {{title: string, label: string, value?: string, hint?: string, ok?: string}} options - title names the dialog; label sits before the field; hint is a line of help under it; ok is the main button's text
 * @returns {Promise<string|null>}
 * @example await promptText({title: "New font", label: "Family", value: "My Font", ok: "Create"}) // "Penguin Hand"
 */
export const promptText = options => new Promise(resolve => { prompting.current = {value: "", hint: "", ok: "OK", ...options, resolve}; });
