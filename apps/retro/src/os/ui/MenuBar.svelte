<!--
  A menu bar: a window's own (taskbar skins) or the global one (Pebble passes its own menus and class).
  Click a title to open its menu; while one is open, hovering another title switches to it. Alt+letter opens the
  menu whose label has that "&" mnemonic (taskbar skins).
  Props: os, win (owner window; null for a global bar), menus (defaults to win.menus), class (extra classes)
-->
<script>
  let {os, win = null, menus = win?.menus ?? [], class: kind = ""} = $props();

  let bar = $state();
  let openIndex = $state(-1);
  const isOpen = $derived(openIndex >= 0 && os.popup?.bar === bar);

  /** Pure function. The mnemonic letter of a label, lower-case, or "". Example: mnemonicKey("&Edit") // "e" */
  function mnemonicKey(label) {
    const at = label.indexOf("&");
    return at >= 0 ? (label[at + 1] ?? "").toLowerCase() : "";
  }

  /** Command. Opens menu i under its title. */
  function openAt(i) {
    const title = bar.children[i];
    const box = os.rectOf(title);
    openIndex = i;
    os.openMenu(menus[i].items, box.x, box.y + box.h, {bar, owner: win?.id, onclose: () => { openIndex = -1; }});
  }

  /** Command. Click on a title: toggles its menu. */
  function toggle(i) {
    if (isOpen && openIndex === i) os.closeMenu();
    else openAt(i);
  }

  /** Command. Alt+letter in the window opens the matching menu. */
  function altKey(event) {
    if (!event.altKey || event.ctrlKey || !win || os.focusedId !== win.id) return;
    const i = menus.findIndex(menu => mnemonicKey(menu.label) === event.key.toLowerCase());
    if (i >= 0) { event.preventDefault(); openAt(i); }
  }
</script>

<svelte:window onkeydown={altKey} />

<div class="r-menubar {kind}" role="menubar" bind:this={bar}>
  {#each menus as menu, i}
    {const at = $derived(menu.label.indexOf("&"))}
    <button type="button" class={["r-menubar-item", {open: isOpen && openIndex === i}]} role="menuitem" aria-haspopup="menu"
      aria-expanded={isOpen && openIndex === i} onpointerdown={event => { event.preventDefault(); toggle(i); }}
      onpointerenter={() => { if (isOpen && openIndex !== i) openAt(i); }}
      onkeydown={event => { if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") { event.preventDefault(); openAt(i); } }}>
      {#if menu.icon}<img src={os.icon(menu.icon, 16)} alt={menu.label} />{:else if at >= 0 && os.skin !== "pebble"}{menu.label.slice(0, at)}<u>{menu.label[at + 1]}</u>{menu.label.slice(at + 2)}{:else}{menu.label.replace("&", "")}{/if}
    </button>
  {/each}
</div>
