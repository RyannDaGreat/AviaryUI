/**
 * What the scenes of village work need from the running game and cannot get from where they are built: the world (the plowland changes its
 * field blocks) and the length of a day (the field cycle is counted in days). `work/index.js` fills it every frame; a scene built before the
 * first fill does nothing until then. One object, owned by the game's `Work`, never a global the scenes write.
 */
export const host = {world: null, daySeconds: 720};
