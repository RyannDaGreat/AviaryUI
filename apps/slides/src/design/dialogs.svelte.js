/**
 * Which design dialog is open: rename holds the id of the layout being renamed (RenameLayoutDialog, in the master rail);
 * colours and size are set to true to open the Theme colours and Slide size dialogs (DesignDialogs, mounted by App).
 */
export const designDialogs = $state({rename: null, colors: false, size: false});
