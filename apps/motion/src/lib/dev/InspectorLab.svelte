<script>
  // Dev test bench for the inspector, the Grade page and the graph editor (?lab=Inspector&empty). Loads a small project
  // built only from generated media (a scene with a grade and keyed position, a title, a solid with a transition, an
  // adjustment clip with curves, music) into the whole app, so every inspector section has something to show.
  // App options still apply: &select=<clip index> &page=color &t=<seconds> &theme=light. Always pass &empty: it keeps
  // App from opening its first demo over this project.
  import App from "../../App.svelte";
  import {onMount} from "svelte";
  import {app, loadProject} from "../store.svelte.js";
  import {newProject, newMedia, newClip, newEffect} from "../model/project.js";
  import {ramp} from "../model/anim.js";
  import {GENERATORS, generatorDefaults} from "../engine/generators.js";
  import {defaultTitle} from "../engine/titles.js";
  import {effectSpec} from "../engine/effects.js";
  import {RECIPES} from "../engine/music.js";

  const SCENE_SECONDS = 6, SOLID_SECONDS = 4, TITLE_SECONDS = 5;  // clip lengths: long enough to key across, short enough to see whole

  /**
   * Near-pure function (new ids). The lab project. Clip order (for ?select): 0 scene, 1 solid, 2 title, 3 adjustment, 4 music.
   *
   * @returns {object} Project
   *
   * @example labProject().tracks.length // 4
   */
  function labProject() {
    const project = newProject({name: "Inspector lab"});
    const [v2, v1, a1] = project.tracks;
    const add = (media, fields) => {
      if (media) project.media[media.id] = media;
      const clip = newClip({mediaId: media?.id ?? null, ...fields});
      project.clips[clip.id] = clip;
      return clip;
    };
    const aurora = GENERATORS.find(spec => spec.id === "aurora");
    const scene = newMedia({name: aurora.name, kind: "generator", source: {type: "generator", generator: aurora.id, params: generatorDefaults(aurora)}});
    add(scene, {trackId: v1.id, kind: "media", name: aurora.name, start: 0, duration: SCENE_SECONDS,
      transform: {x: ramp(-120, 120, 0, 4), y: 0, scale: 1, rotation: 0, anchorX: 0, anchorY: 0},
      effects: [newEffect(effectSpec("grade"), {lift: [0.02, 0, -0.03], gain: [-0.04, 0.01, 0.06], saturation: 1.15}), newEffect(effectSpec("vignette"))]});
    add(null, {trackId: v1.id, kind: "solid", name: "Solid", start: SCENE_SECONDS, duration: SOLID_SECONDS, solid: {color: [0.16, 0.36, 0.62]},
      transition: {type: "crossfade", duration: 1, ease: "easeInOut"}});
    add(null, {trackId: v2.id, kind: "title", name: "Letter rise", start: 1, duration: TITLE_SECONDS, title: defaultTitle("rise"), opacity: ramp(0, 1, 0, 0.8)});
    add(null, {trackId: v2.id, kind: "adjustment", name: "Adjustment", start: 7, duration: 3, effects: [newEffect(effectSpec("curves"))]});
    const recipe = RECIPES[0];
    const music = newMedia({name: recipe.name, kind: "music", duration: recipe.defaultDuration, hasAudio: true, width: 0, height: 0,
      source: {type: "music", recipe: recipe.id, seed: 1, bpm: recipe.defaultBpm, duration: recipe.defaultDuration}});
    add(music, {trackId: a1.id, kind: "media", name: recipe.name, start: 0, duration: SCENE_SECONDS + SOLID_SECONDS});
    return project;
  }

  loadProject(labProject());

  // Lab-only options: &graph=<param path> opens the graph editor on that parameter of the selected clip;
  // &scroll=bottom scrolls the inspector to its end (the effects stack). App's onMount (a child's) has run by now.
  const query = new URLSearchParams(location.search);
  const SCROLL_SETTLE_MS = 500;  // the inspector renders its sections after the selection lands
  onMount(() => {
    if (query.has("graph")) Object.assign(app, {timelineView: "graph", selectedParam: {clipId: app.selection[0], path: query.get("graph")}});
    if (query.get("scroll") === "bottom") setTimeout(() => document.querySelector(".inspector .scroll").scrollTo(0, document.body.scrollHeight * 10), SCROLL_SETTLE_MS);
  });
</script>

<App />
