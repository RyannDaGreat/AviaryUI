<!-- The family and friends line(s) of a resident's card: kin (parents, partner, children) and friends, each name a link that jumps to that villager. `ties` is storydesk.js ties() (game/frontier/world/ties.js). -->
<script>
  import {friendsText} from "../game/frontier/world/ties.js";

  /** `onperson(id)` jumps to a person. */
  let {ties, onperson} = $props();
</script>

{#if ties}
  {#each ties.kin as k}
    <p class="ties"><span class="note">{k.label}:</span> {#each k.people as p}<button class="link" type="button" onclick={() => onperson(p.id)}>{p.name}{p.alive ? "" : " (dead)"}</button>{/each}</p>
  {/each}
  <p class="ties"><span class="note">{friendsText(ties)}</span> {#each ties.friends as f}<button class="link" type="button" onclick={() => onperson(f.id)}>{f.name}</button>{/each}</p>
{/if}

<style>
  .ties { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-medium); margin: var(--zero); }
  .note { color: var(--muted); font-size: var(--font-size-small); }
  .link { background: none; border: none; padding: var(--zero); color: var(--accent); text-decoration: underline; cursor: pointer; font: inherit; }
</style>
