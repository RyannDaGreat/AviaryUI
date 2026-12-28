<!-- The weapon wheel (weapons/wheel.js): while the key is held, a ring of the weapons in the pack round the middle of the screen, a pointer that follows the mouse, and the name of the one it is over. -->
<script>
  import ItemIcon from "./ItemIcon.svelte";
  let {wheel, sheet} = $props();
  const count = $derived(wheel.choices.length);
  /** The turn (radians, clockwise from the top) of the i-th weapon in the ring. */
  const turn = i => 2 * Math.PI * i / count;
  const hovered = $derived(wheel.hovered === null ? null : wheel.choices[wheel.hovered]);
</script>

<div class="wheel" role="listbox" aria-label={wheel.spells ? "Cast wheel" : "Weapon wheel"}>
  {#each wheel.choices as c, i (c.slot)}
    <div class="wedge" class:hovered={wheel.hovered === i} role="option" aria-selected={wheel.hovered === i}
      style:--x="{Math.sin(turn(i))}" style:--y="{-Math.cos(turn(i))}">{#if wheel.spells}<iconify-icon icon={c.icon}></iconify-icon>{:else}<ItemIcon {sheet} id={c.id} />{/if}</div>
  {/each}
  <div class="pointer" style:--px-x="{wheel.pointer[0] / wheel.reach}" style:--px-y="{wheel.pointer[1] / wheel.reach}"></div>
  <div class="label hud-pill">{count === 0 ? (wheel.spells ? "No spells in this wand" : "No weapons in your pack") : hovered ? hovered.name : wheel.spells ? "Move the mouse to a spell" : "Move the mouse to a weapon"}</div>
</div>

<style>
  .wheel { position: absolute; left: 50%; top: 50%; width: 0; height: 0; pointer-events: none; }
  .wedge { position: absolute; width: var(--toolbar-height); height: var(--toolbar-height); display: flex; align-items: center; justify-content: center; background: var(--panel); box-shadow: var(--sunken-bevel);
    transform: translate(calc(-50% + var(--x) * var(--wheel-radius)), calc(-50% + var(--y) * var(--wheel-radius))); opacity: var(--wheel-dim); }
  .wedge.hovered { opacity: 1; background: var(--accent, var(--panel)); transform: translate(calc(-50% + var(--x) * var(--wheel-radius)), calc(-50% + var(--y) * var(--wheel-radius))) scale(var(--wheel-hover-scale)); }
  .pointer { position: absolute; width: var(--wheel-pointer-size); height: var(--wheel-pointer-size); background: var(--text, white); transform: translate(calc(-50% + var(--px-x) * var(--wheel-radius) * var(--wheel-pointer-share)), calc(-50% + var(--px-y) * var(--wheel-radius) * var(--wheel-pointer-share))); }
  .label { position: absolute; transform: translate(-50%, var(--toolbar-height)); white-space: nowrap; }
</style>
