<!--
  Terminal — the Penguin shell in an xterm.js terminal. It owns a Shell (shell.js): it draws a coloured prompt, edits the
  typed line (line-edit.js), recalls history (Up/Down), completes with Tab, and sends the line to the shell on Enter.
  Ctrl+C stops a running program (or clears the line), Ctrl+L clears the screen, Ctrl+D leaves a REPL.

  Props:
    getFiles  {() => Record<string, string|Uint8Array>}  the files a program sees (workspace snapshot with unsaved editor text)
    onopen    {(path: string) => void}  `open file` in the shell asks the app to show the file in the editor
    onbusy    {(busy: boolean) => void} optional: called when a command starts and when it ends
    vfs       {Vfs}  optional: the file system the commands work on (default: the workspace's)

  Methods (use bind:this):
    focus()            put the keyboard focus in the terminal
    run(commandLine)   type the line as if the user did and execute it (queued behind a running command)
    interrupt()        stop the running program; returns whether one was running
    clear()            wipe the screen (the current prompt stays)
    isBusy()           whether a command is running

  The terminal fills its parent (width and height 100%). The text grid is fitted to the parent on every resize.
-->
<script module>
  import {paint, stripAnsi, visibleLength, layoutColumns, padVisible} from "./text.js";

  const RESET = "\x1b[0m";
  const PROMPT_ARROW = "❯";
  const SGR_CONTINUATION = "gray";
  const ACCENT_COLOR_INDEX = 16;  // xterm's theme.extendedAnsi starts at colour 16: the accent lives there, so old prompts re-colour with the theme
  const ACCENT_SGR = `\x1b[38;5;${ACCENT_COLOR_INDEX}m`;

  /**
   * Pure function. A CSS length in px. Only px and rem are understood; anything else throws, so a token that changes unit
   * fails loudly instead of giving a wrong font size.
   *
   * @param {string} value - e.g. "0.78rem"
   * @param {number} rootPx - the root font size in px (what 1rem is)
   *
   * @example cssLengthPx("0.75rem", 16) // 12
   * @example cssLengthPx("13px", 16) // 13
   */
  export function cssLengthPx(value, rootPx) {
    if (!/^[\d.]+(rem|px)$/.test(value)) throw new Error(`Unsupported CSS length for the terminal font: "${value}"`);
    return value.endsWith("rem") ? parseFloat(value) * rootPx : parseFloat(value);
  }

  /**
   * Pure function. The prompt text: the directory in blue and an accent arrow; a REPL's own prompt in the accent colour; a
   * dim "> " while a shell line continues.
   *
   * @param {{cwd: string, accent: string, replPrompt: string | null, continuing: boolean}} state - accent: an SGR sequence
   *
   * @example promptText({cwd: "/src", accent: "<A>", replPrompt: null, continuing: false}) // "\x1b[34m/src\x1b[0m <A>❯\x1b[0m "
   * @example promptText({cwd: "/", accent: "<A>", replPrompt: ">>> ", continuing: false}) // "<A>>>> \x1b[0m"
   * @example promptText({cwd: "/", accent: "<A>", replPrompt: null, continuing: true}) // "\x1b[90m> \x1b[0m"
   */
  export function promptText({cwd, accent, replPrompt, continuing}) {
    if (replPrompt !== null) return `${accent}${replPrompt}${RESET}`;
    if (continuing) return paint("> ", SGR_CONTINUATION);
    return `${paint(cwd, "blue")} ${accent}${PROMPT_ARROW}${RESET} `;
  }
</script>

<script>
  import {onMount} from "svelte";
  import {Terminal} from "@xterm/xterm";
  import {FitAddon} from "@xterm/addon-fit";
  import "@xterm/xterm/css/xterm.css";
  import {theme, readTokens} from "../theme.svelte.js";
  import {vfs as workspaceVfs} from "../workspace.svelte.js";
  import {terminalTheme} from "./palette.js";
  import {decodeKeys, editLine, screenPosition} from "./line-edit.js";
  import {Shell} from "./shell.js";

  let {getFiles, onopen, onbusy = undefined, vfs = workspaceVfs} = $props();

  const TOKENS = ["--background", "--text", "--muted", "--accent", "--selection", "--strong-line"];
  const FONT_TOKENS = ["--font-code", "--font-size-normal"];
  const LINE_HEIGHT = 1.25;  // rows a little taller than the glyphs, so box-drawing and descenders do not touch
  const SCROLLBACK_LINES = 10000;  // xterm keeps every scrolled-off line as an object; ten thousand is a few megabytes
  const WELCOME = [["Penguin shell - type ", "gray"], ["help", "green"]];
  const CSI_CLEAR_SCREEN = "\x1b[2J\x1b[3J\x1b[H";  // erase the screen and its scrollback, cursor home
  const CSI_ERASE_BELOW = "\x1b[J";

  let container = $state();
  let term, fit, shell, observer, fitFrame = 0, disposed = false;
  let resolveStarted;
  const started = new Promise(resolve => { resolveStarted = resolve; });

  let line = {text: "", cursor: 0};  // the line being edited
  let prompt = "";  // the prompt text drawn before it
  let rowOffset = 0;  // screen rows between the cursor and the first row of the prompt
  let awaiting = false;  // the prompt is on screen and keys edit the line
  let atLineStart = true;  // the cursor is at the start of an empty row: a prompt can be drawn here
  let busy = false;
  let historyIndex = null, historyDraft = "";  // where Up/Down is in the history (null: not browsing), and the line typed before
  let queue = Promise.resolve();  // keys and run() calls, one at a time

  // ------------------------------------------------------------------------------------------------- drawing

  /** Command. Send raw text to the screen. */
  function put(text) { term.write(text); }

  /** Pure function. The cursor-up sequence (nothing for 0). @example upRows(2) // "\x1b[2A" */
  function upRows(count) { return count > 0 ? `\x1b[${count}A` : ""; }
  /** Pure function. The cursor-down sequence (nothing for 0). @example downRows(1) // "\x1b[1B" */
  function downRows(count) { return count > 0 ? `\x1b[${count}B` : ""; }

  /** Query. The rows of the prompt line above the cursor, counted from the terminal's own buffer (wrapped rows belong to the line). */
  function promptRowsAboveCursor() {
    const buffer = term.buffer.active;
    let row = buffer.baseY + buffer.cursorY, rows = 0;
    while (row > 0 && buffer.getLine(row)?.isWrapped) { row--; rows++; }
    return rows;
  }

  /** Command. Draw the prompt and the line from the prompt's first row, and put the cursor where the line's cursor is. */
  function redraw() {
    const cols = term.cols, promptWidth = visibleLength(prompt);
    const total = promptWidth + line.text.length;
    const end = screenPosition(total, cols), cursor = screenPosition(promptWidth + line.cursor, cols);
    let out = upRows(rowOffset) + "\r" + CSI_ERASE_BELOW + prompt + line.text;
    if (total % cols === 0) out += " \r";  // a line that fills its row leaves the cursor waiting past the edge; this wraps it onto the next row
    out += upRows(end.row - cursor.row) + "\r" + (cursor.col ? `\x1b[${cursor.col}C` : "");
    put(out);
    rowOffset = cursor.row;
  }

  /** Command. Print text from the shell or a program: "\n" becomes a new row; a prompt on screen is redrawn below it. */
  function print(text) {
    if (!text) return;
    if (awaiting) { put(upRows(rowOffset) + "\r" + CSI_ERASE_BELOW); rowOffset = 0; atLineStart = true; }
    put(text.replace(/\r?\n/g, "\r\n"));
    const visible = stripAnsi(text);
    if (visible) atLineStart = visible.endsWith("\n");
    if (awaiting) showPrompt();
  }

  /** Command. Draw a fresh prompt (on its own row) with the current line, and start editing. */
  function showPrompt() {
    if (!atLineStart) put("\r\n");
    atLineStart = true;
    prompt = promptText({
      cwd: shell.cwd, accent: ACCENT_SGR,
      replPrompt: shell.repl?.prompt ?? null, continuing: shell.continuing,
    });
    awaiting = true;
    rowOffset = 0;
    historyIndex = null;
    redraw();
  }

  /** Command. End the line being edited: move below it (after `suffix`, e.g. "^C") and stop editing. */
  function finishLine(suffix = "") {
    const end = screenPosition(visibleLength(prompt) + line.text.length, term.cols);
    put(downRows(end.row - rowOffset) + suffix + "\r\n");
    awaiting = false;
    atLineStart = true;
    rowOffset = 0;
  }

  /** Command. Remember and announce whether a command is running. */
  function setBusy(value) {
    busy = value;
    onbusy?.(value);
  }

  // -------------------------------------------------------------------------------------------------- keys

  /** Command. Enter: run the line (a shell command, or a REPL input), then show the next prompt. */
  async function submit() {
    if (!awaiting) return;
    const text = line.text;
    finishLine();
    line = {text: "", cursor: 0};
    setBusy(true);
    try {
      await (shell.repl ? shell.feedRepl(text) : shell.exec(text));
    } catch (error) {  // a bug, not a user mistake: show it here and in the console, and drop out of the REPL it broke
      console.error(error);
      print(paint(`terminal error: ${error.message}`, "red") + "\n");
      shell.leaveRepl();
    } finally {
      setBusy(false);
    }
    showPrompt();
  }

  /** Command. Tab: complete the word at the cursor; when several fit and nothing more is common, list them. */
  function complete() {
    if (!awaiting) return;
    const {start, candidates, common} = shell.completions(line.text, line.cursor);
    if (!candidates.length) return;
    const typed = line.text.slice(start, line.cursor);
    if (candidates.length === 1 || common.length > typed.length) {
      const space = candidates.length === 1 && !common.endsWith("/") && line.text[line.cursor] !== " " ? " " : "";
      const text = line.text.slice(0, start) + common + space + line.text.slice(line.cursor);
      line = {text, cursor: start + common.length + space.length};
      redraw();
      return;
    }
    const names = candidates.map(candidate => candidate.slice(candidate.lastIndexOf("/", candidate.length - 2) + 1));
    const {rows, colWidths} = layoutColumns(names, term.cols);
    const listing = rows.map(row => row.map((index, column) => {
      const shown = names[index].endsWith("/") ? paint(names[index], "bold", "blue") : names[index];
      return column === row.length - 1 ? shown : padVisible(shown, colWidths[column] + 2);
    }).join("")).join("\n");
    finishLine();
    print(listing + "\n");
    showPrompt();
  }

  /** Command. Up and Down: step through the history (the shell's, or the REPL's own). */
  function browseHistory(key) {
    if (!awaiting) return;
    const entries = shell.repl ? shell.repl.history : shell.history;
    if (historyIndex === null) { historyIndex = entries.length; historyDraft = line.text; }
    const next = historyIndex + (key === "up" ? -1 : 1);
    if (next < 0 || next > entries.length) return;
    historyIndex = next;
    const text = next === entries.length ? historyDraft : entries[next];
    line = {text, cursor: text.length};
    redraw();
  }

  /** Command. Ctrl+C at a prompt: show ^C, drop the line (and any unfinished input) and start a new prompt. */
  async function cancelLine() {
    if (!awaiting) return;
    finishLine(paint("^C", "gray"));
    line = {text: "", cursor: 0};
    await shell.cancelInput();
    showPrompt();
  }

  /** Command. Ctrl+D: delete at the cursor; on an empty line, leave the REPL. */
  function endOfInput() {
    if (!awaiting) return;
    if (line.text) { line = editLine(line, {key: "delete"}); redraw(); return; }
    if (!shell.repl) return;
    finishLine();
    shell.leaveRepl();
    showPrompt();
  }

  /** Command. Handle one decoded key. */
  async function handleKey(event) {
    switch (event.key) {
      case "enter": return submit();
      case "tab": return complete();
      case "up": case "down": return browseHistory(event.key);
      case "interrupt": return cancelLine();
      case "eof": return endOfInput();
      case "clear": return clear();
      default:
        if (!awaiting) return;
        line = editLine(line, event);
        redraw();
    }
  }

  /** Command. Run `task` after everything queued before it. A failure is shown in the terminal and the console, and the queue goes on. */
  function enqueue(task) {
    queue = queue.then(task).catch(error => {
      console.error(error);
      print(paint(`terminal error: ${error.message}`, "red") + "\n");
    });
    return queue;
  }

  /** Command. Typed or pasted data: Ctrl+C stops a running command at once; every other key waits its turn. */
  function onData(data) {
    for (const event of decodeKeys(data)) {
      if (event.key === "interrupt" && busy) interrupt();
      else enqueue(() => handleKey(event));
    }
  }

  /** Command. After the grid size changed, the prompt line wraps differently: redraw it from its first row. */
  function onResize() {
    if (!awaiting) return;
    term.write("", () => { rowOffset = promptRowsAboveCursor(); redraw(); });  // after the terminal has re-wrapped its rows
  }

  // -------------------------------------------------------------------------------------------------- setup

  /** Query. The xterm theme from the kit tokens: the palette of palette.js plus the accent as colour 16 (see ACCENT_COLOR_INDEX). */
  function xtermTheme(mode) {
    const tokens = readTokens(TOKENS);
    return {...terminalTheme(tokens, mode), extendedAnsi: [tokens["--accent"]]};
  }

  /** Command. Re-colour the terminal from the kit tokens. */
  function applyTheme(mode) {
    if (term) term.options.theme = xtermTheme(mode);
  }

  /** Command. Create the terminal once the code font is loaded (xterm measures its cell from the font at open). */
  async function init() {
    const fonts = readTokens(FONT_TOKENS);
    const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const fontSize = Math.round(cssLengthPx(fonts["--font-size-normal"], rootPx));  // whole pixels keep the glyph edges on the pixel grid: crisp text
    await document.fonts.load(`${fontSize}px ${fonts["--font-code"]}`);
    if (disposed) return;
    term = new Terminal({
      fontFamily: fonts["--font-code"], fontSize, lineHeight: LINE_HEIGHT, cursorBlink: true, cursorStyle: "bar",
      scrollback: SCROLLBACK_LINES, theme: xtermTheme(theme.mode),
    });
    fit = new FitAddon();
    term.loadAddon(fit);
    term.attachCustomKeyEventHandler(event => !(event.type === "keydown" && (event.ctrlKey || event.metaKey) && event.key === "c" && term.hasSelection()));  // Ctrl+C with a selection copies
    term.open(container);
    fit.fit();
    shell = new Shell({
      vfs, getFiles: () => getFiles(), onOpen: path => onopen(path), onClear: clear, write: print,
      cols: () => term.cols, indexURL: new URL("pyodide/", document.baseURI).href,
    });
    term.onData(onData);
    term.onResize(onResize);
    observer = new ResizeObserver(() => {
      cancelAnimationFrame(fitFrame);
      fitFrame = requestAnimationFrame(() => fit.fit());
    });
    observer.observe(container);
    print(WELCOME.map(([text, style]) => paint(text, style)).join("") + "\n");
    showPrompt();
    resolveStarted();
  }

  onMount(() => {
    init();
    return () => {
      disposed = true;
      cancelAnimationFrame(fitFrame);
      observer?.disconnect();
      shell?.dispose();
      term?.dispose();
    };
  });

  $effect(() => {
    const mode = theme.mode;
    void theme.family;  // a family change re-colours too
    queueMicrotask(() => applyTheme(mode));  // after the app has written the new data-family / data-theme on <html>
  });

  // ------------------------------------------------------------------------------------------- public methods

  /** Command. Put the keyboard focus in the terminal. */
  export function focus() { term?.focus(); }

  /**
   * Command. Type a command line as if the user did and run it; it waits behind a command that is still running. Any
   * half-typed line is replaced. Resolves when the command has finished.
   *
   * @param {string} commandLine - one or more lines
   */
  export async function run(commandLine) {
    await started;
    return enqueue(async () => {
      for (const text of commandLine.split("\n")) {
        line = {text, cursor: text.length};
        redraw();
        await submit();
      }
    });
  }

  /** Command. Stop the running program (Ctrl+C). Returns whether something was running. */
  export function interrupt() {
    if (!busy) return false;
    shell.interrupt();
    print(paint("^C", "gray") + "\n");
    return true;
  }

  /** Command. Wipe the screen and scrollback; a prompt being edited is drawn again at the top. */
  export function clear() {
    put(CSI_CLEAR_SCREEN);
    atLineStart = true;
    rowOffset = 0;
    if (awaiting) redraw();
  }

  /** Query. Whether a command is running. */
  export function isBusy() { return busy; }
</script>

<div class="terminal" bind:this={container}></div>

<style>
  .terminal { width: 100%; height: 100%; min-height: 0; overflow: hidden; background: var(--background); letter-spacing: normal; }  /* the app's letter-spacing would widen xterm's measured cell and skew its grid */
  .terminal :global(.xterm) { padding: var(--space-small); }  /* the fit addon subtracts the padding of .xterm itself, so the grid still fits exactly */
  .terminal :global(.xterm-viewport) { background-color: var(--background); }  /* xterm paints it black, which shows in the padding */
</style>
