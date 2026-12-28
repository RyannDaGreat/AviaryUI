<!--
  SidePanel: Chat, People and (in the two-tab walkthrough) Guide, in one pane. The tab bar holds the tabs on the left and
  the transcript tools on the right: save as JSON, save as text, load.
-->
<script>
  import {call, loadTranscript, saveTranscript} from '../lib/call.svelte.js';
  import {ui} from '../lib/ui.svelte.js';
  import Chat from './Chat.svelte';
  import People from './People.svelte';
  import Guide from './Guide.svelte';

  let chat = $state();
  const tabs = $derived([
    {id: 'chat', label: call.unread ? `Chat ${call.unread}` : 'Chat'},
    {id: 'people', label: 'People'},
    ...(call.demo === 'tabs' ? [{id: 'guide', label: 'Guide'}] : []),
  ]);
  $effect(() => { if (ui.panelOpen && ui.panelTab === 'chat') call.unread = 0; });  // reading the chat clears the count

  /** Command. Moves the keyboard focus to the chat message field (does nothing when the chat tab is closed). */
  export const focusChat = () => chat?.focus();
</script>

<div class="panel">
  <div class="theme-toolbar" role="tablist" aria-label="Side panel">
    {#each tabs as tab (tab.id)}
      <button class="theme-control theme-tab sq-2" class:active={ui.panelTab === tab.id} role="tab" aria-selected={ui.panelTab === tab.id} type="button"
        onclick={() => { ui.panelTab = tab.id; }}>{tab.label}</button>
    {/each}
    <span class="bar-fill"></span>
    {#if ui.panelTab === 'chat'}
      <button class="theme-control icon-button sq-1" type="button" aria-label="Save chat as JSON" title="Save JSON" onclick={() => saveTranscript('json')}><iconify-icon icon="mdi:content-save"></iconify-icon></button>
      <button class="theme-control icon-button sq-1" type="button" aria-label="Save chat as text" title="Save text" onclick={() => saveTranscript('text')}><iconify-icon icon="mdi:text-box-outline"></iconify-icon></button>
      <button class="theme-control icon-button sq-1" type="button" aria-label="Load chat file" title="Load chat" onclick={() => loadTranscript()}><iconify-icon icon="mdi:folder-open"></iconify-icon></button>
    {/if}
    <button class="theme-control icon-button sq-1" type="button" aria-label="Close panel" title="Close" onclick={() => { ui.panelOpen = false; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  <div class="body" role="tabpanel">
    {#if ui.panelTab === 'chat'}<Chat bind:this={chat} />
    {:else if ui.panelTab === 'people'}<People />
    {:else}<Guide />{/if}
  </div>
</div>

<style>
  .panel { display: flex; flex-direction: column; height: var(--full); background: var(--panel); }
  .body { flex: 1; min-height: var(--zero); overflow-y: auto; }
</style>
