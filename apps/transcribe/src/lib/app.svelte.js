// The app's state and its commands, shared by every component (one instance: `app`).
import {Transcriber} from "./transcriber.svelte.js";
import {createHistory, pushHistory, undoHistory, redoHistory} from "./history.js";
import {decodeToMono16k, buildPeakPyramid, splitAtSilences, encodeWav, WHISPER_SAMPLE_RATE} from "./audio.js";
import {groupSegments, flattenWords, wordIndexAt, editSegmentText, fromJSON, toJSON, findMatches, replaceMatches} from "./transcript.js";
import {packSession, unpackSession} from "./session.js";
import {LiveRecorder} from "./recorder.svelte.js";

const EMPTY = {language: null, segments: []};
const DETECT_SECONDS = 30;  // Whisper scores the language on one 30 s window
const LIVE_INTERVAL_MS = 1200;  // how often a recording's unfinished tail is re-transcribed for live text
const LIVE_COMMIT_SECONDS = 20;  // a tail this long is cut at a pause and fixed, so live passes stay fast
const LIVE_MIN_SECONDS = 1;  // shorter tails are not worth a pass
const SEEK_LEAD = 0.01;  // seek slightly inside a word so the highlight lands on it, not on its predecessor
const VIDEO_EXTENSIONS = /\.(mp4|m4v|webm|mov|mkv|ogv)$/i;

/**
 * Pure function. Whether a file is a video (shown in the video box) from its MIME type or name.
 *
 * @param {{type?: string, name?: string}} file - File-like
 * @returns {boolean}
 *
 * @example isVideoFile({type: "video/mp4", name: "talk.mp4"}) // true
 * @example isVideoFile({type: "audio/mpeg", name: "speech.mp3"}) // false
 */
export function isVideoFile({type = "", name = ""}) {
  return type.startsWith("video/") || (!type && VIDEO_EXTENSIONS.test(name));
}

/**
 * Pure function. A file name without its extension.
 *
 * @param {string} name - File name
 * @returns {string}
 *
 * @example baseName("moon-speech.mp3") // "moon-speech"
 * @example baseName("notes") // "notes"
 */
export function baseName(name) {
  return name.replace(/\.[^.]+$/, "") || name;
}

class App {
  transcriber = new Transcriber();
  recorder = new LiveRecorder();
  history = $state.raw(createHistory(EMPTY));
  transcript = $derived(this.history.present);
  words = $derived(flattenWords(this.transcript.segments));
  // Media: the file being transcribed. `bytes` keep the original for sessions; `samples` are 16 kHz mono for Whisper.
  media = $state.raw(null);  // {name, type, kind: "audio"|"video", url, bytes, demoId?}
  samples = $state.raw(null);  // Float32Array [N] mono 16 kHz
  pyramid = $state.raw(null);
  duration = $state(0);
  decoding = $state(false);
  // Recognition settings and results.
  language = $state("auto");  // "auto" or a Whisper code
  task = $state("transcribe");  // transcribe | translate (to English)
  devicePreference = $state("auto");
  detected = $state.raw([]);  // [code, probability][], most likely first
  job = $state(null);  // {id, chunks: [{start, end, silent, state}], words, partial, live}
  lastRun = $state(null);  // {seconds, audioSeconds, device, words} of the last finished transcription
  // Playback.
  element = null;  // the <video> element that plays audio and video
  currentTime = $state(0);
  playing = $state(false);
  playbackRate = $state(1);
  follow = $state(true);  // scroll the transcript and waveform to the spoken word
  currentWord = $derived(wordIndexAt(this.words, this.currentTime));
  // Editing and finding.
  editingSegment = $state(null);  // segment id
  findOpen = $state(false);
  replaceOpen = $state(false);
  findQuery = $state("");
  replaceText = $state("");
  findOptions = $state({caseSensitive: false, wholeWord: false, regex: false});
  activeMatch = $state(0);  // index into matches
  /** Matches of the find query in the transcript; an invalid regex gives an error to show, not an exception. */
  findResult = $derived.by(() => {
    if (!this.findOpen || !this.findQuery) return {matches: [], error: ""};
    try {
      return {matches: findMatches(this.transcript, this.findQuery, this.findOptions), error: ""};
    } catch (error) {
      return {matches: [], error: error.message};  // expected while the user is still typing a regex; shown in the find bar
    }
  });
  message = $state("");  // a short notice in the status bar (errors included, never hidden)
  messageKind = $state("info");  // info | error
  toastText = $state("");  // a larger, short-lived confirmation over the work area (saves, exports)
  sample = $state(false);  // the shown transcript is a demo's ready-made one, not yet recognised on this computer
  #toastTimer = 0;

