<script>
  const ICONS = {
    undo: 'M9 14 4 9l5-5|M4 9h10a6 6 0 0 1 0 12h-3',
    redo: 'm15 14 5-5-5-5|M20 9H10a6 6 0 0 0 0 12h3',
    plus: 'M12 5v14M5 12h14',
    close: 'M6 6l12 12M18 6 6 18',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z|M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
    eyeOff: 'M3 3l18 18|M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.7M6.6 6.7A17 17 0 0 0 2 12s4 7 10 7c1.7 0 3.2-.4 4.5-1|M9.9 9.9a3 3 0 0 0 4.2 4.2',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    down: 'm6 9 6 6 6-6',
    up: 'm18 15-6-6-6 6',
    play: 'M7 4l13 8-13 8z',
    pause: 'M8 5v14M16 5v14',
    grid: 'M3 3h18v18H3z|M3 9h18M3 15h18M9 3v18M15 3v18',
    axes: 'M5 19V4M5 19h15M5 19l7-7',
    box: 'M12 3l8 4.5v9L12 21l-8-4.5v-9z|M12 12l8-4.5M12 12v9M12 12 4 7.5',
    trace: 'M12 3v5M12 16v5M3 12h5M16 12h5|M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    home: 'M3 11l9-8 9 8|M5 10v10h5v-6h4v6h5V10',
    camera: 'M4 8h3l2-3h6l2 3h3v11H4z|M8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
    clip: 'M4 8l8-4 8 4v8l-8 4-8-4z|M4 12h16|M12 12v8',
    fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
    rotate: 'M21 12a9 9 0 1 1-3-6.7|M21 3v6h-6',
    sun: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0|M12 2v2M12 20v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2 12h2M20 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
    moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z',
    save: 'M5 3h11l4 4v14H5z|M8 3v6h8V3|M8 21v-7h8v7',
    folder: 'M3 6h6l2 2h10v11H3z',
    download: 'M12 3v12|m7 10 5 5 5-5|M4 21h16',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1|M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    help: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0|M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.5|M12 17.5h.01',
    keyboard: 'M3 6h18v12H3z|M7 10h.01M11 10h.01M15 10h.01M7 14h10',
    menu: 'M4 6h16M4 12h16M4 18h16',
    sidebar: 'M3 4h18v16H3z|M9 4v16',
    copy: 'M8 8h12v12H8z|M4 16V4h12',
    pin: 'M12 17v5|M9 3h6l-1 6 3 3H7l3-3z',
    label: 'M4 7h16v10H4z|M8 11h8',
    cursor: 'M5 3l14 7-6 2-2 6z',
  };
  const FILLED = new Set(['play']);
  let { name, size = 18 } = $props();
  const paths = $derived((ICONS[name] || '').split('|'));
</script>

<svg viewBox="0 0 24 24" width={size} height={size} fill={FILLED.has(name) ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  {#each paths as d (d)}<path {d} />{/each}
</svg>
