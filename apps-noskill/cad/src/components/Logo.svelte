<script>
  let { size = 28 } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
  <rect width="64" height="64" rx="14" fill="#10324a" />
  <path d="M8 52h48" stroke="#4fc3f7" stroke-width="2" stroke-dasharray="4 3" />
  <ellipse cx="32" cy="35" rx="16" ry="20" fill="#18212b" />
  <ellipse cx="32" cy="39" rx="10.5" ry="14.5" fill="#f4f7fa" />
  <circle cx="26.5" cy="24" r="3.2" fill="#f4f7fa" />
  <circle cx="37.5" cy="24" r="3.2" fill="#f4f7fa" />
  <circle cx="26.5" cy="24.4" r="1.4" fill="#111" />
  <circle cx="37.5" cy="24.4" r="1.4" fill="#111" />
  <path d="M27.5 29h9L32 35.5z" fill="#ffa726" />
  <path d="M13 38c-5 4-6 10-4 14 3-1 6-5 7-10z" fill="#18212b" />
  <path d="M51 38c5 4 6 10 4 14-3-1-6-5-7-10z" fill="#18212b" />
  <path d="M24 56l4-3 4 3 4-3 4 3" stroke="#ffa726" stroke-width="2.4" fill="none" stroke-linecap="round" />
</svg>
