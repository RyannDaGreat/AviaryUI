/**
 * Which panes of the normal view show (View tab): the speaker notes under the canvas and the side pane. App.svelte
 * reads it to lay out the work area.
 */
export const panes = $state({notes: true, side: true});
