<script>
  let { size = 32 } = $props();
  const ART = [
    '................',
    '.....bbbbbb.....',
    '....bbbbbbbb....',
    '...bbbbbbbbbb...',
    '...bbwwbbwwbb...',
    '...bbwkbbwkbb...',
    '...bbbyyyybbb...',
    '..bbbbyyyybbbb..',
    '.bbbbwwwwwwbbbb.',
    '.bbbwwwwwwwwbbb.',
    '.bbbwwwwwwwwbbb.',
    '..bbwwwwwwwwbb..',
    '...bbwwwwwwbb...',
    '....bwwwwwwb....',
    '....ee....ee....',
    '...eeee..eeee...',
  ];
  const COL = { b: '#1f45a8', w: '#f5f7ff', k: '#0a0e1f', y: '#f4c34d', e: '#ef8a38' };
  const rects = [];
  ART.forEach((row, y) => [...row].forEach((c, x) => { if (COL[c]) rects.push({ x, y, f: COL[c] }); }));
</script>

<svg width={size} height={size} viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
  {#each rects as r}<rect x={r.x} y={r.y} width="1" height="1" fill={r.f} />{/each}
</svg>
