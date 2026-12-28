<script>
  import { S, addClipFromMedia, addSceneClip, addTitleClip, addSynthClip, addSolidClip, addAdjustClip, addEffectToSelection, applyLook, selClip, setTransition, toast, env, edit } from '../lib/store.svelte.js';
  import { SCENE_LIST } from '../lib/gen/scenes.js';
  import { MUSIC } from '../lib/gen/music.js';
  import { renderMusic } from '../lib/gen/music.js';
  import { sceneThumb, titleThumb, videoThumb, imageThumb } from '../lib/media.js';
  import { TITLE_PRESETS, defaultTitle } from '../lib/titles.js';
  import { EFFECTS, EFFECT_CATS, LOOKS } from '../lib/effects.js';
  import { TRANSITIONS } from '../lib/project.js';
  import { importDialog } from '../lib/fileio.js';
  import { player } from '../lib/engine.js';
  import { fmtDur } from '../lib/util.js';
  import Icon from './Icon.svelte';

  const tabs = [
    ['media', 'Media', 'folder'], ['scenes', 'Scenes', 'sparkle'], ['titles', 'Titles', 'title'], ['audio', 'Audio', 'music'], ['fx', 'Effects', 'fx'], ['trans', 'Transitions', 'transition'],
  ];
  let thumbs = $state({});
  let playing = $state(null);
  let sceneCat = $state('All');

  $effect(() => {
    for (const m of S.project.media) {
      if (thumbs[m.id] !== undefined) continue;
      thumbs[m.id] = '';
      if (m.kind === 'video') videoThumb(m.id).then((u) => (thumbs[m.id] = u));
      else if (m.kind === 'image') imageThumb(m.id).then((u) => (thumbs[m.id] = u));
    }
  });

  function dragStart(e, kind, id) {
    e.dataTransfer.setData('application/x-pm', JSON.stringify({ kind, id }));
    e.dataTransfer.effectAllowed = 'copy';
  }

  async function audition(id) {
    if (playing === id) { player.audio.stopAudition(); playing = null; return; }
    try {
      const buf = await renderMusic(id);
      const node = await player.audio.audition(buf);
      playing = id;
      if (node) node.onended = () => { if (playing === id) playing = null; };
    } catch (e) { toast('Audio preview failed: ' + e.message, 'error'); }
  }

  const cats = $derived(['All', ...new Set(SCENE_LIST.map((s) => s.category))]);
  const scenes = $derived(SCENE_LIST.filter((s) => sceneCat === 'All' || s.category === sceneCat));
  const titleList = Object.entries(TITLE_PRESETS);

  function trans(id, e) {
    const c = selClip();
    if (!c) return toast('Select a clip first (or drag a transition onto a clip)', 'warn');
    if (c.type === 'audio') return toast('Transitions apply to visual clips', 'warn');
    setTransition(c.id, e.shiftKey ? 'out' : 'in', id, 0.8);
    toast(`${e.shiftKey ? 'Out' : 'In'} transition: ${TRANSITIONS.find((t) => t[0] === id)[1]}`, 'ok', 1400);
  }
</script>

