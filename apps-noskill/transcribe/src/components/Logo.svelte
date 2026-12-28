<script>
  let { size = 32, wave = true } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" class="logo">
  <defs>
    <linearGradient id="lg-a" x1="0" x2="1"><stop offset="0" stop-color="#43d9c9" /><stop offset="1" stop-color="#7fd6ff" /></linearGradient>
  </defs>
  <rect width="64" height="64" rx="16" fill="#0e2a42" />
  <ellipse cx="32" cy="36" rx="16" ry="19" fill="#06121d" />
  <ellipse cx="32" cy="40" rx="10" ry="13" fill="#f3f8fb" />
  <circle cx="26" cy="27" r="3.4" fill="#fff" /><circle cx="38" cy="27" r="3.4" fill="#fff" />
  <circle cx="26.6" cy="27.4" r="1.6" fill="#06121d" /><circle cx="37.4" cy="27.4" r="1.6" fill="#06121d" />
  <path d="M28 32 L36 32 L32 38 Z" fill="#ff9f43" />
  {#if wave}
    <path d="M10 22 Q4 34 12 46" stroke="url(#lg-a)" stroke-width="3" fill="none" stroke-linecap="round" class="w1" />
    <path d="M54 22 Q60 34 52 46" stroke="url(#lg-a)" stroke-width="3" fill="none" stroke-linecap="round" class="w2" />
  {/if}
</svg>

<style>
  .logo { flex: none; }
  .w1, .w2 { animation: pulse 2.6s ease-in-out infinite; transform-origin: center; }
  .w2 { animation-delay: 1.3s; }
  @keyframes pulse { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
</style>
