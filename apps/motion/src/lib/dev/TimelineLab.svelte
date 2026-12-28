<script>
  // Dev test bench for the timeline (?lab=Timeline). Mounts the whole app, then loads a test project built only from
  // generated media: scenes, a solid, a title with keyframes, an adjustment layer with an effect, a transition, two
  // music clips with a volume envelope and fades, and markers.
  // Query: big (200 clips over an hour, for speed)   theme=dark|light   family=<theme family>
  //        (append &empty so the app opens no demo first)
  import {onMount} from "svelte";
  import App from "../../App.svelte";
  import {app, loadProject} from "../store.svelte.js";
  import {seek} from "../player.svelte.js";
  import {view} from "../components/timeline/view.svelte.js";
  import {newProject, newMedia, newClip, newEffect, uid} from "../model/project.js";
  import {generatorSpec, generatorDefaults} from "../engine/generators.js";
  import {effectSpec} from "../engine/effects.js";
  import {defaultTitle} from "../engine/titles.js";
  import {RECIPES} from "../engine/music.js";
  import {pool} from "../engine/media.js";

  const BIG_CLIPS = 200;  // the stress test's clip count (the task's performance target)
  const BIG_SECONDS = 3600;  // and its length: one hour
  const MOUNT_WAIT_MS = 300;  // App's onMount opens a demo first; load after it

  const query = new URLSearchParams(location.search);

  /** Near-pure function (new ids). A generator media. @example sceneMedia("oceanSunset").kind // "generator" */
  function sceneMedia(id) {
    const spec = generatorSpec(id);
    return newMedia({name: spec.name, kind: "generator", source: {type: "generator", generator: id, params: generatorDefaults(spec)}});
  }

  /** Near-pure function (new ids). A music media of a recipe. @example musicMedia("lofi-drift", 30).duration // 30 */
  function musicMedia(recipeId, duration) {
    const recipe = RECIPES.find(entry => entry.id === recipeId);
    return newMedia({name: recipe.name, kind: "music", duration, hasAudio: true, width: 0, height: 0,
      source: {type: "music", recipe: recipeId, seed: 1, bpm: recipe.defaultBpm, duration}});
  }

  /** Near-pure function (new ids). The small test project. */
  function smallProject() {
    const project = newProject({name: "Timeline lab"});
    const [v2, v1, a1, a2] = project.tracks;
    const ocean = sceneMedia("oceanSunset"), city = sceneMedia("citySkyline"), lofi = musicMedia("lofi-drift", 30), sting = musicMedia("neon-sting", 10);
    project.media = Object.fromEntries([ocean, city, lofi, sting].map(media => [media.id, media]));
    const clips = [
      newClip({trackId: v1.id, kind: "media", mediaId: ocean.id, name: ocean.name, start: 0, duration: 6}),
      newClip({trackId: v1.id, kind: "media", mediaId: city.id, name: city.name, start: 6, duration: 6, transition: {type: "crossfade", duration: 1, ease: "easeInOut"}}),
      newClip({trackId: v1.id, kind: "solid", solid: {color: [0.16, 0.36, 0.62]}, name: "Solid", start: 12, duration: 3}),
      newClip({trackId: v2.id, kind: "title", title: defaultTitle("rise"), name: "Letter rise", start: 1, duration: 4,
        opacity: {keys: [{t: 0, v: 0, ease: "easeOut"}, {t: 0.5, v: 1, ease: "linear"}, {t: 3.5, v: 1, ease: "easeIn"}, {t: 4, v: 0, ease: "linear"}]}}),
      newClip({trackId: v2.id, kind: "adjustment", name: "Adjustment", start: 8, duration: 3, effects: [newEffect(effectSpec("blur"))]}),
      newClip({trackId: a1.id, kind: "media", mediaId: lofi.id, name: lofi.name, start: 0, duration: 20, fadeIn: 1, fadeOut: 2,
        volume: {keys: [{t: 0, v: 1, ease: "linear"}, {t: 8, v: 1, ease: "linear"}, {t: 9, v: 0.4, ease: "linear"}, {t: 13, v: 0.4, ease: "linear"}, {t: 14, v: 1, ease: "linear"}]}}),
      newClip({trackId: a2.id, kind: "media", mediaId: sting.id, name: sting.name, start: 8.5, duration: 5}),
    ];
    project.clips = Object.fromEntries(clips.map(clip => [clip.id, clip]));
    project.markers = [{id: uid("marker"), t: 3, label: "Intro"}, {id: uid("marker"), t: 9, label: ""}];
    return project;
  }

  /** Near-pure function (new ids). The stress project: BIG_CLIPS clips spread over BIG_SECONDS on four tracks. */
  function bigProject() {
    const project = newProject({name: "Timeline stress"});
    const scenes = ["oceanSunset", "citySkyline", "desertDunes", "mistyForest"].map(sceneMedia);
    const lofi = musicMedia("lofi-drift", 30);
    project.media = Object.fromEntries([...scenes, lofi].map(media => [media.id, media]));
    const perTrack = BIG_CLIPS / project.tracks.length, length = BIG_SECONDS / perTrack;
    const clips = project.tracks.flatMap((track, row) => Array.from({length: perTrack}, (_, i) => {
      const media = track.kind === "audio" ? lofi : scenes[(i + row) % scenes.length];
      return newClip({trackId: track.id, kind: "media", mediaId: media.id, name: `${media.name} ${i + 1}`, start: i * length, duration: Math.min(length, media.duration ?? length)});
    }));
    project.clips = Object.fromEntries(clips.map(clip => [clip.id, clip]));
    return project;
  }

  onMount(() => {
    window.__lab = {app, view, seek};  // the live state for puppeteer checks (a dynamic import can load a second, HMR-versioned copy)
    const timer = setTimeout(() => {
      const project = query.has("big") ? bigProject() : smallProject();
      loadProject(project);
      pool.ensure(project);
    }, MOUNT_WAIT_MS);
    return () => clearTimeout(timer);
  });
</script>

<App />
