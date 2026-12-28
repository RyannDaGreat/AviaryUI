<!--
  DevicesDialog: change the camera or microphone during a call. The new device replaces the old one for everyone.
-->
<script>
  import Modal from '../aviary/svelte/Modal.svelte';
  import Dropdown from '../aviary/svelte/Dropdown.svelte';
  import {call, changeDevice} from '../lib/call.svelte.js';
  import {listDevices} from '../lib/media.js';
  import {report, ui} from '../lib/ui.svelte.js';

  let modal = $state(), cameras = $state([]), microphones = $state([]);

  $effect(() => {
    if (ui.devicesOpen && modal) { modal.open(); listDevices().then(devices => { cameras = devices.cameras; microphones = devices.microphones; }).catch(report); }
  });

  /** Command. Switches one device; a failure (a blocked or busy device) goes to the status bar. */
  const pick = (kind, id) => changeDevice(kind, id).catch(error => report(error.message));
</script>

<Modal bind:this={modal} title="Devices" class="fit" cancel="Close" onclose={() => { ui.devicesOpen = false; }}>
  <div class="devices">
    <div class="theme-toolbar framed attached">
      <span class="bar-label joined-control sq-3">Camera</span>
      <div class="bar-slot sq-6"><Dropdown items={cameras} value={call.cameraId} onchange={id => pick('video', id)} placeholder={call.demo === 'solo' ? 'Demo camera' : call.hasCamera ? 'Camera' : 'No camera'} ariaLabel="Camera" /></div>
    </div>
    <div class="theme-toolbar framed attached">
      <span class="bar-label joined-control sq-3">Microphone</span>
      <div class="bar-slot sq-6"><Dropdown items={microphones} value={call.micId} onchange={id => pick('audio', id)} placeholder={call.demo === 'solo' ? 'Demo microphone' : call.hasMic ? 'Microphone' : 'No microphone'} ariaLabel="Microphone" /></div>
    </div>
  </div>
</Modal>

<style>
  .devices { display: flex; flex-direction: column; }
</style>
