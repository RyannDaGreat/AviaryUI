import {createSubscriber} from 'svelte/reactivity';

/*
  Command registry (template). One list of commands feeds the keyboard, the command palette (CommandPalette.svelte) and
  the shortcut bar (ShortcutBar.svelte), so a shortcut, its palette row and its hint never disagree.

  A command: {id, label, run(context), group?, keys?, aliases?, icon?, enabled?(context), when?(context), state?(context),
  hint?, palette?, typing?, native?}
    keys      one shortcut, e.g. ['Mod', 'K'] (Mod is Cmd on a Mac, Ctrl elsewhere); aliases: more of them, [['Mod', 'Shift', 'P']]
    group     shown and searched as "Group: Label" in the palette
    icon      an Iconify name from the bundled set, e.g. 'mdi:play'
    enabled   false: the palette shows the row disabled, the key does nothing, the bar hides the hint
    when      false: the command does not apply here at all (not in the palette, not on a key, not in the bar)
    state     a badge in the palette row; true/false show as On/Off
    hint      the bar's text (default: label); false hides it; a function of the context returns either
    palette   false: not in the palette (keys and bar only)
    typing    true: its keys also work while the focus is in a text field (Ctrl/Cmd+K does)
    native    true: the page or browser handles it (a drag, the wheel, Mod+F); listed in the bar only, never run
    repeat    true: holding the key runs it again and again (nudge, undo)
    keyWhen   a further condition only the shortcut checks (focus is in a list); the palette and the bar ignore it
    passthrough true: the key is left to the browser (copy, cut and paste events); the palette still runs it
  The context is whatever the app passes (selection, focused region, mode); every predicate gets it.
*/

