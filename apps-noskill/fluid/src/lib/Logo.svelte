<script>
  let { size = 32 } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
  <defs>
    <linearGradient id="lg-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b3a78" /><stop offset="1" stop-color="#4b2a8f" /></linearGradient>
    <linearGradient id="lg-ink" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7fe3ff" /><stop offset="1" stop-color="#ff7ad9" /></linearGradient>
  </defs>
  <rect width="64" height="64" rx="16" fill="url(#lg-bg)" />
  <path d="M4 50c8-6 14 4 22-1s12-8 20-3 11 6 14 3v15H4z" fill="url(#lg-ink)" opacity=".55" />
  <ellipse cx="32" cy="36" rx="14" ry="19" fill="#0d1630" />
  <ellipse cx="32" cy="40" rx="9.5" ry="14" fill="#f2f8ff" />
  <circle cx="32" cy="22" r="9.5" fill="#0d1630" />
  <ellipse cx="28.5" cy="22" rx="3.8" ry="4.4" fill="#f2f8ff" />
  <ellipse cx="35.5" cy="22" rx="3.8" ry="4.4" fill="#f2f8ff" />
  <circle cx="29" cy="22.4" r="1.3" fill="#0d1630" />
  <circle cx="35" cy="22.4" r="1.3" fill="#0d1630" />
  <path d="M29.2 26.2h5.6L32 30z" fill="#ffb13b" />
  <path d="M19 33c-4 5-4 11-2 14 3-2 5-7 5-12z" fill="#0d1630" />
  <path d="M45 33c4 5 4 11 2 14-3-2-5-7-5-12z" fill="#0d1630" />
  <ellipse cx="27" cy="55" rx="5" ry="2.2" fill="#ffb13b" />
  <ellipse cx="37" cy="55" rx="5" ry="2.2" fill="#ffb13b" />
</svg>
