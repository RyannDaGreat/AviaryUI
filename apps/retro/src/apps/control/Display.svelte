<!--
  Display properties: Background (wallpaper and how it sits), Screen Saver (with a live preview), Appearance
  (colour scheme and single colours) and Settings (resolution, window dragging). Edits the bound `draft`.
-->
<script>
  import {wallpapersFor, drawWallpaperPreview, PEBBLE_PATTERNS} from "../../os/wallpapers.js";
  import {SAVERS, saverById} from "../../os/screensavers/index.js";
  import {SCHEMES} from "../../os/schemes.js";
  import {RESOLUTIONS} from "../../os/skins.js";
  import {fileType, basename} from "../../os/vfs.js";

  let {os, win, draft = $bindable(), onchange} = $props();

  const TABS = ["Background", "Screen Saver", "Appearance", "Settings"];
  const PREVIEW = {w: 128, h: 96};  // the little monitor's screen, in screen pixels (4:3 like the period displays)
  const COLOR_TOKENS = [["--r-desktop", "Desktop"], ["--r-title-a", "Active title bar"], ["--r-title-b", "Active title bar (end)"],
    ["--r-face", "3D objects"], ["--r-window", "Window"], ["--r-select", "Selected items"]];
  let tab = $state("Background");
  let preview = $state();
  const papers = $derived([{id: "none", name: "(None)"}, ...wallpapersFor(os.skin).filter(paper => paper.id !== "none"),
    ...os.fs.list("/Pictures").filter(node => fileType(node) === "image").map(node => ({id: `image:/Pictures/${node.name}`, name: node.name}))]);
  const paperKey = $derived(draft.wallpaper.id === "image" ? `image:${draft.wallpaper.image}` : draft.wallpaper.id);
  const screen = $derived(draft.screen ?? os.def.screen);
  const schemes = $derived(SCHEMES[os.skin] ?? []);

  /** Command. Notes a change for the Apply button. */
  function changed() { onchange?.(); }

  /**
   * Query. A colour token as the draft would show it: a single-colour override, else the chosen scheme's value, else
   * the skin's own value (read from a hidden probe screen, since the live screen still shows the applied scheme).
   */
  function draftColor(token) {
    const own = draft.colors[token] ?? schemes.find(scheme => scheme.id === draft.scheme)?.vars[token];
    if (own) return own;
    const probe = Object.assign(document.createElement("div"), {className: "os", hidden: true});
    probe.dataset.skin = os.skin;
    document.body.append(probe);
    const value = getComputedStyle(probe).getPropertyValue(token).trim();
    probe.remove();
    return value;
  }

  /**
   * Query. Any CSS colour (a name like "teal", "#fff", "rgb(0 128 128)") as "#rrggbb", which is what a colour input
   * accepts; "#808080" if the browser cannot read it as an opaque colour.
   * Examples: toHex("teal") // "#008080"   toHex("#fff") // "#ffffff"
   */
  function toHex(color) {
    const g = document.createElement("canvas").getContext("2d");
    g.fillStyle = color;
    return /^#[0-9a-f]{6}$/i.test(g.fillStyle) ? g.fillStyle : "#808080";
  }

  /**
   * Command. Picks a wallpaper from the list (a picture file is "image:<path>"). "Custom Pattern" keeps the pattern
   * already drawn, or starts from the current Pebble pattern (Pebble Grey if none), since it has no bits of its own.
   */
  function choosePaper(key) {
    const mode = draft.wallpaper.mode;
    if (key.startsWith("image:")) draft.wallpaper = {id: "image", mode, image: key.slice(6)};
    else if (key === "pebble-custom") {
      const {bits, fg, bg} = draft.wallpaper.bits ? draft.wallpaper : PEBBLE_PATTERNS[draft.wallpaper.id] ?? PEBBLE_PATTERNS["pebble-dither"];
      draft.wallpaper = {id: key, mode, bits, fg, bg};
    } else draft.wallpaper = {id: key, mode};
    changed();
  }

  /** Command. Browses the disk for a picture to use. */
  async function browse() {
    const path = await os.pickFile({mode: "open", types: ["image"], dir: "/Pictures", owner: win});
    if (path) { draft.wallpaper = {id: "image", mode: draft.wallpaper.mode, image: path}; changed(); }
  }

  $effect(() => {  // the monitor preview: wallpaper on the Background tab, the running saver on the Screen Saver tab
    if (!preview) return;
    const paper = $state.snapshot(draft.wallpaper), saverId = draft.screensaver.id, text = draft.screensaver.text;
    const desktop = draftColor("--r-desktop");
    if (tab === "Screen Saver") {
      const saver = saverById(saverId);
      const g = preview.getContext("2d");
      g.fillStyle = "#000"; g.fillRect(0, 0, preview.width, preview.height);
      return saver?.start ? saver.start(preview, {text}) : undefined;
    }
    drawWallpaperPreview(preview, paper, {screen, desktop, readImage: path => os.fs.read(path)?.data});
  });
