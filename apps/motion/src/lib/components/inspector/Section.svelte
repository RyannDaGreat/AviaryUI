<!--
  Section — a collapsible group of the inspector: a header bar (collapse button, title, optional tools on the right) and
  a parameter grid. Collapse state is remembered per section name for the session, so it survives switching clips.
  Usage: <Section name="Transform" icon="mdi:axis-arrow">{#snippet tools()}…{/snippet} <ParamRow …/> </Section>
-->
<script module>
  const collapsed = $state({});  // section name -> true when collapsed
</script>

<script>
  let {name, icon = null, tools = undefined, children, grid = true} = $props();
  const open = $derived(!collapsed[name]);
</script>

<section class="section" aria-label={name}>
  <header class="theme-toolbar">
    <button class="icon-button theme-control" type="button" aria-label={open ? `Collapse ${name.toLowerCase()}` : `Expand ${name.toLowerCase()}`} aria-expanded={open} data-tooltip-none onclick={() => collapsed[name] = open}>
      <iconify-icon icon={open ? "mdi:chevron-down" : "mdi:chevron-right"}></iconify-icon>
    </button>
    <span class="bar-label">{#if icon}<iconify-icon class="section-icon" {icon}></iconify-icon>{/if}{name}</span>
    <div class="bar-fill"></div>
    {#if tools}{@render tools()}{/if}
  </header>
  {#if open}
    {#if grid}<div class="pgrid">{@render children()}</div>{:else}{@render children()}{/if}
  {/if}
</section>

<style>
  .section { display: flex; flex-direction: column; flex: none; }
  .section + :global(.section) { margin-top: calc(-1 * var(--line-width)); }  /* stacked sections share one line */
  .section-icon { font-size: var(--icon-size); }
</style>
