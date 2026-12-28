<script>
  import { UI } from '../lib/store.svelte.js';
  import { actions } from '../lib/actions.js';
  import { CATS, MODULES } from '../lib/defs.js';
  import { onMount } from 'svelte';

  let q = $state('');
  let sel = $state(0);
  let input;
  const all = Object.entries(MODULES).map(([type, d]) => ({ type, name: d.name, cat: CATS[d.cat], desc: d.desc }));
  const list = $derived.by(() => {
    const s = q.trim().toLowerCase();
    if (!s) return all;
    return all.filter((m) => (m.name + ' ' + m.type + ' ' + m.cat.name + ' ' + m.desc).toLowerCase().includes(s));
  });
  $effect(() => { list; sel = 0; });
  onMount(() => input.focus());

  function pick(m) { UI.palette = false; actions.addModule(m.type); }
  function key(e) {
    e.stopPropagation();
    if (e.key === 'Escape') UI.palette = false;
    else if (e.key === 'ArrowDown') { sel = Math.min(list.length - 1, sel + 1); e.preventDefault(); scroll(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); e.preventDefault(); scroll(); }
    else if (e.key === 'Enter' && list[sel]) pick(list[sel]);
  }
  function scroll() { queueMicrotask(() => document.querySelector('.palette li.sel')?.scrollIntoView({ block: 'nearest' })); }
</script>

<div class="overlay" role="presentation" onpointerdown={() => (UI.palette = false)}>
  <div class="palette" role="dialog" aria-label="Add module" tabindex="-1" onpointerdown={(e) => e.stopPropagation()}>
    <input bind:this={input} bind:value={q} onkeydown={key} placeholder="Search modules… (vco, filter, delay, sequencer)" aria-label="Search modules" />
    <ul>
      {#each list as m, i}
        <li class={[(i === sel) && 'sel']} style="--accent:{m.cat.color}">
          <button onclick={() => pick(m)} onmouseenter={() => (sel = i)}>
            <i></i><b>{m.name}</b><span class="pcat">{m.cat.name}</span><span class="pdesc">{m.desc}</span>
          </button>
        </li>
      {:else}
        <li class="none">No module matches “{q}”.</li>
      {/each}
    </ul>
  </div>
</div>
