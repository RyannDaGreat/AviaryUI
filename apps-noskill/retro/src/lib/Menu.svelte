<script>
  import Icon from './Icon.svelte';
  // items: [{label, run, kbd?, icon?, disabled?, sep?}]
  let { label = '', icon = '', items = [], title = '', testid = '', iconOnly = false, small = false } = $props();
  let open = $state(false);
  let trigger;
  let pos = $state({ left: 0, top: 0, maxH: 400 });
  let popup = $state();

  function toggle() {
    if (open) return close();
    const r = trigger.getBoundingClientRect();
    const w = 260;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left));
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    if (below < 220 && above > below) pos = { left, top: Math.max(8, r.top - 4), maxH: above, up: true };
    else pos = { left, top: r.bottom + 4, maxH: below, up: false };
    open = true;
    queueMicrotask(() => popup && popup.querySelector('button:not([disabled])')?.focus());
  }
  function close(focus = true) {
    open = false;
    if (focus) trigger?.focus();
  }
  function onkey(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const bs = [...popup.querySelectorAll('button:not([disabled])')];
      const i = bs.indexOf(document.activeElement);
      const n = (i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length;
      bs[n]?.focus();
    } else if (e.key === 'Tab') {
      close(false);
    }
  }
  function outside(e) {
    if (open && !trigger.contains(e.target) && !(popup && popup.contains(e.target))) open = false;
  }
</script>

<svelte:window onpointerdown={outside} onresize={() => (open = false)} />

<button
  bind:this={trigger}
  class={{ btn: true, icon: iconOnly, small }}
  aria-haspopup="menu"
  aria-expanded={open}
  {title}
  aria-label={iconOnly ? title || label : undefined}
  data-testid={testid}
  onclick={toggle}
>
  {#if icon}<Icon name={icon} size={small ? 15 : 17} />{/if}
  {#if !iconOnly}<span>{label}</span><Icon name="down" size={13} />{/if}
</button>

{#if open}
  <div
    class="popup"
    role="menu"
    tabindex="-1"
    bind:this={popup}
    onkeydown={onkey}
    style="left:{pos.left}px; {pos.up ? 'bottom:' + (window.innerHeight - pos.top) + 'px' : 'top:' + pos.top + 'px'}; max-height:{pos.maxH}px"
  >
    {#each items as it}
      {#if it.sep}
        <hr />
      {:else}
        <button
          role="menuitem"
          disabled={it.disabled}
          data-testid={it.testid}
          onclick={() => {
            close(false);
            it.run();
          }}
        >
          {#if it.icon}<Icon name={it.icon} size={16} />{/if}
          <span class="lbl">{it.label}{#if it.sub}<small>{it.sub}</small>{/if}</span>
          {#if it.kbd}<kbd>{it.kbd}</kbd>{/if}
        </button>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .popup {
    position: fixed;
    z-index: 200;
    width: 260px;
    overflow: auto;
    background: var(--panel);
    color: var(--ink);
    border: 1px solid var(--line);
    border-radius: 12px;
    box-shadow: var(--shadow-lg);
    padding: 6px;
  }
  .popup button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    text-align: left;
    background: none;
    border: 0;
    border-radius: 8px;
    padding: 8px 10px;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .popup button:hover:not([disabled]),
  .popup button:focus-visible {
    background: var(--hover);
    outline: none;
  }
  .popup button[disabled] {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .lbl {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .lbl small {
    color: var(--muted);
    font-size: 0.78rem;
    white-space: normal;
  }
  kbd {
    font: 0.72rem ui-monospace, monospace;
    color: var(--muted);
    background: var(--hover);
    border-radius: 5px;
    padding: 2px 6px;
  }
  hr {
    border: 0;
    border-top: 1px solid var(--line);
    margin: 5px 4px;
  }
</style>
