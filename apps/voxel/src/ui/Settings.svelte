<!-- Settings: graphics, sound, controls and key bindings. Changes apply at once and are remembered in this browser. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {escapeLayer} from "../aviary/javascript/escape.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Slider from "./Slider.svelte";
  import {ACTIONS, bindingLabel, defaultBindings} from "../game/input.js";
  import {squares} from "../aviary/bar/squares.js";
  import {DEFAULT_SETTINGS, FAR_VIEW_STEPS, farViewStep, VIEW_DISTANCE_STEPS, nearestStep, viewLabel, PHONE_PRESET} from "../game/settings.js";
  import {GRAPHICS_PRESETS, REFLECT_OFF} from "../game/shaders/constants.js";
  import {FOV_MIN, FOV_MAX} from "../game/constants.js";
  import {EFFECT_TOGGLES} from "../game/effects/toggles.js";
  import {CREDITS} from "../game/music/themes.js";
  import {FILE_CREDITS} from "../game/music/songs_registry.js";
  import {VERSION_LABEL} from "../version.js";
  import {CAMERA_MODES} from "../game/camera.js";
  import {uiScale, UI_SCALES, setUiScale} from "./scale.svelte.js";

  /* The ends of three sliders (a slider needs two); nothing in the game clamps these settings. Brightness multiplies the light in every shader and mouse speed
     multiplies the look rate, so any value works (0 brightness is black; mouse speed must stay above 0). Minimum light is the floor under the light (0 is pitch black away from light; it does not dim anything lit). Weather particles end at 2 because the rain, snow and
     dust buffers are allocated for twice the default count (weather/precip.js). The field of view ends are in constants.js (FOV_MIN, FOV_MAX). */
  const BRIGHTNESS_MAX = 8, MIN_LIGHT_MAX = 4, MOUSE_SPEED_MAX = 20, MOUSE_SPEED_STEP = 0.1, WEATHER_PARTICLES_MAX = 2;
  /* The Surface detail strength multiplies the baked slopes in the shader (renderer.setDetailStrength): any value works; 0 is the same as Off, 8 is a very rough surface. */
  const DETAIL_STRENGTH_MAX = 8, DETAIL_STRENGTH_STEP = 0.05;
  let {game, onclose} = $props();
  let modal;
  let s = $state({...DEFAULT_SETTINGS});
  /** The Memory readout: what the page holds by category against the budget, and what the memory governor lowered (budget/governor.js). Read once a second while the dialog is open. */
  let memoryLine = $state("");
  const MEMORY_READ_MS = 1000;
  $effect(() => { const read = () => { memoryLine = game.memory.line(); }; read(); const timer = setInterval(read, MEMORY_READ_MS); return () => clearInterval(timer); });
  /** Budget choices in MiB: 0 by device, -1 none. */
  const MEMORY_BUDGETS = [{value: 0, label: "Auto"}, {value: 1024, label: "1 GB"}, {value: 1400, label: "1.4 GB"}, {value: 2048, label: "2 GB"}, {value: 3072, label: "3 GB"}, {value: 4096, label: "4 GB"}, {value: 8192, label: "8 GB"}, {value: -1, label: "None"}];
  let rebinding = $state(null);
  $effect(() => { if (rebinding) return escapeLayer(() => { rebinding = null; }, "key rebinding"); });  // Escape cancels the rebinding only, not the whole dialog (the Escape stack runs before bind)
  onMount(() => { s = {...game.settings}; modal.open(); });
  export const close = () => modal.close();
  const QUALITY = [{value: 0.5, label: "Low"}, {value: 0.75, label: "Medium"}, {value: 1, label: "High"}, {value: 2, label: "Sharp"}];
  function set(patch) { s = {...s, ...patch}; game.setSettings(patch); }
  function bind(e) {
    if (!rebinding) return;
    e.preventDefault(); e.stopPropagation();
    const code = e.type === "mousedown" ? `Mouse${e.button}` : e.code;
    set({bindings: {...s.bindings, [rebinding]: code}});
    rebinding = null;
  }
  /** Renderer quality: 0 Fast, 1 Balanced, 2 Fancy (the renderer reads `graphics`). */
  const GRAPHICS = [{value: 0, label: "Fast"}, {value: 1, label: "Balanced"}, {value: 2, label: "Fancy"}];
  /** Graphics sub-options. Picking a Graphics level sets all of them to that level's values; each can then be changed alone. */
  const SHADOWS = [{value: 0, label: "Off"}, {value: 1, label: "Normal"}, {value: 2, label: "High"}];
  const REFLECTIONS = [{value: REFLECT_OFF, label: "Off"}, {value: 0, label: "Sky only"}, {value: 1, label: "Screen"}];
  /** Credit lines of the music that needs them (a Creative Commons licence); the rest of the pieces are public domain. */
  const MUSIC_CREDITS = [...Object.values(CREDITS), ...FILE_CREDITS];
  const ON_OFF = [{value: false, label: "Off"}, {value: true, label: "On"}];
  const TOUCH_CHOICES = [{value: "auto", label: "Auto"}, {value: "on", label: "Always"}, {value: "off", label: "Never"}];
  const HANDS = [{value: "right", label: "Right hand"}, {value: "left", label: "Left hand"}], STICKS = [{value: "floating", label: "Floating"}, {value: "fixed", label: "Fixed"}];
  /* The ends of the Pad size slider (a slider needs two): nothing clamps the setting; 0.5 is a quarter of the screen smaller, 2 fills a phone with buttons. */
  const PAD_SIZE_MIN = 0.5, PAD_SIZE_MAX = 2, PAD_SIZE_STEP = 0.05;
  /** How long the silences between pieces of music are (the engine keeps the gap lengths, see music/engine.js FREQUENCY). */
  const ROBOT_CHATTER = [{value: "rare", label: "Rare"}, {value: "normal", label: "Normal"}, {value: "off", label: "Off"}];
  const MUSIC_FREQUENCY = [{value: "always", label: "Always"}, {value: "sometimes", label: "Sometimes"}, {value: "rarely", label: "Rarely"}];
  /** The season clock (game/seasons.js CLOCK_SETTINGS): the year goes round, or it stays at one season. */
  const SEASON_CLOCK = [{value: "turn", label: "Turns"}, {value: "spring", label: "Spring"}, {value: "summer", label: "Summer"}, {value: "fall", label: "Fall"}, {value: "winter", label: "Winter"}];
  /** Block variety: 0 Off, 1 several looks per terrain block, 2 the same plus random turns and mirrors where they cannot be seen. */
  const VARIETY = [{value: 0, label: "Off"}, {value: 1, label: "Variants"}, {value: 2, label: "Variants + rotation"}];
  const CAMERAS = CAMERA_MODES.map(m => ({value: m.id, label: m.label}));
  const SCALES = UI_SCALES.map(n => ({value: n, label: `${n}x`}));
  const toggles = [["invertY", "Invert look"], ["particles", "Particles"], ["weather", "Weather"], ["puddles", "Puddles"], ["placeFog", "Place fog"], ["bobbing", "Head bob"], ["screenShake", "Screen shake"], ["friendlyFire", "Players can hurt me"], ["netStats", "Network stats and ping"], ["damageNumbers", "Damage numbers"], ["hardcorePets", "Hardcore pets"], ["smartEnemies", "Smart enemies"], ["slowRides", "Slow rides while the world loads"]];
