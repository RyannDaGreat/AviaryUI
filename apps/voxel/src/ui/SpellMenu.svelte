<!--
  The Spells tab of the pack: every spell by group, a "?" until you learn it (from a spellbook: read to the last page and press Learn), and for the one you pick its
  cost, wait, reach and mastery, with buttons that put it in a slot of your wand or staff. The same list and detail layout as the Field Guide (Journal.svelte).
-->
<script>
  import {SCHOOLS, spellsOf, spellById} from "../game/magic/spells.js";
  import {costAt, reachAt} from "../game/magic/rules.js";
  import {MASTERY_CASTS} from "../game/magic/tuning.js";
  import {items} from "../game/items.js";

  let {game} = $props();
  const magic = game.magic;
  /** Bumped after every change so the lists read the game again (the Magic object is not reactive). */
  let rev = $state(0);
  let school = $state(SCHOOLS[0].id), picked = $state(null);
  const list = $derived((void rev, spellsOf(school)));
  const focus = $derived((void rev, magic.heldFocus() ?? packFocus()));
  const slots = $derived((void rev, focus ? magic.slotsOf(focus) : []));
  const spell = $derived(spellById(picked) ?? list.find(s => magic.knows(s.id)) ?? null);
  const known = $derived((void rev, spell ? magic.knows(spell.id) : false));
  const casts = $derived((void rev, spell ? magic.casts[spell.id] ?? 0 : 0));
  const mastery = $derived((void rev, spell ? magic.mastery(spell.id) : 0));

  /** Query. The first wand or staff in the pack, when none is in hand (the slots to fill belong to it). */
  function packFocus() {
    const stack = game.inventory.slots.find(s => s && items[s.id].focus);
    return stack ? items[stack.id] : null;
  }
  /** Command. Puts the spell in a slot of the focus. @param {number} i - slot index */
  function put(i) { magic.setSlot(focus, i, spell.id); rev++; }
  /** Query. The line about the next mastery step, or null at the top. @param {number} count - casts so far */
  const nextStep = count => MASTERY_CASTS.find(n => count < n);
</script>

<div class="guide">
  <div class="guide-tabs">
    {#each SCHOOLS as s (s.id)}
      <button class="theme-control" class:active={school === s.id} aria-pressed={school === s.id} type="button" onclick={() => { school = s.id; picked = null; }}>{s.name}</button>
    {/each}
  </div>
  <div class="craft">
    <div class="craft-list" role="group" aria-label="Spells">
      {#each list as s (s.id)}
        {@const own = (void rev, magic.knows(s.id))}
        <button class="recipe-row" class:locked={!own} class:selected={spell?.id === s.id} type="button" disabled={!own} onclick={() => picked = s.id}>
          <span class="mark">{#if own}<iconify-icon icon={s.icon}></iconify-icon>{:else}?{/if}</span>
          <span class="name">{own ? s.name : "Not learned yet"}</span>
        </button>
      {/each}
    </div>
    <div class="recipe-detail" aria-live="polite">
      {#if spell && known}
        <strong>{spell.name}</strong>
        <p>{spell.desc}</p>
        <span class="note">Mana {costAt(spell, mastery)}{costAt(spell, mastery) !== spell.cost ? ` (${spell.cost} before practice)` : ""}. Wait {spell.cd} s. {spell.reach ? `Reach ${reachAt(spell, mastery)} blocks.` : "Works on you."}</span>
        <span class="note">Mastery {mastery} of {MASTERY_CASTS.length}, cast {casts} times{nextStep(casts) ? `, the next step at ${nextStep(casts)}` : ""}.</span>
        {#if focus}
          <span class="note">{focus.name}: {slots.map((id, i) => `${i + 1} ${id ? spellById(id).name : "empty"}`).join(", ")}</span>
          <div class="joined-controls">
            {#each slots as _, i}
              <button class="theme-control" type="button" disabled={Boolean(focus.focus.fixed) && i === 0} onclick={() => put(i)}>Put in slot {i + 1}</button>
            {/each}
          </div>
        {:else}
          <span class="note">Carry a wand or a staff to put a spell in one of its slots.</span>
        {/if}
      {:else}
        <p class="note">Nothing here yet. Spellbooks teach spells: read one to its last page and press Learn. Books turn up on shelves and in libraries.</p>
      {/if}
    </div>
  </div>
</div>

<style>
  .guide { display: flex; flex-direction: column; gap: var(--space-medium); flex: 1; min-height: var(--zero); }
  .guide-tabs { display: flex; flex-wrap: wrap; gap: var(--space-medium); }
  .guide-tabs button { white-space: nowrap; }
  .mark { width: var(--slot-icon); text-align: center; color: var(--muted); flex: none; }
</style>
