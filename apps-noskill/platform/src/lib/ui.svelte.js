// Small shared UI state: toasts, confirm dialog, audio settings.
import { lsGet, lsSet } from './storage.js';
import { setVolumes, getVolumes } from './audio.js';

export const toasts = $state([]);
let tid = 1;
export function toast(msg, kind = 'info', ms = 4200) {
  const id = tid++;
  toasts.push({ id, msg, kind });
  setTimeout(() => { const i = toasts.findIndex((t) => t.id === id); if (i >= 0) toasts.splice(i, 1); }, ms);
}
export function dismissToast(id) { const i = toasts.findIndex((t) => t.id === id); if (i >= 0) toasts.splice(i, 1); }

export const confirmState = $state({ open: false, title: '', message: '', buttons: [] });
let confirmResolve = null;
// buttons: [{label, value, kind}]
export function askConfirm(title, message, buttons) {
  confirmState.title = title; confirmState.message = message;
  confirmState.buttons = buttons || [{ label: 'Cancel', value: false }, { label: 'OK', value: true, kind: 'primary' }];
  confirmState.open = true;
  return new Promise((res) => { confirmResolve = res; });
}
export function answerConfirm(v) { confirmState.open = false; if (confirmResolve) { confirmResolve(v); confirmResolve = null; } }

const saved = lsGet('penguin.audio', { music: 0.5, sfx: 0.7, muted: false });
export const audioSettings = $state({ music: saved.music ?? 0.5, sfx: saved.sfx ?? 0.7, muted: !!saved.muted });
export function applyAudioSettings() {
  setVolumes({ music: audioSettings.music, sfx: audioSettings.sfx, muted: audioSettings.muted });
  lsSet('penguin.audio', { music: audioSettings.music, sfx: audioSettings.sfx, muted: audioSettings.muted });
}
applyAudioSettings();

export const prefs = $state(lsGet('penguin.prefs', { grid: true, dim: true, paths: true, backdrop: true, minimap: true }));
export function savePrefs() { lsSet('penguin.prefs', { ...prefs }); }