</script>

<svelte:window onkeydowncapture={bind} onmousedowncapture={bind} />

<Modal bind:this={modal} title="Settings" class="wide" cancel="Close" {onclose}>
  <div class="section-title">Picture</div>
  <Slider label="View distance" min={0} max={VIEW_DISTANCE_STEPS.length - 1} value={nearestStep(VIEW_DISTANCE_STEPS, s.viewDistance)} format={i => viewLabel(VIEW_DISTANCE_STEPS[i])} onchange={i => set({viewDistance: VIEW_DISTANCE_STEPS[i]})} />
  <Slider label="Far view" min={0} max={FAR_VIEW_STEPS.length - 1} value={farViewStep(s.farDistance)} format={i => FAR_VIEW_STEPS[i] ? `${FAR_VIEW_STEPS[i]} blocks` : "Off"} onchange={i => set({farDistance: FAR_VIEW_STEPS[i]})} />
  <Slider label="Field of view" min={FOV_MIN} max={FOV_MAX} value={s.fov} format={v => `${v} deg`} onchange={v => set({fov: v})} />
  <Slider label="Brightness" min={0} max={BRIGHTNESS_MAX} step={0.05} value={s.brightness} format={v => v.toFixed(2)} onchange={v => set({brightness: v})} />
  <Slider label="Minimum light" help="How much you can see in total darkness (deep caves, a moonless night). 0 is pitch black away from any light; 1 is normal. Sun, moon, torches and lamps are not changed. Brightness is separate: it scales all light." min={0} max={MIN_LIGHT_MAX} step={0.05} value={s.minLight} format={v => v.toFixed(2)} onchange={v => set({minLight: v})} />
  <Slider label="Weather particles" min={0} max={WEATHER_PARTICLES_MAX} step={0.25} value={s.weatherParticles} format={v => `${Math.round(v * 100)}%`} onchange={v => set({weatherParticles: v})} />
  <div class="slider-row"><span>Graphics</span><div class="joined-controls bar-slot sq-4"><Dropdown items={GRAPHICS} value={s.graphics} ariaLabel="Graphics" onchange={v => set({graphics: v, ...GRAPHICS_PRESETS[v]})} /></div></div>
  <div class="slider-row"><span>Shadows</span><div class="joined-controls bar-slot sq-4"><Dropdown items={SHADOWS} value={s.shadows} ariaLabel="Shadows" onchange={v => set({shadows: v})} /></div></div>
  <div class="slider-row"><span>Light shafts</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.rays} ariaLabel="Light shafts" onchange={v => set({rays: v})} /></div></div>
  <div class="slider-row"><span title="Every cloud in the sky: the blocky ones and the soft ones. Off: a clear sky.">Clouds</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.clouds} ariaLabel="Clouds" onchange={v => set({clouds: v})} /></div></div>
  <div class="slider-row"><span title="Soft clouds drawn as a volume, lit by the sun, instead of blocky ones. Needs the Clouds setting on.">Volumetric clouds</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.volumetricClouds} ariaLabel="Volumetric clouds" onchange={v => set({volumetricClouds: v})} /></div></div>
  <div class="slider-row"><span title="What metal, polished stone and water show. Off: metal shows only its light. Sky only: the sky and sun in metal. Screen: metal and water also mirror the scene around them (on Balanced and Fancy). The screen mode lowers its own detail by itself when the game runs slow.">Reflections</span><div class="joined-controls bar-slot sq-4"><Dropdown items={REFLECTIONS} value={s.reflections} ariaLabel="Reflections" onchange={v => set({reflections: v})} /></div></div>
  <div class="slider-row"><span>Soft block edges</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.softEdges} ariaLabel="Soft block edges" onchange={v => set({softEdges: v})} /></div></div>
  <div class="slider-row"><span title="A normal for every pixel of every block, so rock, sand, wood and metal catch the light pixel by pixel">Surface detail</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.surfaceDetail} ariaLabel="Surface detail" onchange={v => set({surfaceDetail: v})} /></div></div>
  {#if s.surfaceDetail}<Slider label="Surface detail strength" min={0} max={DETAIL_STRENGTH_MAX} step={DETAIL_STRENGTH_STEP} value={s.detailStrength} format={v => v.toFixed(2)} onchange={v => set({detailStrength: v})} />{/if}
  <div class="slider-row"><span>Block variety</span><div class="joined-controls bar-slot sq-6"><Dropdown items={VARIETY} value={s.blockVariety} ariaLabel="Block variety" onchange={v => set({blockVariety: v})} /></div></div>
  <div class="slider-row"><span title="F5 or V cycles the views in the game">Camera</span><div class="joined-controls bar-slot sq-6"><Dropdown items={CAMERAS} value={s.camera} ariaLabel="Camera" onchange={v => set({camera: v})} /></div></div>
  <div class="slider-row"><span>Resolution</span><div class="joined-controls bar-slot sq-4"><Dropdown items={QUALITY} value={s.quality} ariaLabel="Resolution" onchange={v => set({quality: v})} /></div></div>
  <div class="slider-row"><span title="Lowers the picture size while the game runs under 48 frames a second, and raises it again when it runs smooth. The Resolution above is the most it uses.">Auto resolution</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.autoQuality} ariaLabel="Auto resolution" onchange={v => set({autoQuality: v})} /></div></div>
  <div class="slider-row"><span>Interface size</span><div class="joined-controls bar-slot sq-4"><Dropdown items={SCALES} value={uiScale.value} ariaLabel="Interface size" onchange={setUiScale} /></div></div>
  <div class="section-title">Effects</div>
  {#each EFFECT_TOGGLES as [key, label, hint]}
    <div class="slider-row"><span title={hint}>{label}</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s[key]} ariaLabel={label} onchange={v => set({[key]: v})} /></div></div>
  {/each}
  <div class="slider-row"><span title="The year turns the green lands through spring, summer, fall and winter: leaf colours, snow, melt and crop growth. Pick a season to keep it. Winter lands and deserts stay as they are.">Season clock</span><div class="joined-controls bar-slot sq-4"><Dropdown items={SEASON_CLOCK} value={s.seasonClock} ariaLabel="Season clock" onchange={v => set({seasonClock: v})} /></div></div>
  <div class="section-title">Sound</div>
  <Slider label="Master" min={0} max={1} step={0.05} value={s.master} format={v => `${Math.round(v * 100)}%`} onchange={v => set({master: v})} />
  <Slider label="Effects" min={0} max={1} step={0.05} value={s.sfx} format={v => `${Math.round(v * 100)}%`} onchange={v => set({sfx: v})} />
  <Slider label="Music" min={0} max={1} step={0.05} value={s.music} format={v => `${Math.round(v * 100)}%`} onchange={v => set({music: v})} />
  <div class="slider-row"><span title="How often a piece of music plays. Between pieces there is only the ambience.">Music frequency</span><div class="joined-controls bar-slot sq-4"><Dropdown items={MUSIC_FREQUENCY} value={s.musicFrequency} ariaLabel="Music frequency" onchange={v => set({musicFrequency: v})} /></div></div>
  <Slider label="Ambience" min={0} max={1} step={0.05} value={s.ambience} format={v => `${Math.round(v * 100)}%`} onchange={v => set({ambience: v})} />
  <Slider label="Wind" min={0} max={1} step={0.05} value={s.wind} format={v => `${Math.round(v * 100)}%`} onchange={v => set({wind: v})} />
  <Slider label="Whoosh" min={0} max={1} step={0.05} value={s.whoosh} format={v => `${Math.round(v * 100)}%`} onchange={v => set({whoosh: v})} />
  <Slider label="Robot voice" min={0} max={1} step={0.05} value={s.robotVoice} format={v => `${Math.round(v * 100)}%`} onchange={v => set({robotVoice: v})} />
  <div class="slider-row"><span title="How much the steward of the test facility says on its own. Rare: a few remarks at important moments, never while you fight, fall or run. Normal: a remark at most rooms. Off: nothing, no caption and no voice.">Robot chatter</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ROBOT_CHATTER} value={s.robotChatter} ariaLabel="Robot chatter" onchange={v => set({robotChatter: v})} /></div></div>
  <div class="slider-row"><span title="The recorded voice of the steward in the test facility. Off: its lines show as captions only.">Robot speech</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.robotVoiceOn} ariaLabel="Robot speech" onchange={v => set({robotVoiceOn: v})} /></div></div>
  <div class="slider-row"><span title="A small card at the top left with the region's name and danger, and a soft bell, when you enter a new region">Region announcements</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.regionAnnouncements} ariaLabel="Region announcements" onchange={v => set({regionAnnouncements: v})} /></div></div>
  <div class="slider-row"><span title="Echo in caves and halls, muffling behind walls and under water">Dynamic reverb</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.dynamicReverb} ariaLabel="Dynamic reverb" onchange={v => set({dynamicReverb: v})} /></div></div>
  <div class="section-title">Controls</div>
  <Slider label="Mouse speed" min={MOUSE_SPEED_STEP} max={MOUSE_SPEED_MAX} step={MOUSE_SPEED_STEP} value={s.sensitivity} format={v => v.toFixed(1)} onchange={v => set({sensitivity: v})} />
  <div class="joined-controls wrap">
    {#each toggles as [key, label]}<button class="theme-control" class:active={s[key]} aria-pressed={s[key]} type="button" use:squares={{min: 4}} onclick={() => set({[key]: !s[key]})}><iconify-icon icon={s[key] ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon>{label}</button>{/each}
  </div>
  <div class="section-title">Touch</div>
  <div class="slider-row"><span title="Auto shows the pads while you play with touch and hides them when you use a mouse or keyboard.">Touch controls</span><div class="joined-controls bar-slot sq-4"><Dropdown items={TOUCH_CHOICES} value={s.touchControls} ariaLabel="Touch controls" onchange={v => set({touchControls: v})} /></div></div>
  <div class="slider-row"><span title="The hand on the buttons. The stick goes under the other thumb.">Buttons under</span><div class="joined-controls bar-slot sq-4"><Dropdown items={HANDS} value={s.touchHand} ariaLabel="Buttons under" onchange={v => set({touchHand: v})} /></div></div>
  <div class="slider-row"><span title="Floating: the stick appears under your thumb. Fixed: it stays in the corner.">Stick</span><div class="joined-controls bar-slot sq-4"><Dropdown items={STICKS} value={s.touchStick} ariaLabel="Stick" onchange={v => set({touchStick: v})} /></div></div>
  <Slider label="Pad size" min={PAD_SIZE_MIN} max={PAD_SIZE_MAX} step={PAD_SIZE_STEP} value={s.touchSize} format={v => `${Math.round(v * 100)}%`} onchange={v => set({touchSize: v})} />
  <Slider label="Pad opacity" min={0} max={1} step={0.05} value={s.touchOpacity} format={v => `${Math.round(v * 100)}%`} onchange={v => set({touchOpacity: v})} />
  <Slider label="Look speed" min={MOUSE_SPEED_STEP} max={MOUSE_SPEED_MAX} step={MOUSE_SPEED_STEP} value={s.touchLook} format={v => v.toFixed(1)} onchange={v => set({touchLook: v})} />
  <div class="slider-row"><span title="Tap the view to place or use. Press and hold it to mine. The buttons always work.">Tap to place, hold to mine</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.touchTapUse} ariaLabel="Tap to place, hold to mine" onchange={v => set({touchTapUse: v})} /></div></div>
  <div class="slider-row"><span title="A short buzz when you press a pad. Phones with Android; iPhones do not allow it.">Buzz</span><div class="joined-controls bar-slot sq-4"><Dropdown items={ON_OFF} value={s.touchHaptics} ariaLabel="Buzz" onchange={v => set({touchHaptics: v})} /></div></div>
  <div class="joined-controls wrap"><button class="theme-control" type="button" use:squares={{min: 6}} onclick={() => set(PHONE_PRESET)}><iconify-icon icon="mdi:cellphone"></iconify-icon>Phone picture preset</button><button class="theme-control" type="button" use:squares={{min: 5}} onclick={() => { close(); game.emit("edit-pads"); }}><iconify-icon icon="mdi:cursor-move"></iconify-icon>Move buttons</button></div>
  <div class="section-title">Keys</div>
  <div class="keys-grid">
    {#each ACTIONS as a}
      <div class="key-row"><span>{a.label}</span>
        <span class="joined-controls"><button class="theme-control" class:active={rebinding === a.id} aria-label={`Rebind ${a.label}`} type="button" use:squares={{min: 3}} onclick={() => rebinding = a.id}>{rebinding === a.id ? "Press a key" : bindingLabel(s.bindings[a.id])}</button></span></div>
    {/each}
  </div>
  <div class="section-title">Memory</div>
  <div class="slider-row"><span title="The most memory the game may use. Near it the game lowers workers, caches, the picture size and the view, then says so. Auto: phones and tablets have one, computers have none. A tab that uses too much memory is closed by a phone without warning.">Memory budget</span><div class="joined-controls bar-slot sq-4"><Dropdown items={MEMORY_BUDGETS} value={s.memoryBudgetMiB} ariaLabel="Memory budget" onchange={v => set({memoryBudgetMiB: v})} /></div></div>
  <p class="note">{memoryLine}</p>
  <div class="section-title">About</div>
  <p>Penguin Voxel {VERSION_LABEL}</p>
  <p>Music: old piano pieces from the Mutopia Project, played with the game's own instruments.</p>
  {#each MUSIC_CREDITS as line}<p>{line}</p>{/each}
  {#snippet actions()}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => set({bindings: defaultBindings()})}>Reset keys</button>{/snippet}
</Modal>
