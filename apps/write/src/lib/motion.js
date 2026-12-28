// Motion shared by the panes that slide in and out. The duration lives in one CSS token (--panel-time), so the pane and
// the page that moves over for it (a CSS padding transition) always take the same time.
import {fly, fade} from 'svelte/transition';

/**
 * Query. The pane transition time in milliseconds, read from the `--panel-time` token.
 *
 * @example panelMs() // 180 (for --panel-time: 0.18s)
 */
export const panelMs = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--panel-time')) * 1000;

/** Svelte transition. A pane slides in from the window edge it docks to; `side` is -1 (left) or 1 (right). */
export const slide = (node, {side}) => fly(node, {x: `${side * 100}%`, duration: panelMs(), opacity: 1});

/** Svelte transition. An overlay fades in and out. */
export const fadeIn = node => fade(node, {duration: panelMs()});
