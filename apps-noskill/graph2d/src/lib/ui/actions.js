// Small Svelte attachments shared by rows.

/** Calls fn(event) on pointerdown without making the element "interactive" for a11y linting. */
export const onDown = (fn) => (node) => {
  node.addEventListener('pointerdown', fn);
  return () => node.removeEventListener('pointerdown', fn);
};
