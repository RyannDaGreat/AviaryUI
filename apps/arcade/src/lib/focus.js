/**
 * Query. Whether the game (Ruffle's element) has the keyboard. While it does, every key belongs to the game and the app's single-key shortcuts stay quiet.
 *
 * @returns {boolean}
 */
export const gameHasKeys = () => document.activeElement?.tagName === "RUFFLE-PLAYER";