const MODIFIERS = ['Mod', 'Shift', 'Alt'];
const NAMED_KEYS = new Set(['Space', 'Enter', 'Escape', 'Tab', 'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ...Array.from({length: 12}, (_, i) => `F${i + 1}`)]);
export const GESTURE_ICONS = Object.freeze({Click: 'mdi:cursor-default-click', Drag: 'mdi:cursor-move', Wheel: 'mdi:mouse-scroll-wheel', Pinch: 'mdi:gesture-pinch', Arrows: 'mdi:arrow-all'});
const TEXT_ENTRY = 'input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset], [type=range], [type=color], [type=file]), textarea, select, [contenteditable]:not([contenteditable=false])';
export const ACTIVATES = 'button, a[href], summary, input, [role=button], [role=checkbox], [role=radio], [role=switch], [role=option], [role=tab]';  // Space and Enter belong to these
const PUNCTUATION_CODES = Object.freeze({']': 'BracketRight', '[': 'BracketLeft', '=': 'Equal', '-': 'Minus', ';': 'Semicolon', "'": 'Quote', '\\': 'Backslash', '/': 'Slash', ',': 'Comma', '.': 'Period', '`': 'Backquote'});  // the physical key of a punctuation shortcut: Shift changes the typed character ('}' for ']') but not the key
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MAC_LABELS = {Mod: '⌘', Shift: '⇧', Alt: '⌥'};
const LABELS = {Mod: 'Ctrl', Escape: 'Esc', Delete: 'Del', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', PageUp: 'PgUp', PageDown: 'PgDn'};

/**
 * Pure function. Every shortcut of a command: its keys, then its aliases.
 * @param {{keys?: string[], aliases?: string[][]}} command
 * @returns {string[][]}
 * @example bindings({keys: ['Mod', 'Z'], aliases: [['Mod', 'Shift', 'Z']]}) // [['Mod','Z'], ['Mod','Shift','Z']]
 * @example bindings({label: 'Clear hidden'}) // []
 */
export function bindings(command) {
  return [command.keys, ...(command.aliases ?? [])].filter(Boolean);
}

/**
 * Pure function. How a key token reads on a key cap, on a Mac or elsewhere.
 * @param {string} key Token: 'Mod', 'Shift', 'Alt', 'Ctrl', a named key ('Escape', 'ArrowUp') or one character.
 * @param {boolean} [mac] Mac symbols (⌘ ⇧ ⌥); default: this machine.
 * @returns {string}
 * @example keyLabel('Mod', true) // '⌘'
 * @example keyLabel('Mod', false) // 'Ctrl'
 * @example keyLabel('ArrowUp', false) // '↑'
 * @example keyLabel('K', false) // 'K'
 */
export function keyLabel(key, mac = MAC) {
  return (mac && MAC_LABELS[key]) || LABELS[key] || key;
}

/**
 * Pure function. The key token of a keyboard event: 'Space', a named key, or one upper-case character. With Alt held, a
 * letter or digit comes from the physical key, because Alt on a Mac types another character (Alt+S is ß).
 * @param {{key: string, code?: string, altKey?: boolean}} event
 * @returns {string}
 * @example eventKey({key: 'k', code: 'KeyK'}) // 'K'
 * @example eventKey({key: ' ', code: 'Space'}) // 'Space'
 * @example eventKey({key: 'ß', code: 'KeyS', altKey: true}) // 'S'
 * @example eventKey({key: 'ArrowUp', code: 'ArrowUp'}) // 'ArrowUp'
 */
export function eventKey(event) {
  const physical = event.altKey && /^(?:Key([A-Z])|Digit(\d))$/.exec(event.code ?? '');
  if (physical) return physical[1] ?? physical[2];
  if (event.key === ' ') return 'Space';
  return event.key.length === 1 ? event.key.toUpperCase() : event.key;
}

/**
 * Pure function. Whether a keyboard event presses this shortcut. Mod is Cmd or Ctrl. For a punctuation key alone, Shift is
 * part of the character ('?' is Shift+/), so it is not compared; with Mod or Alt held it is (Mod+] and
 * Mod+Shift+] are two shortcuts).
 * @param {string[]} binding e.g. ['Mod', 'Shift', 'P']
 * @param {{key: string, code?: string, metaKey?: boolean, ctrlKey?: boolean, shiftKey?: boolean, altKey?: boolean}} event
 * @returns {boolean}
 * @example matchesBinding(['Mod', 'K'], {key: 'k', ctrlKey: true}) // true
 * @example matchesBinding(['Mod', 'K'], {key: 'k'}) // false
 * @example matchesBinding(['Mod', 'Shift', 'P'], {key: 'P', metaKey: true, shiftKey: true}) // true
 * @example matchesBinding(['?'], {key: '?', shiftKey: true}) // true
 * @example matchesBinding(['Mod', ']'], {key: ']', code: 'BracketRight', ctrlKey: true, shiftKey: true}) // false (that is Mod+Shift+])
 * @example matchesBinding(['Mod', 'Shift', ']'], {key: '}', code: 'BracketRight', ctrlKey: true, shiftKey: true}) // true (the typed character is '}', the key is ])
 */
export function matchesBinding(binding, event) {
  const main = binding.at(-1), mods = new Set(binding.slice(0, -1));
  const punctuation = main.length === 1 && !/[A-Z0-9]/.test(main) && !mods.has('Mod') && !mods.has('Alt');
  const sameKey = eventKey(event) === main || (PUNCTUATION_CODES[main] !== undefined && PUNCTUATION_CODES[main] === event.code);
  return sameKey && mods.has('Mod') === Boolean(event.metaKey || event.ctrlKey) && mods.has('Alt') === Boolean(event.altKey)
    && (punctuation || mods.has('Shift') === Boolean(event.shiftKey));
}

/**
 * Pure function. Throw unless a shortcut is modifiers then one key the dispatcher can match. Gestures (Click, Drag, Wheel,
 * Pinch) and Ctrl are for native commands only: the page handles them, the bar only names them.
 * @param {string[]} binding
 * @param {object} command The owner, for the error message and its `native` flag.
 * @returns {void}
 * @throws {Error} Names the command and the shortcut.
 * @example checkBinding(['Mod', 'Shift', 'P'], {id: 'palette'}) // ok
 * @example checkBinding(['Ctrl', 'Wheel'], {id: 'zoom', native: true}) // ok
 * @example checkBinding(['Mod', 'k'], {id: 'x'}) // throws Error: Command "x": bad shortcut Mod+k
 */
export function checkBinding(binding, command) {
  const main = binding.at(-1), mods = binding.slice(0, -1);
  const allowed = command.native ? [...MODIFIERS, 'Ctrl'] : MODIFIERS;
  const key = NAMED_KEYS.has(main) || (typeof main === 'string' && main.length === 1 && main === main.toUpperCase() && main.trim()) || (command.native && main in GESTURE_ICONS);
  if (!key || mods.some(mod => !allowed.includes(mod)) || new Set(mods).size !== mods.length) throw new Error(`Command "${command.id}": bad shortcut ${binding.join('+')}`);
}

/**
 * Pure function. A command's palette badge: booleans read On/Off, anything else as it is.
 * @param {*} value
 * @returns {string|undefined}
 * @example stateLabel(true) // 'On'
 * @example stateLabel('Dark') // 'Dark'
 * @example stateLabel(undefined) // undefined
 */
export function stateLabel(value) {
  return typeof value === 'boolean' ? (value ? 'On' : 'Off') : value;
}

/**
 * Query. Whether a keydown from this element is the user typing text, so plain shortcuts must not fire.
 * @param {EventTarget|null} target
 * @returns {boolean}
 * @example // focus in <input type="search">: true; in <input type="checkbox"> or on a button: false
 */
export function isTyping(target) {
  return Boolean(target?.closest?.(TEXT_ENTRY));
}

/**
 * Pure function. Make an empty command registry. Its queries are reactive in Svelte: a $derived or an effect that reads
 * them reruns when commands are registered or run, and when the app state its predicates read changes.
 * @param {{Space?: string|Function, Enter?: string|Function}} [options.activates] per key, the selector of elements that keep a plain press of it for themselves
 *   (or a function of the event that says so: a mode that owns Space and Enter even on a focused button).
 * @returns {{register: Function, get: Function, available: Function, palette: Function, hints: Function, run: Function,
 *   keydown: Function, listen: Function, recent: string[]}}
 * @example
 *   const commands = createRegistry();
 *   commands.register({id: 'play', label: 'Play', keys: ['Space'], run: () => {}});
 *   commands.hints({}).map(hint => hint.label) // ['Play']
 */
export function createRegistry({activates = {Space: ACTIVATES, Enter: ACTIVATES}} = {}) {
  const entries = new Map();  // id -> command, in registration order
  let recent = [];  // ids of the commands run, most recent first
  let changed = () => {};
  const track = createSubscriber(update => { changed = update; return () => { changed = () => {}; }; });
  /** Query. Whether a command applies in this context at all. */
  const applies = (command, context) => !command.when || command.when(context);
  /** Query. Whether it applies and can run now. */
  const ready = (command, context) => applies(command, context) && (!command.enabled || command.enabled(context));

  return {
    /**
     * Command. Add commands. Throws on a missing id, label or handler, a duplicate id, or a bad shortcut.
     * @param {...object} commands
     * @returns {() => void} Removes them again (for onMount cleanup).
     */
    register(...commands) {
      for (const command of commands) {
        if (!command.id || !command.label) throw new Error(`Command without id or label: ${JSON.stringify(command)}`);
        if (entries.has(command.id)) throw new Error(`Duplicate command: ${command.id}`);
        if (!command.native && typeof command.run !== 'function') throw new Error(`Command "${command.id}" has no run function (mark it native if the page handles it)`);
        bindings(command).forEach(binding => checkBinding(binding, command));
      }
      for (const command of commands) entries.set(command.id, command);
      changed();
      return () => { for (const command of commands) entries.delete(command.id); changed(); };
    },
    /** Query. The command with this id; throws for an unknown id. */
    get(id) {
      track();
      if (!entries.has(id)) throw new Error(`Unknown command: ${id}`);
      return entries.get(id);
    },
    /** Query. Every command, in registration order, whatever its context (the shortcuts dialog lists these). */
    all() {
      track();
      return [...entries.values()];
    },
    /** Query. Whether the command applies and is enabled in this context (for a button's disabled state). */
    available(id, context = {}) {
      return ready(this.get(id), context);
    },
    /** Query. The palette's commands for this context, each with `disabled` and its `state` badge. */
    palette(context = {}) {
      track();
      return [...entries.values()].filter(command => !command.native && command.palette !== false && applies(command, context))
        .map(command => ({...command, disabled: !ready(command, context), state: stateLabel(command.state?.(context))}));
    },
    /** Query. The bar's hints for this context: commands with keys that work now. Each is {id, keys, label}; the bar shows only the first shortcut, the palette shows them all. */
    hints(context = {}) {
      track();
      return [...entries.values()].flatMap(command => {
        const text = typeof command.hint === 'function' ? command.hint(context) : command.hint;
        if (!command.keys || text === false || !ready(command, context)) return [];
        return [{id: command.id, keys: command.keys, label: typeof text === 'string' ? text : command.label}];
      });
    },
    /** Query. Ids of the commands run, most recent first (the palette lists these first). */
    get recent() {
      track();
      return recent;
    },
    /**
     * Command. Run a command if it is available; record it as recent.
     * @returns {boolean} Whether it ran.
     */
    run(id, context = {}) {
      const command = this.get(id);
      if (command.native) throw new Error(`Native command "${id}" is handled by the page and cannot be run`);
      if (!ready(command, context)) return false;
      recent = [id, ...recent.filter(other => other !== id)];
      changed();
      command.run(context);
      return true;
    },
    /**
     * Command. Run the command whose shortcut this keydown presses. Leaves alone: typing in a text field (unless the
     * command has `typing`), Space and Enter on a focused button or link, IME composition, handled events. A held key
     * runs a command once unless it has `repeat`; `passthrough` leaves the key to the browser.
     * Throws if two available commands share the pressed shortcut.
     * @returns {boolean} Whether a command ran (the event is then default-prevented).
     */
    keydown(event, context = {}) {
      if (event.defaultPrevented || event.isComposing) return false;
      const typing = isTyping(event.target), plain = !(event.metaKey || event.ctrlKey || event.altKey);
      const keeps = activates[eventKey(event)];  // a selector per key: Space is the transport there, so it is left alone only on elements that use it themselves
      if (plain && keeps && (typeof keeps === 'function' ? keeps(event) : event.target?.closest?.(keeps))) return false;
      const matches = [...entries.values()].filter(command => !command.native && (command.typing || !typing)
        && bindings(command).some(binding => matchesBinding(binding, event)) && ready(command, context) && (!command.keyWhen || command.keyWhen(context)));
      if (matches.length > 1) throw new Error(`Shortcut conflict: ${matches.map(command => command.id).join(', ')}`);
      if (!matches.length) return false;
      const [command] = matches;
      if (command.passthrough) return false;  // the browser handles the key (copy, cut and paste events); the palette still calls run
      event.preventDefault();
      if (event.repeat && !command.repeat) return false;  // a held key runs a command once, unless it asks to repeat (nudge, undo)
      return this.run(command.id, context);
    },
    /**
     * Command. Dispatch every keydown in the window. Call once, in onMount: onMount(() => commands.listen(() => context)).
     * @param {() => object} [getContext] The app's current context.
     * @returns {() => void} Stops listening.
     */
    listen(getContext = () => ({})) {
      const handler = event => this.keydown(event, getContext());
      addEventListener('keydown', handler);
      return () => removeEventListener('keydown', handler);
    },
  };
}
