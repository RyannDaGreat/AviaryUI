<!--
  Floe title bar (Floe 95, Floe 98, Floe XB): window icon (click: the window menu, double-click: close), title, and
  minimize / maximize (restore) / close buttons with drawn pixel glyphs. Skin CSS gives each system its look:
  floe.css (95 solid, 98 gradient) and xb.css (rounded glossy). Double-clicking the bar maximizes / restores.
  Props: os, win, active, startMove(event), startResize(event, edge), onclose (optional: replaces closing the window)
-->
<script>
  import {GLYPH_SETS, glyph} from "../shared/glyphs.js";
  import {windowMenu} from "../shared/commands.js";
  import {SCHEMES} from "../../os/schemes.js";

  let {os, win, active, startMove, startResize, onclose = null} = $props();

  const xb = $derived(os.skin === "floexb");
  const glyphs = $derived(GLYPH_SETS[xb ? "xb" : "classic"]);
  // classic buttons draw their glyphs in the text colour, so a dark scheme (high contrast) keeps them visible
  const ink = $derived(xb ? "#ffffff" : os.settings.colors["--r-text"] ?? SCHEMES[os.skin].find(s => s.id === os.settings.scheme)?.vars["--r-text"] ?? "#000000");

  const minArt = $derived(glyph(glyphs.min, ink));
  const maxArt = $derived(glyph(glyphs[win.maximized ? "restore" : "max"], ink));
  const closeArt = $derived(glyph(glyphs.close, ink));

  /** Command. Opens the window menu under the title icon. */
  function iconMenu(event) {
    event.stopPropagation();
    const box = os.rectOf(event.currentTarget);
    os.openMenu(windowMenu(os, win), box.x, box.y + box.h + 2);
  }

  /** Command. Right-click on the bar: the window menu at the pointer. */
  function barMenu(event) {
    event.preventDefault();
    const at = os.toScreen(event.clientX, event.clientY);
    os.openMenu(windowMenu(os, win), at.x, at.y);
  }

  /** Command. The close button (or the owner's close handler). */
  function close() { if (onclose) onclose(); else os.close(win.id); }

  /** Command. Stops a press on a title button from starting a window move. */
  function hold(event) { event.stopPropagation(); }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (dragging the title bar moves the window; the buttons are the controls) -->
<div class={["r-titlebar", {active}]} onpointerdown={startMove} oncontextmenu={barMenu} ondblclick={() => win.buttons.max && os.toggleMaximize(win.id)}>
  {#if win.icon}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Alt+Space opens the same menu from the keyboard) -->
    <img class="r-title-icon" src={os.icon(win.icon, 16)} alt="" onpointerdown={hold} onclick={iconMenu} ondblclick={event => { event.stopPropagation(); close(); }} />
  {/if}
  <span class="r-title-text">{win.title}</span>
  <div class="r-title-buttons">
    {#if win.buttons.min}
      <button type="button" class="r-tb r-tb-min" aria-label="Minimize" onpointerdown={hold} onclick={() => os.minimize(win.id)}>
        <img src={minArt.url} width={minArt.w} height={minArt.h} alt="" />
      </button>
    {/if}
    {#if win.buttons.max}
      <button type="button" class={["r-tb r-tb-max", {restore: win.maximized}]} aria-label={win.maximized ? "Restore" : "Maximize"} onpointerdown={hold} onclick={() => os.toggleMaximize(win.id)}>
        <img src={maxArt.url} width={maxArt.w} height={maxArt.h} alt="" />
      </button>
    {/if}
    <button type="button" class="r-tb r-tb-close" aria-label="Close" onpointerdown={hold} onclick={close}>
      <img src={closeArt.url} width={closeArt.w} height={closeArt.h} alt="" />
    </button>
  </div>
</div>
