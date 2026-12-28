<!-- Warped-noise options (Shift+P): the display mode, the noise toggles, the starfield, the glasses, and what warped noise is. Docked at the
     right with no scrim, so the view stays visible while the options change; changes apply at once and are saved with the settings. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Slider from "./Slider.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {WARP_MODES, WARP_STEREO, STAR_COLORS, WARP_DEFAULTS} from "../game/warpnoise/options.js";
  import {BLUE_INV_SIGMA, densityLabel} from "../game/warpnoise/math.js";

  let {game, on, ontoggle, onclose} = $props();
  let modal;
  let o = $state({...WARP_DEFAULTS});
  let readout = $state("");
  /* Slider ends (a slider needs two). Star density is log10 of a share of pixels: 1 in 10 000 to every pixel (a share cannot pass 1).
     Gamma starts above 0 because pow(0, 0) is undefined in GLSL (black would read as anything). Size, eye distance and depth shift work
     at any value; these ends are where the slider stops, nothing clamps them. */
  const DENSITY_MIN = -4, GAMMA_MAX = 3, SIZE_MAX = 16, EYE_MAX = 1, SHIFT_MAX = 300, READOUT_MS = 500;
  const TOGGLES = [["blue", "Blue noise", "Show the noise high-passed (more even, no clumps); the warp itself keeps white noise"], ["grey", "Grey", "One noise channel for all colours; Dither goes black and white"],
    ["uniform", "Uniform", "Show the noise as even 0 to 1 values instead of bell-curve values"], ["threshold", "Threshold", "Noise mode: black or white at the threshold"],
    ["lock", "Lock", "Freeze the noise on the screen to compare: it stops following the world"], ["carry", "Carry fractions", "Keep each pixel's rounding remainder with the noise, so slow motion still moves it"]];
  const STEREO = WARP_STEREO.map(([value, label]) => ({value, label})), COLORS = STAR_COLORS.map(([value, label]) => ({value, label}));
  const modeNote = $derived(WARP_MODES.find(([id]) => id === o.mode)?.[2] ?? "");

  onMount(() => {
    o = {...game.renderer.warp.options}; modal.open();
    const timer = setInterval(() => { const w = game.renderer.warp, t = w.targets; readout = t ? `${t.W} x ${t.H} device pixels, ${w.lastCost.toFixed(2)} ms CPU per frame` : "Off: nothing runs"; }, READOUT_MS);
    return () => clearInterval(timer);
  });
  export const close = () => modal.close();
  /** Command. Changes options, applies them and saves them with the settings. */
  function set(patch) { o = {...o, ...patch}; game.setSettings({warp: {...o}}); }
</script>

