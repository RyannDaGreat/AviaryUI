<script>
  import { onMount } from 'svelte'
  import { app, importImageFile, toast, loadDeckObject, pasteClip, curSlide, endEdit } from './lib/store.svelte.js'
  import { handleKey } from './lib/actions.js'
  import { openFileObject } from './lib/files.js'
  import StartScreen from './components/StartScreen.svelte'
  import Editor from './components/Editor.svelte'
  import Show from './components/Show.svelte'
  import Presenter from './components/Presenter.svelte'
  import Overlays from './components/Overlays.svelte'
  import PrintView from './components/PrintView.svelte'

  const audience = new URLSearchParams(location.search).get('show') === '1'
  let waiting = $state(audience)

  onMount(() => {
    if (audience) {
      // audience window: ask the presenter window for the deck, then run a remote-controlled show
      let bc
      try { bc = new BroadcastChannel('penguin-slides-show') } catch { toast('This browser cannot sync windows (BroadcastChannel missing).', 'error'); return }
      bc.onmessage = (e) => {
        if (e.data?.t === 'deck') {
          loadDeckObject(e.data.deck, e.data.name)
          app.mode = 'show'; app.show.remote = true; waiting = false
          bc.close()
        }
      }
      bc.postMessage({ t: 'hello' })
      const iv = setInterval(() => { if (waiting) bc.postMessage({ t: 'hello' }); else clearInterval(iv) }, 1500)
    }
    window.__ps = { app, loadDeckObject } // handy for debugging / automated tests
  })

  async function onPaste(e) {
    if (app.mode !== 'edit' || e.target.closest?.('input,textarea,[contenteditable=true]')) return
    const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'))
    if (files.length) {
      e.preventDefault()
      for (const f of files) { try { await importImageFile(f) } catch (err) { toast(err.message, 'error') } }
      return
    }
    e.preventDefault()
    if (!pasteClip()) toast('Nothing to paste.', 'info', 1800)
  }
  async function onImgInput(e) {
    for (const f of [...e.target.files]) { try { await importImageFile(f) } catch (err) { toast(err.message, 'error', 5000) } }
    e.target.value = ''
  }
  async function onOpenInput(e) {
    const f = e.target.files[0]
    if (f) await openFileObject(f)
    e.target.value = ''
  }
  function beforeUnload(e) { if (app.dirty && app.mode !== 'start') { e.preventDefault(); e.returnValue = '' } }
</script>

<svelte:window onkeydown={handleKey} onpaste={onPaste} onbeforeunload={beforeUnload} onerror={(e) => toast('Unexpected error: ' + e.message, 'error', 6000)} onunhandledrejection={(e) => toast('Unexpected error: ' + (e.reason?.message || e.reason), 'error', 6000)} />

<input id="img-input" type="file" accept="image/*" multiple hidden onchange={onImgInput} />
<input id="open-input" type="file" accept=".pslides,.json,application/json" hidden onchange={onOpenInput} />

{#if waiting}
  <div style="position:fixed;inset:0;background:#0c1626;color:#cbd5e6;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;font-size:18px" data-testid="audience-wait">
    <b style="font-size:24px">Penguin Slides — audience window</b>
    Waiting for the presenter window…<br /><span style="font-size:13px;color:#8aa0c0">Open this window from Presenter view → “Open audience window”.</span>
  </div>
{:else if app.mode === 'start'}
  <StartScreen />
{:else if app.mode === 'edit'}
  <Editor />
{:else if app.mode === 'show'}
  <Show remote={app.show.remote} />
{:else if app.mode === 'presenter'}
  <Presenter />
{/if}

{#if app.deck && app.mode !== 'start'}<PrintView />{/if}
<Overlays />
