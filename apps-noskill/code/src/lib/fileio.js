import {
  project,
  ui,
  handleBox,
  serialize,
  parseProject,
  openProject,
  markSaved,
  toast,
  addFile,
  validateFileName,
} from './state.svelte.js';
import { languageOf } from './highlight.js';

const MAX_BYTES = 5 * 1024 * 1024;

export function directAccess() {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext === true &&
    typeof window.showSaveFilePicker === 'function' &&
    typeof window.showOpenFilePicker === 'function'
  );
}

/** Human readable description of how save/load works in this browser/context. */
export function storageInfo() {
  if (directAccess()) return { direct: true, label: 'Direct file access', detail: 'Files are saved straight to the location you choose.' };
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return {
      direct: false,
      label: 'Download mode (insecure http)',
      detail:
        'This page is served over plain http from a non-local address, which browsers treat as not secure, so the File System Access API is disabled. Save downloads a file and Open uses a file picker. Use https:// or http://localhost to enable direct saving.',
    };
  }
  return {
    direct: false,
    label: 'Download mode',
    detail: 'This browser does not support the File System Access API, so Save downloads a file and Open uses a file picker.',
  };
}

export function sanitizeBase(name) {
  return (name || 'untitled').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'untitled';
}

function downloadText(text, filename, mime) {
  const blob = new Blob([text], { type: mime || 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 2000);
}

function isAbort(e) {
  return e && (e.name === 'AbortError' || e.code === 20);
}

/**
 * Save text either with the File System Access API or as a download.
 * Returns {ok, cancelled, handle, label}
 */
async function saveText({ text, suggestedName, mime, ext, desc, handle, forcePicker }) {
  if (directAccess()) {
    try {
      let h = forcePicker ? null : handle;
      if (h) {
        try {
          const w = await h.createWritable();
          await w.write(text);
          await w.close();
          return { ok: true, handle: h, label: h.name };
        } catch (e) {
          if (isAbort(e)) return { ok: false, cancelled: true };
          h = null; // permission lost etc.: ask again
        }
      }
      h = await window.showSaveFilePicker({
        suggestedName,
        types: [{ description: desc, accept: { [mime]: [ext] } }],
      });
      const w = await h.createWritable();
      await w.write(text);
      await w.close();
      return { ok: true, handle: h, label: h.name };
    } catch (e) {
      if (isAbort(e)) return { ok: false, cancelled: true };
      toast(`Direct save failed (${e.message || e.name}). Downloading a copy instead.`, 'warn', 6000);
      // fall through to download
    }
  }
  try {
    downloadText(text, suggestedName, mime);
    return { ok: true, handle: null, label: suggestedName, downloaded: true };
  } catch (e) {
    toast('Could not create the download: ' + (e.message || e), 'error', 7000);
    return { ok: false };
  }
}

export async function saveProject({ as = false } = {}) {
  const base = sanitizeBase(project.name);
  const res = await saveText({
    text: JSON.stringify(serialize(), null, 2),
    suggestedName: base + '.penguin.json',
    mime: 'application/json',
    ext: '.json',
    desc: 'Penguin Code project',
    handle: handleBox.handle,
    forcePicker: as,
  });
  if (res.cancelled) {
    toast('Save cancelled', 'info', 1800);
    return false;
  }
  if (!res.ok) return false;
  handleBox.handle = res.handle;
  markSaved(res.label);
  if (res.downloaded) toast(`Saved “${res.label}” to your browser's download folder. Use File → Open project to load it again.`, 'ok', 5500);
  else toast(`Saved to ${res.label}`, 'ok', 2500);
  return true;
}

export async function exportHtml(htmlText) {
  const res = await saveText({
    text: htmlText,
    suggestedName: sanitizeBase(project.name) + '.html',
    mime: 'text/html',
    ext: '.html',
    desc: 'Web page',
    handle: null,
    forcePicker: true,
  });
  if (res.cancelled) toast('Export cancelled', 'info', 1800);
  else if (res.ok) toast(`Exported single-file page “${res.label}”`, 'ok', 3000);
}

export async function downloadCurrentFile(file) {
  const res = await saveText({
    text: file.content,
    suggestedName: file.name,
    mime: 'text/plain',
    ext: '.' + (file.name.split('.').pop() || 'txt'),
    desc: 'Source file',
    handle: null,
    forcePicker: true,
  });
  if (res.cancelled) toast('Cancelled', 'info', 1800);
  else if (res.ok) toast(`Saved “${res.label}”`, 'ok', 2500);
}

// ---------- loading ----------
async function readFileObject(file) {
  if (file.size > MAX_BYTES) throw new Error(`“${file.name}” is larger than 5 MB.`);
  return { name: file.name, text: await file.text() };
}

function pickViaInput(accept, multiple) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.style.display = 'none';
    input.setAttribute('data-testid', 'file-input');
    input.id = 'pc-file-input';
    document.body.appendChild(input);
    const done = (files) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => done(Array.from(input.files || [])));
    input.addEventListener('cancel', () => done([]));
    input.click();
  });
}

