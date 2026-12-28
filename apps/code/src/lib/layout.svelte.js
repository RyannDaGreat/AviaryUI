/*
 * Layout and session: editor groups with their tabs, the side bar, the bottom panel. Stored with the workspace.
 *
 * A tab is {id, kind, path, other?}:
 *   kind "file"      a text file in Monaco (or an image / binary viewer)
 *   kind "diff"      `path` against `other` (a path), or against its saved text when `other` is "saved"
 *   kind "markdown"  the Markdown preview of `path`
 *   kind "preview"   the live preview of the HTML page `path`
 *   kind "image"     the picture `path` shown as an image (an SVG file, which "file" shows as text)
 */
import {vfs} from "./workspace.svelte.js";
import {isInside, basename} from "./paths.js";

let nextGroup = 1;
/** Pure function. The id of a tab: kind and paths, so opening the same thing twice in a group focuses the first. */
export const tabId = (kind, path, other = "") => `${kind}:${path}${other ? `|${other}` : ""}`;

const freshGroup = () => ({id: nextGroup++, tabs: [], active: ""});

export const layout = $state({
  groups: [freshGroup()],
  activeGroup: 1,
  sidebar: {visible: true, view: "explorer", size: 0},
  panel: {visible: true, view: "terminal", size: 0},
  groupSplits: [],
  zen: false,
});

/** Query. The focused group. */
export const activeGroup = () => layout.groups.find(group => group.id === layout.activeGroup) ?? layout.groups[0];
/** Query. The focused tab, or null. */
export function activeTab() {
  const group = activeGroup();
  return group.tabs.find(tab => tab.id === group.active) ?? null;
}

/**
 * Pure function. Split positions for n equal groups.
 *
 * @example equalSplits(3) // [0.3333333333333333, 0.6666666666666666]
 * @example equalSplits(1) // []
 */
export const equalSplits = n => Array.from({length: n - 1}, (_, i) => (i + 1) / n);

/**
 * Command. Open a tab in a group (the focused one by default) and focus it.
 *
 * @param {{kind: string, path: string, other?: string}} spec
 * @param {{group?: number | "side"}} [options] - "side": the group to the right of the focused one (made if missing)
 */
export function openTab({kind, path, other = ""}, {group} = {}) {
  let target = group === "side" ? sideGroup() : layout.groups.find(item => item.id === group) ?? activeGroup();
  const id = tabId(kind, path, other);
  if (!target.tabs.some(tab => tab.id === id)) {
    const at = target.tabs.findIndex(tab => tab.id === target.active);
    target.tabs.splice(at + 1, 0, {id, kind, path, other});
  }
  target.active = id;
  layout.activeGroup = target.id;
}

/** Command. Open a file as a text editor tab. */
export const openFile = (path, options) => openTab({kind: "file", path}, options);

/** Command. The group right of the focused one; made when there is none. */
function sideGroup() {
  const at = layout.groups.findIndex(group => group.id === layout.activeGroup);
  if (at < layout.groups.length - 1) return layout.groups[at + 1];
  const group = freshGroup();
  layout.groups.push(group);
  layout.groupSplits = equalSplits(layout.groups.length);
  return group;
}

/** Command. Split the editor: the focused tab opens again in a new group to the right. */
export function splitEditor() {
  const tab = activeTab();
  const group = freshGroup();
  const at = layout.groups.findIndex(item => item.id === layout.activeGroup);
  layout.groups.splice(at + 1, 0, group);
  layout.groupSplits = equalSplits(layout.groups.length);
  if (tab) { group.tabs.push({...tab}); group.active = tab.id; }
  layout.activeGroup = group.id;
}

/** Command. Close a tab; an empty group that is not the last one closes too. */
export function closeTab(groupId, id) {
  const group = layout.groups.find(item => item.id === groupId);
  if (!group) return;
  const at = group.tabs.findIndex(tab => tab.id === id);
  if (at < 0) return;
  group.tabs.splice(at, 1);
  if (group.active === id) group.active = group.tabs[Math.min(at, group.tabs.length - 1)]?.id ?? "";
  if (!group.tabs.length && layout.groups.length > 1) closeGroup(groupId);
}

