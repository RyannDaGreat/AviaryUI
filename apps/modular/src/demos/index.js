/** Built-in demo patches, in Demos-menu order; the first is the start-up patch. Each JSON file is a saved patch (see lib/patch.svelte.js). */
import drone from "./drone.json";
import techno from "./techno.json";
import berlin from "./berlin.json";
import bells from "./bells.json";
import percussion from "./percussion.json";
import keys from "./keys.json";

export const DEMOS = [
  {id: "drone", name: "Ambient drone", file: drone},
  {id: "techno", name: "Techno sequence", file: techno},
  {id: "berlin", name: "Berlin-school arpeggio", file: berlin},
  {id: "bells", name: "Generative bells", file: bells},
  {id: "percussion", name: "Percussion", file: percussion},
  {id: "keys", name: "Play the keyboard", file: keys},
];
