/*
 * Problems: the error and warning markers Monaco's language services report for open files, kept as a sorted reactive list
 * for the Problems panel and the status bar.
 */
import {monaco} from "./monaco.js";

const SEVERITY_ORDER = [monaco.MarkerSeverity.Error, monaco.MarkerSeverity.Warning, monaco.MarkerSeverity.Info, monaco.MarkerSeverity.Hint];

export const problems = $state({list: [], errors: 0, warnings: 0});

/**
 * Pure function. Sort markers: errors first, then by file and line.
 *
 * @param {{severity: number, resource: {path: string}, startLineNumber: number}[]} markers
 * @returns {typeof markers}
 *
 * @example sortMarkers([{severity: 4, resource: {path: "/a"}, startLineNumber: 1}, {severity: 8, resource: {path: "/b"}, startLineNumber: 9}]).map(m => m.severity) // [8, 4]
 */
export function sortMarkers(markers) {
  return [...markers].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || a.resource.path.localeCompare(b.resource.path) || a.startLineNumber - b.startLineNumber);
}

/** Command. Read every workspace marker into `problems`. */
function refresh() {
  const markers = sortMarkers(monaco.editor.getModelMarkers({}).filter(marker => marker.resource.scheme === "file" && marker.severity !== monaco.MarkerSeverity.Hint)); // hints are editor suggestions (e.g. "may be converted to an ES module"), not problems
  problems.list = markers;
  problems.errors = markers.filter(marker => marker.severity === monaco.MarkerSeverity.Error).length;
  problems.warnings = markers.filter(marker => marker.severity === monaco.MarkerSeverity.Warning).length;
}

/** Command. Start following marker changes (call once). */
export function startProblems() {
  monaco.editor.onDidChangeMarkers(refresh);
  refresh();
}
