/**
 * State of WebSurge's own window (the real Surge interface): whether it is open and which channel it edits. The window
 * follows the selected channel when that is a WebSurge channel (WebSurgeWindow.svelte).
 */
export const websurgeWindow = $state({open: false, channelId: null});

/**
 * Command. Open the window for a WebSurge channel.
 *
 * @param {string} channelId
 */
export function openWebSurgeWindow(channelId) {
  websurgeWindow.channelId = channelId;
  websurgeWindow.open = true;
}

/** Command. Close the window. */
export function closeWebSurgeWindow() {
  websurgeWindow.open = false;
}
