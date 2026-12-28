import {autoUpdate, computePosition, flip, offset, shift} from '@floating-ui/dom';

/**
 * Query. A length token in px, even when the theme writes it as calc() of other tokens (a custom property's computed value
 * keeps the calc() text, so parseFloat of it is NaN). Measures a hidden probe sized by the token.
 *
 * @param {HTMLElement} parent - element to hold the probe while it measures
 * @param {string} token - e.g. '--tooltip-gap'
 * @returns {number} px
 */
function lengthPx(parent, token) {
  const probe = Object.assign(document.createElement('div'), {});
  probe.style.cssText = `position:absolute;visibility:hidden;width:var(${token})`;
  parent.append(probe);
  const px = probe.getBoundingClientRect().width;
  probe.remove();
  return px;
}

/**
 * Command. Show every tooltip in the page in one style, instead of the browser's native one. The tooltip of an
 * element is its `title`, or the aria-label of a `button.theme-control` with no text,
 * unless it has `data-tooltip-none` (its name is plain from its icon; the aria-label still names it). Each `title` moves to `data-tooltip`
 * and is left empty, so no native tooltip shows: an element with no other name keeps the text as its aria-label (as its
 * aria-description if it has text). An SVG `<title>` only names its picture. The tooltip paints in the top layer, above menus and dialogs, and moves to
 * stay in the window. It waits and fades in by --tooltip-fade (at once for `data-tooltip-instant`, e.g. who a marker is); it hides at once, and moving to another control with a
 * tooltip while one shows switches at once. Iframes keep their titles, which name the frame. Style: `.immediate-tooltip`, from the --tooltip-*
 * tokens in shared/themes/themes.css.
 */
export function immediateTooltips() {
  const tip = Object.assign(document.createElement('div'), {className: 'immediate-tooltip', role: 'tooltip', popover: 'manual'});
  document.body.append(tip);
  let anchor = null, dismissed = null, stop = () => {};
  /** Command. Move an element's title to data-tooltip, or forget its tooltip when the app removed its title. */
  function adopt(element) {
    const text = element.getAttribute('title');
    if (text === '' || element.matches('iframe')) return;  // '' is this module's own blank
    if (element.dataset.tooltipAria) element.removeAttribute(element.dataset.tooltipAria);
    delete element.dataset.tooltip; delete element.dataset.tooltipAria;
    if (text !== null) {
      if (!element.hasAttribute('aria-label') && !element.hasAttribute('aria-labelledby')) element.setAttribute(element.dataset.tooltipAria = element.textContent.trim() ? 'aria-description' : 'aria-label', text);
      element.dataset.tooltip = text; element.setAttribute('title', '');
    }
    if (element === anchor) { anchor = null; show(element); }
  }
  /** Command. Adopt the titles in an inserted subtree; an SVG title becomes its picture's aria-label. */
  function scan(node) {
    if (!(node instanceof Element)) return;
    for (const element of [node, ...node.querySelectorAll('[title], svg title')]) {
      if (!element.matches('svg title')) { if (element.hasAttribute('title')) adopt(element); continue; }
      const svg = element.parentElement;
      if (!svg.hasAttribute('aria-label')) svg.setAttribute('aria-label', element.textContent);
      if (svg.getAttribute('aria-labelledby') === element.id) svg.removeAttribute('aria-labelledby');
      element.remove();
    }
  }
  /** Command. Show the tooltip of an element under it, or hide it for an element without one. */
  function show(element) {
    const text = element && (element.dataset.tooltip || (element.matches('button.theme-control:not([data-tooltip-none])') && !element.textContent.trim() && element.ariaLabel));
    if (element === anchor && text) return;
    if (!text) return hide();
    stop(); anchor = element; tip.textContent = text; tip.toggleAttribute('data-instant', 'tooltipInstant' in element.dataset);
    if (!tip.matches(':popover-open')) tip.showPopover();  // kept open on a switch, so the next tooltip shows without a new wait
    const gap = lengthPx(tip, '--tooltip-gap');
    stop = autoUpdate(element, tip, () => computePosition(element, tip, {strategy: 'fixed', placement: 'bottom', middleware: [offset(gap), flip({padding: gap}), shift({padding: gap})]})
      .then(({x, y}) => Object.assign(tip.style, {left: `${Math.round(x)}px`, top: `${Math.round(y)}px`})));
  }
  /** Command. Hide the tooltip. */
  function hide() { stop(); anchor = null; if (tip.matches(':popover-open')) tip.hidePopover(); }
  const target = event => event.target.closest?.('[data-tooltip], button.theme-control[aria-label]') ?? null;
  document.addEventListener('pointerover', event => { if (!dismissed || target(event) !== dismissed) { dismissed = null; show(target(event)); } });  // without the !dismissed test, null === null skipped the hide when moving onto a plain area
  document.addEventListener('pointerout', event => { if (!event.relatedTarget) hide(); });  // the pointer left the window or entered a frame
  document.addEventListener('pointerdown', () => { dismissed = anchor; hide(); }, true);  // as a native tooltip does, until the pointer leaves
  document.addEventListener('focusin', event => { if (event.target.matches(':focus-visible')) show(target(event)); });
  document.addEventListener('focusout', hide);
  scan(document.body);
  new MutationObserver(records => records.forEach(record => record.type === 'attributes' ? adopt(record.target) : record.addedNodes.forEach(scan)))
    .observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['title']});
}