/** Command. Put a group's tabs in the order of the given ids (after a drag). */
export function reorderTabs(groupId, ids) {
  const group = layout.groups.find(item => item.id === groupId);
  group.tabs = ids.map(id => group.tabs.find(tab => tab.id === id));
}

/** Command. Close a whole group. */
export function closeGroup(groupId) {
  if (layout.groups.length === 1) { layout.groups[0].tabs = []; layout.groups[0].active = ""; return; }
  const at = layout.groups.findIndex(item => item.id === groupId);
  layout.groups.splice(at, 1);
  layout.groupSplits = equalSplits(layout.groups.length);
  if (layout.activeGroup === groupId) layout.activeGroup = layout.groups[Math.max(0, at - 1)].id;
}

/** Command. Close every tab matching a test, in every group. */
export function closeTabsWhere(test) {
  for (const group of [...layout.groups]) for (const tab of [...group.tabs]) if (test(tab)) closeTab(group.id, tab.id);
}

/** Command. Focus a group by index (Ctrl+1, Ctrl+2...). */
export function focusGroupAt(index) {
  if (layout.groups[index]) layout.activeGroup = layout.groups[index].id;
}

/** Pure function. A tab's label: the file name, with the kind for previews and diffs. */
export function tabLabel(tab) {
  const name = basename(tab.path);
  if (tab.kind === "markdown") return `Preview ${name}`;
  if (tab.kind === "preview") return `Live ${name}`;
  if (tab.kind === "image") return `Image ${name}`;
  if (tab.kind === "diff") return tab.other === "saved" ? `${name} (saved ↔ edits)` : `${name} ↔ ${basename(tab.other)}`;
  return name;
}

/** Query. The session to store with the workspace. */
export function getSession() {
  return $state.snapshot({groups: layout.groups, activeGroup: layout.activeGroup, sidebar: layout.sidebar, panel: layout.panel, groupSplits: layout.groupSplits});
}

/** Command. Restore a stored session; tabs of files that no longer exist are dropped. */
export function restoreSession(session) {
  const exists = tab => vfs.isFile(tab.path) && (tab.kind !== "diff" || tab.other === "saved" || vfs.isFile(tab.other));
  const groups = (session?.groups ?? []).map(group => ({...group, tabs: group.tabs.filter(exists)})).filter(group => group.tabs.length);
  nextGroup = Math.max(0, ...groups.map(group => group.id)) + 1;
  layout.groups = groups.length ? groups.map(group => ({...group, active: group.tabs.some(tab => tab.id === group.active) ? group.active : group.tabs[0].id})) : [freshGroup()];
  layout.activeGroup = layout.groups.some(group => group.id === session?.activeGroup) ? session.activeGroup : layout.groups[0].id;
  layout.groupSplits = session?.groupSplits?.length === layout.groups.length - 1 ? session.groupSplits : equalSplits(layout.groups.length);
  if (session?.sidebar) Object.assign(layout.sidebar, session.sidebar);
  if (session?.panel) Object.assign(layout.panel, session.panel);
}

vfs.onChange(event => {
  if (event.type === "remove") closeTabsWhere(tab => isInside(tab.path, event.path) || (tab.other && tab.other !== "saved" && isInside(tab.other, event.path)));
  if (event.type === "rename") {
    const move = path => (path && path !== "saved" && isInside(path, event.from) ? event.to + path.slice(event.from.length) : path);
    for (const group of layout.groups) {
      for (const tab of group.tabs) {
        const wasActive = group.active === tab.id;
        Object.assign(tab, {path: move(tab.path), other: move(tab.other)});
        tab.id = tabId(tab.kind, tab.path, tab.other);
        if (wasActive) group.active = tab.id;
      }
    }
  }
});
