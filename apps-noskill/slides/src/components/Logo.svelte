<script>
  let { size = 28 } = $props()
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
  <rect width="64" height="64" rx="15" fill="#1d4f91" />
  <rect width="64" height="64" rx="15" fill="url(#lg)" />
  <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b8ff0" /><stop offset="1" stop-color="#12315c" /></linearGradient></defs>
  <ellipse cx="32" cy="36" rx="17" ry="20" fill="#0b1626" />
  <ellipse cx="32" cy="40" rx="11" ry="14" fill="#f4f8fc" />
  <circle cx="26" cy="25" r="3.6" fill="#fff" /><circle cx="38" cy="25" r="3.6" fill="#fff" />
  <circle cx="26.6" cy="25.4" r="1.7" fill="#0b1626" /><circle cx="37.4" cy="25.4" r="1.7" fill="#0b1626" />
  <path d="M28 30 L36 30 L32 36.5 Z" fill="#ff9d2e" />
  <ellipse cx="25" cy="57" rx="6" ry="2.7" fill="#ff9d2e" /><ellipse cx="39" cy="57" rx="6" ry="2.7" fill="#ff9d2e" />
</svg>
