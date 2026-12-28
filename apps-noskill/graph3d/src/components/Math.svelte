<script>
  import katex from 'katex';
  let { tex = '' } = $props();
  const html = $derived.by(() => {
    try {
      return katex.renderToString(tex || '', { throwOnError: false, output: 'html', strict: 'ignore', trust: false });
    } catch {
      return '';
    }
  });
</script>

<span class="math" aria-label={tex}>{@html html}</span>