/** mode: 'project' (open a .json project) or 'import' (add source files). */
export async function openFromDisk(mode) {
  const accept = mode === 'project' ? '.json,application/json' : '.html,.htm,.css,.js,.mjs,.json,.md,.txt,.svg';
  let picked = [];
  let handle = null;
  try {
    if (directAccess()) {
      const hs = await window.showOpenFilePicker({
        multiple: mode !== 'project',
        types: [
          mode === 'project'
            ? { description: 'Penguin Code project', accept: { 'application/json': ['.json'] } }
            : { description: 'Source files', accept: { 'text/plain': ['.html', '.htm', '.css', '.js', '.mjs', '.json', '.md', '.txt', '.svg'] } },
        ],
      });
      for (const h of hs) picked.push(await h.getFile());
      handle = hs.length === 1 ? hs[0] : null;
    } else {
      picked = await pickViaInput(accept, mode !== 'project');
    }
  } catch (e) {
    if (isAbort(e)) return;
    toast('Could not open the file: ' + (e.message || e), 'error', 6000);
    return;
  }
  if (!picked.length) return;
  await handleFiles(picked, mode, handle);
}

/** Shared by pickers and drag&drop. */
export async function handleFiles(fileObjs, mode = 'auto', handle = null) {
  const items = [];
  for (const f of fileObjs) {
    try {
      items.push(await readFileObject(f));
    } catch (e) {
      toast(e.message || String(e), 'error', 6000);
    }
  }
  if (!items.length) return;

  // A single .json that looks like a project opens as a project.
  if (items.length === 1 && (mode === 'project' || mode === 'auto') && /\.json$/i.test(items[0].name)) {
    try {
      const data = parseProject(JSON.parse(items[0].text));
      openProject(data, { handle, fileLabel: items[0].name, clean: true });
      toast(`Opened project “${data.name}” from ${items[0].name}`, 'ok', 3000);
      ui.start = false;
      return;
    } catch (e) {
      if (mode === 'project') {
        toast(`“${items[0].name}” is not a valid Penguin Code project: ${e.message}`, 'error', 7000);
        return;
      }
    }
  }
  importItems(items);
}

function importItems(items) {
  let added = 0;
  let last = '';
  for (const it of items) {
    let name = it.name;
    if (languageOf(name) === 'text' && !/\.(txt|svg|md)$/i.test(name)) {
      toast(`Skipped “${name}”: unsupported file type.`, 'warn', 5000);
      continue;
    }
    if (it.text.includes('\u0000')) {
      toast(`Skipped “${name}”: it looks like a binary file.`, 'warn', 5000);
      continue;
    }
    // resolve name clashes: "a.js" -> "a-2.js"
    let n = 2;
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    while (validateFileName(name)) {
      if (n > 99) break;
      name = `${stem}-${n++}${ext}`;
    }
    if (!addFile(name, it.text)) {
      added++;
      last = name;
    }
  }
  if (added) {
    toast(`Imported ${added} file${added > 1 ? 's' : ''}${last ? ' (now editing ' + last + ')' : ''}`, 'ok', 3500);
    ui.start = false;
  } else if (!items.length) {
    toast('Nothing was imported.', 'warn');
  }
}
