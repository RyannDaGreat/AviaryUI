/*
  The games' dialog boxes (Custom Field, a best-time name, Options, Card Backs) are windows owned by the game
  window, like the system's message boxes: the game is blocked until the dialog is answered.
*/

/**
 * Command. Opens a dialog window owned by `owner` and resolves with its answer (null on Cancel or close).
 *
 * Args:
 *   os, owner: the machine and the game window
 *   title (string): title bar text
 *   load (() => Promise<module>): the dialog component (it reads its inputs from win.args)
 *   args (object): the dialog's inputs
 */
export function openDialog(os, owner, {title, load, args = {}, cancelValue = null}) {
  return new Promise(resolve => {
    os.createWindow({appId: "__game-dialog", title, icon: null, size: {w: 300, h: 120}, resizable: false, autoSize: true,
      buttons: {min: false, max: false}, owner: owner.id, load, args: {...args, resolve, cancelValue}});
  });
}

/**
 * Command. Shows a best-scores table (ScoreTable.svelte) and resolves with the index of the button pressed
 * (closing the box or Escape answers 0, the OK button).
 */
export function showScores(os, owner, {title, rows, buttons = ["OK"]}) {
  return openDialog(os, owner, {title, load: () => import("./ScoreTable.svelte"), args: {rows, buttons}, cancelValue: 0});
}
