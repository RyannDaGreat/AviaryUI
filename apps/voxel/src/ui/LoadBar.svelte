<!-- A loading card: title, a bar filled from real work (ui/loadbar.js), what is loading now and the percent. index.html has a copy of this markup for the page's first bar (before the scripts run): keep them alike. -->
<script>
  /** title: what is loading; fraction: 0..1; label: the phase working now, with its count. */
  let {title, fraction, label} = $props();
  const percent = $derived(Math.floor(fraction * 100));  // floor: 100 % only when the work is done
</script>

<section class="card" aria-label="Loading">
  <div class="card-body">
    <h2>{title}</h2>
    <div class="progress" role="progressbar" aria-label={title} aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent}><div style:width="{fraction * 100}%"></div></div>
    <p class="load-line"><span>{label}</span><span class="load-percent">{percent}%</span></p>
  </div>
</section>
