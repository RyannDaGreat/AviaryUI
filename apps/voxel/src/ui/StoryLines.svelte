<!-- One person's life as the player reads it: who they are, their family (each a link to that person's story) and the timeline in dated plain sentences. `story` is a storyview.js
     lifeStory answer. A line that joins a run (many trading trips) opens to the single events. Used by the story window and by the follow panel in the dock. -->
<script>
  let {story, onperson} = $props();
  let open = $state({});
  const kin = $derived(story ? [["Parents", story.kin.parents], ["Spouse", story.kin.spouse], ["Children", story.kin.children]].filter(([, list]) => list.length) : []);
</script>

{#if story}
  <p><strong>{story.name}</strong>: {story.alive ? "alive" : "dead"}{story.age !== null ? `, ${story.alive ? "aged" : "died at"} ${story.age}` : ""}.</p>
  {#each kin as [label, list]}
    <p class="kin"><span class="note">{label}:</span> {#each list as k}<button class="link" type="button" onclick={() => onperson(k.id)}>{k.name}{k.alive ? "" : " (dead)"}</button>{/each}</p>
  {/each}
  <ol class="lines">
    {#each story.lines as l, i}
      <li class:big={l.tags.includes("feat") || l.tags.includes("crime") || l.kind === "died"}>
        <span class="note">{l.when}:</span> {l.text}
        {#if l.items}<button class="link" type="button" aria-expanded={!!open[i]} onclick={() => { open[i] = !open[i]; }}>{open[i] ? "hide" : "show"} {l.count}</button>
          {#if open[i]}<ol class="inner">{#each l.items as m}<li><span class="note">{m.when}:</span> {m.text}</li>{/each}</ol>{/if}{/if}
      </li>
    {/each}
  </ol>
{:else}<p class="note">Reading the town's records.</p>{/if}

<style>
  .note { color: var(--muted); font-size: var(--font-size-small); }
  .lines, .inner { list-style: none; margin: var(--zero); padding: var(--zero); display: flex; flex-direction: column; gap: var(--space-small); }
  .inner { padding-left: var(--space-large); margin-top: var(--space-small); }
  .big { color: var(--accent); }
  .kin { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-medium); margin: var(--zero); }
  p { margin: var(--zero) var(--zero) var(--space-small); }
  .link { background: none; border: none; padding: var(--zero); color: var(--accent); text-decoration: underline; cursor: pointer; font: inherit; }
</style>
