<script>
  let { name, size = 18 } = $props();
  const P = {
    undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
    redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
    check: 'm5 12 5 5 9-10',
    up: 'm6 15 6-6 6 6',
    down: 'm6 9 6 6 6-6',
    left: 'm15 6-6 6 6 6',
    right: 'm9 6 6 6-6 6',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    play: 'M7 5v14l11-7z',
    pause: 'M8 5v14M16 5v14',
    reset: 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5',
    help: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1.5-2-3.5-2.4.8-1.8-1L14.4 4h-4l-.4 2.8-1.8 1-2.4-.8-2 3.5L5 12l-2 1.5 2 3.5 2.4-.8 1.8 1 .4 2.8h4l.4-2.8 1.8-1 2.4.8 2-3.5z',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
    chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
    file: 'M6 3h8l4 4v14H6zM14 3v4h4',
    folder: 'M3 6h6l2 2h10v11H3z',
    save: 'M5 3h12l3 3v15H5zM8 3v6h8V3M8 21v-7h8v7',
    download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    home: 'M4 11 12 4l8 7M6 10v10h12V10',
    flag: 'M5 21V4M5 5h12l-2 4 2 4H5',
    arrow: 'M5 12h14M13 6l6 6-6 6',
    copy: 'M8 8h11v13H8zM5 16V3h11',
    x: 'M6 6l12 12M18 6 6 18',
    warn: 'M12 4 2 20h20zM12 10v5M12 18h.01',
    sort: 'M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4',
    print: 'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z',
  };
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{#if name === 'more'}<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></g>{:else}<path d={P[name] || ''} />{/if}</svg>

<style>
  svg {
    flex: none;
    display: inline-block;
    vertical-align: middle;
  }
</style>
