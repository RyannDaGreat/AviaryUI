<!--
  Waddle Navigator: a period web browser for the offline "Information Sea" (the .htm pages in /Web). Back, Forward,
  Stop, Refresh, Home, an address bar that knows each site's pretend address, Favorites, View Source (opens Jotter),
  a throbber, pages that arrive line by line like a slow modem, a site search and a guestbook you can sign.
-->
<script>
  import {untrack, onDestroy, tick} from "svelte";
  import {cleanPage} from "./html.js";
  import {SITES} from "../../content/web.js";
  import {joinPath, dirname, basename, resolvePath} from "./paths.js";
  import {fileType} from "../../os/vfs.js";

  let {os, win} = $props();

  const WEB = "/Web";
  const HOME = "/Web/index.htm";
  const LOAD_MS = 900;   // a page "downloads" this long, revealed top to bottom
  const SEARCH = "about:search";
  const SNIPPET_BEFORE = 60, SNIPPET_AFTER = 120;  // characters of page text shown around a search hit

  let url = $state(untrack(() => win.args.path ?? HOME));
  let back = $state([]), forward = $state([]);
  let page = $state(null);
  let address = $state("");
  let progress = $state(1);
  let status = $state("Done");
  let query = $state("");
  let frame = null, content = $state();

  /** Pure function. The pretend address of a page path. Example: addressOf("/Web/index.htm") // "http://www.rookery.ice/" */
  function addressOf(path) {
    if (path.startsWith("about:")) return path;
    return SITES[basename(path)] ?? `file:///${os.fs.display(path).replace(/\\/g, "/")}`;
  }

  /** Pure function. The page path for a typed address, or null. Example: pathOf("www.fishmarket.ice") // "/Web/market.htm" */
  function pathOf(typed) {
    const clean = typed.trim().replace(/^https?:\/\//i, "").replace(/\/$/, "").toLowerCase();
    const entry = Object.entries(SITES).find(([, site]) => site.replace(/^https?:\/\//, "").replace(/\/$/, "").toLowerCase() === clean);
    if (entry) return joinPath(WEB, entry[0]);
    if (/\.html?$/i.test(clean)) return clean.startsWith("/") ? clean : joinPath(WEB, clean);
    return null;
  }

  /** Command. Builds the page to show for a path (error page when missing, search results for about:search). */
  function render(path) {
    if (path === SEARCH) return searchPage();
    const node = os.fs.read(path);
    if (!node || node.kind !== "file") {
      return {title: "Cannot find server", bgcolor: "#ffffff", body: `<h2>The page cannot be displayed</h2><p>The page you are looking for (<tt>${escape(addressOf(path))}</tt>) is not on the Information Sea.</p><ul><li>Check the address for typing mistakes.</li><li>Go to the <a href="index.htm">Rookery Portal</a>.</li></ul>`};
    }
    return cleanPage(node.data, src => os.fs.read(resolvePath(src, dirname(path)))?.data ?? null);
  }

  /** Pure function. HTML-escapes text. Example: escape("<b>") // "&lt;b&gt;" */
  function escape(text) {
    return text.replace(/[&<>"]/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[ch]);
  }

  /**
   * Pure function. The text around index `at`, about `before` / `after` characters either side, cut at whole words,
   * with "..." where it was cut.
   *
   * Examples:
   *   snippetAround("one two three four five", 8, 5, 6) // "...two three..."
   *   snippetAround("short text", 0, 60, 120)          // "short text"
   */
  function snippetAround(text, at, before, after) {
    let start = Math.max(0, at - before), end = Math.min(text.length, at + after);
    if (start > 0) start = text.indexOf(" ", start) + 1 || start;
    if (end < text.length) end = text.lastIndexOf(" ", end) > at ? text.lastIndexOf(" ", end) : end;
    return (start > 0 ? "..." : "") + text.slice(start, end).trim() + (end < text.length ? "..." : "");
  }

  /** Query. A results page for the search box: pages whose text mentions the query. */
  function searchPage() {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = os.fs.list(WEB).filter(node => fileType(node) === "page").map(node => {
      const text = new DOMParser().parseFromString(node.data, "text/html");
      return {name: node.name, title: text.title || node.name, body: text.body.textContent.replace(/\s+/g, " ")};
    }).filter(hit => words.every(word => (hit.title + hit.body).toLowerCase().includes(word)));
    const items = hits.map(hit => {
      const at = hit.body.toLowerCase().indexOf(words[0] ?? "");
      const snippet = snippetAround(hit.body.trim(), Math.max(0, at), SNIPPET_BEFORE, SNIPPET_AFTER);
      return `<p><a href="${hit.name}"><b>${escape(hit.title)}</b></a><br><small>${escape(snippet)}</small><br><font color="#008000" size="2">${escape(addressOf(joinPath(WEB, hit.name)))}</font></p>`;
    }).join("");
    return {title: `Search: ${query}`, bgcolor: "#ffffff", body: `<h2>Sea Search</h2><p>Results for <b>${escape(query)}</b>: ${hits.length} page(s)</p>${items || "<p>Nothing found. Try another word.</p>"}`};
  }

  /** Command. Navigates: shows the page with a modem-speed reveal and pushes history. */
  function go(next, {record = true} = {}) {
    if (record && next !== url) { back = [...back, url]; forward = []; }
    url = next;
    page = render(next);
    address = addressOf(next);
    status = `Opening page ${addressOf(next)}...`;
    progress = 0;
    cancelAnimationFrame(frame);
    const start = performance.now();
    const step = now => {
      progress = Math.min(1, (now - start) / LOAD_MS);
      if (progress < 1) frame = requestAnimationFrame(step);
      else status = "Done";
    };
    frame = requestAnimationFrame(step);
    tick().then(() => content?.scrollTo(0, 0));
  }

  /** Command. Back or forward. */
  function travel(direction) {
    const from = direction < 0 ? back : forward;
    if (!from.length) return;
    const next = from.at(-1);
    if (direction < 0) { back = back.slice(0, -1); forward = [...forward, url]; }
    else { forward = forward.slice(0, -1); back = [...back, url]; }
    go(next, {record: false});
  }

  /** Command. Stops the "download": shows the page at once. */
  function stop() {
    cancelAnimationFrame(frame);
    progress = 1;
    status = "Stopped";
  }

  /** Command. Link clicks inside the page: pages navigate, other files open in their program. */
  function click(event) {
    const link = event.target.closest("a[href]");
    if (!link) return;
    event.preventDefault();
    const target = resolvePath(link.getAttribute("href"), url.startsWith("about:") ? WEB : dirname(url));
    if (/\.html?$/i.test(target)) go(target);
    else if (os.fs.exists(target)) os.open(target);
    else go(target);
  }

  /** Command. Form submits: the search box, the guestbook (writes the entry into the page file), the shop basket. */
  function submit(event) {
    event.preventDefault();
    const form = event.target, kind = form.dataset.form, data = new FormData(form);
    if (kind === "search") { query = String(data.get("q") ?? ""); go(SEARCH); return; }
    if (kind === "basket") {
      os.alert({title: "The Fish Market", message: "Thank you! Our shop is closed for the winter.\nPlease come by in person with your shells.", icon: "info", owner: win});
      return;
    }
    if (kind === "guestbook") {
      const name = String(data.get("name") ?? "").trim(), message = String(data.get("message") ?? "").trim();
      if (!name || !message) return os.alert({title: "Guestbook", message: "Please write your name and a message.", icon: "warning", owner: win});
      const entry = `<!--entries-->\n<p><b>${escape(name)}</b> wrote: <i>${escape(message)}</i></p>`;
      os.fs.write(url, os.fs.readText(url).replace("<!--entries-->", entry));
      go(url, {record: false});
      return;
    }
    os.alert({title: "Waddle Navigator", message: "This form does not go anywhere.", icon: "info", owner: win});
  }

  untrack(() => go(url, {record: false}));
  onDestroy(() => cancelAnimationFrame(frame));
  $effect(() => { os.setTitle(win, `${page?.title ?? ""} - ${os.appName("navigator")}`); });

  $effect(() => {
    os.setMenus(win, [
      {label: "&File", items: [
        {label: "&Open Page...", shortcut: "Ctrl+O", action: async () => { const path = await os.pickFile({mode: "open", types: ["page"], dir: WEB, owner: win}); if (path) go(path); }},
        {label: "&Edit Page in " + os.appName("jotter"), disabled: url.startsWith("about:"), action: () => os.launch("jotter", {path: url})},
        {sep: true}, {label: "&Close", action: () => os.close(win.id)},
      ]},
      {label: "&View", items: [
        {label: "&Stop", shortcut: "Escape", action: stop},
        {label: "&Refresh", shortcut: "F5", action: () => go(url, {record: false})},
        {label: "Page So&urce", action: () => { if (!url.startsWith("about:")) os.launch("jotter", {path: url}); }},
      ]},
      {label: "&Go", items: [
        {label: "&Back", shortcut: "Alt+ArrowLeft", disabled: !back.length, action: () => travel(-1)},
        {label: "&Forward", shortcut: "Alt+ArrowRight", disabled: !forward.length, action: () => travel(1)},
        {label: "&Home Page", shortcut: "Alt+Home", action: () => go(HOME)},
      ]},
      {label: "F&avorites", items: Object.entries(SITES).map(([file]) => {
        const node = os.fs.read(joinPath(WEB, file));
        const title = node ? (new DOMParser().parseFromString(node.data, "text/html").title || file) : file;
        return {label: title, icon: "doc-page", action: () => go(joinPath(WEB, file))};
      })},
      {label: "&Help", items: [{label: "&About Waddle Navigator", action: () => os.alert({title: "About Waddle Navigator", owner: win,
        message: "Waddle Navigator 3.0\nSurf the Information Sea.\n\nEvery page lives in the Web folder on your disk; edit them in " + os.appName("jotter") + " and press Refresh."})}]},
    ]);
  });
</script>

<div class="navigator">
  <div class="r-toolbar tools">
    <button type="button" class="r-tool big" disabled={!back.length} onclick={() => travel(-1)}><span class="arrow">◀</span>Back</button>
    <button type="button" class="r-tool big" disabled={!forward.length} onclick={() => travel(1)}><span class="arrow">▶</span>Forward</button>
    <button type="button" class="r-tool big" disabled={progress >= 1} onclick={stop}><span class="arrow">■</span>Stop</button>
    <button type="button" class="r-tool big" onclick={() => go(url, {record: false})}><span class="arrow">↻</span>Refresh</button>
    <button type="button" class="r-tool big" onclick={() => go(HOME)}><span class="arrow">⌂</span>Home</button>
    <span class="fill"></span>
    <div class={["throbber", {busy: progress < 1}]} aria-hidden="true"><img src={os.icon("logo-floe", 32)} alt="" /></div>
  </div>
  <div class="r-toolbar address-bar">
    <span class="label">Address</span>
    <input class="r-field address" bind:value={address} aria-label="Address"
      onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); const target = pathOf(address); if (target) go(target); else { query = address; go(SEARCH); } } }} />
  </div>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (links inside the page are real <a> elements; this catches their clicks) -->
  <div class="page r-sunken" bind:this={content} onclick={click} onsubmit={submit}
    style="background:{page?.bgcolor ?? '#ffffff'}{page?.background ? ` url(${page.background})` : ''};color:{page?.text ?? '#000000'};--link:{page?.link ?? '#0000ee'};clip-path:inset(0 0 {(1 - progress) * 100}% 0)">
    <div class="html">{@html page?.body ?? ""}</div>
  </div>
  <div class="r-statusbar">
    <span class="r-status">{status}</span>
    <span class="r-status meter"><span class="r-progress"><span class="r-progress-bar" style="width:{progress * 100}%"></span></span></span>
    <span class="r-status zone">Information Sea</span>
  </div>
</div>

<style>
  .navigator {
    --gap: 2px; --big-w: 54px; --big-h: 40px; --throbber: 36px; --label-w: 52px; --meter-w: 110px; --zone-w: 110px; --page-pad: 8px; --arrow: 14px; --logo: 28px; --page-font: 14px; --field-font: 13px; --button-font: 12px;
    display: flex; flex-direction: column; height: 100%; background: var(--r-face);
  }
  .tools { gap: var(--gap); }
  .big { width: var(--big-w); height: var(--big-h); flex-direction: column; gap: 0; font-size: 0.95em; }
  .arrow { font-size: var(--arrow); line-height: 1; }
  .fill { flex: 1; }
  .throbber { width: var(--throbber); height: var(--throbber); display: grid; place-items: center; background: #000; box-shadow: var(--r-bevel-thin-in); }
  .throbber img { width: var(--logo); height: var(--logo); image-rendering: pixelated; }
  .throbber.busy img { animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .address-bar { gap: 4px; }
  .label { width: var(--label-w); }
  .address { flex: 1; min-width: 0; }
  .page { flex: 1; min-height: 0; overflow: auto; padding: var(--page-pad); user-select: text; font-family: "Times New Roman", Georgia, serif; font-size: var(--page-font); line-height: 1.3; }
  .page :global(a) { color: var(--link); }
  .page :global(img) { max-width: 100%; }
  .page :global(blink) { animation: blink 1s steps(1) infinite; }
  @keyframes blink { 50% { visibility: hidden; } }
  .page :global(:is(input, textarea)) { font: var(--field-font) var(--r-font); border: 0; box-shadow: var(--r-bevel-in); background: #fff; color: #000; padding: 2px 3px; }
  .page :global(button) { font: inherit; font-family: var(--r-font); font-size: var(--button-font); border: 0; background: var(--r-face); box-shadow: var(--r-bevel-out); padding: 2px 8px; color: var(--r-text); }
  .page :global(h1), .page :global(h2), .page :global(h3) { margin: 0.5em 0 0.3em; }
  .meter { flex: none; width: var(--meter-w); }
  .meter .r-progress { display: block; height: 100%; padding: 1px; }
  .zone { flex: none; width: var(--zone-w); }
</style>
