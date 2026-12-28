<!--
  Library: every card, with search and filters, and the full card beside the list. Read only.
-->
<script>
  import SplitPane from '../aviary/svelte/SplitPane.svelte';
  import Card from '../ui/Card.svelte';
  import CardPool from './CardPool.svelte';

  const POOL_SHARE = 0.7;
  let detail = $state(null);
</script>

<div class="library view" data-testid="library">
  <SplitPane orientation="horizontal" splits={[POOL_SHARE]}>
    {#snippet children(pane)}
      {#if pane === 0}
        <CardPool onhover={card => { detail = card; }} selected={detail?.id ?? null} />
      {:else}
        <aside class="side" aria-label="Card">
          {#if detail}
            <div class="detail-card"><Card card={detail} /></div>
            <p class="rules-text">{detail.text}</p>
            <dl class="facts">
              <dt>Type</dt><dd>{detail.type} · {detail.sub}</dd>
              {#if detail.element}<dt>Element</dt><dd>{detail.element}</dd>{/if}
              {#if detail.kind}<dt>Kind</dt><dd>{detail.kind}</dd>{/if}
              <dt>Archetype</dt><dd>{detail.arch}</dd>
              {#if detail.vault}<dt>Zone</dt><dd>Vault</dd>{/if}
            </dl>
          {:else}<p class="note pad">Point at a card to read it.</p>{/if}
        </aside>
      {/if}
    {/snippet}
  </SplitPane>
</div>

<style>
  .side { position: absolute; inset: var(--zero); background: var(--panel); padding: var(--space-large); display: flex; flex-direction: column; align-items: center; gap: var(--space-large); overflow: auto; }
  .detail-card { width: min(var(--detail-card-width), var(--full)); }
  .rules-text { margin: var(--zero); align-self: stretch; }  /* the whole rules text at reading size: the card face shrinks a long text to fit */
  .facts { display: grid; grid-template-columns: auto 1fr; gap: var(--space-small) var(--space-large); margin: var(--zero); align-self: stretch; }
  dt { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  dd { margin: var(--zero); }
  .pad { padding: var(--space-medium); }
</style>
