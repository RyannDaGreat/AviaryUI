/**
 * The layers of the board as separate sheets, for the exploded and X-ray views: where each sits when the board is whole (natural) and
 * when it is pulled apart (exploded). Heights are world y in mm, the board middle is 0. The fibreglass core stays in the middle.
 */
export const MIN_GAP = 3;  // mm between exploded sheets on a small board: a sheet this far from the next still reads as separate
export const GAP_RATIO = 0.1;  // exploded gap as a share of the board's longest side, so a big board explodes as far as it needs
const SKIN = {silk: 0.05, mask: 0.03, copper: 0.01};  // mm a sheet floats above the face in the X-ray view so sheets do not fight over one depth

/**
 * Pure function. Gap between exploded sheets for a board of the given size.
 * @example explodedGap(50, 40) // 5
 * @example explodedGap(20, 10) // 3
 */
export const explodedGap = (w, h) => Math.max(MIN_GAP, GAP_RATIO * Math.max(w, h));

/**
 * Pure function. The sheets from top to bottom.
 * @param {2|4} layers number of copper layers
 * @param {number} thickness board thickness, mm
 * @param {number} gap from explodedGap
 * @returns {{key: string, kind: 'silk'|'mask'|'copper', layer: string, label: string, natural: number, exploded: number, level: number}[]}
 *   key: unique name (a core primitive layer name); layer: 'F'/'B' for silk and mask, else the copper layer; level: steps above the core
 * @example layerStack(2, 1.6, 5).map(s => s.key) // ['F.SilkS', 'F.Mask', 'F.Cu', 'B.Cu', 'B.Mask', 'B.SilkS']
 * @example layerStack(2, 1.6, 5)[0].exploded // 15
 * @example layerStack(4, 1.6, 5).find(s => s.key === 'In1.Cu').natural // 0.4
 */
export function layerStack(layers, thickness, gap) {
  const half = thickness / 2, four = layers === 4;
  const sheets = [
    {key: "F.SilkS", kind: "silk", layer: "F", label: "Silkscreen (top)", natural: half + SKIN.silk, level: four ? 4 : 3},
    {key: "F.Mask", kind: "mask", layer: "F", label: "Solder mask (top)", natural: half + SKIN.mask, level: four ? 3 : 2},
    {key: "F.Cu", kind: "copper", layer: "F.Cu", label: "Copper (top)", natural: half + SKIN.copper, level: four ? 2 : 1},
    ...(four ? [{key: "In1.Cu", kind: "copper", layer: "In1.Cu", label: "Inner copper 1", natural: thickness / 4, level: 1}, {key: "In2.Cu", kind: "copper", layer: "In2.Cu", label: "Inner copper 2", natural: -thickness / 4, level: -1}] : []),
    {key: "B.Cu", kind: "copper", layer: "B.Cu", label: "Copper (bottom)", natural: -half - SKIN.copper, level: four ? -2 : -1},
    {key: "B.Mask", kind: "mask", layer: "B", label: "Solder mask (bottom)", natural: -half - SKIN.mask, level: four ? -3 : -2},
    {key: "B.SilkS", kind: "silk", layer: "B", label: "Silkscreen (bottom)", natural: -half - SKIN.silk, level: four ? -4 : -3},
  ];
  return sheets.map(s => ({...s, exploded: s.level * gap}));
}

/**
 * Pure function. How far exploded parts move: the top parts follow the top sheet, the bottom parts the bottom sheet.
 * @example partLift(2, 5) // 15
 * @example partLift(4, 5) // 20
 */
export const partLift = (layers, gap) => (layers === 4 ? 4 : 3) * gap;
