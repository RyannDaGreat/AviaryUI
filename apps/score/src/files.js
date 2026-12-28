/**
 * Files: save and open projects, import and export MusicXML and MIDI, and export PDF, PNG, SVG and WAV.
 * The File System Access API is used where it exists (a secure context in Chromium); everywhere else (plain http, Firefox,
 * Safari) saving is a download and opening is a file picker, so every feature works in every browser.
 */
import {store} from './store.svelte.js';
import {view} from './view.js';
import {scoreToMusicXML} from './model/musicxml-write.js';
import {musicXMLToScore} from './model/musicxml-read.js';
import {midiToScore, scoreToMidi} from './model/midi-convert.js';
import {renderWav} from './player.js';

const PROJECT_FORMAT = 'penguin-score';
const PROJECT_VERSION = 1;
const PROJECT_EXTENSION = '.pscore.json';
const PNG_SCALE = 2;  // pixels per SVG pixel in a PNG export: sharp on a screen without huge files
const PDF_POINTS_PER_PX = 0.75;  // CSS pixels are 1/96 inch, PDF points 1/72 inch
const PICKER_TYPES = [{description: 'Scores', accept: {'application/json': ['.json'], 'application/xml': ['.xml', '.musicxml'], 'application/vnd.recordare.musicxml': ['.mxl'], 'audio/midi': ['.mid', '.midi']}}];

let projectHandle = null;  // the file chosen with the File System Access API, so Save writes in place

/** Query. Whether the File System Access pickers exist here (they need a secure context). */
export const hasFilePickers = () => typeof window.showSaveFilePicker === 'function' && window.isSecureContext;

/**
 * Command. Hand bytes to the user as a download.
 * @param {string} name
 * @param {Blob|Uint8Array|string} data
 * @param {string} [type]
 */
export function download(name, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], {type});
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url));
}

/** Pure function. A safe file name stem from the score title. */
export function stem() {
  return (store.score.meta.title || store.fileName || 'score').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'score';
}

/** Command. Write a file: through a picker when there is one, else by download. `pick` false reuses the open file. */
async function writeFile(name, data, type, {pick = true, types} = {}) {
  if (hasFilePickers() && (pick || !projectHandle)) {
    const handle = await window.showSaveFilePicker({suggestedName: name, types});
    const stream = await handle.createWritable();
    await stream.write(data);
    await stream.close();
    return handle;
  }
  download(name, data, type);
  return null;
}

/** Command. Save the project (Save As when `asNew` or when no file was chosen yet). */
export async function saveProject(asNew = false) {
  const text = JSON.stringify({format: PROJECT_FORMAT, version: PROJECT_VERSION, score: store.score}, null, 1);
  const name = stem() + PROJECT_EXTENSION;
  try {
    if (hasFilePickers() && projectHandle && !asNew) {
      const stream = await projectHandle.createWritable();
      await stream.write(text);
      await stream.close();
    } else {
      const handle = await writeFile(name, text, 'application/json', {types: [{description: 'Penguin Score project', accept: {'application/json': [PROJECT_EXTENSION]}}]});
      if (handle) projectHandle = handle;
    }
    store.dirty = false;
    store.say(hasFilePickers() ? `Saved ${name}` : `Downloaded ${name}`);
  } catch (error) {
    if (error.name !== 'AbortError') { store.say(`Could not save: ${error.message}`, true); console.error(error); }  // closing the picker is not an error
  }
}

/** Command. Choose a file and open it. */
export async function openFile() {
  if (hasFilePickers()) {
    try {
      const [handle] = await window.showOpenFilePicker({types: PICKER_TYPES});
      const file = await handle.getFile();
      await importFile(file);
      projectHandle = file.name.endsWith(PROJECT_EXTENSION) ? handle : null;
    } catch (error) {
      if (error.name !== 'AbortError') { store.say(`Could not open: ${error.message}`, true); console.error(error); }
    }
    return;
  }
  const input = Object.assign(document.createElement('input'), {type: 'file', accept: '.json,.xml,.musicxml,.mxl,.mid,.midi'});
  input.addEventListener('change', () => { if (input.files[0]) importFile(input.files[0]); });
  input.click();
}