<Modal bind:this={modal} title="Warped noise" class="warp-panel" cancel="Close" {onclose}>
  <div class="joined-controls"><button class="theme-control" class:active={on} aria-pressed={on} type="button" use:squares={{min: 4}} onclick={ontoggle}><iconify-icon icon={on ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon>View on (P)</button></div>
  <div class="section-title">Mode</div>
  <div class="joined-controls wrap" role="group" aria-label="Mode">
    {#each WARP_MODES as [id, label]}<button class="theme-control" class:active={o.mode === id} aria-pressed={o.mode === id} type="button" use:squares={{min: 3}} onclick={() => set({mode: id})}>{label}</button>{/each}
  </div>
  <p class="note">{modeNote}</p>
  <div class="section-title">Noise</div>
  <div class="joined-controls wrap">
    {#each TOGGLES as [key, label, hint]}<button class="theme-control" class:active={o[key]} aria-pressed={o[key]} title={hint} type="button" use:squares={{min: 4}} onclick={() => set({[key]: !o[key]})}><iconify-icon icon={o[key] ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon>{label}</button>{/each}
  </div>
  {#if o.threshold}<Slider label="Threshold" min={0} max={1} step={0.01} value={o.thresholdValue} format={v => v.toFixed(2)} onchange={v => set({thresholdValue: v})} />{/if}
  {#if o.blue}<Slider label="Blue passes" min={1} max={BLUE_INV_SIGMA.length} value={o.blueSteps} onchange={v => set({blueSteps: v})} />{/if}
  {#if o.mode === "mix"}<Slider label="Noise strength" min={0} max={1} step={0.01} value={o.mixStrength} format={v => v.toFixed(2)} onchange={v => set({mixStrength: v})} />{/if}
  {#if o.mode === "stars"}
    <div class="section-title">Stars</div>
    <Slider label="Density" min={DENSITY_MIN} max={0} step={0.05} value={o.starDensity} format={densityLabel} onchange={v => set({starDensity: v})} />
    <Slider label="Dark floor" min={0} max={1} step={0.01} value={o.starFloor} format={v => `${Math.round(v * 100)}%`} onchange={v => set({starFloor: v})} />
    <Slider label="Gamma" min={0.05} max={GAMMA_MAX} step={0.05} value={o.starGamma} format={v => v.toFixed(2)} onchange={v => set({starGamma: v})} />
    <Slider label="Size" min={1} max={SIZE_MAX} value={o.starSize} format={v => `${v} px`} onchange={v => set({starSize: v})} />
    <div class="slider-row"><span>Colour</span><div class="joined-controls bar-slot sq-4"><Dropdown items={COLORS} value={o.starColor} ariaLabel="Star colour" onchange={v => set({starColor: v})} /></div></div>
    <p class="note">Dark places keep the dark floor share of the stars, and gamma below 1 lifts the shadows, so caves and the night do not go empty.</p>
  {/if}
  <div class="section-title">Glasses</div>
  <div class="slider-row"><span>Stereo</span><div class="joined-controls bar-slot sq-4"><Dropdown items={STEREO} value={o.stereo} ariaLabel="Stereo" onchange={v => set({stereo: v})} /></div></div>
  {#if o.stereo !== "off"}
    <div class="joined-controls"><button class="theme-control" class:active={o.stereoSwap} aria-pressed={o.stereoSwap} type="button" use:squares={{min: 4}} onclick={() => set({stereoSwap: !o.stereoSwap})}><iconify-icon icon={o.stereoSwap ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon>Swap red and cyan</button></div>
    <Slider label="Eye distance" min={0} max={EYE_MAX} step={0.01} value={o.eyeDistance} format={v => `${v.toFixed(2)} blocks`} onchange={v => set({eyeDistance: v})} />
    <Slider label="Depth shift" min={0} max={SHIFT_MAX} value={o.depthShift} format={v => `${v} px`} onchange={v => set({depthShift: v})} />
    <p class="note">Red on the left eye. Slide the depth shift until the sky looks far away, then stop.</p>
  {/if}
  <div class="section-title">What this is</div>
  <p>Warped noise is random noise that moves with the exact motion of every pixel, so it stays stuck to the world while you walk and turn. Where the world stretches, a pixel's noise is split among the pixels that came from it and scaled back up, so each frame on its own is still plain random noise; pixels that were just uncovered get fresh noise.</p>
  <p class="note">From <a href="https://arxiv.org/abs/2411.01212" target="_blank" rel="noopener">Infinite-Resolution Integral Noise Warping for Diffusion Models</a> by Yitong Deng, Winnie Lin, Lingxiao Li, Dmitriy Smirnov, Ryan Burgert, Ning Yu, Vincent Dedun and Mohammad H. Taghavi (ICLR 2025). Coordinates are always rounded and the view always runs at device pixels.</p>
  <p class="note">{readout}</p>
</Modal>

<style>
  /* docked at the right, no scrim: the warped view behind it is what the options change */
  :global(dialog.modal.warp-panel) { margin: auto var(--space-large) auto auto; max-height: calc(var(--modal-viewport-height) - 2 * var(--space-large)); overflow-y: auto; }
  :global(dialog.modal.warp-panel::backdrop) { background: transparent; }
</style>
