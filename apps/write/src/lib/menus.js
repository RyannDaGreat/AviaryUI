// The menus of the top bar as lists of command ids. Menu rows are built from the registry (label, key, icon, state), so
// they can never disagree with the palette or the keyboard. '-' puts a line above the next row.
import {commands, shortcutText} from './commands.js';
import {DEMOS} from './demos/index.js';

/** Menus in bar order. `squares` is the menu's width in whole squares. */
export const MENUS = [
  {id: 'file', label: 'File', squares: 10, items: ['file.new', 'file.open', 'file.start', '-', 'file.save', 'file.saveAs', '-', 'file.exportDocx', 'file.print', 'file.exportHtml', 'file.exportMarkdown', 'file.exportText']},
  {id: 'edit', label: 'Edit', squares: 9, items: ['edit.undo', 'edit.redo', '-', 'edit.find', 'edit.replace', 'edit.findNext', 'edit.findPrev', '-', 'edit.clear', 'edit.spellcheck']},
  {id: 'insert', label: 'Insert', squares: 9, items: ['insert.link', 'insert.image', 'insert.table', 'insert.footnote', 'insert.comment', '-', 'insert.toc', 'insert.pageBreak', 'insert.rule', 'insert.quote', 'insert.codeBlock', 'insert.date']},
  {id: 'layout', label: 'Layout', squares: 9, items: ['page.setup', 'page.orientation', '-', 'page.paper.letter', 'page.paper.legal', 'page.paper.a4', 'page.paper.a5', 'page.paper.b5', 'page.paper.executive', 'page.paper.tabloid', 'page.paper.trade',
    '-', 'page.margins.normal', 'page.margins.narrow', 'page.margins.moderate', 'page.margins.wide', 'page.margins.book']},
  {id: 'review', label: 'Review', squares: 9, items: ['review.track', 'insert.comment', '-', 'review.nextChange', 'review.accept', 'review.reject', 'review.acceptAll', 'review.rejectAll', '-', 'review.stats']},
  {id: 'view', label: 'View', squares: 9, items: ['view.outline', 'view.review', 'view.draft', 'view.focus', '-', 'view.zoomIn', 'view.zoomOut', 'view.zoom100', 'view.zoomWidth', 'view.zoomPage', '-', 'view.mode',
    'view.family.nocturne', 'view.family.whiteboard', 'view.family.graphite', 'view.family.tide', 'view.family.sandstone', 'view.family.loam', '-', 'help.shortcuts']},
  {id: 'demos', label: 'Demos', squares: 11, items: DEMOS.map(demo => `demo.${demo.id}`)},
];

/** Menus that the format bar holds, by name. Same format as MENUS. */
export const FORMAT_MENUS = {
  more: ['format.strike', 'format.subscript', 'format.superscript', 'format.smallCaps', 'format.code', '-', 'format.sizeUp', 'format.sizeDown', 'edit.clear'],
  paragraph: ['para.indent', 'para.outdent', '-', 'para.line.1', 'para.line.1.15', 'para.line.1.5', 'para.line.2', 'para.line.2.5', 'para.line.3', 'para.line.auto', '-', 'para.spaceBefore', 'para.spaceAfter', 'para.spaceReset', '-', 'para.dropCap', 'para.pageBreakBefore'],
  styleSet: STYLE_SET_IDS(),
  table: ['table.rowBefore', 'table.rowAfter', 'table.colBefore', 'table.colAfter', '-', 'table.deleteRow', 'table.deleteColumn', 'table.delete', '-', 'table.merge', 'table.split', 'table.headerRow', '-',
    'table.style.grid', 'table.style.plain', 'table.style.striped', 'table.style.accent', '-', 'table.shade', 'table.unshade'],
  picture: ['picture.wrap.block', 'picture.wrap.inline', 'picture.wrap.left', 'picture.wrap.right', '-', 'picture.align.left', 'picture.align.center', 'picture.align.right', '-', 'picture.alt', 'picture.delete'],
};

/** Pure function. The ids of the style-set commands. @example STYLE_SET_IDS()[0] // 'styleSet.classic' */
function STYLE_SET_IDS() {
  return ['classic', 'modern', 'elegant', 'report', 'manuscript', 'book', 'crisp'].map(id => `styleSet.${id}`);
}

/**
 * Query. Menu items (the shape Menu.svelte takes) for command ids in this context. A command with an on/off state shows
 * a check mark; the group label ("Style set: ", "Colours: ") is cut from the row, because the group is in the menu.
 *
 * @param {string[]} ids - Command ids, '-' for a line
 * @param {object} context - The app context (what commands' enabled and state read)
 */
export function menuItems(ids, context) {
  const items = [];
  let line = false;
  for (const id of ids) {
    if (id === '-') { line = true; continue; }
    const command = commands.get(id);
    const state = command.state?.(context);
    items.push({
      label: command.label.replace(/^(Style set|Colours|Paper|Margins|Picture|Table style|Style): /, ''),
      shortcut: shortcutText(command.keys), icon: command.icon, group: line,
      disabled: Boolean(command.enabled && !command.enabled(context)) || Boolean(command.when && !command.when(context)),
      ...(typeof state === 'boolean' && {checked: state}),
      action: () => commands.run(id, context),
    });
    line = false;
  }
  return items;
}