  /** Draft transcript while a job runs: words so far, regrouped into paragraphs. */
  shown = $derived(this.job ? {language: this.transcript.language, segments: groupSegments(this.job.words)} : this.transcript);
  shownWords = $derived(this.job ? this.job.words : this.words);

  /**
   * Command. Shows a notice in the status bar.
   *
   * @param {string} text - Notice
   * @param {"info"|"error"} [kind] - Error notices are red until replaced
   */
  notify(text, kind = "info") {
    this.message = text;
    this.messageKind = kind;
    if (kind === "error") console.error(text);
  }

  /**
   * Command. Shows a confirmation over the work area for TOAST_MS, and also in the status bar.
   *
   * @param {string} text - Confirmation, e.g. "Exported talk.txt"
   */
  toast(text) {
    this.notify(text);
    this.toastText = text;
    clearTimeout(this.#toastTimer);
    this.#toastTimer = setTimeout(() => { this.toastText = ""; }, TOAST_MS);
  }

  /**
   * Command. Replaces the transcript as one undoable step.
   *
   * @param {{language: string|null, segments: object[]}} transcript - New transcript
   */
  commit(transcript) {
    this.history = pushHistory(this.history, transcript);
  }

  /** Command. Undo the last transcript change. */
  undo() { this.history = undoHistory(this.history); }

  /** Command. Redo the last undone change. */
  redo() { this.history = redoHistory(this.history); }

  /**
   * Command. Applies an edited segment text (keeps timings of unchanged words).
   *
   * @param {string} segmentId - Segment id
   * @param {string} text - New text
   */
  editSegment(segmentId, text) {
    this.commit(editSegmentText(this.transcript, segmentId, text));
  }

  /**
   * Command. Replaces the active find match, or every match, as one undoable step.
   *
   * @param {boolean} all - Replace every match instead of the active one
   */
  replace(all) {
    const {matches} = this.findResult;
    if (!matches.length) return;
    const chosen = all ? matches : [matches[Math.min(this.activeMatch, matches.length - 1)]];
    this.commit(replaceMatches(this.transcript, chosen, this.replaceText, {regex: this.findOptions.regex}));
    this.notify(`Replaced ${chosen.length} match${chosen.length === 1 ? "" : "es"}.`);
  }

  /**
   * Command. Opens media bytes: plays them and decodes 16 kHz samples for the waveform and Whisper.
   *
   * @param {{name: string, type: string, bytes: Uint8Array, demoId?: string}} media - The file
   * @param {object|null} transcript - A transcript to show at once, or null to start empty
   */
  async openMedia(media, transcript = null) {
    this.cancelJob();
    this.sample = false;
    if (this.job && !this.job.live) this.job = null;  // its words belong to the old file; transcribeAll sees the change and drops them
    if (this.media?.url) URL.revokeObjectURL(this.media.url);
    const kind = isVideoFile(media) ? "video" : "audio";
    this.media = {...media, kind, url: URL.createObjectURL(new Blob([media.bytes], {type: media.type}))};
    this.history = createHistory(transcript ?? EMPTY);
    this.detected = [];
    this.language = transcript?.language ?? "auto";
    Object.assign(this, {samples: null, pyramid: null, currentTime: 0, playing: false, editingSegment: null});
    this.decoding = true;
    try {
      const decoded = await decodeToMono16k(media.bytes.slice().buffer);
      this.samples = decoded.samples;
      this.duration = decoded.duration;
      this.pyramid = buildPeakPyramid(decoded.samples);
    } finally {
      this.decoding = false;
    }
  }

  /**
   * Command. Opens a dropped or picked file: media, a session, or a transcript JSON for the open media.
   *
   * @param {File} file - The file
   */
  async openFile(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (/\.ptsession$/i.test(file.name)) return this.loadSession(bytes);
    if (/\.json$/i.test(file.name)) {
      if (!this.media) throw new Error("Open the recording first, then its transcript");
      this.commit(fromJSON(new TextDecoder().decode(bytes)));
      return this.notify(`Loaded transcript ${file.name}`);
    }
    await this.openMedia({name: file.name, type: file.type, bytes});
    this.notify(`Opened ${file.name}. Press Transcribe.`);
  }

  /**
   * Command. Opens a built-in demo with its ready transcript.
   *
   * @param {{id: string, file: string, title: string}} demo - Entry from demos.json
   */
  async openDemo(demo) {
    const [media, transcriptText] = await Promise.all([
      fetch(`./demos/${demo.file}`).then(response => { if (!response.ok) throw new Error(`Demo ${demo.file}: HTTP ${response.status}`); return response.arrayBuffer(); }),
      fetch(`./demos/${demo.id}.transcript.json`).then(response => { if (!response.ok) throw new Error(`Demo transcript ${demo.id}: HTTP ${response.status}`); return response.text(); }),
    ]);
    const type = demo.kind === "video" ? "video/mp4" : "audio/mpeg";
    await this.openMedia({name: demo.file, type, bytes: new Uint8Array(media), demoId: demo.id, demo}, fromJSON(transcriptText));
    this.sample = true;
    this.notify(`${demo.title}: sample transcript loaded, not yet run. Press Transcribe to make a fresh one on your computer; it may read differently.`);
  }

  /**
   * Command. Transcribes the whole recording: detects the language if set to auto, then streams words chunk by chunk.
   * The result replaces the transcript as one undoable step (a cancelled run keeps what it finished).
   */
  async transcribeAll() {
    if (!this.samples || this.job) return;
    const chunks = splitAtSilences(this.samples, WHISPER_SAMPLE_RATE).map(chunk => ({...chunk, state: "pending"}));
    this.job = {id: 0, chunks, words: [], partial: "", live: false};
    const job = this.job, media = this.media, started = performance.now();  // opening another file drops this job (openMedia)
    try {
      const language = await this.#resolveLanguage(chunks);
      const run = this.transcriber.transcribe(this.samples, chunks, {language, task: this.task}, {
        onChunkStart: ({index}) => { job.chunks[index].state = "active"; job.partial = ""; },
        onPartial: ({text}) => { job.partial = text; },
        onChunk: ({index, words}) => { job.chunks[index].state = "done"; job.words = [...job.words, ...words]; job.partial = ""; },
      });
      job.id = run.id;
      const {cancelled} = await run.done;
      if (this.media !== media) return;  // the user opened something else meanwhile: these words belong to the old file
      const replacedSample = this.sample;
      this.sample = false;
      this.commit({language, segments: groupSegments(job.words)});
      if (!cancelled) this.lastRun = {seconds: (performance.now() - started) / 1000, audioSeconds: this.duration, device: this.transcriber.device, words: job.words.length};
      this.notify(cancelled ? "Stopped. Kept the finished part." : job.words.length ? `Done: ${job.words.length} words.${replacedSample ? " This fresh transcript replaced the sample (Ctrl+Z brings the sample back)." : ""}` : "Done: 0 words. No speech found in this recording.");
    } finally {
      if (this.job === job) this.job = null;
    }
  }

  /** Command. Picks the language: the user's choice, or the detector's best guess on the first speech. */
  async #resolveLanguage(chunks) {
    if (this.language !== "auto") return this.language;
    const first = chunks.find(chunk => !chunk.silent) ?? chunks[0];
    const window = this.samples.subarray(first.start, Math.min(first.end, first.start + DETECT_SECONDS * WHISPER_SAMPLE_RATE));
    this.detected = await this.transcriber.detect(window);
    return this.detected[0][0];
  }