/** Command. Read a file the user chose or dropped, and load it by what it is. Errors go to the status line. */
export async function importFile(file) {
  store.busy = `Opening ${file.name}`;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const {score, warnings, name} = await parseBytes(file.name, bytes);
    store.load(score, name, !file.name.endsWith(PROJECT_EXTENSION));
    projectHandle = null;
    store.say(warnings.length ? `Opened ${file.name} with notes: ${warnings.slice(0, 2).join('; ')}` : `Opened ${file.name}`);
  } catch (error) {
    store.say(`Could not open ${file.name}: ${error.message}`, true);
    console.error(error);
  } finally {
    store.busy = '';
  }
}

/**
 * Command (reads). Bytes of a file -> score, by sniffing the content.
 * @param {string} fileName
 * @param {Uint8Array} bytes
 * @returns {Promise<{score: object, warnings: string[], name: string}>}
 */
export async function parseBytes(fileName, bytes) {
  const name = fileName.replace(/\.(pscore\.json|json|musicxml|xml|mxl|mid|midi)$/i, '');
  const head = String.fromCharCode(...bytes.slice(0, 4));
  if (head === 'MThd') return {...midiToScore(bytes), name};
  if (head.startsWith('PK')) {
    const text = await readMxl(bytes);
    return {...musicXMLToScore(text), name};
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  if (text.trimStart().startsWith('{')) {
    const data = JSON.parse(text);
    if (data.format !== PROJECT_FORMAT) throw new Error('This JSON file is not a Penguin Score project');
    return {score: data.score, warnings: [], name};
  }
  return {...musicXMLToScore(text), name};
}

/** Command (reads). The MusicXML text inside a compressed .mxl file. */
async function readMxl(bytes) {
  const {default: JSZip} = await import('jszip');
  const zip = await JSZip.loadAsync(bytes);
  const container = zip.file('META-INF/container.xml');
  let path = null;
  if (container) path = /full-path="([^"]+)"/.exec(await container.async('string'))?.[1] ?? null;
  path ??= Object.keys(zip.files).find(file => /\.(xml|musicxml)$/i.test(file) && !file.startsWith('META-INF'));
  if (!path || !zip.file(path)) throw new Error('This .mxl file holds no MusicXML score');
  return zip.file(path).async('string');
}

// ---------------------------------------------------------------- exports

/** Command. Export MusicXML (plain or compressed) for the whole score or the part on view. */
export async function exportMusicXML(compressed = false) {
  const xml = scoreToMusicXML(store.score, store.partView === null ? {} : {partIndices: [store.partView]});
  if (!compressed) return download(`${stem()}.musicxml`, xml, 'application/xml');
  const {default: JSZip} = await import('jszip');
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?><container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>');
  zip.file('score.xml', xml);
  download(`${stem()}.mxl`, await zip.generateAsync({type: 'blob', compression: 'DEFLATE'}), 'application/vnd.recordare.musicxml');
}

/** Command. Export a standard MIDI file. */
export function exportMidi() {
  download(`${stem()}.mid`, scoreToMidi(store.score), 'audio/midi');
}

/** Command. Export audio as a WAV file. Renders offline, which takes a few seconds for a long score. */
export async function exportWav() {
  store.busy = 'Rendering audio';
  try {
    const wav = await renderWav(store.score);
    download(`${stem()}.wav`, wav, 'audio/wav');
    store.say(`Exported ${stem()}.wav`);
  } catch (error) {
    store.say(`Could not render audio: ${error.message}`, true);
    console.error(error);
  } finally {
    store.busy = '';
  }
}

/** Command. Make sure the pages are engraved for the current score, and return them. */
async function currentPages() {
  await view.flush();
  if (!view.pages.length) throw new Error('The score has not been engraved yet');
  return view.pages;
}

/** Command. Export SVG: one file, or a zip with one SVG per page. */
export async function exportSvg() {
  try {
    const pages = await currentPages();
    if (pages.length === 1) return download(`${stem()}.svg`, pages[0].svg, 'image/svg+xml');
    const {default: JSZip} = await import('jszip');
    const zip = new JSZip();
    pages.forEach((page, i) => zip.file(`${stem()}-${i + 1}.svg`, page.svg));
    download(`${stem()}-svg.zip`, await zip.generateAsync({type: 'blob'}), 'application/zip');
  } catch (error) { store.say(`Could not export SVG: ${error.message}`, true); console.error(error); }
}

