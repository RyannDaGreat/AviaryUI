<script>
  let { size = 28 } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Penguin Code logo">
  <rect width="64" height="64" rx="15" fill="#0b2a4a" />
  <path d="M8 52c8-5 16-5 24 0s16 5 24 0v12H8z" fill="#cfeeff" opacity=".25" />
  <ellipse cx="32" cy="35" rx="17" ry="21" fill="#0d1a2c" />
  <ellipse cx="32" cy="39" rx="11" ry="15" fill="#f4fbff" />
  <ellipse cx="14.5" cy="38" rx="4" ry="11" fill="#0d1a2c" transform="rotate(14 14.5 38)" />
  <ellipse cx="49.5" cy="38" rx="4" ry="11" fill="#0d1a2c" transform="rotate(-14 49.5 38)" />
  <circle cx="26" cy="24" r="3.4" fill="#fff" />
  <circle cx="38" cy="24" r="3.4" fill="#fff" />
  <circle cx="26.8" cy="24.3" r="1.5" fill="#0d1a2c" />
  <circle cx="37.2" cy="24.3" r="1.5" fill="#0d1a2c" />
  <path d="M28 29.5h8l-4 6z" fill="#ff9f1c" />
  <path d="M22 58c0-3 3-4 5-2 1 1 1 2 0 3zM42 58c0-3-3-4-5-2-1 1-1 2 0 3z" fill="#ff9f1c" />
  <text x="32" y="50" text-anchor="middle" font-family="monospace" font-weight="700" font-size="9" fill="#2a7fd0">&lt;/&gt;</text>
</svg>
