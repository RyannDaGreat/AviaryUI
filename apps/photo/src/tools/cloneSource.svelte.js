// The clone stamp's and healing brush's source: the point Alt+click set, and (while painting) the offset from the
// pointer to it. Both tools share one source, as in other editors.
export const cloneSource = $state({set: false, x: 0, y: 0, offset: null});  // offset: {dx, dy} added to the pointer to find the source, or null before the first stroke