</script>

<div class="display">
  <div class="r-tabs" role="tablist">
    {#each TABS as name}<button type="button" role="tab" class={["r-tab", {on: tab === name}]} aria-selected={tab === name} onclick={() => tab = name}>{name}</button>{/each}
  </div>
  <div class="r-tabpanel panel" role="tabpanel">
    {#if tab === "Background" || tab === "Screen Saver"}
      <div class="monitor" aria-hidden="true"><canvas width={PREVIEW.w} height={PREVIEW.h} bind:this={preview}></canvas><div class="stand"></div></div>
    {/if}
    {#if tab === "Background"}
      <div class="row grow wall">
        <div class="col grow">
          <span>Wallpaper:</span>
          <div class="r-list list" role="listbox" aria-label="Wallpaper">
            {#each papers as paper (paper.id)}
              <div class={["r-item", {sel: paper.id === paperKey}]} role="option" tabindex="-1" aria-selected={paper.id === paperKey}
                onclick={() => choosePaper(paper.id)} onkeydown={event => { if (event.key === "Enter") choosePaper(paper.id); }}>{paper.name}</div>
            {/each}
          </div>
        </div>
        <div class="col side">
          <button type="button" class="r-btn" onclick={browse}>Browse...</button>
          <span>Display:</span>
          <select class="r-select" value={draft.wallpaper.mode} aria-label="Display" onchange={event => { draft.wallpaper.mode = event.currentTarget.value; changed(); }}>
            <option value="center">Center</option><option value="tile">Tile</option><option value="stretch">Stretch</option>
          </select>
        </div>
      </div>
    {:else if tab === "Screen Saver"}
      <fieldset class="r-group">
        <legend>Screen Saver</legend>
        <div class="row">
          <select class="r-select grow" value={draft.screensaver.id} aria-label="Screen saver" onchange={event => { draft.screensaver.id = event.currentTarget.value; changed(); }}>
            {#each SAVERS as saver}<option value={saver.id}>{saver.name}</option>{/each}
          </select>
          <button type="button" class="r-btn" disabled={draft.screensaver.id === "none"}
            onclick={() => { os.updateSettings({screensaver: $state.snapshot(draft.screensaver)}); os.saverActive = true; }}>Preview</button>
        </div>
        <div class="row">
          <label class="row">Wait: <input class="r-field minutes" type="number" step="any" value={draft.screensaver.minutes} aria-label="Wait minutes"
            onchange={event => { const minutes = Number(event.currentTarget.value); if (minutes > 0) { draft.screensaver.minutes = minutes; changed(); } else event.currentTarget.value = draft.screensaver.minutes; }} /> minutes</label>
          <!-- any wait above 0: at 0 the saver would start on every idle check and could not be left; a refused value snaps back -->
        </div>
        {#if draft.screensaver.id === "marquee"}
          <label class="row">Text: <input class="r-field grow" value={draft.screensaver.text ?? "Penguin Retro"} aria-label="Marquee text"
            oninput={event => { draft.screensaver.text = event.currentTarget.value; changed(); }} /></label>
        {/if}
      </fieldset>
    {:else if tab === "Appearance"}
      <div class="col">
        <label class="row">Scheme:
          <select class="r-select grow" value={draft.scheme} aria-label="Scheme" onchange={event => { draft.scheme = event.currentTarget.value; draft.colors = {}; changed(); }}>
            {#each schemes as scheme}<option value={scheme.id}>{scheme.name}</option>{/each}
          </select>
        </label>
        <fieldset class="r-group">
          <legend>Item colors</legend>
          <div class="colors">
            {#each COLOR_TOKENS as [token, label]}
              {const current = $derived(draftColor(token))}
              <label class="row color">
                <input type="color" class="swatch" value={toHex(current)} aria-label={label}
                  oninput={event => { draft.colors = {...draft.colors, [token]: event.currentTarget.value}; changed(); }} />
                {label}
              </label>
            {/each}
          </div>
          <button type="button" class="r-btn" onclick={() => { draft.colors = {}; changed(); }}>Use scheme colors</button>
        </fieldset>
      </div>
    {:else}
      <div class="col">
        <fieldset class="r-group">
          <legend>Screen area</legend>
          <div class="row">
            <input class="r-slider grow" type="range" min="0" max={RESOLUTIONS.length - 1} step="1" aria-label="Screen area"
              value={RESOLUTIONS.findIndex(r => r.w === screen.w)} oninput={event => { draft.screen = {...RESOLUTIONS[Number(event.currentTarget.value)]}; changed(); }} />
          </div>
          <div class="center">{screen.w} by {screen.h} pixels</div>
        </fieldset>
        <label class="r-check"><input type="checkbox" checked={draft.dragFull} onchange={event => { draft.dragFull = event.currentTarget.checked; changed(); }} />Show window contents while dragging</label>
        <label class="r-check"><input type="checkbox" checked={draft.clock24} onchange={event => { draft.clock24 = event.currentTarget.checked; changed(); }} />24-hour clock</label>
      </div>
    {/if}
  </div>
</div>

<style>
  .display {
    --gap: 6px; --list-min-h: 64px; --side-w: 90px; --minutes-w: 48px; --swatch: 22px; --monitor-pad: 10px; --stand-w: 40px; --stand-h: 8px;
    --plastic: #c8c4b4; --plastic-dark: #7c786a;
    display: flex; flex-direction: column; height: 100%;
  }
  .panel { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: var(--gap); }
  .monitor { align-self: center; display: flex; flex-direction: column; align-items: center; }
  .monitor canvas { padding: var(--monitor-pad); background: var(--plastic); border: 1px solid var(--plastic-dark); border-radius: 4px 4px 0 0; image-rendering: pixelated; box-sizing: content-box; }
  .stand { width: var(--stand-w); height: var(--stand-h); background: var(--plastic); border: 1px solid var(--plastic-dark); border-top: 0; }
  .row { display: flex; align-items: center; gap: var(--gap); }
  .col { display: flex; flex-direction: column; gap: var(--gap); }
  .grow { flex: 1; min-width: 0; min-height: 0; }
  .side { width: var(--side-w); }
  .wall { align-items: stretch; }  /* the wallpaper list takes the panel's remaining height */
  .list { flex: 1; min-height: var(--list-min-h); }
  .minutes { width: var(--minutes-w); }
  .colors { display: grid; grid-template-columns: 1fr 1fr; gap: var(--gap); margin-bottom: var(--gap); }
  .swatch { width: var(--swatch); height: var(--swatch); padding: 0; border: 1px solid var(--r-dark); }
  .center { text-align: center; }
</style>
