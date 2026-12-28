<!--
  ReviewPanel — a pane that slides in over the right of the desk: comment threads (reply, resolve, delete) and tracked
  changes (accept or reject one, or all). The page moves over to make room. A click on a card selects its text.
-->
<script>
  import {slide} from "../lib/motion.js";
  import {commands} from "../lib/commands.js";
  import {ed, ui, getEditor, getPageView, openDialog} from "../lib/state.svelte.js";
  import {collectComments, collectChanges, updateComment, deleteComment, resolveChanges} from "../lib/editor/review.js";
  import {squares} from "../aviary/bar/squares.js";

  let {context} = $props();
  let tab = $state("comments");
  let drafts = $state({});  // reply text per thread id
  const QUOTE_CHARS = 80;   // how much of the commented text a card quotes

  const comments = $derived((void ed.tick, ui.review && getEditor() ? collectComments(getEditor().state.doc) : []));
  const changes = $derived((void ed.tick, ui.review && getEditor() ? collectChanges(getEditor().state.doc) : []));
  const open = $derived(comments.filter(thread => !thread.resolved));
  const resolved = $derived(comments.filter(thread => thread.resolved));

  /** Pure function. A short date and time. @example when("2026-03-05T14:30:00Z") // "Mar 5, 2:30 PM" (in the viewer's zone) */
  const when = iso => new Date(iso).toLocaleString(undefined, {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"});
  /** Pure function. A quote cut to a card's length. @example clip("a".repeat(100)).endsWith("…") // true */
  const clip = text => text.length > QUOTE_CHARS ? `${text.slice(0, QUOTE_CHARS)}…` : text;

  /** Command. Selects the text a comment or change belongs to and scrolls it into view. */
  function show(range, id = null) {
    ui.activeComment = id;
    getEditor().chain().focus().setTextSelection({from: range.from, to: range.to}).run();
    getPageView().reveal(range.from);
  }
  /** Command. Adds a reply to a thread. */
  function reply(thread) {
    const text = (drafts[thread.id] ?? "").trim();
    if (!text) return;
    updateComment(getEditor(), thread.id, old => ({...old, replies: [...old.replies, {author: ui.author, date: new Date().toISOString(), text}]}));
    drafts[thread.id] = "";
  }
</script>

{#snippet card(thread)}
  <article class="card" class:active={ui.activeComment === thread.id} class:resolved={thread.resolved}>
    <button class="quote" type="button" onclick={() => show(thread, thread.id)} aria-label="Go to comment text">
      <span class="who">{thread.author}</span><span class="date">{when(thread.date)}</span>
      <span class="quoted">{clip(thread.quote)}</span>
    </button>
    <p class="body">{thread.text}</p>
    {#each thread.replies as item}
      <p class="body reply"><span class="who">{item.author}</span> <span class="date">{when(item.date)}</span><br />{item.text}</p>
    {/each}
    {#if !thread.resolved}
      <label class="reply-field"><input placeholder="Reply" aria-label="Reply to {thread.author}" bind:value={drafts[thread.id]} onkeydown={event => { if (event.key === "Enter") reply(thread); }} /></label>
    {/if}
    <div class="theme-toolbar actions" aria-label="Comment actions">
      <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => updateComment(getEditor(), thread.id, old => ({...old, resolved: !old.resolved}))}>{thread.resolved ? "Reopen" : "Resolve"}</button>
      <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => deleteComment(getEditor(), thread.id)}>Delete</button>
    </div>
  </article>
{/snippet}

{#if ui.review}
<aside class="panel right open" transition:slide={{side: 1}} aria-label="Comments and changes">
  <div class="theme-toolbar framed" aria-label="Review bar">
    <button class="theme-control theme-tab" type="button" class:active={tab === "comments"} aria-pressed={tab === "comments"} use:squares={{min: 3}} onclick={() => tab = "comments"}>Comments {comments.length || ""}</button>
    <button class="theme-control theme-tab" type="button" class:active={tab === "changes"} aria-pressed={tab === "changes"} use:squares={{min: 3}} onclick={() => tab = "changes"}>Changes {changes.length || ""}</button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Close review" onclick={() => ui.review = false}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
  </div>
  <div class="list app-scroll">
    {#if tab === "comments"}
      {#each open as thread (thread.id)}{@render card(thread)}{/each}
      {#each resolved as thread (thread.id)}{@render card(thread)}{/each}
      {#if !comments.length}<p class="empty">Select some text and press Ctrl+Alt+M to comment on it.</p>{/if}
    {:else}
      {#each changes as change (change.id + change.from)}
        <article class="card change">
          <button class="quote" type="button" onclick={() => show(change)} aria-label="Go to change">
            <span class="kind" class:ins={change.type === "insertion"}><iconify-icon icon={change.type === "insertion" ? "mdi:plus" : "mdi:minus"}></iconify-icon></span>
            <span class="who">{change.author}</span><span class="date">{when(change.date)}</span>
            <span class="quoted" class:struck={change.type === "deletion"}>{clip(change.text)}</span>
          </button>
          <div class="theme-toolbar actions" aria-label="Change actions">
            <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => resolveChanges(getEditor(), [change], true)}>Accept</button>
            <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => resolveChanges(getEditor(), [change], false)}>Reject</button>
          </div>
        </article>
      {/each}
      {#if !changes.length}<p class="empty">{ui.track ? "Tracking is on. Your edits appear here." : "Tracking is off. Turn it on in the Review menu and your edits appear here."}</p>{/if}
    {/if}
  </div>
  <div class="theme-toolbar framed foot" aria-label="Review actions">
    <button class="theme-control" type="button" class:active={ui.track} aria-pressed={ui.track} use:squares={{min: 3}} onclick={() => commands.run("review.track", context)}>Track</button>
    <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!changes.length} onclick={() => commands.run("review.acceptAll", context)}>Accept all</button>
    <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!changes.length} onclick={() => commands.run("review.rejectAll", context)}>Reject all</button>
    <div class="bar-fill"></div>
    <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!context.hasSelection} onclick={() => openDialog("comment")}>Comment</button>
  </div>
</aside>
{/if}

<style>
  .list { flex: 1; min-height: var(--zero); overflow-y: auto; }
  .card { padding: var(--space-medium) var(--text-inset) var(--zero); border-bottom: var(--line-width) solid var(--line); }
  .card.active { background: var(--selection); }
  .card.resolved { opacity: 0.6; }  /* a resolved thread recedes but stays readable */
  .quote { display: block; width: var(--full); padding: var(--zero); border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  .who { font-weight: 700; margin-right: var(--space-small); }
  .date { color: var(--muted); font-size: var(--font-size-small); }
  .quoted { display: block; margin-top: var(--space-small); padding-left: var(--space-small); border-left: calc(var(--line-width) * 3) solid var(--comment-mark); color: var(--muted); }
  .quoted.struck { text-decoration: line-through; border-left-color: var(--delete-ink); }
  .kind { display: inline-grid; place-items: center; width: var(--icon-size); color: var(--delete-ink); }
  .kind.ins { color: var(--insert-ink); }
  .body { margin: var(--space-small) var(--zero) var(--zero); overflow-wrap: anywhere; }
  .reply { padding-left: var(--space-small); }
  .reply-field { display: flex; margin: var(--space-small) calc(-1 * var(--text-inset)) var(--zero); border-top: var(--line-width) solid var(--line); }
  .reply-field input { flex: 1; min-width: var(--zero); height: calc(var(--toolbar-height) * 3 / 4); border: 0; outline: none; background: transparent; padding: var(--zero) var(--text-inset); }
  .reply-field:focus-within { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .actions { margin: var(--space-medium) calc(-1 * var(--text-inset)) var(--zero); }
  .empty { margin: var(--zero); padding: var(--space-medium) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
</style>
