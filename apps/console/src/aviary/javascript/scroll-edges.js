/**
 * Command (Svelte action). Gives a sideways-scrolling row two edge shadows (themes.css `.scroll-shadow`), shown while
 * content hides past that edge (`scrolled-left` / `scrolled-right` on the row). Vertical wheel scrolls the row sideways.
 * The shadows take no width, so a row that fits never scrolls; they are appended last, so the row's own children keep their indexes.
 * @param {HTMLElement} node - The scrolling row, a flex row with class `scroll-edges`.
 * @example <div class="scroll-edges" use:scrollEdges>…</div>  // scrolled to the middle: class="scroll-edges scrolled-left scrolled-right"
 */
export function scrollEdges(node) {
  const shadows = ['left', 'right'].map(side => Object.assign(document.createElement('span'), {className: `scroll-shadow ${side}`, ariaHidden: 'true'}));
  node.append(...shadows);
  node.style.setProperty('--scroll-edges-gap', getComputedStyle(node).columnGap.replace('normal', '0px'));  // each shadow cancels the gap beside it
  const measure = () => {
    node.style.setProperty('--scroll-edges-room', `${node.clientWidth / 2}px`);  // a shadow never reaches past the middle, so it never makes a short row scroll
    node.classList.toggle('scrolled-left', node.scrollLeft > 0);
    node.classList.toggle('scrolled-right', node.scrollLeft + node.clientWidth < node.scrollWidth - 1);
  };
  const wheel = event => { if (event.deltaY && !event.ctrlKey && node.scrollWidth > node.clientWidth) { node.scrollLeft += event.deltaY; event.preventDefault(); } };
  const resized = new ResizeObserver(measure);
  const watch = () => { resized.disconnect(); resized.observe(node); for (const child of node.children) resized.observe(child); measure(); };
  const changed = new MutationObserver(watch);  // tabs added, removed or renamed change the row's width without resizing it
  changed.observe(node, {childList: true, subtree: true, characterData: true});
  watch();
  node.addEventListener('scroll', measure);
  node.addEventListener('wheel', wheel, {passive: false});
  return {destroy() { resized.disconnect(); changed.disconnect(); node.removeEventListener('scroll', measure); node.removeEventListener('wheel', wheel); shadows.forEach(shadow => shadow.remove()); }};
}
