<!--
  Lobby: the start screen. Left: join a room by name, the three guided demos, and recent rooms. Right: how it works and
  what this browser can do (camera needs https or localhost; recording and blur need support).
-->
<script>
  import SplitPane from '../aviary/svelte/SplitPane.svelte';
  import {isNarrow} from '../lib/viewport.svelte.js';
  import KeyCombo from '../aviary/svelte/KeyCombo.svelte';
  import {commands} from '../lib/app-commands.js';
  import {blurSupported, capabilities, INSECURE_MESSAGE} from '../lib/media.js';
  import {recordingType} from '../lib/recorder.js';
  import {randomRoomName, removeRecent, ui} from '../lib/ui.svelte.js';
  import {openPrejoin, startDemoRoom, startSolo, startTwoTabs} from '../lib/flow.svelte.js';

  const SPLIT_RATIO = 0.6;
  const can = capabilities();
  let splits = $state([SPLIT_RATIO]), roomName = $state(ui.room);
  const demos = [
    {id: 'solo', icon: 'mdi:penguin', name: 'Solo preview', text: 'Four drawn penguins talk, chat, raise hands, react and share a screen. Needs no camera and no network.', start: startSolo},
    {id: 'room', icon: 'mdi:account-group-outline', name: 'Demo room', text: 'The real call in the open room "penguin-demo". Anyone who opens it can see you.', start: startDemoRoom},
    {id: 'tabs', icon: 'mdi:tab-plus', name: 'Two tabs', text: 'A fresh room and a guide. It opens a second tab and ticks off what works.', start: startTwoTabs},
  ];
  const abilities = $derived([
    {name: 'Calls with other people', ok: can.calls, yes: 'Ready', no: 'Needs https or localhost'},
    {name: 'Camera and microphone', ok: can.camera, yes: 'Ready', no: 'Needs https or localhost'},
    {name: 'Screen sharing', ok: can.screen, yes: 'Ready', no: 'Needs https or localhost'},
    {name: 'Recording to WebM', ok: recordingType() !== null, yes: 'Ready', no: 'Not supported'},
    {name: 'Background blur', ok: blurSupported(), yes: 'Ready', no: 'Not supported'},
  ]);

  const shortcuts = $derived(commands.palette({view: 'call'}).filter(command => command.keys));

  /** Command. Goes to the pre-join screen for the typed room. */
  function join(event) {
    event.preventDefault();
    openPrejoin(roomName);
  }
</script>