<div class="bin">
  <div class="tabs" role="tablist">
    {#each tabs as [id, label, icon]}
      <button role="tab" aria-selected={S.leftTab === id} title={label} onclick={() => (S.leftTab = id)} class={[{ on: S.leftTab === id }]}><Icon name={icon} size={14} /><span>{label}</span></button>
    {/each}
  </div>
  <div class="content">
    {#if S.leftTab === 'media'}
      <div class="actions">
        <button class="primary" onclick={importDialog}><Icon name="import" size={13} /> Import media</button>
        <button onclick={() => (S.dialog = 'webcam')}><Icon name="webcam" size={13} /> Record</button>
      </div>
      <div class="actions sm">
        <button onclick={() => addSolidClip()} title="Add a solid colour layer"><Icon name="plus" size={11} /> Solid</button>
        <button onclick={() => addAdjustClip()} title="Add an adjustment layer (effects apply to everything below)"><Icon name="layers" size={11} /> Adjustment layer</button>
      </div>
      {#if !S.project.media.length}
        <div class="empty">
          <Icon name="film" size={30} />
          <p><b>Drop video, audio or image files here</b> or use Import. Everything stays on your computer.</p>
          <p class="dim">No media? Use the <b>Scenes</b>, <b>Titles</b> and <b>Audio</b> tabs — they generate footage and music right in the browser.</p>
        </div>
      {/if}
      <div class="list">
        {#each S.project.media as m (m.id)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="item" draggable="true" ondragstart={(e) => dragStart(e, 'media', m.id)} ondblclick={() => addClipFromMedia(m.id)} title="Double-click or drag to the timeline">
            <div class="th" style={thumbs[m.id] ? `background-image:url(${thumbs[m.id]})` : ''}>
              {#if !thumbs[m.id]}<Icon name={m.kind === 'audio' ? 'music' : m.kind === 'image' ? 'image' : 'film'} size={20} />{/if}
            </div>
            <div class="meta"><div class="nm">{m.name}</div><div class="dim sub">{m.kind}{m.w ? ` · ${m.w}×${m.h}` : ''}{m.dur ? ` · ${fmtDur(m.dur)}` : ''}</div></div>
            <button class="icon ghost" aria-label="Add to timeline" title="Add at playhead" onclick={() => addClipFromMedia(m.id)}><Icon name="plus" size={14} /></button>
          </div>
        {/each}
      </div>
    {:else if S.leftTab === 'scenes'}
      <div class="chips">{#each cats as c}<button class={['chip', { on: sceneCat === c }]} onclick={() => (sceneCat = c)}>{c}</button>{/each}</div>
      <p class="hint dim">Procedurally generated footage — drag onto the timeline.</p>
      <div class="grid">
        {#each scenes as sc (sc.id)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="card" draggable="true" ondragstart={(e) => dragStart(e, 'scene', sc.id)} ondblclick={() => addSceneClip(sc.id)} title="{sc.name} — double-click to add">
            <div class={['cth', { chk: sc.transparent }]} style="background-image:url({sceneThumb(sc.id, null, 1.4)})"></div>
            <div class="cn">{sc.name}</div>
          </div>
        {/each}
      </div>
    {:else if S.leftTab === 'titles'}
      <p class="hint dim">Animated titles — drag onto a video track or double-click to add at the playhead.</p>
      <div class="grid">
        {#each titleList as [id, pr] (id)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="card" draggable="true" ondragstart={(e) => dragStart(e, 'title', id)} ondblclick={() => addTitleClip(id)} title={pr.name}>
            <div class="cth" style="background-image:url({titleThumb({ ...defaultTitle(), ...pr.t, size: pr.t.size * 1.0 })})"></div>
            <div class="cn">{pr.name}</div>
          </div>
        {/each}
      </div>
    {:else if S.leftTab === 'audio'}
      <p class="hint dim">Music and sound effects synthesised in your browser. ▶ to preview, drag to an audio track.</p>
      <div class="list">
        {#each MUSIC as m (m.id)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="item" draggable="true" ondragstart={(e) => dragStart(e, 'synth', m.id)} ondblclick={() => addSynthClip(m.id)}>
            <button class="icon" aria-label={playing === m.id ? 'Stop preview' : 'Preview ' + m.name} onclick={() => audition(m.id)}><Icon name={playing === m.id ? 'pause' : 'play'} size={13} /></button>
            <div class="meta"><div class="nm">{m.name}</div><div class="dim sub">{m.kind === 'sfx' ? 'SFX' : 'Music'} · {fmtDur(m.duration)}{m.bpm ? ` · ${m.bpm} bpm` : ''}</div></div>
            <button class="icon ghost" aria-label="Add to timeline" title="Add at playhead" onclick={() => addSynthClip(m.id)}><Icon name="plus" size={14} /></button>
          </div>
        {/each}
      </div>
    {:else if S.leftTab === 'fx'}
      <div class="panel-title pt">Colour looks</div>
      <p class="hint dim">One-click grades for the selected clip.</p>
      <div class="list">
        {#each Object.entries(LOOKS) as [id, l] (id)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="item slim" draggable="true" ondragstart={(e) => dragStart(e, 'look', id)} ondblclick={() => applyLook(id)}>
            <div class="meta"><div class="nm">{l.name}</div><div class="dim sub">{l.desc}</div></div>
            <button class="icon ghost" aria-label="Apply {l.name}" title="Apply to selected clip" onclick={() => applyLook(id)}><Icon name="wand" size={14} /></button>
          </div>
        {/each}
      </div>
      {#each EFFECT_CATS as cat}
        <div class="panel-title pt">{cat}</div>
        <div class="list">
          {#each Object.entries(EFFECTS).filter(([, d]) => d.cat === cat) as [id, d] (id)}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="item slim" draggable="true" ondragstart={(e) => dragStart(e, 'effect', id)} ondblclick={() => addEffectToSelection(id)}>
              <span class="fi"><Icon name={d.icon} size={15} /></span>
              <div class="meta"><div class="nm">{d.name}</div><div class="dim sub">{d.desc}</div></div>
              <button class="icon ghost" aria-label="Add {d.name}" title="Add to selected clip" onclick={() => addEffectToSelection(id)}><Icon name="plus" size={14} /></button>
            </div>
          {/each}
        </div>
      {/each}
    {:else if S.leftTab === 'trans'}
      <p class="hint dim">Click to set the <b>in</b> transition of the selected clip (Shift+click = <b>out</b>), or drag onto the left/right half of a clip. Overlap two clips on one track for a true cross-dissolve.</p>
      <div class="grid g3">
        {#each TRANSITIONS.filter((t) => t[0] !== 'none') as [id, name] (id)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="tcard" draggable="true" ondragstart={(e) => dragStart(e, 'transition', id)} onclick={(e) => trans(id, e)} role="button" tabindex="0" onkeydown={(e) => e.key === 'Enter' && trans(id, e)} title={name}>
            <div class="tprev t-{id}"><i></i></div>
            <div class="cn">{name}</div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .bin { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--bg1); }
  .tabs { display: grid; grid-template-columns: repeat(6, 1fr); background: var(--bg2); border-bottom: 1px solid var(--line); }
  .tabs button { flex-direction: column; gap: 1px; padding: 6px 0 5px; border: none; border-radius: 0; background: transparent; color: var(--dim); font-size: 10px; justify-content: center; border-bottom: 2px solid transparent; }
  .tabs button.on { color: var(--accent); border-bottom-color: var(--accent); background: var(--bg1); }
  .content { flex: 1; overflow-y: auto; padding: 8px; min-height: 0; }
  .actions { display: flex; gap: 6px; margin-bottom: 6px; }
  .actions button { flex: 1; justify-content: center; }
  .actions.sm button { font-size: 11px; padding: 3px 6px; }
  .empty { text-align: center; color: var(--dim); padding: 18px 8px; display: flex; flex-direction: column; align-items: center; gap: 4px; border: 1px dashed var(--line2); border-radius: 8px; margin: 10px 0; }
  .empty p { margin: 3px 0; line-height: 1.45; }
  .list { display: flex; flex-direction: column; gap: 4px; }
  .item { display: flex; align-items: center; gap: 8px; padding: 5px; background: var(--bg2); border: 1px solid var(--line); border-radius: 6px; cursor: grab; }
  .item:hover { border-color: var(--accent-d); background: var(--bg3); }
  .item.slim { padding: 5px 7px; }
  .th { width: 62px; height: 36px; flex: none; background: #0a101b center/cover; border-radius: 4px; display: flex; align-items: center; justify-content: center; color: var(--faint); }
  .meta { flex: 1; min-width: 0; }
  .nm { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sub { font-size: 10.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fi { color: var(--accent2); display: flex; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 7px; }
  .grid.g3 { grid-template-columns: repeat(3, 1fr); }
  .card { background: var(--bg2); border: 1px solid var(--line); border-radius: 7px; overflow: hidden; cursor: grab; }
  .card:hover { border-color: var(--accent); }
  .cth { aspect-ratio: 16/9; background: #0a101b center/cover; }
  .cth.chk { background-color: #1b2433; }
  .cn { padding: 4px 6px; font-size: 11px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hint { font-size: 11px; margin: 2px 2px 8px; line-height: 1.45; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
  .chip { padding: 2px 9px; border-radius: 11px; font-size: 11px; }
  .chip.on { background: var(--accent-d); border-color: var(--accent); color: #fff; }
  .pt { margin: 10px 0 5px; }
  .tcard { background: var(--bg2); border: 1px solid var(--line); border-radius: 7px; cursor: pointer; overflow: hidden; }
  .tcard:hover { border-color: var(--accent); }
  .tprev { position: relative; aspect-ratio: 16/10; background: linear-gradient(135deg, #2f6fd6, #1a3a7a); overflow: hidden; }
  .tprev i { position: absolute; inset: 0; background: linear-gradient(135deg, #ff9a3d, #d6458f); }
  .t-fade i { opacity: 0.5; } .t-dipBlack i { background: #000; opacity: 0.6; }
  .t-wipeR i { clip-path: inset(0 40% 0 0); } .t-wipeL i { clip-path: inset(0 0 0 40%); } .t-wipeU i { clip-path: inset(40% 0 0 0); } .t-wipeD i { clip-path: inset(0 0 40% 0); }
  .t-iris i { clip-path: circle(32%); } .t-clock i { clip-path: polygon(50% 50%, 50% 0, 100% 0, 100% 100%, 50% 100%); }
  .t-blinds i { background: repeating-linear-gradient(90deg, #ff9a3d 0 8px, transparent 8px 16px); }
  .t-pixel i { background: repeating-conic-gradient(#ff9a3d 0 25%, transparent 0 50%) 0 0/12px 12px; }
  .t-slideL i { transform: translateX(40%); } .t-slideR i { transform: translateX(-40%); } .t-slideU i { transform: translateY(40%); } .t-slideD i { transform: translateY(-40%); }
  .t-zoomIn i { transform: scale(0.6); } .t-zoomOut i { transform: scale(1.5); opacity: 0.6; } .t-spin i { transform: rotate(25deg) scale(0.7); } .t-blur i { filter: blur(4px); opacity: 0.8; }
</style>
