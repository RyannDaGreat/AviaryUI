/**
 * The built-in demo projects. Each entry loads its module only when it is opened, so the pictures are drawn on demand.
 * `load()` resolves to a project object (see the file format in common.js).
 */
export const demos = [
  {
    id: "lisbon", name: "Lisbon old town walk", icon: "mdi:walk",
    description: "Eight stops in Lisbon's old town joined by a walking route, with notes and pictures.",
    load: () => import("./lisbon.js").then((m) => m.default()),
  },
  {
    id: "hike", name: "Quandary Peak hike", icon: "mdi:terrain",
    description: "A recorded GPX track up a Colorado mountain, on 3D terrain with an elevation profile.",
    load: async () => {
      const [m, {importFile}] = await Promise.all([import("./hike.js"), import("../lib/formats.js")]);
      return m.default(importFile);
    },
  },
  {
    id: "roadtrip", name: "Pacific coast road trip", icon: "mdi:car",
    description: "San Francisco to Los Angeles by car along the coast, with seven stops and the turn list.",
    load: () => import("./roadtrip.js").then((m) => m.default()),
  },
  {
    id: "places", name: "Places I've been", icon: "mdi:earth",
    description: "Fifteen places on five continents pinned on a globe, each with a note and a picture.",
    load: () => import("./places.js").then((m) => m.default()),
  },
  {
    id: "vondelpark", name: "Vondelpark bike loop", icon: "mdi:bike",
    description: "A bike ride through Amsterdam's Vondelpark, with the park outline, labels and 3D buildings.",
    load: () => import("./vondelpark.js").then((m) => m.default()),
  },
];
