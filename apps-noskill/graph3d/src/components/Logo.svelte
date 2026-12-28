<script>
  let { size = 30 } = $props();
</script>

<svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="Penguin Graph 3D logo">
  <defs>
    <linearGradient id="lg-bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#16315e" />
      <stop offset="1" stop-color="#0a1226" />
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="15" fill="url(#lg-bg)" />
  <path d="M8 50 L32 58 L56 50" fill="none" stroke="#5cc8ff" stroke-opacity="0.55" stroke-width="1.4" />
  <path d="M14 46 L32 52 L50 46" fill="none" stroke="#5cc8ff" stroke-opacity="0.35" stroke-width="1.2" />
  <ellipse cx="32" cy="33" rx="15" ry="20" fill="#26427a" />
  <ellipse cx="32" cy="37" rx="9.2" ry="14.5" fill="#f2f8ff" />
  <path d="M17.5 30 Q11 38 15 47 Q19 40 19.5 33z" fill="#1c3363" />
  <path d="M46.5 30 Q53 38 49 47 Q45 40 44.5 33z" fill="#1c3363" />
  <path d="M27.2 26.5 L32 32 L36.8 26.5 Q32 24 27.2 26.5z" fill="#ffb347" />
  <circle cx="27" cy="21" r="2.6" fill="#fff" />
  <circle cx="37" cy="21" r="2.6" fill="#fff" />
  <circle cx="27.4" cy="21.2" r="1.2" fill="#0a1226" />
  <circle cx="36.6" cy="21.2" r="1.2" fill="#0a1226" />
  <path d="M24 53 q3 4 8 1 q-2 -3 -8 -1z M40 53 q-3 4 -8 1 q2 -3 8 -1z" fill="#ffb347" />
</svg>
