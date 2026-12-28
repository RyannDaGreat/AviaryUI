// The status line (bottom bar): what just happened, or what went wrong. Errors are also written to the console.
export const status = $state({text: "", error: false});

/** Command. Shows a message in the status line. */
export function say(text, error = false) { status.text = text; status.error = error; }

/**
 * Command. Runs an async task and reports its outcome: a returned sentence goes to the status line; a thrown error is shown there
 * (in the error colour) and logged on the console. A task that returns null/undefined (the user cancelled) says nothing.
 *
 * @param {() => Promise<string|null|undefined>} task
 */
export async function attempt(task) {
  try {
    const text = await task();
    if (text) say(text);
  } catch (error) {
    console.error(error);
    say(error.message ?? String(error), true);
  }
}
