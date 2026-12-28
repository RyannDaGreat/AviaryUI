// Inserting things that come from the user's computer: pictures (picked, pasted or dropped) and the date.
import {Extension} from '@tiptap/core';
import {Plugin} from '@tiptap/pm/state';
import {PX_PER_INCH} from '../doc/page.js';
import {notify} from '../state.svelte.js';

/** Query. The natural size of an image given as a data URL. */
function imageSize(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({width: image.naturalWidth, height: image.naturalHeight});
    image.onerror = () => reject(new Error('The file is not a picture the browser can show'));
    image.src = src;
  });
}

/** Query. Reads a file as a data URL. */
function readDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Command (async). Inserts a picture file at the caret, scaled to fit the text column (never enlarged past its own size).
 *
 * @param {import('@tiptap/core').Editor} editor
 * @param {File} file - An image file
 */
export async function insertImageFile(editor, file) {
  try {
    const src = await readDataUrl(file);
    const {width} = await imageSize(src);
    const page = editor.state.doc.attrs.page;
    const column = (page.width - page.margins.left - page.margins.right) * PX_PER_INCH;
    editor.chain().focus().insertContent({type: 'image', attrs: {src, alt: file.name.replace(/\.[^.]+$/, ''), width: Math.round(Math.min(width, column)), wrap: 'block', align: 'center'}}).run();
    const {from, $from} = editor.state.selection;  // the caret lands after the picture: select it, so its tools and resize handle are at hand
    if ($from.nodeBefore?.type.name === 'image') editor.commands.setNodeSelection(from - $from.nodeBefore.nodeSize);
  } catch (error) {
    notify(`Could not insert ${file.name}: ${error.message}`, 'error');
    throw error;
  }
}

/** Command. Opens the file picker for a picture and inserts the choice. */
export function pickAndInsertImage(editor) {
  const input = Object.assign(document.createElement('input'), {type: 'file', accept: 'image/*'});
  input.addEventListener('change', () => { if (input.files[0]) insertImageFile(editor, input.files[0]); });
  input.click();
}

/** Pasting or dropping a picture file into the page inserts it. */
export const ImageFiles = Extension.create({
  name: 'imageFiles',
  addProseMirrorPlugins() {
    const editor = this.editor;
    const firstImage = files => [...(files ?? [])].find(file => file.type.startsWith('image/'));
    return [new Plugin({
      props: {
        handlePaste: (view, event) => { const file = firstImage(event.clipboardData?.files); if (file) { insertImageFile(editor, file); return true; } return false; },
        handleDrop: (view, event) => { const file = firstImage(event.dataTransfer?.files); if (file) { event.preventDefault(); insertImageFile(editor, file); return true; } return false; },
      },
    })];
  },
});

/**
 * Pure function. A date for the Insert menu, written out in the user's language.
 *
 * @example formatDate(new Date(2026, 2, 5), 'en-US') // 'March 5, 2026'
 */
export const formatDate = (date, locale = undefined) => date.toLocaleDateString(locale, {year: 'numeric', month: 'long', day: 'numeric'});
