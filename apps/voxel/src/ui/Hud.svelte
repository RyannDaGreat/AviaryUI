<!-- In-game overlay: crosshair, status meters, hotbar, messages, compass, debug line. Reads the HUD snapshot the game sends. -->
<script>
  import Slot from "./Slot.svelte";
  import LightOverlay from "./LightOverlay.svelte";
  import BuddyHud from "./BuddyHud.svelte";
  import ZoneBanner from "./ZoneBanner.svelte";
  import StaticNoise from "./StaticNoise.svelte";
  import BossBar from "./BossBar.svelte";
  import DirtyVisor from "./DirtyVisor.svelte";
  import {SHIELD_BLOCKS} from "../game/space/radrules.js";
  import AnimalCard from "./AnimalCard.svelte";
  import TankHud from "./TankHud.svelte";
  import RideHud from "./RideHud.svelte";
  import {skyLabel} from "./labels.js";
  import {distanceText} from "../game/locate/math.js";
  import {itemDesc} from "../game/describe.js";
  import {uiScale} from "./scale.svelte.js";
  let {hud, sheet, onselect, oncopyreport, onsavereport, reloadKey = "R", hideReadout = false} = $props();
  /** Seconds the held item's description stays under its name after you pick it. */
  const DESC_SECONDS = 4;
  const heldName = $derived(hud.heldName);
  /** Spectator mode: the HUD keeps only what helps you look around (messages, places, the mode, speed and time); no crosshair, hotbar or meters. */
  const spectator = $derived(hud.mode === "spectator");
  const heldStack = $derived(hud.slots[hud.selected]);
  const heldDesc = $derived(heldStack ? itemDesc(heldStack.id) : "");
  /** Seconds the held item's name stays before it fades. */
  const NAME_SECONDS = 4;
  let descShown = $state(true), nameShown = $state(true);
  $effect(() => {
    void heldName; descShown = true; nameShown = true;
    const timers = [setTimeout(() => { descShown = false; }, DESC_SECONDS * 1000), setTimeout(() => { nameShown = false; }, NAME_SECONDS * 1000)];
    return () => timers.forEach(clearTimeout);
  });
  /**
   * The held item's name and the description under it need room above the hotbar. At big UI scales they do not fit under the top bar, so the description is
   * left out for that item (`descOverflow`), and if the name alone still does not fit, the name too (`nameOverflow`): each new item and each new UI scale
   * tries the whole box first, then measures it once drawn.
   */
  let hudEl = $state(null), itemEl = $state(null), descOverflow = $state(false), nameOverflow = $state(false);
  $effect(() => { void heldName; void uiScale.value; descOverflow = false; nameOverflow = false; });
  $effect(() => {
    void heldDesc; void descOverflow; void uiScale.value;
    if (!itemEl || !hudEl || nameOverflow) return;
    const frame = requestAnimationFrame(() => {
      if (!itemEl || !hudEl || itemEl.getBoundingClientRect().top >= hudEl.getBoundingClientRect().top) return;
      if (descOverflow || !descShown || !heldDesc) nameOverflow = true; else descOverflow = true;
    });
    return () => cancelAnimationFrame(frame);
  });
  /**
   * The right-hand pills (region, pointer, ammo) stand at the bottom right, beside the hotbar. At big UI scales the hotbar is wide and the pills do not fit
   * beside it, so they would sit on it: then they stand on top of it instead (and on top of the held item's name, which stands above the hotbar). `liftPills` is the height (px) to raise them by, 0 when they fit.
   */
  let hotbarEl = $state(null), pillsEl = $state(null), topEl = $state(null), liftPills = $state(0), pillsRoom = $state(null);
  /** The top panels the zone card may meet: the debug text, the buddy panel and scoreboard at the top left, and the centred pills and bars at the top. */
  const TOP_PANELS = ".hud-left, .buddy-hud, .tank-board, .hud-top, .buddy-battle, .buddy-hint, .tank-top";
  /**
   * The zone card stands at the top left. While it shows, `zoneLift` is the height (px) of the top panels that share its columns, so it sits under them and
   * never over them (they come and go while the card shows, so it is measured every frame; the card shows for 3 s).
   */
  let zoneLift = $state(0);
  const zoneShown = $derived(!!hud.zone?.banner);
  $effect(() => {
    if (!hudEl || !zoneShown) { zoneLift = 0; return; }
    let frame = 0;
    const measure = () => {
      const top = hudEl.getBoundingClientRect().top, card = hudEl.querySelector(".zone-card")?.getBoundingClientRect();
      const beside = card ? [...hudEl.querySelectorAll(TOP_PANELS)].map(el => el.getBoundingClientRect()).filter(r => r.height > 0 && r.left < card.right && r.right > card.left) : [];
      zoneLift = Math.max(0, ...beside.map(r => r.bottom - top));
      frame = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(frame);
  });
  $effect(() => {
    if (!hotbarEl || !pillsEl || !topEl || !hudEl) return;
    void itemEl; void heldName;
    const measure = () => {
      // the widest pill, not the column: the column's own size changes when it wraps, which would feed back into this measure
      const bar = hotbarEl.getBoundingClientRect(), pills = [...pillsEl.children].map(el => el.getBoundingClientRect()), gap = parseFloat(getComputedStyle(pillsEl).right);
      const widest = Math.max(0, ...pills.map(r => r.width));
      const sideBySide = innerWidth - gap - widest >= bar.right; // the pills start to the right of the hotbar's right edge
      const item = itemEl?.getBoundingClientRect(), tallest = item && item.height > 0 ? Math.max(bar.height, bar.bottom - item.top) : bar.height;
      const lift = widest > 0 && !sideBySide ? tallest + gap : 0; // a local, not a read of liftPills: reading it after the write made this effect depend on it, and the two flipped each other without end on a short, narrow screen (effect_update_depth_exceeded)
      liftPills = lift;
      // the column may not grow into the top-centre stack (toasts, ride row): past this height it wraps into a second column to the left
      const hudRect = hudEl.getBoundingClientRect(), topRect = topEl.getBoundingClientRect();
      pillsRoom = hudRect.height - gap - lift - gap - Math.max(0, topRect.height > 0 ? topRect.bottom - hudRect.top : 0);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(hotbarEl); watch.observe(pillsEl); watch.observe(topEl); watch.observe(hudEl); if (itemEl) watch.observe(itemEl); addEventListener("resize", measure);
    measure();
    return () => { watch.disconnect(); removeEventListener("resize", measure); };
  });
  /** Pips in a meter: each stands for an equal share of the maximum. */
  const PIPS = 10;
  /** The compass arrow turns in steps this many degrees wide, so the pixel arrow keeps hard edges. */
  const COMPASS_STEP_DEG = 45;
  /**
   * Pure function. How many pips are lit: any amount left lights at least one.
   *
   * @param {number} value - current amount
   * @param {number} max - full amount
   * @returns {number} 0..PIPS
   *
   * @example lit(20, 20) // 10
   * @example lit(5, 20) // 3
   * @example lit(0, 20) // 0
   */
  const lit = (value, max) => Math.ceil(Math.max(0, Math.min(1, value / max)) * PIPS);
  /** Pure function. A compass bearing (radians) as a whole-step rotation in degrees. @example snap(0.4) // 45 */
  const snap = bearing => Math.round((-bearing * 180) / Math.PI / COMPASS_STEP_DEG) * COMPASS_STEP_DEG;
  const debugText = $derived(hud.debug
    ? `${hud.fps.toFixed(0)} fps  ${hud.calls} calls  ${(hud.tris / 1000).toFixed(0)}k tris  ${hud.mobs} creatures\nxyz ${hud.pos.map(v => v.toFixed(1)).join(" ")}\nbiome ${hud.biome}  ${skyLabel(hud.time)}\ncolumns ${hud.progress.meshed}/${hud.progress.within}  jobs ${hud.quality.pending}\nlight sky ${hud.eyeLight.sky}  block ${hud.eyeLight.r} ${hud.eyeLight.g} ${hud.eyeLight.b}\n${hud.memory}\ntarget ${hud.target || "none"}`
    : "");
</script>

<div class="hud" aria-label="Game overlay" bind:this={hudEl}>
  {#if hud.photo}
    <!-- Photo mode: no interface at all, only the line that says what a key did, and a flash on each saved picture -->
    <div class="hud-top">{#if hud.toast}<div class="hud-pill" role="status">{hud.toast}</div>{/if}</div>
    {#key hud.photo.shots}{#if hud.photo.shots}<div class="photo-flash" aria-hidden="true"></div>{/if}{/key}
  {:else}
  {#if hud.hurt > 0}<div class="vignette" style:opacity={Math.min(1, hud.hurt * 1.4)}></div>{/if}
  {#if hud.cold && !spectator}<div class="frost" style:opacity={hud.cold.level} aria-hidden="true"></div>{/if}
  {#if hud.radiation && hud.radiation.noise > 0 && !spectator}<StaticNoise opacity={hud.radiation.noise} />{/if}
  {#if hud.dust && hud.dust.visor > 0 && !spectator}<DirtyVisor opacity={hud.dust.visor} />{/if}
  {#if typeof hud.hitDir === "number"}<div class="hit-dir" style:transform="rotate({(-hud.hitDir * 180 / Math.PI).toFixed(1)}deg)" style:opacity={hud.hitFade} aria-hidden="true"><i></i></div>{/if}<!-- points to where the last hit came from (up is ahead) -->
  {#if hud.ammo?.zoom && hud.ammo.scope > 0.8}<div class="scope" aria-hidden="true"><i class="h"></i><i class="v"></i></div>{/if}
  {#each hud.hitNumbers ?? [] as n (n.id)}<span class="hit-number {n.kind}" style:left="{n.x}%" style:top="{n.y}%" aria-hidden="true">{n.text}</span>{/each}
  {#if !spectator}<div class="crosshair" class:hot={!!hud.target || hud.mining > 0} class:hit={!!hud.ammo?.hit} class:head={hud.ammo?.hit === "head"} class:kill={hud.ammo?.hit === "kill"} aria-hidden="true"><i class="h l"></i><i class="h r"></i><i class="v t"></i><i class="v b"></i></div>{/if}

  <div class="hud-top" bind:this={topEl}>
    {#if hud.bosses && !spectator && !hud.buddy?.battle}<BossBar bosses={hud.bosses} />{/if}<!-- the awake bosses in range: name, health, phases (enemies/bossbar.js) -->
    {#if hud.toast}<div class="hud-pill" role="status">{hud.toast}</div>{/if}
    {#if hud.sprinting && hud.speed > 5}<div class="hud-pill"><iconify-icon icon="mdi:run-fast"></iconify-icon></div>{/if}
    <RideHud ride={hud.ride} />
  </div>

  {#if hud.zone?.banner}<ZoneBanner zone={hud.zone} lift={zoneLift} />{/if}
  {#if hud.light}<LightOverlay light={hud.light} />{/if}
  {#if hud.farm && !spectator}<AnimalCard card={hud.farm.card} mount={hud.farm.mount} />{/if}
  {#if hud.buddy && !spectator}<BuddyHud buddy={hud.buddy} />{/if}
  {#if hud.tanks && !spectator}<TankHud tanks={hud.tanks} />{/if}

  {#if debugText}<div class="hud-left"><div class="debug">{debugText}</div>{#if hud.perf}<div class="debug perf">{hud.perf}</div><span class="joined-controls"><button class="theme-control perf-copy" type="button" title="Copy the performance report (F4, or /perfreport)" onclick={oncopyreport}>Copy report</button><button class="theme-control perf-copy" type="button" title="Save the performance report as a text file (/perfreport save)" onclick={onsavereport}>Save report</button></span>{/if}</div>{/if}

  <div class="hud-right" bind:this={pillsEl} style:bottom={liftPills ? `calc(var(--hud-gap) + ${liftPills}px)` : null} style:max-height={pillsRoom === null ? null : `${Math.max(0, pillsRoom)}px`}>
    {#if hud.locate}
      <div class="compass locate-pill" role="status" aria-label="Guide to {hud.locate.label}">
        {#if hud.locate.searching}
          <iconify-icon icon={hud.locate.icon}></iconify-icon><span>{hud.locate.label}</span><span class="note">...</span>
        {:else}
          <iconify-icon icon="mdi:navigation" style:transform="rotate({snap(hud.locate.bearing)}deg)"></iconify-icon>
          <iconify-icon icon={hud.locate.icon}></iconify-icon>
          <span>{hud.locate.label}</span><span class="note">{distanceText(hud.locate.distance)}</span>
          {#if hud.locate.height}<iconify-icon icon={hud.locate.height === "up" ? "mdi:arrow-up-bold" : "mdi:arrow-down-bold"} aria-label={hud.locate.height}></iconify-icon>{/if}
        {/if}
      </div>
    {/if}
    {#if hud.pointer && !hud.locate}
      <div class="compass" role="status" aria-label="Compass">
        <iconify-icon icon="mdi:navigation" style:transform="rotate({snap(hud.pointer.bearing)}deg)"></iconify-icon>
        <span>{hud.pointer.distance.toFixed(0)} to {hud.pointer.label}</span>
      </div>
    {/if}
    {#if hud.readout}<div class="compass" role="status" aria-label="Readout"><span>{hud.readout.text}</span><span class="note">{hud.readout.note}</span></div>{/if}
    {#if hud.region}<div class="compass" class:uncharted={!hud.regionCharted} role="status" aria-label="Region"><span>{hud.region}</span>{#if hud.season}<span class="note">{hud.season}</span>{/if}<span class="note">{hud.chartedCount} charted</span>{#if hud.zone}<span class="note" style:color={hud.zone.color}>{hud.zone.word}, danger {hud.zone.danger}</span>{/if}</div>{/if}
    {#if hud.radiation && !spectator}
      <div class="compass radiation" class:flare={hud.radiation.phase === "flare"} class:alarm={hud.radiation.phase === "warning"} role="status" aria-label="Radiation" title="Space radiation. The Moon has no air to stop the sun's particles. A solar flare brings a warning, then a minute and a half of harm out in the open. A cave, a base, the ship, or {SHIELD_BLOCKS} blocks of rock over your head stop it.">
        <iconify-icon icon="mdi:radioactive"></iconify-icon>
        <div class="meter" role="meter" aria-label="Radiation dose" aria-valuemin="0" aria-valuemax="1" aria-valuenow={hud.radiation.level.toFixed(2)} style:--meter-color="var(--hud-meter-radiation)"><div class="pips" aria-hidden="true">{#each Array(PIPS) as _, i}<i class="pip" class:lit={i < lit(hud.radiation.level, 1)}></i>{/each}</div></div>
        <span class="note">{hud.radiation.text}</span>
      </div>
    {/if}
    {#if hud.heat && !spectator}<div class="compass heat" class:burning={hud.heat.burning} role="status" aria-label="Hot rock"><iconify-icon icon="mdi:fire"></iconify-icon><span>{hud.heat.text}</span></div>{/if}
    {#if hud.dust?.text && !spectator}<div class="compass" role="status" aria-label="Dust storm" title="Dust lifted off the ground by the low sun. The view is short and your visor and hand get dusty. A base, a cave or the ship wipes the visor clean."><iconify-icon icon="mdi:weather-dust"></iconify-icon><span class="note">{hud.dust.text}</span></div>{/if}
    {#if hud.ammo?.mil && !spectator}<div class="compass" role="status" aria-label="Ammo"><span>{hud.ammo.reload > 0 ? "reloading" : `${hud.ammo.mag}/${hud.ammo.magSize}`}</span><span class="note">{hud.ammo.ammo} {hud.ammo.count < 0 ? "unlimited" : hud.ammo.count}</span><span class="note">{reloadKey}: reload</span></div>
    {:else if hud.ammo && !spectator}<div class="compass" role="status" aria-label="Ammo"><span>{hud.ammo.gun}</span><span class="note">{hud.ammo.count < 0 ? "unlimited" : `${hud.ammo.count} ${hud.ammo.ammo}`}</span></div>{/if}
    {#if hud.vehicle && !spectator}<div class="compass" role="status" aria-label="Vehicle"><span>{hud.vehicle.name}  {hud.vehicle.speed.toFixed(0)} blocks/s</span><span class="note">{hud.vehicle.fuel < 0 ? "no fuel needed" : `fuel ${Math.round(hud.vehicle.fuel)}/${hud.vehicle.fuelMax}`}{hud.vehicle.shells >= 0 ? `, ${hud.vehicle.shells} shells${hud.vehicle.reload > 0 ? ", loading" : ""}` : ""}{hud.vehicle.siren ? ", siren" : ""}</span></div>{/if}
    {#if hud.dungeon?.name && !spectator}<div class="compass" role="status" aria-label="Dungeon"><span>{hud.dungeon.name}, tier {hud.dungeon.tier}{hud.dungeon.delve ? `, delve ${hud.dungeon.delve}` : ""}</span><span class="note">Room {hud.dungeon.room} of {hud.dungeon.rooms}</span>{#if hud.dungeon.boss}<span class="note">{hud.dungeon.boss}</span>{/if}</div>{/if}
    {#if hud.dungeon?.summary && !spectator}<div class="compass" role="status" aria-label="Dungeon loot summary"><span>{hud.dungeon.summary.title}</span>{#each hud.dungeon.summary.lines as line}<span class="note">{line}</span>{/each}</div>{/if}
    {#if hud.pickup && !spectator}<div class="hud-pill" role="status">{hud.pickup}</div>{/if}
  </div>

  <div class="hud-bottom" bind:this={hotbarEl}>
    {#if hud.heldName && !nameOverflow && !spectator}<div class="hud-item" class:faded={!nameShown} aria-hidden="true" bind:this={itemEl}>{#if heldDesc && descShown && !descOverflow}<div class="hud-item-desc">{heldDesc}</div>{/if}<div class="hud-item-name">{hud.heldName}</div></div>{/if}
    {#if hud.magic && !spectator}
      <div class="theme-toolbar framed" aria-label="Mana and spells">
        <span class="bar-label joined-control sq-1" title="Mana: casting spends it, resting brings it back"><iconify-icon icon="mdi:star-four-points"></iconify-icon></span>
        <div class="meter" class:flash={hud.magic.flash} role="meter" aria-label="Mana" aria-valuemin="0" aria-valuemax={hud.magic.max} aria-valuenow={Math.floor(hud.magic.mana)} style:--meter-color="var(--hud-meter-mana)"><div class="pips" aria-hidden="true">{#each Array(PIPS) as _, i}<i class="pip" class:lit={i < lit(hud.magic.mana, hud.magic.max)}></i>{/each}</div><span class="value">{hud.magic.unlimited ? "∞" : Math.floor(hud.magic.mana)}</span></div>
        {#each hud.magic.slots as slot, i}
          <span class="bar-label joined-control sq-1 focus-slot" class:selected={slot.selected} class:waiting={slot.wait > 0} title={slot.id ? `${slot.name} (R picks the next spell)` : "Empty slot: choose a spell in the pack, Spells tab"}><iconify-icon icon={slot.icon || "mdi:minus"}></iconify-icon></span>
        {/each}
        {#if hud.magic.cost}<span class="bar-readout joined-control" aria-label="Mana cost of the selected spell">{hud.magic.cost}</span>{/if}
      </div>
    {/if}
    {#if spectator}
      <div class="theme-toolbar framed" aria-label="Status">
        <span class="bar-label joined-control sq-1"><iconify-icon icon="mdi:ghost-outline"></iconify-icon></span>
        <span class="bar-text bar-fill">Spectator, {hud.spectatorSpeed.toFixed(hud.spectatorSpeed < 10 ? 1 : 0)} blocks/s</span>
        {#if !hideReadout}<span class="bar-readout joined-control sq-3">{skyLabel(hud.time)}</span>{/if}
      </div>
    {:else if hud.mode === "survival"}
      <div class="theme-toolbar framed" aria-label="Status">
        <span class="bar-label joined-control sq-1" title="Health"><iconify-icon icon="mdi:heart"></iconify-icon></span>
        <div class="meter" role="meter" aria-label="Health" aria-valuemin="0" aria-valuemax={hud.maxHealth} aria-valuenow={Math.ceil(hud.health)} style:--meter-color="var(--hud-meter-health)"><div class="pips" aria-hidden="true">{#each Array(PIPS) as _, i}<i class="pip" class:lit={i < lit(hud.health, hud.maxHealth)}></i>{/each}</div><span class="value">{Math.ceil(hud.health)}</span></div>
        <span class="bar-label joined-control sq-1" title={hud.underwater ? "Breath" : "Hunger. Gold on the bar is saturation: it runs down first, and while the bar is full it heals you fast."}><iconify-icon icon={hud.underwater ? "mdi:weather-windy" : "mdi:food-drumstick"}></iconify-icon></span>
        <div class="meter" role="meter" aria-label={hud.underwater ? "Breath" : "Hunger"} aria-valuetext={hud.underwater ? undefined : `${Math.ceil(hud.hunger)} of ${hud.maxHunger}, saturation ${Math.ceil(hud.saturation)}`} aria-valuemin="0" aria-valuemax={hud.underwater ? hud.maxBreath : hud.maxHunger} aria-valuenow={Math.ceil(hud.underwater ? Math.max(0, hud.breath) : hud.hunger)} style:--meter-color={hud.underwater ? "var(--hud-meter-breath)" : "var(--hud-meter-hunger)"}><div class="pips" aria-hidden="true">{#each Array(PIPS) as _, i}<i class="pip" class:lit={i < (hud.underwater ? lit(hud.breath, hud.maxBreath) : lit(hud.hunger, hud.maxHunger))} class:sat={!hud.underwater && i < lit(hud.saturation, hud.maxHunger)}></i>{/each}</div><span class="value">{Math.ceil(hud.underwater ? Math.max(0, hud.breath) : hud.hunger)}</span></div>
        <span class="bar-label joined-control sq-1" title="Armour"><iconify-icon icon="mdi:shield-half-full"></iconify-icon></span>
        <span class="bar-readout joined-control status-number" aria-label="Armour points">{hud.defense}</span>
      </div>
    {:else}
      <div class="theme-toolbar framed" aria-label="Status">
        <span class="bar-label joined-control sq-1"><iconify-icon icon={hud.flying ? "mdi:airplane" : "mdi:hammer-wrench"}></iconify-icon></span>
        <span class="bar-text bar-fill">Creative{hud.flying ? ", flying" : ""}</span>
        {#if !hideReadout}<span class="bar-readout joined-control sq-3">{skyLabel(hud.time)}</span>{/if}
      </div>
    {/if}
    {#if !spectator}<div class="slot-bar" role="toolbar" aria-label="Hotbar">
      {#each hud.slots as stack, i}
        <Slot {sheet} {stack} selected={i === hud.selected} label={`Hotbar ${i + 1}`} onclick={() => onselect(i)} />
      {/each}
    </div>{/if}
  </div>
  {/if}
</div>
