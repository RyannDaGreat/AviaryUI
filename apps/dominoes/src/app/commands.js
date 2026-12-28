/**
 * The app's command list. Every shortcut, palette row and shortcut-bar hint comes from here (kit registry,
 * aviary/javascript/commands.js), so the three never disagree.
 */
import {createRegistry} from "../aviary/javascript/commands.js";
import {TOOLS} from "./tools.js";
import {DEMOS} from "./demos.js";
import {PLAYER} from "./constants.js";

/** The four arrow keys; each one nudges the selection along the screen direction it points. */
const ARROWS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

/**
 * Command. Builds the registry for one studio. Predicates read the studio's reactive state, so the palette and the
 * shortcut bar update by themselves when the mode, the phase or the selection change.
 *
 * @param {object} s The Studio (app/studio.svelte.js).
 * @param {{arrowStep: Function}} helpers Pure helpers from gestures.js (kept out of this file to avoid an import loop).
 * @returns {object} The registry.
 */
export function buildCommands(s, {arrowStep}) {
  const commands = createRegistry();
  const building = () => s.mode === "build";
  const editing = () => s.mode === "build" && s.phase === "edit";
  const playing = () => s.mode === "play";
  const selecting = () => editing() && s.selection.size > 0;
  const dark = () => s.settings.mode === "dark";
  const nudgeArrow = key => () => {
    const dir = s.view.cameraDirection(), [dx, dz] = arrowStep(key, Math.atan2(dir[0], dir[2]));
    s.nudge(dx * s.snapStep, 0, dz * s.snapStep);
  };

  commands.register(
    {id: "start", label: "Start, pause or resume", group: "Run", keys: ["Space"], icon: "mdi:play", hint: () => (s.phase === "running" && !s.paused ? "Pause" : "Start"), run: () => s.start()},
    {id: "reset", label: "Reset to the built layout", group: "Run", keys: ["R"], icon: "mdi:restore", hint: "Reset", run: () => s.reset()},
    {id: "slower", label: "Slower", group: "Run", keys: ["["], hint: false, run: () => s.stepSpeed(-1)},
    {id: "faster", label: "Faster", group: "Run", keys: ["]"], hint: false, run: () => s.stepSpeed(1)},
    {id: "cam-free", label: "Free camera", group: "Camera", keys: ["1"], hint: false, run: () => s.setCamera("free")},
    {id: "cam-follow", label: "Follow the wave", group: "Camera", keys: ["2"], hint: false, run: () => s.setCamera("follow")},
    {id: "cam-top", label: "Top-down camera", group: "Camera", keys: ["3"], hint: false, run: () => s.setCamera("top")},
    {id: "cam-all", label: "Show everything", group: "Camera", keys: ["F"], when: building, hint: false, run: () => s.setCamera("overview")},
    {id: "help", label: "Shortcut list", group: "View", keys: ["?"], hint: false, run: () => { s.helpOpen = true; }},
    {id: "settings", label: "Settings", group: "View", run: () => { s.settingsOpen = true; }},
    {id: "theme", label: "Dark mode", group: "View", state: dark, run: () => s.set("mode", dark() ? "light" : "dark")},
    {id: "mode-toggle", label: "Build or Play", group: "Mode", keys: ["Tab"], palette: false, hint: false,
      enabled: () => [document.body, s.view.canvas].includes(document.activeElement), run: () => s.setMode(playing() ? "build" : "play")},  // Tab keeps moving the focus while a control has it
    {id: "mode-build", label: "Build mode", group: "Mode", icon: "mdi:hammer", enabled: () => !building(), run: () => s.setMode("build")},
    {id: "mode-play", label: "Play mode (first person)", group: "Mode", icon: "mdi:walk", enabled: () => !playing(), run: () => s.setMode("play")},
    {id: "mode-replay", label: "Replay mode", group: "Mode", icon: "mdi:movie-open-play", enabled: () => s.hasRecording && s.mode !== "replay", run: () => s.setMode("replay")},
    {id: "back", label: "Back to Build", group: "Mode", keys: ["Escape"], when: () => !building(), palette: false, hint: "Build", run: () => s.setMode("build")},
    {id: "deselect", label: "Clear selection", group: "Edit", keys: ["Escape"], when: building, palette: false, hint: false, run: () => { s.select([]); s.drag = null; s.view.setGhost(null); }},

    {id: "undo", label: "Undo", group: "Edit", keys: ["Mod", "Z"], when: building, enabled: () => s.canUndo && s.phase === "edit", run: () => s.undo()},
    {id: "redo", label: "Redo", group: "Edit", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], when: building, enabled: () => s.canRedo && s.phase === "edit", hint: false, run: () => s.redo()},
    {id: "save", label: "Save file", group: "File", keys: ["Mod", "S"], hint: false, run: () => s.saveLayout()},
    {id: "open", label: "Open file", group: "File", keys: ["Mod", "O"], hint: false, run: () => s.openLayout()},
    {id: "new", label: "New layout", group: "File", enabled: () => s.phase === "edit", run: () => s.replaceAll([])},
    {id: "shot", label: "Save picture", group: "File", run: () => s.screenshot()},
    {id: "video", label: "Record video", group: "File", state: () => s.recording, run: () => s.toggleVideo()},
    {id: "duplicate", label: "Duplicate selection", group: "Edit", keys: ["Mod", "D"], when: building, enabled: selecting, hint: "Duplicate", run: () => s.duplicate()},
    {id: "select-all", label: "Select all", group: "Edit", keys: ["Mod", "A"], when: building, enabled: editing, hint: false, run: () => s.selectAll()},
    {id: "delete", label: "Delete selection", group: "Edit", keys: ["Delete"], aliases: [["Backspace"]], when: building, enabled: selecting, hint: "Delete", run: () => s.deleteSelected()},
    {id: "turn-left", label: "Turn selection left", group: "Edit", keys: ["Q"], when: building, enabled: selecting, hint: "Turn", run: () => s.turnStep(1)},
    {id: "turn-right", label: "Turn selection right", group: "Edit", keys: ["E"], when: building, enabled: selecting, hint: false, run: () => s.turnStep(-1)},
    {id: "raise", label: "Raise selection", group: "Edit", keys: ["PageUp"], when: building, enabled: selecting, palette: false, hint: false, run: () => s.nudge(0, s.snapStep, 0)},
    {id: "lower", label: "Lower selection", group: "Edit", keys: ["PageDown"], when: building, enabled: selecting, palette: false, hint: false, run: () => s.nudge(0, -s.snapStep, 0)},
    ...ARROWS.map(key => ({id: `nudge-${key}`, label: `Nudge selection (${key})`, group: "Edit", keys: [key], when: building, enabled: selecting, palette: false, hint: false, run: nudgeArrow(key)})),

    {id: "push", label: "Push the tile you look at", group: "Play", keys: ["E"], when: playing, hint: "Push", run: () => s.pushLooked(PLAYER.pushSpeed)},
    {id: "flick", label: "Flick the tile you look at", group: "Play", keys: ["Q"], when: playing, hint: "Flick", run: () => s.pushLooked(PLAYER.flickSpeed)},
    {id: "throw", label: "Throw a ball", group: "Play", keys: ["F"], when: playing, hint: "Throw", run: () => s.throwBall()},

    ...TOOLS.map(tool => ({id: `tool-${tool.id}`, label: tool.label, group: "Tool", icon: tool.icon, keys: [tool.key.toUpperCase()], when: building, enabled: editing, hint: false,
      state: () => s.tool === tool.id, run: () => s.setTool(tool.id)})),
    ...DEMOS.map(demo => ({id: `demo-${demo.id}`, label: demo.name, group: "Demo", run: () => s.loadDemo(demo.id)})),
  );
  return commands;
}
