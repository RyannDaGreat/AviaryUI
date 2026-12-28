<script>
  let { name, size = 20 } = $props();
  const P = {
    ink: '<path d="M12 3c3.2 4.2 6 7.2 6 10.6A6 6 0 0 1 6 13.6C6 10.2 8.8 7.2 12 3z"/><path d="M9.2 14.2a3 3 0 0 0 2.6 2.4" opacity=".7"/>',
    dye: '<circle cx="9" cy="9" r="5"/><circle cx="15.5" cy="9.5" r="5" opacity=".8"/><circle cx="12.2" cy="15.2" r="5" opacity=".6"/>',
    smoke: '<path d="M7 18h10.5a3.5 3.5 0 0 0 .6-6.95A5 5 0 0 0 8.3 9.6 4.2 4.2 0 0 0 7 18z"/><path d="M9 21.2h6" opacity=".6"/>',
    fire: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-2.4 1.4-4 2.8-5.4.4 1.4 1.2 2 2 2.2C10.6 9 11.8 5.6 14 3c.4 2.6 1.6 4 3 5.6 1 1.2 1 2.8 1 3.8C18 18.2 15.6 21 12 21z"/><path d="M12 19c-1.6 0-2.6-1-2.6-2.4 0-1.2.8-1.8 1.6-2.6.3.9.8 1.2 1.3 1.3.6-.7.9-1.5.9-2.3 1 .8 1.4 1.8 1.4 3 0 1.6-1 3-2.6 3z" opacity=".6"/>',
    glow: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" opacity=".7"/>',
    stir: '<path d="M12 12m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0"/><path d="M12 10.5c0-3 2-5.5 5-5.5M13.5 12c3 0 5.5 2 5.5 5M12 13.5c0 3-2 5.5-5 5.5M10.5 12C7.5 12 5 10 5 7"/>',
    wall: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 10h18M3 14.5h18M9 5v5M15 10v4.5M9 14.5V19"/>',
    eraser: '<path d="M8 20h11"/><path d="M4.6 14.4 13.2 5.8a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L11.8 19.2H8.4a2 2 0 0 1-1.4-.6l-2.4-2.4a2 2 0 0 1 0-1.8z"/><path d="M10 9l5 5" opacity=".6"/>',
    undo: '<path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12" transform="translate(0 -5)"/>',
    redo: '<path d="m15 7 5 5-5 5"/><path d="M20 12H10a6 6 0 0 0 0 12" transform="translate(0 -5)"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
    pause: '<rect x="7" y="5" width="3.6" height="14" rx="1" fill="currentColor"/><rect x="13.4" y="5" width="3.6" height="14" rx="1" fill="currentColor"/>',
    step: '<path d="M6 5.5v13l9-6.5z" fill="currentColor"/><rect x="17" y="5.5" width="2.6" height="13" rx="1" fill="currentColor"/>',
    trash: '<path d="M4 7h16M10 7V4.5h4V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/>',
    camera: '<path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.6"/>',
    record: '<circle cx="12" cy="12" r="6.5" fill="currentColor"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor"/>',
    folder: '<path d="M3 7a1.5 1.5 0 0 1 1.5-1.5h4L11 8h8.5A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.7"/><path d="m4 17 5-4.5 3.5 3L16 12l4 4.5"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 2M12 16.8v.1"/>',
    panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M15 4.5v15"/>',
    suite: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
    demos: '<path d="M12 3l2.4 5.6L20 9l-4.4 3.6L17 18l-5-3-5 3 1.4-5.4L4 9l5.6-.4z"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
    emitter: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    rainbow: '<path d="M3 17a9 9 0 0 1 18 0"/><path d="M6.5 17a5.5 5.5 0 0 1 11 0" opacity=".7"/><path d="M10 17a2 2 0 0 1 4 0" opacity=".5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
  };
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {@html P[name] || ''}
</svg>
