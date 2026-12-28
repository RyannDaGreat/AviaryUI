<script>
  let { size = 30 } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
  <rect width="64" height="64" rx="14" fill="#16314f" />
  <ellipse cx="32" cy="38" rx="17" ry="20" fill="#1d2733" stroke="#3b82c4" stroke-width="1.5" />
  <ellipse cx="32" cy="42" rx="11" ry="15" fill="#f7fbff" />
  <circle cx="27" cy="26" r="3.2" fill="#fff" /><circle cx="37" cy="26" r="3.2" fill="#fff" />
  <circle cx="27.6" cy="26.4" r="1.5" fill="#0e2238" /><circle cx="36.4" cy="26.4" r="1.5" fill="#0e2238" />
  <path d="M28.5 30.5 L35.5 30.5 L32 36 Z" fill="#ff8a1f" />
  <path d="M10 52 C22 44 30 56 54 46" fill="none" stroke="#58c1ff" stroke-width="2.4" stroke-linecap="round" />
</svg>
