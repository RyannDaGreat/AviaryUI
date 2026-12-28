/*
  Every command of Penguin Call, in one list. The keyboard, the command palette and the shortcut bar all read it, so a
  key, its palette row and its hint never disagree. A command's `when` says in which view it applies.
*/
import {createRegistry} from '../aviary/javascript/commands.js';
import {REACTIONS, call, loadTranscript, me, react, saveTranscript, searchAgain, setBlur, toggleCamera, toggleHand, toggleMic, toggleRecording, toggleScreen} from './call.svelte.js';
import {applyTheme, rememberTheme, ui} from './ui.svelte.js';
import {leave, startDemo} from './flow.svelte.js';
import {copyText} from './files.js';
import {roomLink} from './links.js';

export const commands = createRegistry();

const inCall = context => context.view === 'call';

/** Command. Opens the side panel on a tab, or closes it when that tab is already showing. */
function togglePanelTab(tab) {
  if (ui.panelOpen && ui.panelTab === tab) { ui.panelOpen = false; return; }
  ui.panelOpen = true;
  ui.panelTab = tab;
}

/**
 * Command. Registers every command, once, when this module loads (the registry lives as long as the page, and views
 * that list shortcuts read it while they are first drawn).
 * @returns {() => void} removes them again
 */
function registerAppCommands() {
  return commands.register(
    {id: 'mic', group: 'Call', label: 'Mute or unmute microphone', icon: 'mdi:microphone', keys: ['M'], when: inCall, run: toggleMic, state: () => me()?.mic, hint: 'Mic'},
    {id: 'camera', group: 'Call', label: 'Camera on or off', icon: 'mdi:video', keys: ['V'], when: inCall, run: toggleCamera, state: () => me()?.cam, hint: 'Camera'},
    {id: 'screen', group: 'Call', label: 'Share or stop sharing screen', icon: 'mdi:monitor-share', keys: ['S'], when: inCall, run: toggleScreen, state: () => call.sharing, hint: 'Share'},
    {id: 'blur', group: 'Call', label: 'Blur background', icon: 'mdi:blur', keys: ['B'], when: inCall, run: () => setBlur(!me().blur), state: () => me()?.blur, hint: 'Blur'},
    {id: 'hand', group: 'Call', label: 'Raise or lower hand', icon: 'mdi:hand-back-right', keys: ['H'], when: inCall, run: toggleHand, state: () => me()?.hand, hint: 'Hand'},
    ...REACTIONS.map(({icon, label}, index) => ({
      id: `react-${index + 1}`, group: 'React', label, icon, keys: [String(index + 1)], when: inCall, run: () => react(icon), hint: index === 0 ? 'React 1-6' : false,
    })),
    {id: 'record', group: 'Call', label: 'Record the call', icon: 'mdi:record-circle-outline', keys: ['R'], when: inCall, run: toggleRecording, state: () => call.recording, hint: 'Record'},
    {id: 'panel-chat', group: 'View', label: 'Chat', icon: 'mdi:message-text', keys: ['C'], when: inCall, run: () => togglePanelTab('chat'), hint: 'Chat'},
    {id: 'panel-people', group: 'View', label: 'People', icon: 'mdi:account-group-outline', keys: ['P'], when: inCall, run: () => togglePanelTab('people'), hint: 'People'},
    {id: 'devices', group: 'Call', label: 'Choose camera and microphone', icon: 'mdi:cog', keys: ['D'], when: inCall, run: () => { ui.devicesOpen = true; }, hint: 'Devices'},
    {id: 'search-again', group: 'Call', label: 'Search again for people', icon: 'mdi:refresh', keys: ['Shift', 'R'], when: inCall, run: searchAgain, hint: false},
    {id: 'leave', group: 'Call', label: 'Leave the call', icon: 'mdi:exit-run', keys: ['Shift', 'L'], when: inCall, run: leave, hint: 'Leave'},
    {id: 'copy-link', group: 'Call', label: 'Copy room link', icon: 'mdi:link-variant', keys: ['Shift', 'C'], when: context => inCall(context) && call.demo !== 'solo', run: () => copyText(roomLink(location.href, ui.room, {}, ['relays'])), hint: false},
    {id: 'save-chat', group: 'Chat', label: 'Save chat as a file', icon: 'mdi:content-save', keys: ['Mod', 'S'], when: inCall, run: () => saveTranscript('json'), hint: 'Save chat'},
    {id: 'save-chat-text', group: 'Chat', label: 'Save chat as text', icon: 'mdi:text-box-outline', when: inCall, run: () => saveTranscript('text')},
    {id: 'load-chat', group: 'Chat', label: 'Load a saved chat', icon: 'mdi:folder-open', keys: ['Mod', 'O'], when: inCall, run: loadTranscript, hint: false},
    {id: 'demo-solo', group: 'Demos', label: 'Solo preview', icon: 'mdi:penguin', run: () => startDemo('solo')},
    {id: 'demo-room', group: 'Demos', label: 'Demo room', icon: 'mdi:account-group-outline', run: () => startDemo('room')},
    {id: 'demo-tabs', group: 'Demos', label: 'Two tabs walkthrough', icon: 'mdi:tab-plus', run: () => startDemo('tabs')},
    {id: 'dark', group: 'Theme', label: 'Light or dark', icon: 'mdi:theme-light-dark', keys: ['Shift', 'T'], run: () => { ui.mode = ui.mode === 'dark' ? 'light' : 'dark'; applyTheme(); rememberTheme(); }, state: () => ui.mode, hint: false},
  );
}

registerAppCommands();
