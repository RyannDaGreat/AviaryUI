<script>
  import { onMount } from 'svelte';
  import { Editor } from './lib/editor.js';
  import { createLevel, cloneLevel, serializeLevel, serializePack, parseAnyFile, validateLevel, deserializeLevel } from './lib/level.js';
  import { DEMOS, buildDemo, buildCampaign } from './lib/demos.js';
  import { saveJSON, openJSON, fsAccessInfo, lsGet, lsSet, slug } from './lib/storage.js';
  import { toast, askConfirm, confirmState } from './lib/ui.svelte.js';
  import { playMusic, stopMusic, sfx, initAudio } from './lib/audio.js';
  import Start from './components/Start.svelte';
  import EditorView from './components/Editor.svelte';
  import Play from './components/Play.svelte';
  import LevelDialog from './components/LevelDialog.svelte';
  import HelpDialog from './components/HelpDialog.svelte';
  import AboutDialog from './components/AboutDialog.svelte';
  import LibraryDialog from './components/LibraryDialog.svelte';
  import PackDialog from './components/PackDialog.svelte';
  import Toasts from './components/Toasts.svelte';
  import Modal from './components/Modal.svelte';

  let screen = $state('start'); // start | editor | play
  let editor = $state.raw(null);
  let playCfg = $state.raw(null);
  let dialog = $state(null);
  let finale = $state(null);
  let hasAutosave = $state(!!lsGet('penguin.autosave', null));
  let dragOver = $state(false);

  // ---- pack (campaign) -------------------------------------------------
  let pack = null;
  let packCustom = $state(false);
  let packNonce = $state(0);
  function getPack() {
    if (!pack) {
      const saved = lsGet('penguin.pack', null);
      if (saved) { try { pack = parsePackSaved(saved); packCustom = true; } catch (e) { pack = null; } }
      if (!pack) pack = buildCampaign();
    }
    return pack;
  }
  function parsePackSaved(o) { return parseAnyFile(JSON.stringify(o)).pack; }
  function persistPack() {
    packCustom = true;
    if (!lsSet('penguin.pack', serializePack(pack))) toast('Could not keep your pack changes in browser storage (full?). Use "Save pack file" to keep them.', 'warn', 7000);
  }

  // ---- editor lifecycle -------------------------------------------------
  function enterEditor(level) {
    if (!editor) editor = new Editor(level); else editor.setLevel(level);
    screen = 'editor'; stopMusic();
  }
  async function confirmDiscard() {
    if (!editor || !editor.dirty || screen === 'start') return true;
    const r = await askConfirm('Unsaved changes', 'The current level has changes that are not saved to a file. Replace it anyway?', [
      { label: 'Cancel', value: 'cancel' }, { label: 'Save first', value: 'save' }, { label: 'Discard', value: 'discard', kind: 'danger' }]);
    if (r === 'cancel' || r === false) return false;
    if (r === 'save') { const ok = await saveLevel(); return ok; }
    return true;
  }
  async function openInEditor(level) {
    if (!(await confirmDiscard())) return;
    dialog = null; enterEditor(level);
  }
  function startNew() { dialog = 'new'; }
  function continueEditing() {
    const saved = lsGet('penguin.autosave', null);
    try { enterEditor(deserializeLevel(saved)); toast('Restored your last session', 'good'); }
    catch (e) { toast('Could not restore the autosaved level: ' + e.message, 'error'); hasAutosave = false; }
  }

  // ---- files ------------------------------------------------------------------
  async function saveLevel(forceAs) {
    if (!editor) return false;
    const lv = editor.level;
    const probs = validateLevel(lv);
    const r = await saveJSON(serializeLevel(lv), slug(lv.name) + '.penguin-level.json');
    if (r.cancelled) return false;
    if (!r.ok) { toast('Saving failed: ' + (r.error || 'unknown error'), 'error', 7000); return false; }
    editor.dirty = false; editor.touch();
    if (r.method === 'picker') toast('Saved “' + r.name + '”.', 'good');
    else toast('Downloaded “' + r.name + '” — look in your browser’s Downloads folder. (' + (fsAccessInfo().available ? '' : 'Native save dialogs need https:// or localhost and a supporting browser.') + ')', 'good', 8000);
    if (r.warning) toast(r.warning, 'warn', 6000);
    if (probs.length) toast('Note: ' + probs.join(' '), 'warn', 5000);
    return true;
  }
  async function importText(text, name) {
    try {
      const r = parseAnyFile(text);
      if (r.kind === 'pack') {
        pack = r.pack; persistPack(); packNonce++; toast('Loaded pack “' + pack.name + '” with ' + pack.levels.length + ' levels.', 'good');
        dialog = 'pack';
      } else {
        if (!(await confirmDiscard())) return;
        dialog = null; enterEditor(r.level); toast('Opened “' + r.level.name + '”.', 'good');
        editor.dirty = false;
      }
    } catch (e) { toast('Could not open ' + (name || 'that file') + ': ' + e.message, 'error', 8000); }
  }
  async function openFile() {
    const r = await openJSON();
    if (r.cancelled) return;
    if (!r.ok) { toast('Could not read the file: ' + (r.error || 'unknown error'), 'error'); return; }
    await importText(r.text, r.name);
  }
  async function savePack() {
    const p = getPack();
    const r = await saveJSON(serializePack(p), slug(p.name) + '.penguin-pack.json');
    if (r.cancelled) return;
    if (!r.ok) toast('Saving failed: ' + (r.error || 'unknown'), 'error'); else toast(r.method === 'picker' ? 'Saved pack “' + r.name + '”.' : 'Downloaded pack “' + r.name + '” to your Downloads folder.', 'good', 6000);
  }
  async function onDrop(e) {
    e.preventDefault(); dragOver = false;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    try { await importText(await f.text(), f.name); } catch (err) { toast('Could not read ' + f.name + ': ' + err.message, 'error'); }
  }

  // ---- play ---------------------------------------------------------------------
  let nonce = 0;
  function playTest(startAt) {
    if (!editor) return;
    const lv = editor.level;
    const probs = validateLevel(lv);
    if (probs.some((p) => p.includes('goal'))) toast('Tip: add an Igloo goal so the level can be finished.', 'warn', 4000);
    initAudio();
    playCfg = { level: cloneLevel(lv), startAt: startAt && startAt.x >= 0 ? { x: startAt.x, y: startAt.y } : null, mode: 'test', title: lv.name, nonce: ++nonce };
    screen = 'play';
  }
  function playDemo(id) {
    initAudio();
    const lv = buildDemo(id);
    playCfg = { level: lv, startAt: null, mode: 'single', title: lv.name, nonce: ++nonce, back: 'start' };
    screen = 'play';
  }
  function editDemo(id) { openInEditor(buildDemo(id)); }
  function startCampaign(index = 0) {
    initAudio();
    dialog = null;
    const p = getPack();
    const lv = cloneLevel(p.levels[index]);
    playCfg = {
      level: lv, startAt: null, mode: 'campaign', title: `${index + 1}/${p.levels.length} · ${lv.name}`, nonce: ++nonce,
      campaign: { index, total: p.levels.length, carry: { score: 0, coins: 0 }, last: index === p.levels.length - 1, totals: { deaths: 0, time: 0, stars: 0 } }, back: screen === 'editor' ? 'editor' : 'start',
    };
    screen = 'play';
  }
  function nextLevel(result) {
    const c = playCfg.campaign;
    const totals = { deaths: c.totals.deaths + result.stats.deaths, time: c.totals.time + result.stats.time, stars: c.totals.stars + result.stars };
    if (c.last) {
      finale = { name: getPack().name, score: result.stats.score, coins: result.stats.coins, ...totals, levels: c.total };
      screen = playCfg.back === 'editor' ? 'editor' : 'start'; playCfg = null;
      playMusic('victory'); sfx('extra');
      return;
    }
    const idx = c.index + 1;
    const lv = cloneLevel(getPack().levels[idx]);
    playCfg = {
      level: lv, startAt: null, mode: 'campaign', title: `${idx + 1}/${c.total} · ${lv.name}`, nonce: ++nonce, back: playCfg.back,
      campaign: { index: idx, total: c.total, carry: { score: result.stats.score, coins: result.stats.coins }, last: idx === c.total - 1, totals },
    };
  }
  function exitPlay(reason) {
    const back = playCfg && (playCfg.mode === 'test' ? 'editor' : playCfg.back || 'start');
    playCfg = null; screen = back === 'editor' && editor ? 'editor' : 'start';
    if (screen === 'start') playMusic('title');
  }

  // ---- editor actions -------------------------------------------------------------
  const actions = {
    demos: DEMOS,
    newLevel: () => (dialog = 'new'),
    open: openFile,
    save: () => saveLevel(),
    saveAs: () => saveLevel(true),
    library: () => (dialog = 'library'),
    pack: () => (dialog = 'pack'),
    home: async () => { if (editor && editor.dirty && screen === 'editor') { if (!(await confirmDiscardHome())) return; } screen = 'start'; hasAutosave = !!lsGet('penguin.autosave', null); playMusic('title'); },
    settings: () => (dialog = 'settings'),
    help: () => (dialog = 'help'),
    about: () => (dialog = 'about'),
    play: (s) => playTest(s),
    loadDemo: (id) => openInEditor(buildDemo(id)),
    campaign: () => startCampaign(0),
  };
  async function confirmDiscardHome() {
    return true; // work is autosaved in the browser, so leaving the editor never loses it
  }
  const startActions = {
    ...actions,
    continueEditing, playDemo, editDemo,
    newLevel: startNew,
    campaign: () => startCampaign(0),
  };

  onMount(() => {
    const bu = (e) => { if (editor && editor.dirty && screen === 'editor') { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', bu);
    const alt = (e) => { if (e.altKey && e.key.toLowerCase() === 'n' && screen !== 'play') { e.preventDefault(); startNew(); } };
    window.addEventListener('keydown', alt);
    return () => { window.removeEventListener('beforeunload', bu); window.removeEventListener('keydown', alt); };
  });
  $effect(() => { if (screen === 'start') { /* music handled by Start */ } });
  const blocked = $derived(!!dialog || confirmState.open || !!finale);
</script>

<svelte:window ondragover={(e) => { e.preventDefault(); dragOver = true; }} ondragleave={(e) => { if (!e.relatedTarget) dragOver = false; }} ondrop={onDrop} />

{#if screen === 'start'}
  <Start actions={startActions} {hasAutosave} />
{:else if screen === 'editor' && editor}
  <EditorView {editor} {actions} {blocked} />
{:else if screen === 'play' && playCfg}
  {#key playCfg.nonce}
    <Play level={playCfg.level} startAt={playCfg.startAt} mode={playCfg.mode} title={playCfg.title} campaign={playCfg.campaign}
      onexit={exitPlay} onnext={nextLevel} />
  {/key}
{/if}

{#if dialog === 'new'}
  <LevelDialog mode="new" onclose={() => (dialog = null)} onapply={async (p) => {
    const lv = createLevel({ name: p.name, author: p.author, theme: p.theme, w: p.w, h: p.h, backdrop: p.backdrop, music: p.music, parallax: p.parallax, timeLimit: p.timeLimit, gravity: p.gravity });
    dialog = null; await openInEditor(lv);
  }} />
{:else if dialog === 'settings' && editor}
  <LevelDialog mode="settings" level={editor.level} onclose={() => (dialog = null)} onapply={(p) => { editor.applySettings(p); dialog = null; toast('Level settings updated (Ctrl+Z to undo)', 'good', 2500); }} />
{:else if dialog === 'help'}
  <HelpDialog onclose={() => (dialog = null)} />
{:else if dialog === 'about'}
  <AboutDialog onclose={() => (dialog = null)} />
{:else if dialog === 'library'}
  <LibraryDialog currentLevel={editor ? editor.level : null} onopen={(lv) => openInEditor(lv)} onclose={() => (dialog = null)} />
{:else if dialog === 'pack'}
  {#key packNonce}
  <PackDialog pack={getPack()} isBuiltin={!packCustom} currentLevel={editor ? editor.level : null}
    onchange={persistPack} onplay={(i) => startCampaign(i)} onedit={(lv) => openInEditor(cloneLevel(lv))}
    onsave={savePack} onload={openFile}
    onreset={async () => { const ok = await askConfirm('Reset campaign', 'Replace the pack with the built-in Penguin Parade campaign?'); if (ok) { pack = buildCampaign(); packCustom = false; packNonce++; try { localStorage.removeItem('penguin.pack'); } catch (e) { /* ignore */ } dialog = null; setTimeout(() => (dialog = 'pack'), 0); } }}
    onclose={() => (dialog = null)} />
  {/key}
{/if}

{#if finale}
  <Modal title="Campaign complete!" onclose={() => { finale = null; playMusic('title'); }} width={460} testid="finale">
    <div class="fin">
      <div class="big title-font">🐧 You did it!</div>
      <p>You finished <b>{finale.name}</b> ({finale.levels} levels).</p>
      <table><tbody>
        <tr><td>Total score</td><td>{finale.score}</td></tr>
        <tr><td>Deaths</td><td>{finale.deaths}</td></tr>
        <tr><td>Stars</td><td>{finale.stars} / {finale.levels * 3}</td></tr>
        <tr><td>Time</td><td>{Math.floor(finale.time / 60)}:{String(Math.floor(finale.time % 60)).padStart(2, '0')}</td></tr>
      </tbody></table>
      <div class="row" style="justify-content:center; margin-top:14px"><button class="btn primary" onclick={() => { finale = null; playMusic('title'); }}>Back to menu</button></div>
    </div>
  </Modal>
{/if}

{#if dragOver}<div class="drop">Drop a level or pack file to open it</div>{/if}
<Toasts />

<style>
  .fin { text-align: center; } .big { font-size: 30px; color: #ffe27a; margin-bottom: 8px; }
  table { margin: 0 auto; font-size: 17px; border-collapse: collapse; } td { padding: 4px 14px; text-align: left; } td:last-child { text-align: right; font-weight: 800; color: var(--accent2); }
  .drop { position: fixed; inset: 0; z-index: 200; background: rgba(10, 30, 80, .8); display: grid; place-items: center; font-size: 28px; font-weight: 800; border: 4px dashed var(--accent); pointer-events: none; }
</style>
