<!--
  Floe Prompt: a text-mode command shell over the virtual disk (commands.js). History with Up / Down, Tab
  completes command and file names, COLOR changes the colours, a blinking block cursor.
-->
<script>
  import {tick, untrack} from "svelte";
  import {run, words, resolvePath, COMMAND_NAMES} from "./commands.js";
  import {dirname, basename} from "../../os/vfs.js";
  import {copyText, pasteText} from "../shared/clipboard.js";

  let {os, win} = $props();

  const PALETTE = ["#000000", "#0000aa", "#00aa00", "#00aaaa", "#aa0000", "#aa00aa", "#aa5500", "#aaaaaa",
    "#555555", "#5555ff", "#55ff55", "#55ffff", "#ff5555", "#ff55ff", "#ffff55", "#ffffff"];

  let cwd = $state("/");
  let lines = $state(untrack(() => [`${os.def.name}`, "(C) Copyright Rookery Systems 1981-" + os.def.era + ".", "Type HELP for a list of commands.", ""]));
  let input = $state("");
  let history = $state([]);
  let historyAt = -1;
  let colors = $state({bg: PALETTE[0], fg: PALETTE[7]});
  let field = $state(), screen = $state();

  const prompt = $derived(`${os.fs.display(cwd)}>`);  // "C:\>" at the root, "C:\Documents>" below it

  /** Command. Prints lines (the whole scrollback is kept) and scrolls to the end. */
  async function print(more) {
    for (const line of more) lines.push(line);  // one at a time: push(...more) would pass a huge DIR listing as too many arguments
    await tick();
    screen?.scrollTo(0, screen.scrollHeight);
  }

  /** Command. Runs the typed line. */
  function submit() {
    const line = input;
    input = "";
    historyAt = -1;
    if (line.trim()) history = [...history, line];
    let cleared = false;
    const output = run(line, {
      os, cwd, history,
      setCwd: path => { cwd = path; },
      clear: () => { cleared = true; },
      exit: () => os.close(win.id),
      color: code => {
        const [bg, fg] = code.padStart(2, "0").split("").map(digit => parseInt(digit, 16));
        if (Number.isNaN(bg) || Number.isNaN(fg) || bg === fg) return false;
        colors = {bg: PALETTE[bg], fg: PALETTE[fg]};
        return true;
      },
    });
    if (cleared) { lines = []; return; }
    print([`${prompt}${line}`, ...output]);
  }

  /** Pure function. Completes the last word of a line from candidates; returns the line unchanged if ambiguous. */
  function complete(line, candidates) {
    const parts = words(line), last = line.endsWith(" ") ? "" : (parts.at(-1) ?? "");
    const matches = candidates.filter(c => c.toLowerCase().startsWith(last.toLowerCase()));
    if (matches.length !== 1) return line;
    const done = matches[0].includes(" ") ? `"${matches[0]}"` : matches[0];
    return line.slice(0, line.length - last.length) + done;
  }

  /** Command. Keys in the input: Enter runs, Up/Down walk the history, Tab completes, Escape clears. */
  function keydown(event) {
    if (event.key === "Enter") { event.preventDefault(); submit(); }
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      if (!history.length) return;
      historyAt = event.key === "ArrowUp" ? (historyAt < 0 ? history.length - 1 : Math.max(0, historyAt - 1)) : Math.min(history.length, historyAt + 1);
      input = history[historyAt] ?? "";
    } else if (event.key === "Tab") {
      event.preventDefault();
      const isFirst = words(input).length <= 1 && !input.endsWith(" ");
      const typed = words(input).at(-1) ?? "";
      const folder = typed.includes("\\") ? resolvePath(typed.slice(0, typed.lastIndexOf("\\") + 1), cwd) : cwd;
      const files = os.fs.exists(folder) ? os.fs.list(folder).map(node => node.name) : [];
      input = complete(input, isFirst ? COMMAND_NAMES : files);
    } else if (event.key === "Escape") { event.preventDefault(); input = ""; }
  }

  $effect(() => {
    os.setMenus(win, [
      {label: "&Edit", items: [
        {label: "&Copy all text", action: () => copyText(os, win, lines.join("\n"))},
        {label: "&Paste", shortcut: "Ctrl+V", native: true, action: async () => { input += await pasteText(os, win) ?? ""; }},
        {label: "C&lear screen", action: () => { lines = []; }},
      ]},
      {label: "&Help", items: [{label: "&Commands", action: () => print(run("help", {os, cwd, history}))}]},
    ]);
  });

  $effect(() => { tick().then(() => field?.focus()); });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (a click anywhere puts the cursor in the command line, as in a console) -->
<div class="prompt" style="--bg:{colors.bg};--fg:{colors.fg}" bind:this={screen} onclick={() => { if (!getSelection()?.toString()) field?.focus(); }}>
  {#each lines as line, i (i)}<div class="line">{line || " "}</div>{/each}
  <label class="line entry"><span>{prompt}</span><input bind:this={field} bind:value={input} onkeydown={keydown} spellcheck="false" autocomplete="off" aria-label="Command" /></label>
</div>

<style>
  .prompt {
    --size: 18px; --pad: 4px;
    height: 100%; overflow-y: auto; padding: var(--pad); background: var(--bg); color: var(--fg);
    font-family: var(--r-font-mono); font-size: var(--size); line-height: 1; cursor: text; user-select: text;
  }
  .line { white-space: pre; min-height: 1em; }
  .line:not(.entry) { content-visibility: auto; contain-intrinsic-block-size: auto 1em; }  /* lines out of view cost almost nothing, so the scrollback needs no cap */
  .entry { display: flex; }
  .entry input { flex: 1; min-width: 0; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; caret-shape: block; outline: none; }
</style>
