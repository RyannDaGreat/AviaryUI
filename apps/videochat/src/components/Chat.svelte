<!--
  Chat: the room's messages and the box to write one. Messages go to everyone in the room over the Trystero data channel.
  System lines (someone joined or left) are muted. A loaded transcript shows above the live messages, in the muted ink.
-->
<script>
  import {tick} from 'svelte';
  import {call, sendChat} from '../lib/call.svelte.js';
  import {formatTime} from '../lib/text.js';

  let draft = $state(''), list = $state(), field = $state();
  const MESSAGES_NEAR_END_PX = 80;  // the list follows new messages only if it was already at the end

  $effect(() => {
    call.messages.length;  // runs on every new message
    if (!list) return;
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < MESSAGES_NEAR_END_PX;
    if (atEnd) tick().then(() => { list.scrollTop = list.scrollHeight; });
  });

  /** Command. Sends the draft and keeps the focus in the box. */
  function submit(event) {
    event.preventDefault();
    sendChat(draft);
    draft = '';
    field.focus();
  }

  /** Command. Focuses the message box (the Chat command and a click on an empty list use it). */
  export const focus = () => field?.focus();
</script>

<div class="chat">
  {#if call.loadedFrom}<div class="loaded-note bar-text">Loaded from {call.loadedFrom}</div>{/if}
  <div class="messages" bind:this={list} role="log" aria-live="polite" aria-label="Messages">
    {#each call.messages as message (message.id)}
      {#if message.system}
        <p class="system">{message.text}</p>
      {:else}
        <article class="message" class:loaded={message.loaded}>
          <header><span class="who" class:self={message.self}>{message.self ? `${message.name} (you)` : message.name}</span><time>{formatTime(message.t)}</time></header>
          <p>{message.text}</p>
        </article>
      {/if}
    {:else}
      <p class="hint">No messages yet. Type below to say hello. Chat goes straight to the others in this room and is not stored anywhere.</p>
    {/each}
  </div>
  <form class="theme-toolbar" onsubmit={submit}>
    <div class="bar-field"><input bind:this={field} bind:value={draft} placeholder="Message" aria-label="Message" autocomplete="off" /></div>
    <button class="theme-control icon-button sq-1" type="submit" aria-label="Send" title="Send" disabled={!draft.trim()}><iconify-icon icon="mdi:send"></iconify-icon></button>
  </form>
</div>

<style>
  .chat { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); }
  .messages { flex: 1; min-height: var(--zero); overflow-y: auto; padding: var(--space-medium) var(--space-large); display: flex; flex-direction: column; gap: var(--space-medium); }
  .message header { display: flex; align-items: baseline; gap: var(--space-small); }
  .who { font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; color: var(--accent); }  /* a name: the label treatment */
  .who.self { color: var(--muted); }
  time { font-size: var(--font-size-small); color: var(--muted); font-family: var(--font-code); }
  .message p { margin: var(--zero); overflow-wrap: anywhere; white-space: pre-wrap; }
  .message.loaded p, .message.loaded .who { color: var(--muted); }
  .system, .hint { margin: var(--zero); font-size: var(--font-size-small); color: var(--muted); overflow-wrap: anywhere; }
  .loaded-note { border-bottom: var(--line-width) solid var(--line); height: var(--row-height); flex: none; }
</style>
