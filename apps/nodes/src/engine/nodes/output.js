/*
  Output nodes. The Material node gathers the PBR channels: the 3D view renders them and Export writes them as PNG maps.
  Each channel is a hidden output that copies its input (or the default), so the engine keeps one texture per channel.
*/

/** Material channels: input id, label, port type, default when unconnected, file suffix on export. */
export const MATERIAL_CHANNELS = [
  {id: "baseColor", name: "Base Color", type: "color", default: [0.8, 0.8, 0.8, 1], suffix: "basecolor"},
  {id: "normal", name: "Normal", type: "color", default: [0.5, 0.5, 1, 1], suffix: "normal"},
  {id: "roughness", name: "Roughness", type: "gray", default: 0.5, suffix: "roughness"},
  {id: "metallic", name: "Metallic", type: "gray", default: 0, suffix: "metallic"},
  {id: "height", name: "Height", type: "gray", default: 0.5, suffix: "height"},
  {id: "ao", name: "Ambient Occlusion", type: "gray", default: 1, suffix: "ao"},
  {id: "emissive", name: "Emissive", type: "color", default: [0, 0, 0, 1], suffix: "emissive"},
];

export default [
  {
    type: "material",
    name: "Material",
    category: "Output",
    icon: "mdi:sphere",
    keywords: "output pbr export albedo",
    inputs: MATERIAL_CHANNELS.map(({id, name, type, default: fallback}) => ({id, name, type, default: fallback})),
    outputs: MATERIAL_CHANNELS.map(({id, name, type}) => ({id, name, type, hidden: true})),
    params: [],
    glsl: Object.fromEntries(MATERIAL_CHANNELS.map(({id}) => [id, `return in_${id}(uv);`])),
  },
];
