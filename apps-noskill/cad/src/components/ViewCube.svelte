<script>
  import { app } from '../lib/app.svelte.js';
  let { quat } = $props();

  // rotate world vector into camera space using inverse of camera quaternion
  function toCam(v, q) {
    const [x, y, z, w] = [-q[0], -q[1], -q[2], q[3]]; // conjugate
    const [vx, vy, vz] = v;
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
  }
  const AX = [
    { n: 'X', v: [1, 0, 0], c: '#e5484d', view: 'right' },
    { n: '-X', v: [-1, 0, 0], c: '#e5484d', view: 'left', neg: true },
    { n: 'Y', v: [0, 1, 0], c: '#46c36b', view: 'back' },
    { n: '-Y', v: [0, -1, 0], c: '#46c36b', view: 'front', neg: true },
    { n: 'Z', v: [0, 0, 1], c: '#4c8dff', view: 'top' },
    { n: '-Z', v: [0, 0, -1], c: '#4c8dff', view: 'bottom', neg: true },
  ];
  const items = $derived(
    AX.map((a) => {
      const c = toCam(a.v, quat);
      return { ...a, x: 50 + c[0] * 32, y: 50 - c[1] * 32, z: c[2] };
    }).sort((a, b) => a.z - b.z)
  );
</script>

<div class="gizmo" aria-label="View orientation gizmo">
  <svg viewBox="0 0 100 100" width="100" height="100">
    <circle cx="50" cy="50" r="46" fill="#0f1a2466" stroke="#3f5a7366" />
    {#each items as a (a.n)}
      {#if !a.neg}<line x1="50" y1="50" x2={a.x} y2={a.y} stroke={a.c} stroke-width="2.5" />{/if}
    {/each}
    {#each items as a (a.n)}
      <g class="pt" role="button" tabindex="0" aria-label={'View ' + a.view} onclick={() => app.view(a.view)} onkeydown={(e) => e.key === 'Enter' && app.view(a.view)}>
        <circle cx={a.x} cy={a.y} r={a.neg ? 8 : 10} fill={a.neg ? '#14212d' : a.c} fill-opacity={a.neg ? 0.85 : 1} stroke={a.c} stroke-width="1.5" />
        <text x={a.x} y={a.y + 3.5} text-anchor="middle" font-size={a.neg ? 8 : 10} font-weight="700" fill={a.neg ? a.c : '#fff'}>{a.n.replace('-', '–')}</text>
      </g>
    {/each}
  </svg>
</div>

<style>
  .gizmo { position: absolute; top: 10px; right: 12px; user-select: none; z-index: 4; }
  .pt { cursor: pointer; }
  .pt:hover circle { stroke: #fff; }
  svg { display: block; }
</style>
