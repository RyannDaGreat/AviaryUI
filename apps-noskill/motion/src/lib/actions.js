import { S, setProject, toast, newProject } from './store.svelte.js';
import { DEMOS } from './demos.js';
import { clearMediaStore } from './fileio.js';
import { ensureSynthStore, loadMediaAudio } from './media.js';
import { player } from './engine.js';

export async function openDemo(id) {
  const d = DEMOS.find((x) => x.id === id);
  if (!d) return;
  S.busy = `Building “${d.name}”…`;
  await new Promise((r) => setTimeout(r, 30));
  try {
    player.pause();
    clearMediaStore();
    player.comp && player.comp.dispose();
    const proj = d.build();
    for (const m of proj.media) if (m.synth) ensureSynthStore(m);
    setProject(proj, null);
    S.startScreen = false;
    S.demoId = id;
    S.leftTab = 'media';
    S.rightTab = 'clip';
    S.zoom = Math.max(14, Math.min(120, 900 / Math.max(6, proj.clips.reduce((m, c) => Math.max(m, c.start + c.dur), 0))));
    player.resize();
    player.requestRender();
    // synthesize the soundtrack in the background so waveforms appear
    for (const m of proj.media) if (m.synth) loadMediaAudio(m.id, m);
    toast(`Loaded demo “${d.name}” — press Space to play`, 'ok', 3000);
  } catch (e) {
    console.error(e);
    toast('Could not build demo: ' + e.message, 'error');
  } finally {
    S.busy = null;
  }
}

export function startNew() {
  player.pause();
  clearMediaStore();
  newProject();
  player.resize();
  player.requestRender();
}