<div class="stage">
  <SplitPane orientation={isNarrow() ? 'vertical' : 'horizontal'} bind:splits snapFrom="end">
    {#snippet children(index)}
      {#if index === 0}
        <section class="column" aria-label="Start a call">
          <form class="theme-toolbar" onsubmit={join}>
            <label class="bar-label joined-control sq-2" for="room-name">Room</label>
            <div class="bar-field"><input id="room-name" bind:value={roomName} placeholder="Room name" autocomplete="off" /></div>
            <button class="theme-control icon-button sq-1" type="button" aria-label="Random name" title="Random" onclick={() => { roomName = randomRoomName(); }}><iconify-icon icon="mdi:dice-5-outline"></iconify-icon></button>
            <button class="theme-control bar-primary sq-3" type="submit" disabled={!roomName.trim() || !can.calls} title={can.calls ? '' : 'Needs https'}>Join</button>
          </form>
          <div class="theme-toolbar"><span class="bar-label">Demos</span></div>
          <div class="list">
            {#each demos as demo (demo.id)}
              <button class="entry theme-control" type="button" data-demo={demo.id} onclick={demo.start} disabled={demo.id !== 'solo' && !can.calls}>
                <span class="mark"><iconify-icon icon={demo.icon}></iconify-icon></span>
                <span class="entry-text"><span class="entry-name">{demo.name}</span><span class="entry-note">{demo.text}</span></span>
                <span class="mark"><iconify-icon icon="mdi:chevron-right"></iconify-icon></span>
              </button>
            {/each}
          </div>
          <div class="theme-toolbar"><span class="bar-label">Recent rooms</span></div>
          <div class="list recent" aria-label="Recent rooms">
            {#each ui.recent as room (room)}
              <div class="recent-row">
                <button class="entry-recent theme-control" type="button" onclick={() => openPrejoin(room)}><iconify-icon icon="mdi:history"></iconify-icon><span class="entry-name">{room}</span></button>
                <button class="theme-control icon-button sq-1" type="button" aria-label="Forget {room}" title="Forget" onclick={() => removeRecent(room)}><iconify-icon icon="mdi:close"></iconify-icon></button>
              </div>
            {:else}
              <p class="empty">Rooms you join show up here.</p>
            {/each}
          </div>
        </section>
      {:else}
        <aside class="column info" aria-label="About Penguin Call">
          <div class="theme-toolbar"><span class="bar-label">How it works</span></div>
          <ol class="steps">
            <li>Pick a room name, or press the dice. Send the page link to your friends.</li>
            <li>Your browser finds theirs through public relays, then talks to them directly. No account, and no server of ours carries your video.</li>
            <li>Chat, recordings and saved chats stay on your computer.</li>
          </ol>
          <div class="theme-toolbar"><span class="bar-label">This browser</span></div>
          <ul class="abilities">
            {#each abilities as ability (ability.name)}
              <li class:bad={!ability.ok}><iconify-icon icon={ability.ok ? 'mdi:check-circle-outline' : 'mdi:alert-circle-outline'}></iconify-icon><span class="what">{ability.name}</span><span class="state">{ability.ok ? ability.yes : ability.no}</span></li>
            {/each}
          </ul>
          {#if !can.calls}<p class="warning"><iconify-icon icon="mdi:lock-open-alert-outline"></iconify-icon><span>{INSECURE_MESSAGE}</span></p>{/if}
          <div class="theme-toolbar"><span class="bar-label">Keys in a call</span></div>
          <ul class="abilities keys">
            {#each shortcuts as command}
              <li><span class="what">{command.label}</span><KeyCombo keys={command.keys} /></li>
            {/each}
          </ul>
        </aside>
      {/if}
    {/snippet}
  </SplitPane>
</div>

<style>
  .column { display: flex; flex-direction: column; height: var(--full); background: var(--panel); overflow-y: auto; }
  .column > * { flex: none; }
  .list { display: flex; flex-direction: column; }
  .entry { display: flex; align-items: center; width: var(--full); min-height: calc(2 * var(--toolbar-step) + var(--line-width)); padding: var(--zero); text-align: left; text-transform: none; border: var(--zero); border-bottom: var(--line-width) solid var(--line); gap: var(--zero); }
  .entry:hover:not(:disabled) { background: var(--hover); }
  .entry:disabled { cursor: default; }
  .entry:disabled :is(.entry-name, .mark) { opacity: var(--disabled-ink); }
  .mark { flex: none; width: var(--toolbar-height); display: grid; place-items: center; color: var(--accent); }
  .mark:last-child { color: var(--muted); }
  .entry-text { flex: 1; min-width: var(--zero); display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-small) var(--zero); }
  .entry-name { font-family: var(--font-label); font-size: var(--font-size-normal); letter-spacing: var(--letter-spacing); text-transform: uppercase; }  /* a name: the label treatment */
  .entry-note { color: var(--muted); font-size: var(--font-size-small); letter-spacing: normal; white-space: normal; }
  .recent-row { display: flex; align-items: stretch; height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); }
  .entry-recent { flex: 1; min-width: var(--zero); display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--text-inset); border: var(--zero); text-transform: none; text-align: left; }
  .entry-recent .entry-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .recent-row > .icon-button { border: var(--zero); border-left: var(--line-width) solid var(--line); }
  .empty { margin: var(--zero); padding: var(--space-medium) var(--space-large); color: var(--muted); font-size: var(--font-size-small); }
  .steps { margin: var(--zero); padding: var(--space-medium) var(--space-large) var(--space-medium) calc(var(--space-large) + var(--toolbar-height) / 2); display: flex; flex-direction: column; gap: var(--space-medium); }
  .abilities { list-style: none; margin: var(--zero); padding: var(--zero); }
  .abilities li { display: flex; align-items: center; gap: var(--space-small); height: var(--toolbar-height); padding: var(--zero) var(--space-large); border-bottom: var(--line-width) solid var(--line); color: var(--accent); }
  .abilities li.bad { color: var(--color-error); }
  .keys li { height: var(--row-height); color: var(--text); }
  .what { flex: 1; color: var(--text); }
  .state { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); }
  .warning { display: flex; gap: var(--space-small); margin: var(--zero); padding: var(--space-medium) var(--space-large); font-size: var(--font-size-small); }
  .warning iconify-icon { flex: none; color: var(--color-error); }
</style>
