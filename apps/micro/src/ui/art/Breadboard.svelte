<script>
  /** Breadboard art. Local origin = the board's top-left corner. All holes are one path (400 holes). */
  import {PART_TYPES, BREADBOARD_COLUMNS} from "../../parts/catalog.js";

  const HOLE = 0.5;  // hole width in grid units
  const holes = PART_TYPES.breadboard.pins({});
  const HOLES_PATH = holes.map(({x, y}) => `M${x - HOLE / 2} ${y - HOLE / 2}h${HOLE}v${HOLE}h${-HOLE}z`).join("");
  const RAIL_X = [2.3, 32.7];  // rail line extent
  const ROW_LABELS = [["j", 4], ["i", 5], ["h", 6], ["g", 7], ["f", 8], ["e", 11], ["d", 12], ["c", 13], ["b", 14], ["a", 15]];
  const COLUMN_LABEL_STEP = 5;
  const columnLabels = Array.from({length: BREADBOARD_COLUMNS / COLUMN_LABEL_STEP + 1}, (_, i) => Math.max(1, i * COLUMN_LABEL_STEP));
</script>

<g class="breadboard">
  <rect x="0" y="0" width="33" height="19" rx="0.6" fill="var(--bb-body)" stroke="var(--bb-body-shade)" stroke-width="0.18" />
  <rect x="1.2" y="8.75" width="30.6" height="1.5" fill="var(--bb-body-shade)" />
  <line x1={RAIL_X[0]} y1="0.5" x2={RAIL_X[1]} y2="0.5" stroke="var(--bb-rail-plus)" stroke-width="0.14" />
  <line x1={RAIL_X[0]} y1="2.5" x2={RAIL_X[1]} y2="2.5" stroke="var(--bb-rail-minus)" stroke-width="0.14" />
  <line x1={RAIL_X[0]} y1="16.5" x2={RAIL_X[1]} y2="16.5" stroke="var(--bb-rail-minus)" stroke-width="0.14" />
  <line x1={RAIL_X[0]} y1="18.5" x2={RAIL_X[1]} y2="18.5" stroke="var(--bb-rail-plus)" stroke-width="0.14" />
  <path d={HOLES_PATH} fill="var(--bb-hole)" />
  {#each ROW_LABELS as [letter, y]}<text x="1" y={y + 0.2} text-anchor="middle" font-size="0.6" fill="var(--bb-hole)" opacity="0.8">{letter}</text>{/each}
  {#each columnLabels as n}<text x={n + 1} y="3.2" text-anchor="middle" font-size="0.5" fill="var(--bb-hole)" opacity="0.8">{n}</text>{/each}
  {#each [["+", 1, "var(--bb-rail-plus)"], ["-", 2, "var(--bb-rail-minus)"], ["-", 17, "var(--bb-rail-minus)"], ["+", 18, "var(--bb-rail-plus)"]] as [sign, y, fill]}
    <text x="1" y={y + 0.22} text-anchor="middle" font-size="0.8" {fill} font-weight="700">{sign}</text>
  {/each}
</g>
