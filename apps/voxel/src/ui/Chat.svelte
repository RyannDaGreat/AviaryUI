<!-- Chat: the message log (lines fade out when the input is closed) and the input line. T or / opens the input; see game/chat.js and game/commands.js. -->
<script>
  import {onMount, tick} from "svelte";
  import {commonPrefix} from "../game/commands.js";
  let {game, open, initial = "", onclose} = $props();

  /** Milliseconds a line stays fully visible after it arrives while the input is closed, and how long it then takes to fade out. */
  const VISIBLE_MS = 10000, FADE_MS = 2000;
  /** Milliseconds between checks that fade old lines. */
  const FADE_TICK_MS = 250;

  /**
   * Pure function. How opaque a line is: 1 while the input is open or the line is young, then fading to 0.
   *
   * @param {number} age - milliseconds since the line arrived
   * @param {boolean} inputOpen
   * @returns {number} 0..1
   *
   * @example opacity(1000, false) // 1
   * @example opacity(11000, false) // 0.5
   * @example opacity(60000, false) // 0
   * @example opacity(60000, true) // 1
   */
  const opacity = (age, inputOpen) => inputOpen ? 1 : Math.max(0, Math.min(1, (VISIBLE_MS + FADE_MS - age) / FADE_MS));

  let version = $state(0);  // bumped by the subscription below: the log itself (game.chat.lines) is not reactive and can be long
  let now = $state(performance.now());
  let text = $state("");
  let hints = $state([]);
  let input = $state(null), log = $state(null);
  /** Position in the history while pressing Up and Down (-1: the line being typed), and that line. */
  let historyAt = -1, draft = "";
  /** The last Tab: the text before the completed word, the options, and which option is in the text now. */
  let tabState = null;

  /** The lines to draw: all of them while the input is open (the CSS skips drawing the off-screen ones), else only the recent ones, found by walking back from the newest until one has faded. */
  const visible = $derived.by(() => {
    void version;
    const all = game.chat.lines;
    if (open) return all.map(line => ({line, alpha: 1}));
    const recent = [];
    for (let i = all.length - 1; i >= 0; i--) {
      const alpha = opacity(now - all[i].at, false);
      if (alpha <= 0) break;
      recent.push({line: all[i], alpha});
    }
    return recent.reverse();
  });

  onMount(() => {
    version++;
    const stop = game.chat.subscribe(() => { version++; });
    const timer = setInterval(() => { now = performance.now(); }, FADE_TICK_MS);
    return () => { stop(); clearInterval(timer); };
  });

  $effect(() => {
    if (!open) return;
    text = initial; hints = []; historyAt = -1; tabState = null;
    tick().then(() => { input?.focus(); input?.setSelectionRange(text.length, text.length); });
  });

  $effect(() => {
    void visible.length; void open;
    tick().then(() => { if (log) log.scrollTop = log.scrollHeight; });
  });

  /** Command. Fills the input from the history: older (-1 step) or newer (+1). */
  function walkHistory(step) {
    const history = game.chat.history;
    if (!history.length || (historyAt === -1 && step < 0)) return;
    if (historyAt === -1) draft = text;
    const next = historyAt === -1 ? history.length - 1 : historyAt - step;
    historyAt = step > 0 ? Math.max(0, next) : next >= history.length ? -1 : next;
    text = historyAt === -1 ? draft : history[historyAt];
    tabState = null;
    tick().then(() => input?.setSelectionRange(text.length, text.length));
  }

  /** Command. Tab: completes the command name or argument at the end of the line, cycling through the options on repeated presses. */
  function complete() {
    if (tabState && text === tabState.head + tabState.options[tabState.index]) {
      tabState.index = (tabState.index + 1) % tabState.options.length;
      text = tabState.head + tabState.options[tabState.index];
      return;
    }
    const {start, options} = game.chat.commands.complete(text, game);
    hints = options.length > 1 ? options : [];
    if (!options.length) return;
    const head = text.slice(0, start), typed = text.slice(start), common = commonPrefix(options);
    if (options.length === 1) { text = head + options[0] + (start === 1 ? " " : ""); tabState = null; return; }
    if (common.length > typed.length) { text = head + common; tabState = null; return; }
    tabState = {head, options, index: 0};
    text = head + options[0];
  }

  function onkeydown(e) {
    e.stopPropagation();
    if (e.key === "Enter") { e.preventDefault(); const line = text; onclose(); game.chat.submit(line, game); }
    else if (e.key === "ArrowUp") { e.preventDefault(); walkHistory(1); }
    else if (e.key === "ArrowDown") { e.preventDefault(); walkHistory(-1); }
    else if (e.key === "Tab") { e.preventDefault(); complete(); }
  }
</script>

<div class="chat" class:open>
  <div class="chat-log" bind:this={log} role="log" aria-label="Chat" aria-live="polite">
    {#each visible as {line, alpha} (line.id)}
      <div class="chat-line {line.kind}" style:opacity={alpha}>{#if line.kind === "player"}<span class="chat-from">&lt;{line.from}&gt;</span> {/if}{line.text}</div>
    {/each}
  </div>
  {#if open}
    {#if hints.length}<div class="chat-hints" role="status">{hints.join("  ")}</div>{/if}
    <div class="chat-input">
      <input bind:this={input} bind:value={text} {onkeydown} oninput={() => { hints = []; tabState = null; historyAt = -1; }} aria-label="Chat message or command" autocomplete="off" autocapitalize="off" spellcheck="false" />
    </div>
  {/if}
</div>
