/*
  The demo transport: the same interface as transport-real.js, but the other people are synthetic penguins that follow a
  script. They join, talk (a real audio track, so the speaker highlight runs the real code), chat, raise a hand, react and
  share a screen. Nothing goes over the network, so it works on plain http and offline.
*/
import {PENGUINS, canvasStream, drawPenguin, drawScreen} from './art.js';

const TICK_MS = 250;  // how often the script checks who speaks
const SPEECH_SLOT_SECONDS = 3.5;  // one turn of the speaking rotation
const VOICE_HZ = 180;  // pitch of the synthetic voice
const VOICE_GAIN = 0.3;  // loud enough for the speaker meter (RMS about 0.2), silent anyway: demo tiles are muted
const REPLY_DELAY_MS = 1600;  // a penguin answers a typed message after this
const SCREEN_TITLE = 'Q3 penguin census';
const REPLIES = ['Got it.', 'Sounds good to me.', 'Same here.', 'Good point, Pip would agree.', 'Can you say that again?', 'Nice. Adding it to the notes.'];

/**
 * The script: what happens and when, in seconds after the call starts. `who` indexes PENGUINS.
 * Kinds: join, chat, hand, react, screen, screenoff.
 */
const SCRIPT = [
  {at: 0.4, kind: 'join', who: 0},
  {at: 1.0, kind: 'join', who: 1},
  {at: 1.8, kind: 'join', who: 2},
  {at: 3.0, kind: 'chat', who: 0, text: 'Hi everyone. Can you hear me?'},
  {at: 5.2, kind: 'chat', who: 1, text: 'Loud and clear. Your camera looks good.'},
  {at: 7.5, kind: 'hand', who: 1, value: true},
  {at: 9.0, kind: 'react', who: 0, icon: 'mdi:thumb-up'},
  {at: 11.0, kind: 'chat', who: 2, text: 'Sharing my screen now. The census numbers are in.'},
  {at: 11.5, kind: 'screen', who: 2},
  {at: 15.0, kind: 'react', who: 1, icon: 'mdi:party-popper'},
  {at: 18.0, kind: 'join', who: 3},
  {at: 20.0, kind: 'chat', who: 3, text: 'Sorry I am late. Which tab are we on?'},
  {at: 24.0, kind: 'hand', who: 1, value: false},
  {at: 28.0, kind: 'screenoff', who: 2},
  {at: 30.0, kind: 'react', who: 3, icon: 'mdi:hand-clap'},
];

/**
 * Pure function. Who speaks at a moment: the rotation walks through the people who are in the call, with one silent slot.
 *
 * @param {number} seconds - since the call started
 * @param {number} peopleCount - penguins in the call
 * @returns {number} index into the joined people, or -1 for a quiet slot
 *
 * @example speakerAt(0, 3) // 0
 * @example speakerAt(3.6, 3) // 1
 * @example speakerAt(3.5 * 3, 3) // -1
 */
export function speakerAt(seconds, peopleCount) {
  const slot = Math.floor(seconds / SPEECH_SLOT_SECONDS) % (peopleCount + 1);
  return slot === peopleCount ? -1 : slot;
}

/**
 * Command. Starts the demo room and returns a transport with the same interface as the real one.
 *
 * @param {{audio: AudioContext, handlers: object}} options - audio makes the synthetic voices
 * @returns {object} the transport
 */
export function connect({audio, handlers}) {
  const started = performance.now();
  const people = [];  // joined penguins: {id, name, hue, speaking, hand, camera, voice, screen}
  const timers = [];

  /** Command. Makes a penguin's synthetic voice: an oscillator whose gain follows the penguin's speaking flag. */
  function makeVoice() {
    const oscillator = audio.createOscillator(), gain = audio.createGain(), destination = audio.createMediaStreamDestination();
    oscillator.frequency.value = VOICE_HZ;
    gain.gain.value = 0;
    oscillator.connect(gain).connect(destination);
    oscillator.start();
    return {track: destination.stream.getAudioTracks()[0], setSpeaking(on) { gain.gain.value = on ? VOICE_GAIN : 0; }, stop() { oscillator.stop(); }};
  }

  /** Command. A penguin joins: its video, voice and first state arrive like a real peer's. */
  function join(index) {
    const info = PENGUINS[index];
    if (people.some(person => person.name === info.name)) return;
    const person = {id: `demo-${info.name.toLowerCase()}`, name: info.name, hue: info.hue, speaking: false, hand: false, screen: null};
    person.look = {hue: info.hue, speaking: false, blur: false};
    person.camera = canvasStream((ctx, width, height, seconds) => drawPenguin(ctx, width, height, {...person.look, seconds}));
    person.voice = makeVoice();
    person.camera.stream.addTrack(person.voice.track);
    people.push(person);
    handlers.peerJoin(person.id);
    handlers.state(person.id, {name: person.name, mic: true, cam: true, hand: false, blur: false});
    handlers.stream(person.id, person.camera.stream, 'camera');
  }

  /** Command. Sends a penguin's current state to the call. */
  function announce(person) {
    handlers.state(person.id, {name: person.name, mic: true, cam: true, hand: person.hand, blur: false});
  }

  /** Command. Runs one script step. */
  function perform(step) {
    const person = people.find(other => other.name === PENGUINS[step.who].name);
    if (step.kind === 'join') { join(step.who); return; }
    if (!person) return;
    if (step.kind === 'chat') handlers.chat(person.id, {id: `${person.id}-${step.at}`, name: person.name, text: step.text, t: Date.now()});
    if (step.kind === 'hand') { person.hand = step.value; announce(person); }
    if (step.kind === 'react') handlers.reaction(person.id, {icon: step.icon});
    if (step.kind === 'screen') {
      const share = canvasStream((ctx, width, height, seconds) => drawScreen(ctx, width, height, {title: SCREEN_TITLE, seconds}));
      person.screen = share;
      handlers.stream(person.id, share.stream, 'screen');
    }
    if (step.kind === 'screenoff' && person.screen) { person.screen.stop(); person.screen = null; handlers.screenOff(person.id); }
  }

  for (const step of SCRIPT) timers.push(setTimeout(() => perform(step), step.at * 1000));
  const talk = setInterval(() => {
    const seconds = (performance.now() - started) / 1000, speaker = speakerAt(seconds, people.length);
    people.forEach((person, index) => {
      const on = index === speaker;
      if (on === person.speaking) return;
      person.speaking = on;
      person.look.speaking = on;
      person.voice.setSpeaking(on);
    });
  }, TICK_MS);

  let replyCount = 0;
  return {
    selfId: 'demo-you',
    sendState() {},
    sendChat() {
      const person = people[replyCount % Math.max(1, people.length)];
      if (!person) return;
      const text = REPLIES[replyCount % REPLIES.length];
      replyCount++;
      timers.push(setTimeout(() => handlers.chat(person.id, {id: `${person.id}-reply-${replyCount}`, name: person.name, text, t: Date.now()}), REPLY_DELAY_MS));
    },
    sendReaction() {},
    setCamera() {},
    replaceTrack() {},
    startScreen() {},
    stopScreen() {},
    peerIds: () => people.map(person => person.id),
    async sample() {
      return {relays: 0, kinds: Object.fromEntries(people.map(person => [person.id, 'demo'])), bytes: {}};
    },
    leave() {
      clearInterval(talk);
      timers.forEach(clearTimeout);
      for (const person of people) { person.camera.stop(); person.voice.stop(); person.screen?.stop(); }
      people.length = 0;
    },
  };
}
