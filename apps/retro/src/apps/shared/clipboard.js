/*
  The real clipboard for text, for programs inside the simulated systems. The browser's Clipboard API only exists on
  secure pages (https or localhost); over plain http (a LAN address) it is missing, so copying falls back to the old
  execCommand route and pasting says plainly to use Ctrl+V.
*/

/**
 * Command. Copies text to the real clipboard. Without the Clipboard API (plain http) it selects the text in a hidden
 * field and runs the browser's copy command, then gives focus back. Shows a message box (owner: win) if both fail.
 * Returns true on success.
 *
 * Args:
 *   os (Machine): the machine, for os.alert
 *   win (object): the program's window, owner of the message box
 *   text (string): what to copy
 *
 * Examples:
 *   await copyText(os, win, "12345") // true, "12345" is on the clipboard
 */
export async function copyText(os, win, text) {
  try {
    if (navigator.clipboard) await navigator.clipboard.writeText(text);
    else copyWithCommand(text);
    return true;
  } catch (error) {
    await os.alert({title: os.appName(win.appId), message: `The browser did not allow copying (${error.message}).`, icon: "error", owner: win});
    return false;
  }
}

/**
 * Command. Reads text from the real clipboard. Returns null, after telling the user to press Ctrl+V, where the browser
 * does not let a page read the clipboard (plain http).
 *
 * Examples:
 *   await pasteText(os, win) // "12345", or null on plain http
 */
export async function pasteText(os, win) {
  try {
    if (navigator.clipboard) return await navigator.clipboard.readText();
    await os.alert({title: os.appName(win.appId), message: "This page is not on https, so the browser does not let it read the clipboard. Paste with Ctrl+V instead.", icon: "info", owner: win});
  } catch (error) {
    await os.alert({title: os.appName(win.appId), message: `The browser did not allow pasting (${error.message}). Paste with Ctrl+V instead.`, icon: "error", owner: win});
  }
  return null;
}

/**
 * Command. Copy through a temporary hidden text field (works without the Clipboard API). Restores focus afterwards.
 * Throws if the browser refuses the copy command.
 */
function copyWithCommand(text) {
  const previous = document.activeElement;
  const field = Object.assign(document.createElement("textarea"), {value: text});
  Object.assign(field.style, {position: "fixed", opacity: "0", pointerEvents: "none"});
  document.body.append(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  previous?.focus?.();
  if (!copied) throw new Error("copy command refused");
}
