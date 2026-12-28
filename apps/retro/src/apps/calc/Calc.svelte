<!--
  Calculator: standard and scientific views, memory, keyboard entry, copy and paste. The logic is calc.js.
  This is the reference program for the program API (see README.md "Program API").
-->
<script>
  import {INITIAL, step, keyFor} from "./calc.js";
  import {copyText, pasteText} from "../shared/clipboard.js";

  let {os, win} = $props();

  const STANDARD = [
    ["MC", "7", "8", "9", "÷", "√"],
    ["MR", "4", "5", "6", "×", "%"],
    ["MS", "1", "2", "3", "−", "1/x"],
    ["M+", "0", "±", ".", "+", "="],
  ];
  const SCIENTIFIC = ["sin", "cos", "tan", "log", "ln", "n!", "π", "x²", "^"];
  const SIZES = {standard: {w: 260, h: 216}, scientific: {w: 260, h: 315}};

  let state = $state(INITIAL);
  let view = $state("standard");
  let root = $state();
  $effect(() => { root?.focus({preventScroll: true}); });  // typed keys work at once, before any button was clicked

  /** Command. Presses a key, with the system click. */
  function press(key) {
    state = step(state, key);
  }

  /** Command. Switches view and resizes the window to fit it. */
  function setView(next) {
    view = next;
    os.patch(win, SIZES[next]);
  }

  /** Command. Copies the display to the real clipboard. */
  async function copy() {
    await copyText(os, win, state.display);
  }

  /** Command. Types a number from the real clipboard; non-numbers are refused with a beep. */
  async function paste() {
    const pasted = await pasteText(os, win);
    if (pasted === null) return;
    const text = pasted.trim();
    if (!/^-?\d+(\.\d+)?$/.test(text)) return os.sound("error");
    state = {...state, display: text, fresh: false};
  }

  $effect(() => {
    os.setMenus(win, [
      {label: "&Edit", items: [{label: "&Copy", shortcut: "Ctrl+C", action: copy}, {label: "&Paste", shortcut: "Ctrl+V", action: paste}]},
      {label: "&View", items: [
        {label: "S&tandard", radio: true, checked: view === "standard", action: () => setView("standard")},
        {label: "&Scientific", radio: true, checked: view === "scientific", action: () => setView("scientific")},
      ]},
      {label: "&Help", items: [{label: "&About Calculator", action: () => os.alert({title: "About Calculator", message: `Calculator for ${os.def.name}\nA pocket calculator for your desk.`, owner: win})}]},
    ]);
  });

  /** Command. Keyboard entry while the window has focus. */
  function keydown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = keyFor(event.key);
    if (key) { event.preventDefault(); press(key); }
  }

  /** Pure function. CSS class for a key's colour role. Example: role("7") // "digit" */
  function role(key) {
    if (/^[0-9.±]$/.test(key)) return "digit";
    if (key.startsWith("M")) return "memory";
    if (["÷", "×", "−", "+", "="].includes(key)) return "op";
    return "fn";
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (keyboard entry for the whole calculator; every key is also a button) -->
<div class="calc" tabindex="-1" bind:this={root} onkeydown={keydown}>
  <div class="display r-field" role="status" aria-label="Display">{state.display}</div>
  <div class="row-top">
    <span class="mem r-sunken" aria-label="Memory">{state.memory !== 0 ? "M" : ""}</span>
    <button type="button" class="r-btn wide fn" onclick={() => press("⌫")}>Back</button>
    <button type="button" class="r-btn wide fn" onclick={() => press("CE")}>CE</button>
    <button type="button" class="r-btn wide fn" onclick={() => press("C")}>C</button>
  </div>
  {#if view === "scientific"}
    <div class="grid sci">
      {#each SCIENTIFIC as key}<button type="button" class="r-btn fn" onclick={() => press(key)}>{key}</button>{/each}
    </div>
  {/if}
  <div class="grid">
    {#each STANDARD.flat() as key}<button type="button" class="r-btn {role(key)}" onclick={() => press(key)}>{key}</button>{/each}
  </div>
</div>

<style>
  .calc {
    --pad: 8px; --gap: 5px; --display-h: 26px; --key-h: 28px; --mem-w: 30px;
    --digit: #0000c0; --op: #c00000; --memory: #c00000; --fn: #800080;
    display: flex; flex-direction: column; gap: var(--gap); padding: var(--pad); height: 100%; background: var(--r-face);
  }
  .display { height: var(--display-h); display: flex; align-items: center; justify-content: flex-end; font-size: 1.15em; overflow: hidden; white-space: nowrap; }
  .row-top { display: grid; grid-template-columns: var(--mem-w) 1fr 1fr 1fr; gap: var(--gap); }
  .mem { display: flex; align-items: center; justify-content: center; }
  .grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: var(--gap); }
  .grid.sci { grid-template-columns: repeat(3, 1fr); }
  .grid :global(.r-btn), .row-top :global(.r-btn) { height: var(--key-h); padding: 0; min-width: 0; }
  .digit { color: var(--digit); }
  .op { color: var(--op); }
  .memory { color: var(--memory); }
  .fn { color: var(--fn); }
  :global([data-skin="pebble"]) .calc { --digit: #000; --op: #000; --memory: #000; --fn: #000; }
</style>
