// File-related user actions (save/load catalogue, receipts) with clear feedback.
import { saveFile, openTextFile, fileEnv } from './files.js';
import { app, toast, toastError, catalogueToFile, parseCatalogueFile, mergeStores, getStore } from './state.svelte.js';
import { receiptText, receiptHTML } from './commerce.js';

function savedToast(what, res) {
  if (!res) return toast('Save cancelled. Nothing was written.');
  if (res.method === 'picker') return toast(`Saved ${what} to “${res.name}”.`, { kind: 'ok' });
  const env = fileEnv();
  toast(
    `${what} downloaded as “${res.name}” (check your Downloads folder).` +
      (env.secure ? '' : ' This page is on plain http, so the Save As picker is unavailable.'),
    { kind: 'ok', link: { label: 'Download again', href: res.url, download: res.name }, timeout: 12000 },
  );
}

export async function saveCatalogue(storeId = null) {
  try {
    const json = catalogueToFile(storeId);
    const s = storeId ? getStore(storeId) : null;
    const name = s ? `penguin-store-${s.id}.json` : 'penguin-store-catalogue.json';
    const res = await saveFile({ name, data: json, mime: 'application/json', description: 'Penguin Store catalogue', ext: '.json' });
    savedToast(s ? `the ${s.name} catalogue` : 'the catalogue', res);
    return res;
  } catch (e) {
    toastError('Could not save the catalogue: ' + (e && e.message ? e.message : e));
  }
}

export async function loadCatalogueFromFile() {
  try {
    const f = await openTextFile({ accept: ['.json'], description: 'Penguin Store catalogue', mime: 'application/json' });
    if (!f) return toast('Load cancelled.');
    return loadCatalogueText(f.text, f.name);
  } catch (e) {
    toastError('Could not load the file: ' + (e && e.message ? e.message : e));
  }
}

export function loadCatalogueText(text, name = 'file') {
  try {
    const parsed = parseCatalogueFile(text);
    const r = mergeStores(parsed.stores);
    toast(
      `Loaded “${name}”: ${parsed.stores.length} store${parsed.stores.length > 1 ? 's' : ''} (${r.added} added, ${r.replaced} replaced). You can undo this.`,
      { kind: 'ok', timeout: 6000 },
    );
    return parsed;
  } catch (e) {
    toastError(e.message);
  }
}

export async function downloadReceipt(order, kind = 'txt') {
  try {
    const html = kind === 'html';
    const res = await saveFile({
      name: `penguin-store-receipt-${order.id}.${html ? 'html' : 'txt'}`,
      data: html ? receiptHTML(order) : receiptText(order),
      mime: html ? 'text/html' : 'text/plain',
      description: 'Demo receipt',
      ext: html ? '.html' : '.txt',
    });
    savedToast('the demo receipt', res);
  } catch (e) {
    toastError('Could not save the receipt: ' + (e && e.message ? e.message : e));
  }
}

export { app };
