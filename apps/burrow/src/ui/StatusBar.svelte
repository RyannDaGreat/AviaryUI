<!--
  StatusBar: the bar under the game view. Health and mana meters, the ten hotbar slots, active buffs, and coins. Meters and slots are whole squares.
-->
<script>
  import {hud, live, coinText} from "./app.svelte.js";
  import Slot from "./Slot.svelte";
  import {buffIconURL} from "../game/art/icons.js";
  import {squares} from "../aviary/bar/squares.js";

  const HOTKEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
  const pct = (v, max) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
</script>

<div class="theme-toolbar" aria-label="Status bar">
  <div class="meter hp joined-control sq-6" role="meter" aria-label="Health" aria-valuenow={hud.hp} aria-valuemin="0" aria-valuemax={hud.maxHp}>
    <span class="fill" style:width={pct(hud.hp, hud.maxHp)}></span><span class="meter-text">HP {hud.hp} / {hud.maxHp}</span>
  </div>
  <div class="meter mana joined-control sq-4" role="meter" aria-label="Mana" aria-valuenow={hud.mana} aria-valuemin="0" aria-valuemax={hud.maxMana}>
    <span class="fill" style:width={pct(hud.mana, hud.maxMana)}></span><span class="meter-text">MP {hud.mana} / {hud.maxMana}</span>
  </div>
  {#each hud.hotbar as item, i}
    <Slot list="pack" index={i} {item} selected={hud.selected === i} hotkey={HOTKEYS[i]} label={`Hotbar slot ${HOTKEYS[i]}`} readonly onpick={() => live.engine.selectSlot(i)} />
  {/each}
  <div class="buffs bar-fill">
    {#each hud.buffs as b (b.key)}
      <span class="buff joined-control icon-button" class:debuff={b.debuff} title={b.name} role="img" aria-label={`${b.name}, ${Math.ceil(b.left)} s`}><img src={buffIconURL(b.key)} alt="" /></span>
    {/each}
  </div>
  <span class="joined-control bar-readout coin-text" use:squares={{min: 3}} role="status" aria-label="Coins">{coinText(hud.coins)}</span>
</div>

<style>
  .buffs { display: flex; overflow: hidden; }
  .buff { display: grid; place-items: center; }
  .buff img { width: var(--slot-icon); height: var(--slot-icon); image-rendering: pixelated; }
  .buff.debuff { color: var(--hp-color); }
</style>