  /** Command. Stops the running transcription after its current step. */
  cancelJob() {
    if (this.job && !this.job.live) this.transcriber.cancel(this.job.id);
  }

  /**
   * Command. Starts recording from the microphone with live transcription.
   */
  async startRecording() {
    if (this.job) return;
    this.cancelJob();
    this.element?.pause();
    const language = this.language === "auto" ? null : this.language;
    await this.recorder.start();
    if (this.media?.url) URL.revokeObjectURL(this.media.url);
    this.media = null;
    this.history = createHistory(EMPTY);
    Object.assign(this, {samples: new Float32Array(0), pyramid: null, duration: 0, detected: [], currentTime: 0});
    this.job = {id: 0, chunks: [], words: [], partial: "", live: true, committed: 0, language};
    this.transcriber.load(this.devicePreference);
    this.#liveLoop();
  }

  /** Command. Re-transcribes the recording's unfinished tail every LIVE_INTERVAL_MS until recording stops. */
  async #liveLoop() {
    while (this.recorder.recording) {
      const started = performance.now();
      await this.#livePass(false);
      await new Promise(resolve => setTimeout(resolve, Math.max(0, LIVE_INTERVAL_MS - (performance.now() - started))));
    }
  }

  /**
   * Command. One live pass: refresh samples and waveform, then transcribe the tail; a long tail is cut at a pause and
   * its first part fixed. With `final`, the whole tail is fixed.
   *
   * @param {boolean} final - Fix everything (recording stopped)
   */
  async #livePass(final) {
    this.samples = this.recorder.samples();
    this.duration = this.samples.length / WHISPER_SAMPLE_RATE;
    this.pyramid = this.samples.length ? buildPeakPyramid(this.samples) : null;
    const job = this.job;
    const tail = this.samples.subarray(job.committed);
    if (tail.length < LIVE_MIN_SECONDS * WHISPER_SAMPLE_RATE && !final) return;
    if (this.transcriber.status !== "ready") { if (!final) return; await this.transcriber.load(this.devicePreference); }
    const cut = final ? tail.length : tail.length > LIVE_COMMIT_SECONDS * WHISPER_SAMPLE_RATE ? splitAtSilences(tail, WHISPER_SAMPLE_RATE)[0].end : 0;
    const fixed = cut > 0;
    const range = {start: job.committed, end: job.committed + (fixed ? cut : tail.length), silent: false};
    if (!job.language) {
      this.detected = await this.transcriber.detect(this.samples.subarray(range.start, Math.min(range.end, range.start + DETECT_SECONDS * WHISPER_SAMPLE_RATE)));
      job.language = this.detected[0][0];
    }
    let words = [];
    const run = this.transcriber.transcribe(this.samples, [range], {language: job.language, task: this.task}, {
      onPartial: ({text}) => { if (!fixed) job.partial = text; },
      onChunk: data => { words = data.words; },
    });
    await run.done;
    if (fixed) {
      job.words = [...job.words, ...words];
      job.committed = range.end;
      job.provisional = [];
    } else job.provisional = words;
    job.partial = "";
  }

  /**
   * Command. Stops recording, transcribes the rest, and opens the recording as a WAV file with its transcript.
   */
  async stopRecording() {
    if (!this.recorder.recording) return;
    this.recorder.stop();
    const job = this.job;
    while (this.transcriber.busy) await new Promise(resolve => setTimeout(resolve, LIVE_INTERVAL_MS / 4));
    await this.#livePass(true);
    const samples = this.samples;
    const transcript = {language: job.language, segments: groupSegments(job.words)};
    this.job = null;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    await this.openMedia({name: `recording-${stamp}.wav`, type: "audio/wav", bytes: new Uint8Array(encodeWav(samples, WHISPER_SAMPLE_RATE))}, transcript);
    this.notify(`Recorded ${Math.round(samples.length / WHISPER_SAMPLE_RATE)} s, ${job.words.length} words.`);
  }

  /**
   * Command. Seeks playback (and the highlight) to a time.
   *
   * @param {number} time - Seconds
   */
  seek(time) {
    const clamped = Math.max(0, Math.min(time, this.duration || time));
    this.currentTime = clamped;
    if (this.element) this.element.currentTime = clamped + (clamped > 0 ? SEEK_LEAD : 0);
  }

  /**
   * Command. Seeks to a word by its index in the flat word list.
   *
   * @param {number} index - Word index
   */
  seekWord(index) {
    const word = this.shownWords[Math.max(0, Math.min(index, this.shownWords.length - 1))];
    if (word) this.seek(word.start);
  }

  /** Command. Plays or pauses. */
  togglePlay() {
    if (!this.element || !this.media) return;
    if (this.element.paused) this.element.play(); else this.element.pause();
  }

  /**
   * Query. A session archive of the media and transcript.
   *
   * @returns {Uint8Array} Zip bytes
   */
  sessionBytes() {
    const transcript = JSON.parse(toJSON(this.transcript));
    const meta = {app: "Penguin Transcribe", title: this.media ? baseName(this.media.name) : "untitled", language: this.language, task: this.task, detected: this.detected, demoId: this.media?.demoId ?? null};
    const media = this.media ? {name: this.media.name, type: this.media.type, bytes: this.media.bytes} : null;
    return packSession({transcript, meta, media});
  }

  /**
   * Command. Restores a session archive.
   *
   * @param {Uint8Array} bytes - Zip bytes
   */
  async loadSession(bytes) {
    const {meta, transcript, media} = unpackSession(bytes);
    const restored = fromJSON(JSON.stringify(transcript));
    if (media) await this.openMedia({...media, demoId: meta.demoId ?? undefined}, restored);
    else this.history = createHistory(restored);
    Object.assign(this, {language: meta.language ?? "auto", task: meta.task ?? "transcribe", detected: meta.detected ?? []});
    this.notify(`Session ${meta.title ?? ""} loaded.`);
  }
}

export const app = new App();const TOAST_MS = 3500;  // long enough to read one short sentence


