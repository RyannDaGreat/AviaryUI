<!--
  SkyScene: the hero illustration. An animated sky, weather and landscape with a penguin, drawn on a 2D canvas that
  fills its parent. Pure maths (colours, mood, geometry) lives in lib/sky.js; this file only draws.

  Layers, back to front: sky (cached) > stars > sun / moon > cloud deck and clouds > lightning bolt > far and mid land
  (cached, shimmering in heat) > back fog > trees > near ground (cached) > penguin > rain / snow / hail > front fog >
  wind streaks and debris > lightning flash > frost and heat tints.
  The left third stays calm (low hills, no sun at noon, no bolts, no trees) for the app's text overlay.
  Animation runs on requestAnimationFrame only while visible, on screen and not paused; reduced motion draws one still
  frame. All sizes scale with the scene height (REFERENCE_HEIGHT px = 1 unit).
-->
<script>
  import {onMount} from "svelte";
  import {randomLcg} from "d3-random";
  import {sceneModel, moonLitPolygon, ridgeHeight, starField, bandCentre, lightningBolt, mix, withAlpha, shade} from "../lib/sky.js";

  /** @type {{code?: number, isDay?: number, cloudCover?: number, precipitation?: number, snowfall?: number, windSpeed?: number, windDirection?: number, windGusts?: number, temperature?: number, visibility?: number|null, sunAltitude?: number, sunAzimuth?: number, moonPhase?: number, moonAltitude?: number, moonFraction?: number, time?: number, theme?: string, paused?: boolean, onframe?: ((drawMs: number) => void)|null}} */
  let {
    code = 0, isDay = 1, cloudCover = 0, precipitation = 0, snowfall = 0, windSpeed = 0, windDirection = 270, windGusts = 0,
    temperature = 15, visibility = null, sunAltitude = 0.7, sunAzimuth = 0, moonPhase = 0.5, moonAltitude = -1, moonFraction = 1,
    time = 0, theme = "light", paused = false, onframe = null,
  } = $props();

  // Layout, as fractions of the scene height (x positions as fractions of the width).
  const REFERENCE_HEIGHT = 300;  // sizes below are tuned at this height and scale with it
  const HORIZON = 0.72;  // base line of the far mountains; the sky gradient ends here
  const FAR_RISE = 0.21;  // tallest far peak above the horizon
  const MID_BASE = 0.81, MID_RISE = 0.075;  // rolling hills
  const NEAR_BASE = 0.92, NEAR_RISE = 0.055;  // the ground the penguin stands on
  const PENGUIN_X = 0.7, PENGUIN_HEIGHT = 0.2;  // right of centre, a fifth of the scene tall
  const MOON_X = 0.8;  // suncalc gives no moon azimuth here, so the moon keeps one place on the right
  const SUN_TOP_MARGIN = 0.12;  // a sun at the zenith still shows its whole disc
  const PANEL_FADE_TOP = 0.9;  // the ground fades into the app's panel colour from here to the bottom edge
  const PANEL_FADE_ALPHA = 0.85;
  const TREE_SPOTS = [[0.47, 0.8], [0.53, 1], [0.58, 0.75], [0.81, 0.9], [0.86, 1.15], [0.9, 0.8], [0.96, 1]];  // [x, size] on the mid hills
  const NEAR_TREE = [0.9, 2.1];  // one tall tree on the near ground, to show the wind
  const STAR_COUNT_PER_MEGAPIXEL = 900;  // CSS px; about 300 stars in a 1100 x 300 scene
  const CLOUD_SPRITES = 8;  // distinct cloud shapes per scene
  const CLOUD_LAYERS = [  // parallax: depth sets speed and size; count is per 600 px of width at full overcast
    {depth: 0.35, top: 0.05, bottom: 0.4, size: 0.55, count: 5, alpha: 0.55},
    {depth: 0.65, top: -0.02, bottom: 0.42, size: 0.8, count: 4, alpha: 0.85},
    {depth: 1, top: -0.1, bottom: 0.3, size: 1.15, count: 3, alpha: 1},
  ];
  const CLOUD_PX_PER_KMH = 0.5;  // near-cloud drift per km/h of sideways wind, at the reference height
  const CLOUD_IDLE_DRIFT = 2;  // px/s, so a calm sky still breathes
  const RAIN_DENSITY = 0.0028, DRIZZLE_DENSITY = 0.004, SNOW_DENSITY = 0.0016, HAIL_DENSITY = 0.0009;  // particles per CSS px² at intensity 1
  const HURRICANE_RAIN_BOOST = 1.6;  // sheets of rain
  const RAIN_FALL_PX_S = 700, DRIZZLE_FALL_PX_S = 380, SNOW_FALL_PX_S = 45, HAIL_FALL_PX_S = 560;  // near particles, reference height
  const RAIN_PX_PER_KMH = 6, SNOW_PX_PER_KMH = 2.2;  // sideways speed per km/h of wind
  const MOTION_BLUR_S = 0.02;  // a raindrop streak is the distance it falls in this time
  const GRAVITY_PX_S2 = 1400;  // for bouncing hail
  const HAIL_BOUNCE = 0.32;  // share of speed kept on the bounce
  const FLASH_MIN_GAP_S = 4, FLASH_EXTRA_GAP_S = 7;  // at most one lightning flash every 4 s (no strobing)
  const FLASH_BRIGHTNESS = 0.22;  // peak sky brightening of a flash
  const MAX_STEP_S = 0.1;  // longer frame gaps (a dropped frame, a hidden tab) are clamped so particles never jump across the scene
  const WIND_STREAKS_PER_600PX = 9, DEBRIS_PER_600PX = 14;
  const FOG_BANDS = 6;
  const SHIMMER_ROW = 2;  // px height of each heat-shimmer strip
  const PENGUIN = {body: "#1d2331", bodyLight: "#3a4458", belly: "#f7f4ea", bellyShade: "#d9d6cc", beak: "#f39a2c", feet: "#f2a33a",
    cheek: "#f48a9a", eye: "#151821", scarf: "#d8483f", scarfStripe: "#f7e7c6", muff: "#f2a2bd", muffBand: "#5c6272",
    canopy: "#e5534b", canopyStripe: "#f8f0df", pole: "#3b3f4a", glasses: "#14161c", lantern: "#ffcf6b", sweat: "#8fd0ff"};
  const LAND = {  // [far, mid, near] base colours by ground type, lit by the palette's light
    grass: ["#5e7f9a", "#4d8a5b", "#3c7a4a"], sand: ["#b98d64", "#d6ae76", "#e2bf88"], snow: ["#d7e2ee", "#e6eef7", "#f2f7fc"]};

  let box, canvas, probe;
  let size = $state({width: 0, height: 0, dpr: 1});
  let reducedMotion = $state(false);
  let onScreen = $state(true);
  let pageVisible = $state(true);
  let panelColour = $state("rgb(128, 128, 128)");
  let world = null;  // caches, particles and animation state; rebuilt when the scene or the size changes (not reactive)

  const scene = $derived(sceneModel({code, isDay, cloudCover, precipitation, snowfall, windSpeed, windDirection, windGusts, temperature, visibility, sunAltitude, sunAzimuth, moonPhase, moonAltitude, moonFraction, time}));
  const running = $derived(!paused && !reducedMotion && onScreen && pageVisible);

  /** Command. Reads the app's panel colour (a theme token) through a probe element, so the ground edge can blend into it. */
  function readPanel() {
    if (probe) panelColour = getComputedStyle(probe).backgroundColor;
  }

  onMount(() => {
    const resize = new ResizeObserver(([entry]) => {
      size = {width: entry.contentRect.width, height: entry.contentRect.height, dpr: window.devicePixelRatio || 1};
    });
    resize.observe(box);
    const seen = new IntersectionObserver(([entry]) => onScreen = entry.isIntersecting);
    seen.observe(box);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => reducedMotion = motion.matches;
    onMotion();
    motion.addEventListener("change", onMotion);
    const onVisibility = () => pageVisible = document.visibilityState === "visible";
    document.addEventListener("visibilitychange", onVisibility);
    const themeWatch = new MutationObserver(readPanel);
    themeWatch.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    readPanel();
    return () => {
      resize.disconnect(); seen.disconnect(); themeWatch.disconnect();
      motion.removeEventListener("change", onMotion);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  });

  $effect(() => { theme; readPanel(); });

  $effect(() => {
    const {width, height, dpr} = size;
    if (!width || !height) return;
    world = buildWorld(scene, width, height, dpr, panelColour, world);
    if (!running) drawFrame(world);
  });

  $effect(() => {
    if (!running || !size.width || !size.height) return;
    let frame, last = performance.now();
    const tick = now => {
      const dt = Math.min((now - last) / 1000, MAX_STEP_S);
      last = now;
      const start = performance.now();
      step(world, dt);
      drawFrame(world);
      onframe?.(performance.now() - start);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  });

  // ---------------------------------------------------------------- building the world (caches and particles)

  /** Command. Creates an offscreen canvas of CSS size w x h at the given pixel ratio; its context draws in CSS px. */
  function makeLayer(w, h, dpr) {
    const layer = document.createElement("canvas");
    layer.width = Math.max(1, Math.ceil(w * dpr));
    layer.height = Math.max(1, Math.ceil(h * dpr));
    const ctx = layer.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return {canvas: layer, ctx};
  }

  /**
   * Command. Sizes the visible canvas and builds every cache (sky, land, sprites) and particle set for a scene.
   * Keeps the previous world's clock and lightning timer, so a prop change never restarts the animation.
   */
  function buildWorld(model, w, h, dpr, panel, previous) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    const unit = h / REFERENCE_HEIGHT;
    const random = randomLcg(0.4242);  // seeded: the same scene always gets the same stars, clouds and hills
    const geometry = makeGeometry(w, h);
    const colours = landColours(model);
    const t = previous?.t ?? 0;
    const next = {
      ctx, w, h, dpr, unit, model, geometry, colours, panel, t, random: randomLcg(t + 0.123),
      sky: paintSkyLayer(model, w, h, dpr, random),
      stars: starField(random, Math.round(STAR_COUNT_PER_MEGAPIXEL * w * h / 1e6)),
      sun: makeSunSprite(model, unit, dpr),
      moon: makeMoonSprite(model, unit, dpr, random),
      landBack: paintLandBack(model, geometry, colours, w, h, dpr),
      landFront: paintLandFront(model, geometry, colours, panel, w, h, dpr),
      frost: model.mood.frost > 0 ? paintFrostLayer(model.mood.frost, w, h, dpr, random) : null,
      cloudSprites: Array.from({length: CLOUD_SPRITES}, () => makeCloudSprite(model, h, dpr, random)),
      fogSprite: model.mood.fog > 0 ? makeFogSprite(model, h, dpr) : null,
      lightning: previous?.lightning ?? {next: t + 1.5, start: -Infinity, bolts: []},
      penguin: previous?.penguin ?? {blinkAt: t + 2, waddleAt: t + 5, flapAt: t + 8},
    };
    next.clouds = makeClouds(model, w, h, unit, random);
    next.drops = makeDrops(model, w, h, unit, random);
    next.flakes = makeFlakes(model, w, h, random);
    next.hail = makeHail(model, w, h, random);
    next.splashes = [];
    next.streaks = model.mood.gust > 0 ? Array.from({length: Math.round(WIND_STREAKS_PER_600PX * model.mood.gust * w / 600)}, () => newStreak(next, random, true)) : [];
    next.debris = model.mood.hurricane ? Array.from({length: Math.round(DEBRIS_PER_600PX * w / 600)}, () => newDebris(next, random, true)) : [];
    next.fogBands = Array.from({length: model.mood.fog > 0 ? FOG_BANDS : 0}, (_, i) => ({x: random() * w, y: h * (0.5 + 0.45 * i / FOG_BANDS), scale: 0.8 + random() * 0.8, speed: 0.4 + random() * 0.6}));
    return next;
  }

  /**
   * Near-pure function (allocates typed arrays). Ground heights per CSS px column: far, mid and near ridges.
   *
   * @example makeGeometry(1100, 300).near.length // 1101
   */
  function makeGeometry(w, h) {
    const columns = Math.ceil(w) + 1;
    const far = new Float32Array(columns), mid = new Float32Array(columns), near = new Float32Array(columns);
    for (let x = 0; x < columns; x++) {
      const u = x / w;
      far[x] = h * (HORIZON - FAR_RISE * ridgeHeight(u, "far"));
      mid[x] = h * (MID_BASE - MID_RISE * ridgeHeight(u, "mid"));
      near[x] = h * (NEAR_BASE - NEAR_RISE * ridgeHeight(u, "near"));
    }
    return {far, mid, near, columns};
  }

  /**
   * Pure function. Land colours [far, mid, near] for the scene: grass, sand or snow by the weather, lit by the light
   * level, the far layer hazed toward the horizon colour.
   *
   * @example landColours(sceneModel({code: 0, temperature: 15, sunAltitude: 1, cloudCover: 0, time: 0})).length // 3
   */
  function landColours(model) {
    const {mood, palette} = model;
    const base = mood.snowGround ? LAND.snow : LAND.grass.map((grass, i) => mix(grass, LAND.sand[i], mood.sand));
    const floor = mood.snowGround ? 0.28 : 0.12;  // snow stays faintly visible at night
    const lit = colour => mix(palette.night, colour, floor + (1 - floor) * palette.light);
    return [mix(lit(base[0]), palette.horizon, 0.35), lit(base[1]), lit(base[2])];
  }

  /** Command. Paints the sky: gradient, horizon glow at the sun, and the night's galaxy band. */
  function paintSkyLayer(model, w, h, dpr, random) {
    const {canvas: layer, ctx} = makeLayer(w, h, dpr);
    const {palette, sun} = model;
    const horizonY = h * HORIZON;
    const gradient = ctx.createLinearGradient(0, 0, 0, horizonY);
    gradient.addColorStop(0, palette.zenith);
    gradient.addColorStop(0.55, palette.mid);
    gradient.addColorStop(1, palette.horizon);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    if (palette.glowStrength > 0.01) {
      const GLOW_WIDTH = 2.4;  // the glow spreads along the horizon more than up
      const radius = h * 0.75;
      ctx.save();
      ctx.translate(sun.x * w, horizonY);
      ctx.scale(GLOW_WIDTH, 1);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      glow.addColorStop(0, withAlpha(palette.glow, 0.85 * palette.glowStrength));
      glow.addColorStop(0.45, withAlpha(palette.glow, 0.3 * palette.glowStrength));
      glow.addColorStop(1, withAlpha(palette.glow, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.restore();
    }
    if (palette.stars > 0.05) paintGalaxy(ctx, w, horizonY, palette.stars, random);
    return layer;
  }

  /** Command. Paints a faint galaxy band (soft glow plus a dark dust lane) along bandCentre. */
  function paintGalaxy(ctx, w, skyHeight, strength, random) {
    const BLOBS = 70;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < BLOBS; i++) {
      const u = random();
      const x = u * w, y = bandCentre(u) * skyHeight + (random() - 0.5) * skyHeight * 0.12;
      const radius = skyHeight * (0.08 + random() * 0.12);
      const blob = ctx.createRadialGradient(x, y, 0, x, y, radius);
      blob.addColorStop(0, `rgba(190, 180, 255, ${0.05 * strength})`);
      blob.addColorStop(1, "rgba(190, 180, 255, 0)");
      ctx.fillStyle = blob;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = `rgba(3, 5, 20, ${0.25 * strength})`;  // dust lane
    ctx.lineWidth = skyHeight * 0.025;
    ctx.filter = `blur(${skyHeight * 0.02}px)`;
    ctx.beginPath();
    for (let u = 0.3; u <= 1.05; u += 0.05) ctx[u === 0.3 ? "moveTo" : "lineTo"](u * w, (bandCentre(u) + 0.02 * Math.sin(u * 20)) * skyHeight);
    ctx.stroke();
    ctx.restore();
  }

  /** Command. Renders the sun (disc and corona) to a sprite; null when it is below the horizon. */
  function makeSunSprite(model, unit, dpr) {
    const {palette, sun, mood} = model;
    if (sun.height < -0.05) return null;
    const discRadius = 15 * unit;
    const coronaRadius = discRadius * (6 + 3 * mood.heat);
    const {canvas: layer, ctx} = makeLayer(coronaRadius * 2, coronaRadius * 2, dpr);
    const c = coronaRadius;
    const low = 1 - Math.min(1, Math.max(0, sun.height * 4));  // 1 at the horizon: a red-orange sun
    const veil = 1 - mood.overcast * 0.8;  // overcast turns the disc into a pale smudge
    const corona = ctx.createRadialGradient(c, c, discRadius * 0.5, c, c, coronaRadius);
    corona.addColorStop(0, withAlpha(mix("#fff6dc", palette.glow, low), 0.55 * veil + 0.15));
    corona.addColorStop(0.25, withAlpha(palette.glow, 0.18 * veil + 0.05));
    corona.addColorStop(1, withAlpha(palette.glow, 0));
    ctx.fillStyle = corona;
    ctx.fillRect(0, 0, c * 2, c * 2);
    const disc = ctx.createRadialGradient(c, c, 0, c, c, discRadius);
    disc.addColorStop(0, mix("#fffdf2", "#ffd9a0", low));
    disc.addColorStop(0.7, mix("#fff3c4", "#ff9a52", low));
    disc.addColorStop(1, mix("#ffe28a", "#ff6a3a", low));
    ctx.globalAlpha = 0.25 + 0.75 * veil;
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(c, c, discRadius, 0, Math.PI * 2);
    ctx.fill();
    return {canvas: layer, radius: coronaRadius, cssSize: coronaRadius * 2};
  }

  /** Command. Renders the moon (earthshine glow, faint dark side, lit phase with maria) to a sprite; null when set. */
  function makeMoonSprite(model, unit, dpr, random) {
    const {moon, palette, isNight, mood} = model;
    if (!moon.visible) return null;
    const radius = 13 * unit;
    const glowRadius = radius * 5;
    const {canvas: layer, ctx} = makeLayer(glowRadius * 2, glowRadius * 2, dpr);
    const c = glowRadius;
    const night = 1 - palette.light;
    const veil = 1 - mood.overcast * 0.75;
    if (isNight) {
      const glow = ctx.createRadialGradient(c, c, radius, c, c, glowRadius);
      glow.addColorStop(0, `rgba(200, 215, 255, ${0.28 * moon.fraction * veil})`);
      glow.addColorStop(1, "rgba(200, 215, 255, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, c * 2, c * 2);
    }
    ctx.globalAlpha = (isNight ? 1 : 0.55) * (0.3 + 0.7 * veil);
    ctx.fillStyle = `rgba(110, 125, 165, ${0.28 * night})`;  // earthshine on the unlit side
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    moonLitPolygon(moon.phase, radius, 48).forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](c + x, c + y));
    ctx.closePath();
    const lit = ctx.createRadialGradient(c - radius * 0.3, c - radius * 0.3, 0, c, c, radius);
    lit.addColorStop(0, "#fffbec");
    lit.addColorStop(1, "#e4dcc4");
    ctx.fillStyle = lit;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = "rgba(120, 118, 110, 0.18)";  // maria
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(c + (random() - 0.5) * radius * 1.2, c + (random() - 0.5) * radius * 1.2, radius * (0.12 + random() * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return {canvas: layer, radius: glowRadius, cssSize: glowRadius * 2, discRadius: radius};
  }

  /** Command. Renders one soft cumulus (or flat stratus when overcast) cloud: puffs as a mask, shaded lit-top to dark-base. */
  function makeCloudSprite(model, h, dpr, random) {
    const {palette, mood} = model;
    const flat = mood.overcast > 0.7;
    const w = h * (flat ? 1.5 : 0.9), ch = w * (flat ? 0.32 : 0.5);
    const {canvas: layer, ctx} = makeLayer(w, ch, dpr);
    const puffs = 10 + Math.floor(random() * 8);
    for (let i = 0; i < puffs; i++) {
      const u = 0.14 + 0.72 * (i / (puffs - 1)) + (random() - 0.5) * 0.06;
      const envelope = Math.sin(Math.PI * u);
      const radius = ch * (0.16 + 0.26 * envelope * (0.55 + 0.45 * random())) * (flat ? 0.85 : 1);
      const x = w * u, y = ch * 0.7 - radius * 0.5 - envelope * ch * 0.14 * random();
      const puff = ctx.createRadialGradient(x - radius * 0.2, y - radius * 0.3, radius * 0.1, x, y, radius);
      puff.addColorStop(0, "rgba(255, 255, 255, 1)");
      puff.addColorStop(0.65, "rgba(255, 255, 255, 0.9)");
      puff.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = puff;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    ctx.globalCompositeOperation = "source-atop";
    const body = ctx.createLinearGradient(0, ch * 0.1, 0, ch * 0.85);
    body.addColorStop(0, palette.cloudLit);
    body.addColorStop(0.55, mix(palette.cloudLit, palette.cloudShade, 0.45));
    body.addColorStop(1, palette.cloudShade);
    ctx.fillStyle = body;
    ctx.fillRect(0, 0, w, ch);
    ctx.globalCompositeOperation = "destination-out";  // soft flat base
    const base = ctx.createLinearGradient(0, ch * 0.74, 0, ch * 0.95);
    base.addColorStop(0, "rgba(0, 0, 0, 0)");
    base.addColorStop(1, "rgba(0, 0, 0, 1)");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, ch);
    return {canvas: layer, w, h: ch};
  }

  /** Command. Renders a soft horizontal fog band sprite. */
  function makeFogSprite(model, h, dpr) {
    const w = h * 2, fh = h * 0.35;
    const {canvas: layer, ctx} = makeLayer(w, fh, dpr);
    const colour = fogColour(model);
    ctx.translate(w / 2, fh / 2);
    ctx.scale(w / fh, 1);
    const band = ctx.createRadialGradient(0, 0, 0, 0, 0, fh / 2);
    band.addColorStop(0, withAlpha(colour, 0.9));
    band.addColorStop(0.6, withAlpha(colour, 0.4));
    band.addColorStop(1, withAlpha(colour, 0));
    ctx.fillStyle = band;
    ctx.fillRect(-fh / 2, -fh / 2, fh, fh);
    return {canvas: layer, w, h: fh};
  }

  /**
   * Pure function. Fog colour: the hazy horizon lightened by day, a dim blue-grey at night.
   *
   * @example fogColour(sceneModel({code: 45, temperature: 5, sunAltitude: 0.5, cloudCover: 90, time: 0})) // "rgb(213, 216, 221)"  (light grey by day)
   */
  function fogColour(model) {
    return mix(model.palette.night, mix(model.palette.haze, "#eef0f3", 0.5), 0.2 + 0.8 * model.palette.light);
  }

  /** Command. Paints the far mountains (with snow caps) and the mid hills to one cached layer. */
  function paintLandBack(model, geometry, colours, w, h, dpr) {
    const {canvas: layer, ctx} = makeLayer(w, h, dpr);
    fillRidge(ctx, geometry.far, w, h, colours[0], shade(colours[0], 0.92), h * (HORIZON - FAR_RISE));
    if (model.mood.snowCaps) paintSnowCaps(ctx, geometry.far, w, h, model);
    fillRidge(ctx, geometry.mid, w, h, colours[1], shade(colours[1], 0.8), h * (MID_BASE - MID_RISE));
    if (model.mood.rainType === "freezing") strokeRidge(ctx, geometry.mid, w, "rgba(220, 240, 255, 0.55)", h * 0.004);  // glaze
    return layer;
  }

  /** Command. Paints the near ground, its glaze or snow sparkle, and the fade into the app's panel colour. */
  function paintLandFront(model, geometry, colours, panel, w, h, dpr) {
    const {canvas: layer, ctx} = makeLayer(w, h, dpr);
    fillRidge(ctx, geometry.near, w, h, colours[2], shade(colours[2], 0.78), h * (NEAR_BASE - NEAR_RISE));
    strokeRidge(ctx, geometry.near, w, withAlpha("#ffffff", model.mood.rainType === "freezing" ? 0.6 : 0.12 * model.palette.light), h * 0.004);
    const fade = ctx.createLinearGradient(0, h * PANEL_FADE_TOP, 0, h);
    fade.addColorStop(0, withAlpha(panel, 0));
    fade.addColorStop(1, withAlpha(panel, PANEL_FADE_ALPHA));
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = fade;
    ctx.fillRect(0, h * PANEL_FADE_TOP, w, h);
    return layer;
  }

  /** Command. Fills the area under a ridge line with a vertical gradient from `top` colour at y0 to `bottom` colour. */
  function fillRidge(ctx, heights, w, h, top, bottom, y0) {
    const gradient = ctx.createLinearGradient(0, y0, 0, h);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x < heights.length; x += 2) ctx.lineTo(x, heights[x]);
    ctx.lineTo(w, heights[heights.length - 1]);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  /** Command. Strokes a thin highlight along a ridge line. */
  function strokeRidge(ctx, heights, w, colour, width) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let x = 0; x < heights.length; x += 2) ctx[x ? "lineTo" : "moveTo"](x, heights[x]);
    ctx.stroke();
  }

  /** Command. Paints snow on the upper part of the far peaks, with a ragged lower edge. */
  function paintSnowCaps(ctx, far, w, h, model) {
    const CAP_FROM = 0.42;  // ridge height (0..1) above which a peak holds snow
    const capLine = h * (HORIZON - FAR_RISE * CAP_FROM);
    const snow = mix(model.palette.night, "#f4f8ff", 0.3 + 0.7 * model.palette.light);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x < far.length; x += 2) ctx.lineTo(x, far[x]);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = snow;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let x = 0; x <= w; x += 6) ctx.lineTo(x, capLine + h * 0.012 * Math.sin(x * 0.21) + h * 0.008 * Math.sin(x * 0.57));
    ctx.lineTo(w, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** Command. Paints frost: an icy tint plus branching crystals growing from the right corners and the bottom edge. */
  function paintFrostLayer(frost, w, h, dpr, random) {
    const {canvas: layer, ctx} = makeLayer(w, h, dpr);
    ctx.fillStyle = `rgba(190, 225, 255, ${0.1 * frost})`;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = `rgba(240, 250, 255, ${0.5 * frost})`;
    ctx.lineWidth = Math.max(0.6, h / REFERENCE_HEIGHT * 0.8);
    const branch = (x, y, angle, length, depth) => {
      if (depth === 0 || length < 2) return;
      const x2 = x + Math.cos(angle) * length, y2 = y + Math.sin(angle) * length;
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      branch(x2, y2, angle + 0.5 + random() * 0.4, length * 0.62, depth - 1);
      branch(x2, y2, angle - 0.5 - random() * 0.4, length * 0.62, depth - 1);
      branch(x2, y2, angle + (random() - 0.5) * 0.3, length * 0.7, depth - 1);
    };
    const seeds = [[w, 0, Math.PI * 0.75], [w, h, Math.PI * 1.25], [w * 0.55, h, Math.PI * 1.5], [w * 0.2, h, Math.PI * 1.55]];
    ctx.beginPath();
    for (const [x, y, angle] of seeds) for (let i = 0; i < 5; i++) branch(x, y, angle + (random() - 0.5) * 1.4, h * (0.08 + random() * 0.08) * frost, 5);
    ctx.stroke();
    return layer;
  }

  /** Near-pure function (advances the RNG). Cloud instances for each parallax layer, count by overcast. */
  function makeClouds(model, w, h, unit, random) {
    const {overcast, wind} = model.mood;
    return CLOUD_LAYERS.flatMap(layer => {
      const count = Math.round(overcast * layer.count * w / 600 + (overcast > 0.1 ? 0.5 : 0));
      return Array.from({length: count}, () => {
        const scale = layer.size * (0.75 + random() * 0.5);
        return {layer, sprite: Math.floor(random() * CLOUD_SPRITES), scale, x: random() * w, y: h * (layer.top + random() * (layer.bottom - layer.top)),
          speed: (wind * CLOUD_PX_PER_KMH + Math.sign(wind || 1) * CLOUD_IDLE_DRIFT) * layer.depth * unit * (0.85 + random() * 0.3)};
      });
    });
  }

  /** Near-pure function (advances the RNG). Rain or drizzle drops, each with a depth z (0.3 far .. 1 near). */
  function makeDrops(model, w, h, unit, random) {
    const {rain, rainType, hurricane} = model.mood;
    if (!rainType) return [];
    const drizzle = rainType === "drizzle";
    const count = Math.round(rain * w * h * (drizzle ? DRIZZLE_DENSITY : RAIN_DENSITY) * (hurricane ? HURRICANE_RAIN_BOOST : 1));
    return Array.from({length: count}, () => {
      const z = 0.3 + random() * 0.7;
      return {x: random() * w, y: random() * h, z, fall: (drizzle ? DRIZZLE_FALL_PX_S : RAIN_FALL_PX_S) * unit * (0.5 + 0.5 * z) * (0.9 + random() * 0.2)};
    });
  }

  /** Near-pure function (advances the RNG). Snow flakes with depth, size and sway phase. */
  function makeFlakes(model, w, h, random) {
    const count = Math.round(model.mood.snow * w * h * SNOW_DENSITY);
    return Array.from({length: count}, () => ({x: random() * w, y: random() * h, z: 0.3 + random() * 0.7, phase: random() * Math.PI * 2, wobble: 0.6 + random() * 1.4}));
  }

  /** Near-pure function (advances the RNG). Hail pellets. */
  function makeHail(model, w, h, random) {
    if (!model.mood.hail) return [];
    return Array.from({length: Math.round(w * h * HAIL_DENSITY)}, () => ({x: random() * w, y: random() * h, z: 0.4 + random() * 0.6, vy: 0, bounced: false}));
  }

  /** Near-pure function (advances the RNG). A gust streak: a long thin curve sweeping across with the wind. */
  function newStreak(world, random, anywhere) {
    const {w, h} = world;
    const dir = Math.sign(world.model.mood.wind || 1);
    return {x: anywhere ? random() * w : (dir > 0 ? -w * 0.3 : w * 1.3), y: h * (0.15 + random() * 0.7), length: h * (0.3 + random() * 0.5), age: anywhere ? random() * 2 : 0, life: 1.2 + random() * 1.5, bend: (random() - 0.5) * h * 0.06};
  }

  /** Near-pure function (advances the RNG). A flying leaf or twig for hurricane winds. */
  function newDebris(world, random, anywhere) {
    const {w, h} = world;
    const dir = Math.sign(world.model.mood.wind || 1);
    return {x: anywhere ? random() * w : (dir > 0 ? -10 : w + 10), y: h * (0.3 + random() * 0.6), spin: random() * Math.PI * 2, spinRate: (random() - 0.5) * 20, size: (2 + random() * 3) * world.unit, phase: random() * 6, tone: random()};
  }

  // ---------------------------------------------------------------- simulation

  /** Command. Advances the world's clock, particles, clouds and lightning by dt seconds. */
  function step(world, dt) {
    world.t += dt;
    const {w, h, unit, model, random, t} = world;
    const {mood} = model;
    const windPx = mood.wind * unit;
    for (const cloud of world.clouds) {
      const sprite = world.cloudSprites[cloud.sprite];
      const width = sprite.w * cloud.scale;
      cloud.x += cloud.speed * dt;
      if (cloud.x > w + width / 2) cloud.x = -width / 2;
      if (cloud.x < -width / 2) cloud.x = w + width / 2;
    }
    const rainVx = windPx * RAIN_PX_PER_KMH * (mood.rainType === "drizzle" ? 0.5 : 1);
    for (const drop of world.drops) {
      drop.y += drop.fall * dt;
      drop.x += rainVx * drop.z * dt;
      const ground = groundAt(world, drop.x, drop.z);
      if (drop.y > ground) {
        if (drop.z > 0.75 && mood.rainType !== "drizzle" && world.splashes.length < world.drops.length / 4) world.splashes.push({x: drop.x, y: ground, age: 0});
        respawnFalling(drop, world, rainVx * drop.z / drop.fall, random);
      }
    }
    world.splashes = world.splashes.filter(splash => (splash.age += dt) < 0.25);
    const snowVx = windPx * SNOW_PX_PER_KMH;
    for (const flake of world.flakes) {
      const fall = SNOW_FALL_PX_S * unit * (0.4 + 0.6 * flake.z);
      flake.y += fall * dt;
      flake.x += (snowVx * flake.z + Math.sin(t * flake.wobble + flake.phase) * 18 * unit * flake.z) * dt;
      if (flake.y > groundAt(world, flake.x, flake.z) + 2) respawnFalling(flake, world, snowVx * flake.z / fall, random);
      if (flake.x < -20) flake.x += w + 40;
      if (flake.x > w + 20) flake.x -= w + 40;
    }
    for (const pellet of world.hail) {
      if (!pellet.vy) pellet.vy = HAIL_FALL_PX_S * unit * (0.5 + 0.5 * pellet.z);
      pellet.vy += pellet.bounced ? GRAVITY_PX_S2 * unit * dt : 0;
      pellet.y += pellet.vy * dt;
      pellet.x += windPx * 2 * pellet.z * dt;
      const ground = groundAt(world, pellet.x, pellet.z);
      if (pellet.y > ground && pellet.vy > 0) {
        if (!pellet.bounced) {
          pellet.bounced = true;
          pellet.y = ground;
          pellet.vy = -pellet.vy * HAIL_BOUNCE * (0.5 + random() * 0.5);
        } else {
          pellet.bounced = false;
          pellet.vy = 0;
          respawnFalling(pellet, world, 0, random);
        }
      }
    }
    world.streaks = world.streaks.map(streak => {
      streak.age += dt;
      streak.x += windPx * 9 * dt + Math.sign(mood.wind || 1) * 60 * unit * dt;
      return streak.age > streak.life ? newStreak(world, random, true) : streak;
    });
    world.debris = world.debris.map(bit => {
      bit.x += (windPx * 7 + Math.sign(mood.wind || 1) * 40 * unit) * dt;
      bit.y += Math.sin(t * 3 + bit.phase) * 40 * unit * dt;
      bit.spin += bit.spinRate * dt;
      return bit.x < -20 || bit.x > w + 20 ? newDebris(world, random, false) : bit;
    });
    for (const band of world.fogBands) {
      band.x += (mood.wind * 0.3 + 4) * band.speed * unit * dt;
      const span = world.fogSprite.w * band.scale;
      if (band.x > w + span / 2) band.x = -span / 2;
      if (band.x < -span / 2) band.x = w + span / 2;
    }
    stepLightning(world);
    stepPenguin(world);
  }

  /** Command. Puts a fallen particle back above the scene, shifted upwind so slanted rain still covers the whole width. */
  function respawnFalling(particle, world, slope, random) {
    const {w, h} = world;
    const upwind = -slope * h;
    particle.y = -random() * h * 0.15;
    particle.x = Math.min(0, upwind) + random() * (w + Math.abs(upwind));
  }

  /** Query. The ground height under x for a particle at depth z: far particles land near the horizon, near ones on the near ground. */
  function groundAt(world, x, z) {
    const {geometry, h} = world;
    const column = Math.max(0, Math.min(geometry.columns - 1, Math.round(x)));
    const near = geometry.near[column];
    return h * HORIZON + (near - h * HORIZON) * (z - 0.3) / 0.7;
  }

  /** Command. Schedules lightning flashes (thunder and hail only): one at most every FLASH_MIN_GAP_S. */
  function stepLightning(world) {
    const {lightning, model, t, random, w, h} = world;
    if (!model.mood.lightning || t < lightning.next) return;
    const x = w * (0.42 + random() * 0.52);  // never over the text on the left
    const groundX = x + (random() - 0.5) * w * 0.12;
    const end = [groundX, groundAt(world, groundX, 0.6)];
    lightning.bolts = lightningBolt(random, [x, h * 0.12], end, 6);
    lightning.start = t;
    lightning.next = t + FLASH_MIN_GAP_S + random() * FLASH_EXTRA_GAP_S;
  }

  /** Command. Schedules the penguin's idle animations: blinks, waddles and flipper flaps. */
  function stepPenguin(world) {
    const {penguin, t, random} = world;
    if (t > penguin.blinkAt + 0.15) penguin.blinkAt = t + 2.5 + random() * 4;
    if (t > penguin.waddleAt + 1.6) penguin.waddleAt = t + 6 + random() * 6;
    if (t > penguin.flapAt + 0.8) penguin.flapAt = t + 9 + random() * 8;
  }

  /**
   * Pure function. Lightning brightness by seconds since the strike: a bright stroke, a dip, a re-strike, then a fade.
   *
   * @example flashCurve(0.05) // 1
   * @example flashCurve(0.1)  // 0.3
   * @example flashCurve(2)    // 0
   */
  function flashCurve(age) {
    if (age < 0 || age > 1) return 0;
    if (age < 0.08) return 1;
    if (age < 0.14) return 0.3;
    if (age < 0.22) return 0.85;
    return Math.round(0.85 * Math.exp(-(age - 0.22) * 7) * 1000) / 1000;
  }

  // ---------------------------------------------------------------- drawing

  /** Command. Draws one full frame of the world onto the visible canvas. */
  function drawFrame(world) {
    const {ctx, dpr, w, h, model, t} = world;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(world.sky, 0, 0, w, h);
    drawStars(world);
    drawSunAndMoon(world);
    drawClouds(world);
    const flash = model.mood.lightning ? flashCurve(t - world.lightning.start) : 0;
    if (flash > 0) drawBolt(world, flash);
    drawLandBack(world);
    if (model.mood.fog > 0) drawFogBack(world);
    drawTrees(world);
    ctx.drawImage(world.landFront, 0, 0, w, h);
    drawPenguin(world);
    drawRain(world);
    drawSnow(world);
    drawHail(world);
    if (model.mood.fog > 0) drawFogFront(world);
    if (model.mood.hurricane) drawRainSheets(world);
    drawStreaks(world);
    drawDebris(world);
    if (flash > 0) {
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(200, 205, 255, ${FLASH_BRIGHTNESS * flash})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
    }
    if (world.frost) ctx.drawImage(world.frost, 0, 0, w, h);
    if (model.mood.heat > 0) drawHeatTint(world);
  }

  /** Command. Draws twinkling stars, skipping those behind the moon. */
  function drawStars(world) {
    const {ctx, w, h, model, t, stars} = world;
    const strength = model.palette.stars;
    if (strength <= 0.02) return;
    const skyHeight = h * HORIZON;
    const moonX = MOON_X * w, moonY = moonScreenY(world), hideRadius = world.moon ? world.moon.discRadius * 1.6 : 0;
    ctx.fillStyle = "#fffaf0";
    for (const star of stars) {
      const x = star.x * w, y = star.y * skyHeight * 0.97;
      if (hideRadius && Math.hypot(x - moonX, y - moonY) < hideRadius) continue;
      const twinkle = 0.65 + 0.35 * Math.sin(t * star.speed + star.phase);
      const fadeNearHorizon = Math.min(1, (skyHeight - y) / (skyHeight * 0.25));
      ctx.globalAlpha = strength * star.brightness * twinkle * fadeNearHorizon;
      const s = star.size * world.unit;
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  /** Query. The moon's centre height in CSS px. */
  function moonScreenY(world) {
    const {h, model} = world;
    return h * HORIZON - model.moon.height * h * (HORIZON - SUN_TOP_MARGIN);
  }

  /** Command. Draws the sun and moon sprites at their positions. */
  function drawSunAndMoon(world) {
    const {ctx, w, h, model} = world;
    if (world.moon) {
      const s = world.moon;
      ctx.drawImage(s.canvas, MOON_X * w - s.radius, moonScreenY(world) - s.radius, s.cssSize, s.cssSize);
    }
    if (world.sun) {
      const s = world.sun;
      const y = h * HORIZON - model.sun.height * h * (HORIZON - SUN_TOP_MARGIN);
      ctx.drawImage(s.canvas, model.sun.x * w - s.radius, y - s.radius, s.cssSize, s.cssSize);
    }
  }

  /** Command. Draws the overcast deck and the parallax cloud layers (far ones fainter: aerial perspective). */
  function drawClouds(world) {
    const {ctx, w, h, model} = world;
    const {overcast} = model.mood;
    const DECK_FROM = 0.55;  // overcast above this lays a cloud deck over the upper sky
    if (overcast > DECK_FROM) {
      const amount = (overcast - DECK_FROM) / (1 - DECK_FROM);
      const deck = ctx.createLinearGradient(0, 0, 0, h * HORIZON);
      const colour = mix(model.palette.cloudShade, model.palette.cloudLit, 0.45);
      deck.addColorStop(0, withAlpha(colour, 0.95 * amount));
      deck.addColorStop(0.6, withAlpha(colour, 0.5 * amount));
      deck.addColorStop(1, withAlpha(colour, 0));
      ctx.fillStyle = deck;
      ctx.fillRect(0, 0, w, h * HORIZON);
    }
    for (const cloud of world.clouds) {
      const sprite = world.cloudSprites[cloud.sprite];
      const cw = sprite.w * cloud.scale, ch = sprite.h * cloud.scale;
      ctx.globalAlpha = cloud.layer.alpha;
      ctx.drawImage(sprite.canvas, cloud.x - cw / 2, cloud.y, cw, ch);
    }
    ctx.globalAlpha = 1;
  }

  /** Command. Draws the lightning bolt: a wide soft glow and a white core, fading with the flash. */
  function drawBolt(world, flash) {
    const {ctx, unit, lightning, t} = world;
    if (t - lightning.start > 0.4) return;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (const [colour, width] of [[`rgba(170, 150, 255, ${0.35 * flash})`, 7], [`rgba(235, 235, 255, ${0.95 * flash})`, 1.6]]) {
      ctx.strokeStyle = colour;
      for (const bolt of lightning.bolts) {
        ctx.lineWidth = width * bolt.width * unit;
        ctx.beginPath();
        bolt.points.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Command. Draws the far and mid land; in heat, the band around the horizon shimmers in thin wavy strips with a mirage glint. */
  function drawLandBack(world) {
    const {ctx, w, h, dpr, t, model} = world;
    const {heat} = model.mood;
    if (heat <= 0) {
      ctx.drawImage(world.landBack, 0, 0, w, h);
      return;
    }
    const top = h * (HORIZON - FAR_RISE * 0.6), bottom = h * MID_BASE;
    ctx.drawImage(world.landBack, 0, 0, w * dpr, top * dpr, 0, 0, w, top);
    ctx.drawImage(world.landBack, 0, bottom * dpr, w * dpr, (h - bottom) * dpr, 0, bottom, w, h - bottom);
    for (let y = top; y < bottom; y += SHIMMER_ROW) {
      const dx = Math.sin(y * 0.45 + t * 7) * heat * 2.2 * world.unit + Math.sin(y * 0.13 - t * 3) * heat;
      ctx.drawImage(world.landBack, 0, y * dpr, w * dpr, SHIMMER_ROW * dpr, dx, y, w, SHIMMER_ROW);
    }
    const mirageY = h * (MID_BASE - MID_RISE * 0.4);
    const mirage = ctx.createLinearGradient(0, mirageY - h * 0.02, 0, mirageY + h * 0.02);
    mirage.addColorStop(0, withAlpha(model.palette.horizon, 0));
    mirage.addColorStop(0.5, withAlpha(model.palette.horizon, 0.35 * heat * (0.8 + 0.2 * Math.sin(t * 2))));
    mirage.addColorStop(1, withAlpha(model.palette.horizon, 0));
    ctx.fillStyle = mirage;
    ctx.fillRect(w * 0.3, mirageY - h * 0.02, w * 0.7, h * 0.04);
  }

  /** Command. Draws the fog that sits over the distant land: a rising haze gradient and drifting bands. */
  function drawFogBack(world) {
    const {ctx, w, h, model} = world;
    const {fog} = model.mood;
    const colour = fogColour(model);
    const haze = ctx.createLinearGradient(0, h * 0.3, 0, h);
    haze.addColorStop(0, withAlpha(colour, 0));
    haze.addColorStop(0.55, withAlpha(colour, 0.85 * fog));
    haze.addColorStop(1, withAlpha(colour, 0.7 * fog));
    ctx.fillStyle = haze;
    ctx.fillRect(0, h * 0.3, w, h * 0.7);
    drawFogBands(world, 0.5 * fog, 0, FOG_BANDS / 2);
  }

  /** Command. Draws the fog in front of the penguin: a low veil and the nearer drifting bands. */
  function drawFogFront(world) {
    const {ctx, w, h, model} = world;
    const {fog} = model.mood;
    const veil = ctx.createLinearGradient(0, h * 0.6, 0, h);
    veil.addColorStop(0, withAlpha(fogColour(model), 0));
    veil.addColorStop(1, withAlpha(fogColour(model), 0.3 * fog));
    ctx.fillStyle = veil;
    ctx.fillRect(0, h * 0.6, w, h * 0.4);
    drawFogBands(world, 0.35 * fog, FOG_BANDS / 2, FOG_BANDS);
  }

  /** Command. Draws fog bands from index `from` to `to` at the given opacity. */
  function drawFogBands(world, alpha, from, to) {
    const {ctx, fogSprite} = world;
    ctx.globalAlpha = alpha;
    for (const band of world.fogBands.slice(from, to)) {
      const bw = fogSprite.w * band.scale, bh = fogSprite.h * band.scale;
      ctx.drawImage(fogSprite.canvas, band.x - bw / 2, band.y - bh / 2, bw, bh);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Pure function. How far a tree or tuft leans (radians, + right) under wind: a steady lean into the wind's direction
   * plus a sway that quickens and grows with gusts; hurricane winds whip it hard.
   *
   * @example Math.abs(windBend({wind: 0, gust: 0, hurricane: false}, 0, 0)) < 0.05 // true
   * @example windBend({wind: 150, gust: 1, hurricane: true}, 0, 0) > 0.4           // true
   */
  function windBend(mood, t, phase) {
    const lean = Math.tanh(mood.wind / 90) * 0.55;
    const swayRate = 1.3 + mood.gust * 4 + (mood.hurricane ? 4 : 0);
    const swayAmount = 0.025 + 0.12 * mood.gust + (mood.hurricane ? 0.18 : 0);
    return lean + Math.sin(t * swayRate + phase) * swayAmount * (0.6 + 0.4 * Math.sin(t * 0.7 + phase * 2));
  }

  /** Command. Draws the trees (conifers, or cacti in the heat) on the mid hills and one tall one on the near ground. */
  function drawTrees(world) {
    const {w, h, geometry, model, colours} = world;
    const dark = shade(mix(colours[1], "#1d3b2a", model.mood.sand > 0.5 ? 0.2 : 0.55), 0.85);
    for (const [u, scale] of TREE_SPOTS) {
      const x = u * w;
      drawTree(world, x, geometry.mid[Math.round(x)] + h * 0.006, scale, dark, u * 7);
    }
    const x = NEAR_TREE[0] * w;
    drawTree(world, x, geometry.near[Math.round(x)] + h * 0.008, NEAR_TREE[1], shade(dark, 0.8), 2.2);
  }

  /** Command. Draws one tree: a conifer bent by the wind (snowy tips on snow ground), or a cactus when the ground is sand. */
  function drawTree(world, x, y, scale, colour, phase) {
    const {ctx, unit, model, t} = world;
    const size = 16 * unit * scale;
    if (model.mood.sand > 0.5) {
      drawCactus(ctx, x, y, size, colour);
      return;
    }
    const bend = windBend(model.mood, t, phase) * size;
    const tiers = 3;
    const snowy = model.mood.snowGround;
    const snow = mix(model.palette.night, "#f4f8ff", 0.3 + 0.7 * model.palette.light);
    ctx.fillStyle = shade(colour, 0.7);
    ctx.fillRect(x - size * 0.06, y - size * 0.25, size * 0.12, size * 0.25);
    for (let i = 0; i < tiers; i++) {
      const base = y - size * (0.2 + 0.27 * i), top = base - size * 0.55;
      const lift = (y - base) / size, tipLift = (y - top) / size;
      const bx = x + bend * lift * lift, tx = x + bend * tipLift * tipLift;
      const half = size * (0.42 - 0.1 * i);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(bx - half, base);
      ctx.lineTo(tx, top);
      ctx.lineTo(bx + half, base);
      ctx.closePath();
      ctx.fill();
      if (snowy) {
        ctx.fillStyle = snow;
        ctx.beginPath();
        ctx.moveTo(tx + (bx - half - tx) * 0.4, top + (base - top) * 0.4);
        ctx.lineTo(tx, top);
        ctx.lineTo(tx + (bx + half - tx) * 0.4, top + (base - top) * 0.4);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  /** Command. Draws a simple rounded cactus with two arms. */
  function drawCactus(ctx, x, y, size, colour) {
    const trunk = size * 0.16;
    ctx.strokeStyle = mix(colour, "#5a7a3a", 0.5);
    ctx.lineCap = "round";
    ctx.lineWidth = trunk;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - size);
    ctx.moveTo(x, y - size * 0.45);
    ctx.lineTo(x - size * 0.28, y - size * 0.45);
    ctx.lineTo(x - size * 0.28, y - size * 0.75);
    ctx.moveTo(x, y - size * 0.6);
    ctx.lineTo(x + size * 0.25, y - size * 0.6);
    ctx.lineTo(x + size * 0.25, y - size * 0.85);
    ctx.stroke();
  }

  /** Command. Draws rain or drizzle streaks (two depth batches, one path each), splashes, and freezing-rain glints. */
  function drawRain(world) {
    const {ctx, model, unit, drops, t} = world;
    const {rainType, wind} = model.mood;
    if (!rainType || !drops.length) return;
    const drizzle = rainType === "drizzle";
    const vx = wind * unit * RAIN_PX_PER_KMH * (drizzle ? 0.5 : 1);
    const light = model.palette.light;
    const colour = mix("#7f8ea8", "#dfe7f2", light);
    ctx.lineCap = "round";
    for (const [near, alpha, width] of [[false, 0.28, 0.8], [true, 0.5, 1.3]]) {
      ctx.strokeStyle = withAlpha(colour, (drizzle ? 0.7 : 1) * alpha * (0.6 + 0.4 * light));
      ctx.lineWidth = width * unit * (drizzle ? 0.7 : 1);
      ctx.beginPath();
      for (const drop of drops) {
        if ((drop.z > 0.7) !== near) continue;
        const blur = MOTION_BLUR_S * (drizzle ? 0.6 : 1);
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x - vx * drop.z * blur, drop.y - drop.fall * blur);
      }
      ctx.stroke();
    }
    if (world.splashes.length) {
      ctx.strokeStyle = withAlpha(colour, 0.45);
      ctx.lineWidth = 0.8 * unit;
      ctx.beginPath();
      for (const splash of world.splashes) {
        const r = (1.5 + splash.age * 18) * unit;
        ctx.moveTo(splash.x - r, splash.y - r * 0.2);
        ctx.quadraticCurveTo(splash.x, splash.y - r * 0.9, splash.x + r, splash.y - r * 0.2);
      }
      ctx.stroke();
    }
    if (rainType === "freezing") {
      ctx.fillStyle = "#f4fbff";
      for (let i = 0; i < drops.length; i += 5) {
        const drop = drops[i];
        ctx.globalAlpha = Math.max(0, Math.sin(t * 9 + i)) * 0.9;
        const s = 1.6 * unit * drop.z;
        ctx.fillRect(drop.x - s / 2, drop.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }
  }

  /** Command. Draws snow flakes in three size batches (one path each); in strong wind they smear into short streaks. */
  function drawSnow(world) {
    const {ctx, model, unit, flakes} = world;
    if (!flakes.length) return;
    const colour = mix("#8a96b0", "#ffffff", 0.35 + 0.65 * model.palette.light);
    const smear = Math.min(1, Math.abs(model.mood.wind) / 60) * model.mood.wind * unit * 0.05;
    for (const [from, to, alpha] of [[0.3, 0.55, 0.55], [0.55, 0.8, 0.75], [0.8, 1.01, 0.95]]) {
      ctx.fillStyle = withAlpha(colour, alpha);
      ctx.strokeStyle = withAlpha(colour, alpha * 0.8);
      ctx.beginPath();
      for (const flake of flakes) {
        if (flake.z < from || flake.z >= to) continue;
        const r = (0.7 + 2.1 * flake.z) * unit;
        ctx.moveTo(flake.x + r, flake.y);
        ctx.arc(flake.x, flake.y, r, 0, Math.PI * 2);
      }
      ctx.fill();
      if (Math.abs(smear) > 0.5) {
        ctx.lineWidth = 1.2 * unit * to;
        ctx.beginPath();
        for (const flake of flakes) {
          if (flake.z < from || flake.z >= to) continue;
          ctx.moveTo(flake.x, flake.y);
          ctx.lineTo(flake.x - smear * 6 * flake.z, flake.y - 2 * unit);
        }
        ctx.stroke();
      }
    }
  }

  /** Command. Draws hail pellets (icy discs with a bright edge). */
  function drawHail(world) {
    const {ctx, unit, hail} = world;
    if (!hail.length) return;
    ctx.fillStyle = "rgba(236, 244, 255, 0.92)";
    ctx.strokeStyle = "rgba(150, 170, 200, 0.7)";
    ctx.lineWidth = 0.6 * unit;
    ctx.beginPath();
    for (const pellet of hail) {
      const r = (1.2 + 1.8 * pellet.z) * unit;
      ctx.moveTo(pellet.x + r, pellet.y);
      ctx.arc(pellet.x, pellet.y, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
  }

  /** Command. Draws hurricane rain sheets: broad translucent diagonal bands racing with the wind. */
  function drawRainSheets(world) {
    const {ctx, w, h, t, model, unit} = world;
    const dir = Math.sign(model.mood.wind || 1);
    const SHEETS = 4;
    ctx.save();
    for (let i = 0; i < SHEETS; i++) {
      const period = w + h * 2;
      const x = ((t * 420 * unit + i * period / SHEETS) % period) - h;
      const cx = dir > 0 ? x : w - x;
      const sheet = ctx.createLinearGradient(cx - h * 0.4, 0, cx + h * 0.4, 0);
      sheet.addColorStop(0, "rgba(210, 220, 235, 0)");
      sheet.addColorStop(0.5, `rgba(210, 220, 235, ${0.16 + 0.06 * Math.sin(t * 3 + i)})`);
      sheet.addColorStop(1, "rgba(210, 220, 235, 0)");
      ctx.fillStyle = sheet;
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.4 + dir * h * 0.5, 0);
      ctx.lineTo(cx + h * 0.4 + dir * h * 0.5, 0);
      ctx.lineTo(cx + h * 0.4 - dir * h * 0.3, h);
      ctx.lineTo(cx - h * 0.4 - dir * h * 0.3, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Command. Draws gust streaks: long thin curves that fade in and out. */
  function drawStreaks(world) {
    const {ctx, unit, streaks, model} = world;
    if (!streaks.length) return;
    const dir = Math.sign(model.mood.wind || 1);
    ctx.lineCap = "round";
    ctx.lineWidth = 1.1 * unit;
    for (const streak of streaks) {
      const life = Math.sin(Math.PI * Math.min(1, streak.age / streak.life));
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.32 * life * (0.4 + 0.6 * model.palette.light)})`;
      ctx.beginPath();
      ctx.moveTo(streak.x, streak.y);
      ctx.quadraticCurveTo(streak.x - dir * streak.length * 0.5, streak.y + streak.bend, streak.x - dir * streak.length, streak.y + streak.bend * 0.3);
      ctx.stroke();
    }
  }

  /** Command. Draws spinning leaves blown across in hurricane winds. */
  function drawDebris(world) {
    const {ctx, debris, model} = world;
    for (const bit of debris) {
      ctx.save();
      ctx.translate(bit.x, bit.y);
      ctx.rotate(bit.spin);
      ctx.fillStyle = shade(mix("#4f6b2e", "#8a5a2a", bit.tone), 0.3 + 0.7 * model.palette.light);
      ctx.beginPath();
      ctx.ellipse(0, 0, bit.size, bit.size * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /** Command. Draws a warm haze rising from the ground in extreme heat. */
  function drawHeatTint(world) {
    const {ctx, w, h, model} = world;
    const tint = ctx.createLinearGradient(0, h * 0.4, 0, h);
    tint.addColorStop(0, "rgba(255, 170, 90, 0)");
    tint.addColorStop(1, `rgba(255, 170, 90, ${0.18 * model.mood.heat})`);
    ctx.fillStyle = tint;
    ctx.fillRect(0, h * 0.4, w, h * 0.6);
  }

  // ---------------------------------------------------------------- the penguin (unit coordinates: 1 = its height, feet at 0)

  /** Command. Draws the penguin on the near ground, with its weather outfit and idle animation. */
  function drawPenguin(world) {
    const {ctx, w, h, geometry, model, t, penguin} = world;
    const {outfit, mood, palette} = model;
    const x = PENGUIN_X * w;
    const groundY = geometry.near[Math.round(x)] + h * 0.004;
    const size = h * PENGUIN_HEIGHT;
    const lit = colour => mix(palette.night, colour, 0.32 + 0.68 * palette.light);
    const waddle = t > penguin.waddleAt && t < penguin.waddleAt + 1.6 ? Math.sin((t - penguin.waddleAt) * Math.PI * 2.5) : 0;
    const shiver = outfit.shiver ? Math.sin(t * 47) * 0.012 : 0;
    const lean = -Math.tanh(mood.wind / 80) * 0.12 + (mood.hurricane ? Math.sin(t * 9) * 0.04 : 0);
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(size, size);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.12 + 0.18 * palette.light})`;  // shadow
    ctx.beginPath();
    ctx.ellipse(0.04, 0.005, 0.36, 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    if (outfit.lantern) drawLanternGlow(ctx, t);
    ctx.translate(shiver, 0);
    ctx.rotate(lean + waddle * 0.09);
    drawFeet(ctx, lit, waddle);
    drawBody(ctx, lit, world);
    drawFace(ctx, lit, world);
    if (outfit.scarf) drawScarf(ctx, lit, mood, t);
    if (outfit.earmuffs) drawEarmuffs(ctx, lit);
    if (outfit.sunglasses) drawSunglasses(ctx);
    if (outfit.sweat) drawSweat(ctx, t);
    if (outfit.lantern) drawLantern(ctx, t);
    if (outfit.umbrella) drawUmbrella(ctx, lit, world);
    ctx.restore();
    if (outfit.sleepy) drawSleepyZ(world, x, groundY - size * 1.05, size);
  }

  /** Command. Draws the two orange feet; in a waddle they lift in turn. */
  function drawFeet(ctx, lit, waddle) {
    ctx.fillStyle = lit(PENGUIN.feet);
    for (const side of [-1, 1]) {
      const lift = Math.max(0, waddle * side) * 0.05;
      ctx.beginPath();
      ctx.ellipse(side * 0.12, -0.01 - lift, 0.11, 0.04, side * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Command. Draws the body (dark egg with a side light), the cream belly and the flippers (flapping now and then). */
  function drawBody(ctx, lit, world) {
    const {t, penguin, model} = world;
    const flap = t > penguin.flapAt && t < penguin.flapAt + 0.8 ? Math.abs(Math.sin((t - penguin.flapAt) * Math.PI * 5)) * 0.6 : 0;
    const holding = model.outfit.umbrella, lantern = model.outfit.lantern;
    ctx.fillStyle = lit(PENGUIN.body);
    for (const side of [-1, 1]) {
      const raised = (side > 0 && holding) || (side < 0 && lantern);
      ctx.save();
      ctx.translate(side * 0.25, -0.5);
      ctx.rotate(side * (raised ? 0.9 : 0.3 + flap));
      ctx.beginPath();
      ctx.ellipse(0, 0.14, 0.065, 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const body = ctx.createLinearGradient(-0.3, -0.9, 0.3, 0);
    body.addColorStop(0, lit(PENGUIN.bodyLight));
    body.addColorStop(0.6, lit(PENGUIN.body));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, -0.46, 0.3, 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
    const belly = ctx.createLinearGradient(0, -0.7, 0, -0.05);
    belly.addColorStop(0, lit(PENGUIN.belly));
    belly.addColorStop(1, lit(PENGUIN.bellyShade));
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(0, -0.35, 0.215, 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Command. Draws eyes (white rings, blinking; closed curves when sleepy), beak and cheeks. */
  function drawFace(ctx, lit, world) {
    const {t, penguin, model} = world;
    const blinking = t > penguin.blinkAt && t < penguin.blinkAt + 0.15;
    const closed = model.outfit.sleepy || blinking;
    for (const side of [-1, 1]) {
      const ex = side * 0.105, ey = -0.74;
      ctx.fillStyle = lit("#ffffff");
      ctx.beginPath();
      ctx.arc(ex, ey, 0.062, 0, Math.PI * 2);
      ctx.fill();
      if (closed) {
        ctx.strokeStyle = lit(PENGUIN.eye);
        ctx.lineWidth = 0.022;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(ex, ey - 0.012, 0.038, 0.25 * Math.PI, 0.75 * Math.PI);
        ctx.stroke();
      } else {
        ctx.fillStyle = PENGUIN.eye;
        ctx.beginPath();
        ctx.arc(ex + 0.008, ey + 0.005, 0.034, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(ex + 0.02, ey - 0.008, 0.011, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = withAlpha(lit(PENGUIN.cheek), 0.55);
      ctx.beginPath();
      ctx.arc(side * 0.165, -0.635, 0.032, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = lit(PENGUIN.beak);
    ctx.beginPath();
    ctx.moveTo(-0.055, -0.665);
    ctx.quadraticCurveTo(0, -0.69, 0.055, -0.665);
    ctx.quadraticCurveTo(0.01, -0.6, 0, -0.585);
    ctx.quadraticCurveTo(-0.01, -0.6, -0.055, -0.665);
    ctx.fill();
  }

  /** Command. Draws a striped scarf whose tail streams downwind (hangs down in calm air). */
  function drawScarf(ctx, lit, mood, t) {
    const red = lit(PENGUIN.scarf), stripe = lit(PENGUIN.scarfStripe);
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.roundRect(-0.29, -0.62, 0.58, 0.075, 0.035);
    ctx.fill();
    const stream = Math.tanh(mood.wind / 40);  // -1 .. 1: how far the tail swings sideways
    const flutter = Math.sin(t * (4 + Math.abs(mood.wind) / 10)) * 0.03 * (0.3 + Math.abs(stream));
    const rootX = 0.14 * (stream < 0 ? -1 : 1), rootY = -0.56;
    const tipX = rootX + stream * 0.3 + 0.02, tipY = rootY + 0.24 * (1 - Math.abs(stream) * 0.8) + flutter;
    ctx.beginPath();
    ctx.moveTo(rootX - 0.04, rootY);
    ctx.quadraticCurveTo((rootX + tipX) / 2, (rootY + tipY) / 2 + flutter, tipX - 0.04, tipY);
    ctx.lineTo(tipX + 0.04, tipY + 0.01);
    ctx.quadraticCurveTo((rootX + tipX) / 2 + 0.06, (rootY + tipY) / 2 - flutter, rootX + 0.05, rootY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = stripe;
    for (const share of [0.45, 0.75]) {
      const sx = rootX + (tipX - rootX) * share, sy = rootY + (tipY - rootY) * share;
      ctx.fillRect(sx - 0.04, sy - 0.008, 0.08, 0.016);
    }
    for (const sx of [-0.18, 0, 0.18]) ctx.fillRect(sx - 0.012, -0.62, 0.024, 0.075);
  }

  /** Command. Draws earmuffs: a band over the head and two fluffy muffs. */
  function drawEarmuffs(ctx, lit) {
    ctx.strokeStyle = lit(PENGUIN.muffBand);
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.arc(0, -0.72, 0.3, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    for (const side of [-1, 1]) {
      const muff = ctx.createRadialGradient(side * 0.29, -0.73, 0.01, side * 0.29, -0.71, 0.09);
      muff.addColorStop(0, lit("#ffe3ee"));
      muff.addColorStop(1, lit(PENGUIN.muff));
      ctx.fillStyle = muff;
      ctx.beginPath();
      ctx.arc(side * 0.29, -0.71, 0.085, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Command. Draws dark sunglasses with a glint. */
  function drawSunglasses(ctx) {
    ctx.fillStyle = PENGUIN.glasses;
    ctx.strokeStyle = PENGUIN.glasses;
    ctx.lineWidth = 0.02;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(side * 0.105 - 0.075, -0.79, 0.15, 0.095, 0.035);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-0.03, -0.765);
    ctx.lineTo(0.03, -0.765);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 0.014;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 0.105 - 0.04, -0.71);
      ctx.lineTo(side * 0.105 - 0.005, -0.775);
      ctx.stroke();
    }
  }

  /** Command. Draws a sweat drop that slides down the head and restarts. */
  function drawSweat(ctx, t) {
    const slide = (t * 0.5) % 1;
    const y = -0.86 + slide * 0.12;
    ctx.fillStyle = withAlpha(PENGUIN.sweat, 1 - slide);
    ctx.beginPath();
    ctx.moveTo(0.25, y - 0.05);
    ctx.quadraticCurveTo(0.29, y, 0.25, y + 0.015);
    ctx.quadraticCurveTo(0.21, y, 0.25, y - 0.05);
    ctx.fill();
  }

  /** Command. Draws the warm, flickering pool of lantern light (added light, behind the penguin). */
  function drawLanternGlow(ctx, t) {
    const flicker = 0.85 + 0.1 * Math.sin(t * 13) + 0.05 * Math.sin(t * 29);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const glow = ctx.createRadialGradient(-0.42, -0.25, 0.02, -0.42, -0.25, 1.1);
    glow.addColorStop(0, `rgba(255, 190, 90, ${0.42 * flicker})`);
    glow.addColorStop(0.35, `rgba(255, 160, 70, ${0.14 * flicker})`);
    glow.addColorStop(1, "rgba(255, 150, 60, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(-1.6, -1.4, 2.4, 1.5);
    ctx.restore();
  }

  /** Command. Draws a small lantern hanging from the left flipper. */
  function drawLantern(ctx, t) {
    const swing = Math.sin(t * 1.6) * 0.08;
    ctx.save();
    ctx.translate(-0.42, -0.4);
    ctx.rotate(swing);
    ctx.strokeStyle = PENGUIN.pole;
    ctx.lineWidth = 0.018;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 0.07);
    ctx.stroke();
    ctx.fillStyle = PENGUIN.pole;
    ctx.fillRect(-0.06, 0.07, 0.12, 0.025);
    ctx.fillRect(-0.05, 0.23, 0.1, 0.025);
    const flame = ctx.createRadialGradient(0, 0.165, 0.005, 0, 0.165, 0.07);
    flame.addColorStop(0, "#fff6d8");
    flame.addColorStop(1, PENGUIN.lantern);
    ctx.fillStyle = flame;
    ctx.fillRect(-0.045, 0.095, 0.09, 0.135);
    ctx.restore();
  }

  /** Command. Draws the umbrella in the right flipper: tilted into the wind, shaking in gusts, inside-out in hurricane winds. */
  function drawUmbrella(ctx, lit, world) {
    const {model, t} = world;
    const {mood, outfit} = model;
    const POLE = 0.95, RADIUS = 0.6, DOME = 0.36;
    const tilt = -0.3 - Math.tanh(mood.wind / 60) * 0.45 + Math.sin(t * (3 + mood.gust * 9)) * (0.02 + 0.12 * mood.gust);
    ctx.save();
    ctx.translate(0.34, -0.36);
    ctx.rotate(tilt + (outfit.insideOut ? Math.sin(t * 23) * 0.1 : 0));
    ctx.strokeStyle = lit(PENGUIN.pole);
    ctx.lineWidth = 0.025;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(-0.05, 0.02, 0.05, 0, Math.PI);  // handle hook
    ctx.moveTo(0, 0.02);
    ctx.lineTo(0, -POLE - (outfit.insideOut ? 0 : DOME * RADIUS));
    ctx.stroke();
    ctx.translate(0, -POLE);
    const scallops = 6;
    const panelColour = i => lit(i % 2 ? PENGUIN.canopyStripe : PENGUIN.canopy);
    if (outfit.insideOut) {
      const rim = -RADIUS * 0.55;
      for (let i = 0; i < scallops; i++) {
        const x0 = -RADIUS + (2 * RADIUS * i) / scallops, x1 = x0 + 2 * RADIUS / scallops;
        ctx.fillStyle = panelColour(i);
        ctx.beginPath();
        ctx.moveTo(0, 0.04);
        ctx.lineTo(x0, rim + Math.abs(x0) * 0.05);
        ctx.quadraticCurveTo((x0 + x1) / 2, rim - 0.08, x1, rim + Math.abs(x1) * 0.05);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = lit(PENGUIN.pole);
      ctx.lineWidth = 0.012;
      ctx.beginPath();
      for (let i = 0; i <= scallops; i++) {
        const x = -RADIUS + (2 * RADIUS * i) / scallops;
        ctx.moveTo(0, 0.04);
        ctx.lineTo(x, rim + Math.abs(x) * 0.05);
      }
      ctx.stroke();
    } else {
      for (let i = 0; i < scallops; i++) {
        const a0 = Math.PI + (Math.PI * i) / scallops, a1 = Math.PI + (Math.PI * (i + 1)) / scallops;
        const p0 = [Math.cos(a0) * RADIUS, 0], p1 = [Math.cos(a1) * RADIUS, 0];
        ctx.fillStyle = panelColour(i);
        ctx.beginPath();
        ctx.moveTo(0, -DOME * RADIUS * 1.02);
        ctx.ellipse(0, 0, RADIUS, DOME * RADIUS, 0, a0, a1);
        ctx.lineTo(p1[0], 0);
        ctx.quadraticCurveTo((p0[0] + p1[0]) / 2, -0.06, p0[0], 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = lit(PENGUIN.pole);
      ctx.beginPath();
      ctx.arc(0, -DOME * RADIUS - 0.02, 0.022, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Command. Draws "z" letters drifting up from a sleeping penguin. */
  function drawSleepyZ(world, x, y, size) {
    const {ctx, t} = world;
    ctx.save();
    ctx.fillStyle = withAlpha("#e8eeff", 0.85);
    ctx.textAlign = "center";
    for (let i = 0; i < 3; i++) {
      const phase = (t * 0.35 + i / 3) % 1;
      ctx.globalAlpha = Math.sin(Math.PI * phase);
      ctx.font = `bold ${Math.round(size * (0.12 + 0.1 * phase))}px sans-serif`;
      ctx.fillText("z", x + size * (0.15 + phase * 0.35), y - phase * size * 0.5);
    }
    ctx.restore();
  }
</script>

<div class="sky-scene" bind:this={box}>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
  <span class="probe" bind:this={probe}></span>
</div>

<style>
  .sky-scene { position: relative; width: var(--full); height: var(--full); overflow: hidden; background: var(--panel); }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; }
  .probe { position: absolute; width: var(--zero); height: var(--zero); background: var(--panel); pointer-events: none; }
</style>
