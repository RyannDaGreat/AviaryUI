// (motion-inspector) The viewer's live compositor and a counter that bumps after each drawn frame, so the scopes can read
// the current picture (compositor.readScope) without owning a renderer. The Viewer sets both; the main agent keeps this file.
export const viewerState = $state({compositor: null, frameVersion: 0});