/** Command (async). Draw a page's SVG onto a canvas and return PNG bytes. */
async function pageToPng(page, background) {
  const url = URL.createObjectURL(new Blob([page.svg], {type: 'image/svg+xml'}));
  try {
    const image = await new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('The browser could not draw the page image')); img.src = url; });
    const canvas = Object.assign(document.createElement('canvas'), {width: page.width * PNG_SCALE, height: page.height * PNG_SCALE});
    const context = canvas.getContext('2d');
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Command. Export PNG: one file, or a zip with one PNG per page. The paper is white (an export is for printing and sharing). */
export async function exportPng() {
  store.busy = 'Making PNG';
  try {
    const pages = await currentPages();
    const white = '#ffffff';
    const blobs = [];
    for (const page of pages) blobs.push(await pageToPng(withInk(page), white));
    if (blobs.length === 1) return download(`${stem()}.png`, blobs[0], 'image/png');
    const {default: JSZip} = await import('jszip');
    const zip = new JSZip();
    blobs.forEach((blob, i) => zip.file(`${stem()}-${i + 1}.png`, blob));
    download(`${stem()}-png.zip`, await zip.generateAsync({type: 'blob'}), 'application/zip');
  } catch (error) { store.say(`Could not export PNG: ${error.message}`, true); console.error(error); } finally { store.busy = ''; }
}

/** Pure function. A page whose drawing is black on a transparent background (an SVG file has no CSS `color`, so ink must be explicit). */
function withInk(page) {
  const black = '#000000';
  return {...page, svg: page.svg.replace('<svg ', `<svg color="${black}" fill="${black}" stroke="${black}" `)};
}

/** Command. Export PDF (vector). One page per engraved page. */
export async function exportPdf() {
  store.busy = 'Making PDF';
  try {
    const pages = await currentPages();
    const [{jsPDF}, {svg2pdf}] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
    const first = pages[0];
    const pdf = new jsPDF({unit: 'pt', format: [first.width * PDF_POINTS_PER_PX, first.height * PDF_POINTS_PER_PX], orientation: first.width > first.height ? 'landscape' : 'portrait'});
    const holder = Object.assign(document.createElement('div'), {style: 'position:fixed;left:-99999px;top:0'});
    document.body.append(holder);
    try {
      for (let i = 0; i < pages.length; i++) {
        if (i > 0) pdf.addPage([pages[i].width * PDF_POINTS_PER_PX, pages[i].height * PDF_POINTS_PER_PX]);
        holder.innerHTML = withInk(pages[i]).svg;
        await svg2pdf(holder.firstElementChild, pdf, {x: 0, y: 0, width: pages[i].width * PDF_POINTS_PER_PX, height: pages[i].height * PDF_POINTS_PER_PX});
      }
    } finally { holder.remove(); }
    download(`${stem()}.pdf`, pdf.output('blob'), 'application/pdf');
  } catch (error) { store.say(`Could not export PDF: ${error.message}`, true); console.error(error); } finally { store.busy = ''; }
}

/** Command. Export every part as its own PDF in one zip (part extraction). */
export async function exportPartsZip() {
  store.busy = 'Making parts';
  const keep = store.partView;
  try {
    const {default: JSZip} = await import('jszip');
    const [{jsPDF}, {svg2pdf}] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
    const zip = new JSZip();
    for (let part = 0; part < store.score.parts.length; part++) {
      store.partView = part;
      const pages = await currentPages();
      const pdf = new jsPDF({unit: 'pt', format: [pages[0].width * PDF_POINTS_PER_PX, pages[0].height * PDF_POINTS_PER_PX]});
      const holder = Object.assign(document.createElement('div'), {style: 'position:fixed;left:-99999px;top:0'});
      document.body.append(holder);
      try {
        for (let i = 0; i < pages.length; i++) {
          if (i > 0) pdf.addPage([pages[i].width * PDF_POINTS_PER_PX, pages[i].height * PDF_POINTS_PER_PX]);
          holder.innerHTML = withInk(pages[i]).svg;
          await svg2pdf(holder.firstElementChild, pdf, {x: 0, y: 0, width: pages[i].width * PDF_POINTS_PER_PX, height: pages[i].height * PDF_POINTS_PER_PX});
        }
      } finally { holder.remove(); }
      zip.file(`${stem()} - ${store.score.parts[part].name}.pdf`, pdf.output('arraybuffer'));
    }
    download(`${stem()}-parts.zip`, await zip.generateAsync({type: 'blob'}), 'application/zip');
  } catch (error) { store.say(`Could not export parts: ${error.message}`, true); console.error(error); } finally { store.partView = keep; store.busy = ''; }
}
