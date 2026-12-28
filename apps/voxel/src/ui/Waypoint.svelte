<!-- The guide's marker on the screen: a picture of the target in a frame, with the distance under it. Off the screen it sits on the edge with an arrow that says which way to turn.
     Your own markers show as small flags while they are in view. Drawn every frame from the player's view (locate/math.js `screenOf`); nothing here is saved. -->
<script>
  import {onMount} from "svelte";
  import {screenOf, distanceText} from "../game/locate/math.js";

  let {game} = $props();
  /** How far in from the screen edge an off-screen marker sits (a share of half the screen), so its frame and its name stay whole. */
  const EDGE_MARGIN = 0.2;
  /** Rotation of the edge arrow snaps to this many degrees, like the compass pill (hard pixel edges). */
  const ARROW_STEP_DEG = 45;
  let dots = $state([]);

  /** Query. The marks to draw this frame: the target (big) and each marker of yours in view (small). */
  function frame() {
    const g = game, p = g.player, b = p.body, loc = g.locator;
    if (!loc) return [];
    const view = {yaw: p.yaw, pitch: p.pitch, fov: g.settings.fov, aspect: innerWidth / innerHeight};
    const eye = [b.x, b.y + p.eyeHeight, b.z], out = [];
    const mark = (t, big, key) => {
      const d = [t.x - eye[0], (t.y ?? b.y) + 1 - eye[1], t.z - eye[2]], s = screenOf(view, d, big ? EDGE_MARGIN : 0);
      if (big || s.inView) out.push({key, big, label: t.label, icon: t.icon, x: s.x * 100, y: s.y * 100, inView: s.inView, turn: Math.round(s.angle * 180 / Math.PI / ARROW_STEP_DEG) * ARROW_STEP_DEG, distance: distanceText(Math.hypot(d[0], d[2]))});
    };
    for (const m of loc.markers) if (loc.target?.id !== `marker:${m.id}`) mark({...m, icon: "mdi:flag"}, false, `m${m.id}`);
    if (loc.target) mark(loc.target, true, "target");
    return out;
  }
  onMount(() => {
    let raf = requestAnimationFrame(function tick() { dots = frame(); raf = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(raf);
  });
</script>

<div class="waypoints" aria-hidden="true">
  {#each dots as d (d.key)}
    <div class="waypoint" class:big={d.big} class:off={!d.inView} style:left="{d.x}%" style:top="{d.y}%">
      {#if !d.inView}<iconify-icon class="way-arrow" icon="mdi:navigation" style:transform="rotate({d.turn}deg)"></iconify-icon>{/if}
      <span class="way-box"><iconify-icon icon={d.icon}></iconify-icon></span>
      {#if d.big}<span class="way-text">{d.label} {d.distance}</span>{:else}<span class="way-text">{d.label}</span>{/if}
    </div>
  {/each}
</div>
