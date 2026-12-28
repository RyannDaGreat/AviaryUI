<script>
  let { size = 28 } = $props();
</script>

<svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" class="logo">
  <defs>
    <linearGradient id="pbody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c3d5c" /><stop offset="1" stop-color="#121b2c" /></linearGradient>
  </defs>
  <ellipse cx="32" cy="38" rx="19" ry="23" fill="url(#pbody)" />
  <ellipse cx="32" cy="42" rx="11.5" ry="17" fill="#eaf4ff" />
  <path d="M13 36 C6 40 6 50 10 54 C12 48 14 44 16 41Z" fill="#1c2940" />
  <path d="M51 36 C58 40 58 50 54 54 C52 48 50 44 48 41Z" fill="#1c2940" />
  <circle cx="26" cy="22" r="3.6" fill="#fff" /><circle cx="38" cy="22" r="3.6" fill="#fff" />
  <circle cx="26.6" cy="22.4" r="1.7" fill="#0b1220" /><circle cx="38.6" cy="22.4" r="1.7" fill="#0b1220" />
  <path d="M27 27 L37 27 L32 33Z" fill="#ff9a3c" />
  <ellipse cx="25" cy="60" rx="6.5" ry="2.6" fill="#ff9a3c" /><ellipse cx="39" cy="60" rx="6.5" ry="2.6" fill="#ff9a3c" />
  <g stroke="#4de1e8" stroke-width="1.6" fill="none" stroke-linecap="round"><path d="M22 12 Q32 4 42 12" /><circle cx="22" cy="12" r="1.8" fill="#4de1e8" /><circle cx="42" cy="12" r="1.8" fill="#4de1e8" /></g>
</svg>
