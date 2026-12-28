/*
  Doodle's dialog boxes (Attributes, Flip and Rotate, Stretch and Skew, Edit Colors) are windows owned by the Doodle
  window, like the system's message boxes: the owner is blocked until the dialog is answered.
*/

/**
 * Command. Opens a dialog window owned by `owner` and resolves with its answer (null on Cancel or close).
 *
 * Args:
 *   os, owner: the machine and the Doodle window
 *   title (string): title bar text
 *   load (() => Promise<module>): the dialog component
 *   args (object): the dialog's inputs (it reads them from win.args)
 */
export function openDialog(os, owner, {title, load, args}) {
  return new Promise(resolve => {
    os.createWindow({appId: "__doodle-dialog", title, icon: null, size: {w: 300, h: 120}, resizable: false, autoSize: true,
      buttons: {min: false, max: false}, owner: owner.id, load, args: {...args, resolve, cancelValue: null}});
  });
}
