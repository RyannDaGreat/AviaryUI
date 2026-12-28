<!--
  WeaponPicker: every weapon as a tile, grouped, with a search field and a detail pane for the selected one. Used by the draft
  (pick one) and by the weapon list (browse; in the sandbox, use).
  <WeaponPicker taken={new Set(["lancer"])} bind:selected />
-->
<script>
  import {WEAPONS, GROUPS, weaponById} from "../game/weapons/index.js";

  let {taken = new Set(), selected = $bindable(null), onpick = undefined} = $props();
  let query = $state("");
  let only = $state(null);  // a group id: the list shows that group alone
  let shown = $derived(WEAPONS.filter((w) => (!only || w.group === only) && (!query.trim() || `${w.name} ${w.group} ${w.desc}`.toLowerCase().includes(query.trim().toLowerCase()))));
  let def = $derived(selected ? weaponById(selected) : null);
  const KIND_NAMES = {ballistic: "Lobbed", beam: "Straight beam", self: "Used on yourself", none: "Hand aimed"};
</script>

<div class="theme-toolbar framed" aria-label="Weapon search">
  <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input placeholder="Find weapon" aria-label="Find weapon" bind:value={query} /></label>
  <span class="bar-text">{shown.length} of {WEAPONS.length}</span>
</div>
<div class="theme-toolbar framed" aria-label="Weapon groups">
  <button class="theme-control" class:active={only === null} type="button" aria-pressed={only === null} onclick={() => { only = null; }}>All</button>
  {#each GROUPS as group}
    <button class="icon-button theme-control" class:active={only === group.id} type="button" aria-label={group.id} title={group.id} aria-pressed={only === group.id} onclick={() => { only = only === group.id ? null : group.id; }}><iconify-icon icon={group.icon}></iconify-icon></button>
  {/each}
</div>
<div class="picker">
  <div class="list">
    {#each GROUPS as group}
      {@const members = shown.filter((w) => w.group === group.id)}
      {#if members.length}
        <div class="theme-toolbar group-head"><span class="bar-label"><iconify-icon icon={group.icon}></iconify-icon>{group.id}</span></div>
        <div class="tiles">
          {#each members as w}
            <button class="tile" class:selected={selected === w.id} class:taken={taken.has(w.id)} type="button" disabled={taken.has(w.id)} aria-pressed={selected === w.id} onclick={() => { selected = w.id; }} ondblclick={() => onpick?.(w.id)}>
              <iconify-icon icon={w.icon}></iconify-icon><span>{w.name}</span>
            </button>
          {/each}
        </div>
      {/if}
    {/each}
    {#if !shown.length}<p class="dialog-lead">No weapon matches that search.</p>{/if}
  </div>
  <div class="detail">
    {#if def}
      <iconify-icon icon={def.icon}></iconify-icon>
      <h3>{def.name}</h3>
      <p>{def.desc}</p>
      <dl>
        <dt>Group</dt><dd>{def.group}</dd>
        <dt>Blast</dt><dd>{def.ai.r}</dd>
        <dt>Damage</dt><dd>{def.ai.dmg}</dd>
        <dt>Power</dt><dd>{"★".repeat(def.rating)}</dd>
        <dt>Aim</dt><dd>{KIND_NAMES[def.ai.kind]}</dd>
      </dl>
    {:else}
      <p>Pick a weapon to read about it.</p>
    {/if}
  </div>
</div>
