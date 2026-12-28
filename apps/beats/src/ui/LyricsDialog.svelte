<!--
  Lyrics dialog: paste or type a whole lyric; Apply puts it on the notes one syllable per note, in order. Words split into
  syllables by themselves; a hyphen inside a word marks a break ("pen-guin"); "_" holds the vowel of the note before; "[HH AH]"
  sets the sounds of one note by hand; blank lines and "/" are only for reading.
  Fit lyrics spreads the text over every note of the channel (all patterns, song order), one syllable per note: with fewer
  syllables than notes the surplus notes hold the vowel before them ("_"), extra syllables are flagged. A preview lists the
  result note by note; Apply fit writes it.
  Call `open({text, noteCount, scope, apply, clear, fitCount, fit})` (bind:this): `text` starts the box, `noteCount` is how many
  notes the text can fill, `scope` says which notes (shown under the box), `apply(text)` runs on Apply, `clear()` on Clear lyrics,
  `fitCount` is the notes of the whole channel and `fit(text)` returns the preview {rows, summary, extras, apply} (no fitCount: no Fit button).
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {syllableCount} from "../audio/voice/lyricText.js";

  let modal, box = $state();
  let text = $state(""), noteCount = $state(0), scope = $state(""), fitCount = $state(0), plan = $state(null);
  let onapply = () => {}, onclear = () => {};
  let onfit = $state(null);

  /** Query. The syllable count of the text, or the message of the problem in it (a phoneme token that is not a sound). */
  const counted = $derived.by(() => {
    try { return {syllables: syllableCount(text)}; } catch (error) { return {error: error.message}; }
  });
  const status = $derived(counted.error ? counted.error
    : !text.trim() ? `Type or paste lyrics. Apply fills ${scope}${fitCount ? `; Fit lyrics spreads them over all ${fitCount} notes of the track` : ""}.`
    : counted.syllables > noteCount ? `${counted.syllables} syllables, ${noteCount} notes: ${counted.syllables - noteCount} will not fit`
    : `${counted.syllables} syllables on ${noteCount} notes${counted.syllables < noteCount ? `: ${noteCount - counted.syllables} notes keep their words` : ""}`);

  /**
   * Command. Show the dialog.
   *
   * @param {{text: string, noteCount: number, scope: string, apply: (text: string) => void, clear: () => void, fitCount?: number, fit?: (text: string) => object}} options
   */
  export function open(options) {
    text = options.text; noteCount = options.noteCount; scope = options.scope; onapply = options.apply; onclear = options.clear;
    fitCount = options.fitCount ?? 0; onfit = options.fit ?? null; plan = null;
    modal.open();
    box?.focus();
  }

  /** Command. Apply the text and close. A text with a bad token stays open (the message is on screen). */
  function apply(event) {
    event?.preventDefault();
    if (plan) return applyFit();
    if (counted.error) return;
    onapply(text);
    modal.close();
  }
  /** Command. Show what Fit lyrics would do with the text (nothing is written yet). */
  function fit() {
    if (counted.error || !text.trim()) return;
    plan = onfit(text);
  }
  /** Command. Write the previewed fit and close. */
  function applyFit() {
    plan.apply();
    modal.close();
  }
  /** Command. Remove the lyrics of the notes and close. */
  function clear() {
    onclear();
    modal.close();
  }
  /** Command. Ctrl+Enter applies. */
  function keydown(event) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) apply(event);
  }
</script>

<Modal bind:this={modal} title="Lyrics" class="wide">
  <form class="form" id="lyrics-form" onsubmit={apply}>
    {#if plan}
      <ol class="theme-toolbar framed area preview" aria-label="Fit preview">
        {#each plan.rows as row}
          <li class={row.kind}><span class="where">{row.position}</span><span class="pitch">{row.pitch}</span><span class="word">{row.lyric}</span>{#if row.kind === "extra"}<span class="flag">extra</span>{/if}</li>
        {/each}
      </ol>
      <p class="status" class:problem={plan.extras} role="status">{plan.summary}</p>
    {:else}
      <div class="theme-toolbar framed area">
        <textarea bind:this={box} bind:value={text} aria-label="Lyrics" placeholder="Paste a whole song here" spellcheck="false" onkeydown={keydown}></textarea>
      </div>
      <p class="status" class:problem={counted.error} role="status">{status}</p>
    {/if}
  </form>
  {#snippet start()}{#if plan}<button class="theme-control" type="button" onclick={() => { plan = null; }}>Back</button>{:else}<button class="theme-control" type="button" onclick={clear}>Clear lyrics</button>{/if}{/snippet}
  {#snippet actions()}
    {#if plan}
      <button class="theme-control primary" type="submit" form="lyrics-form">Apply fit</button>
    {:else}
      {#if onfit}<button class="theme-control" type="button" disabled={Boolean(counted.error) || !text.trim()} onclick={fit}>Fit lyrics</button>{/if}
      <button class="theme-control primary" type="submit" form="lyrics-form" disabled={Boolean(counted.error)}>Apply</button>
    {/if}
  {/snippet}
</Modal>

<style>
  .form { display: flex; flex-direction: column; gap: var(--space-large); }
  .area { height: calc(10 * var(--toolbar-height)); align-items: stretch; }
  textarea { flex: 1; min-width: var(--zero); resize: none; border: var(--zero); outline: none; background: transparent; padding: var(--text-inset); color: var(--text); font: inherit; line-height: 1.5; }
  .area:focus-within { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .status { margin: var(--zero); height: calc(var(--font-size-small) * 2); color: var(--muted); font-size: var(--font-size-small); }  /* reserved: the dialog does not jump while typing */
  .status.problem { color: var(--color-error); }
  .preview { flex-direction: column; align-items: stretch; margin: var(--zero); padding: var(--zero); list-style: none; overflow-y: auto; }
  .preview li { display: grid; grid-template-columns: calc(var(--toolbar-height) * 2) calc(var(--toolbar-height) * 1.2) 1fr auto; gap: var(--space-large); padding: var(--text-inset); align-items: baseline; }
  .where, .pitch { color: var(--muted); font-size: var(--font-size-small); }
  .hold .word { color: var(--muted); }
  .extra .word, .flag { color: var(--color-error); }
</style>
