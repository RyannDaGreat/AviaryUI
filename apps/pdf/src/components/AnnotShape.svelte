<!--
  AnnotShape: one annotation drawn in SVG, inside a group whose coordinates are the page's PDF user space (y up).
  Text is stretched to the Helvetica width the file uses (textLength), so the screen wraps and fits like the saved page whatever font the system has.
  It draws from the same numbers the writer's appearance streams use (lib/pdf/appearance.js), so the screen matches the saved file.
-->
<script>
  import {NOTE_SIZE} from "../lib/model.js";
  import {cssColor} from "../lib/ui.svelte.js";
  import {
    freetextLayout, stampLayout, textWidth, STAMP_FONT, arrowHead, noteIconPath, NOTE_ICON_LINES, NOTE_ICON_STROKE, NOTE_OUTLINE_SHADE, NOTE_LINES_SHADE,
    quadSegment, UNDERLINE_POSITION, STRIKEOUT_POSITION, DECORATION_THICKNESS, smoothSegments, shade,
  } from "../lib/pdf/appearance.js";

  let {annot} = $props();
  const color = $derived(cssColor(annot.color));
  const fill = $derived(annot.fill ? cssColor(annot.fill) : "none");
  const [x1, y1, x2, y2] = $derived(annot.rect ?? [0, 0, 0, 0]);

  /**
   * Pure function. SVG points of a quad, drawn around its edge.
   * @param {number[]} q - [x1,y1, x2,y2, x3,y3, x4,y4] (upper-left, upper-right, lower-left, lower-right)
   * @returns {string}
   * @example quadPoints([0, 10, 50, 10, 0, 0, 50, 0]) // "0,10 50,10 50,0 0,0"
   */
  const quadPoints = q => `${q[0]},${q[1]} ${q[2]},${q[3]} ${q[6]},${q[7]} ${q[4]},${q[5]}`;

  /**
   * Pure function. SVG path data of a note icon outline in its unit box (y down).
   * @param {Array<Array<string|number>>} cmds - noteIconPath()
   * @returns {string}
   * @example iconPath([["M", 0, 0], ["L", 1, 1], ["Z"]]) // "M0 0L1 1Z"
   */
  const iconPath = cmds => cmds.map(([op, ...a]) => op + a.join(" ")).join("");

  /**
   * Pure function. SVG path data of a smoothed ink stroke (the same spline the saved file uses).
   * @param {number[]} flat - [x0, y0, x1, y1, ...]
   * @returns {string}
   * @example inkPath([0, 0, 10, 0]).startsWith("M0 0C") // true
   * @example inkPath([3, 4]) // "M3 4L3 4"
   */
  const inkPath = flat => flat.length === 2 ? `M${flat[0]} ${flat[1]}L${flat[0]} ${flat[1]}` : `M${flat[0]} ${flat[1]}` + smoothSegments(flat).map(s => `C${s.join(" ")}`).join("");

  const text = $derived(annot.type === "freetext" ? freetextLayout(annot.rect, annot.text, annot.fontSize) : []);
  const stamp = $derived(annot.type === "stamp" ? stampLayout(annot.rect, annot.label) : null);
  const head = $derived(annot.type === "line" && annot.arrow ? arrowHead(annot.points, annot.width) : null);
  const noteLines = NOTE_ICON_LINES.map(([a, v, b]) => `M${a} ${v}L${b} ${v}`).join("");
</script>

<g class="annot" data-id={annot.id} opacity={annot.opacity}>
  {#if annot.type === "highlight"}
    {#each annot.quads as q}<polygon points={quadPoints(q)} fill={color} style="mix-blend-mode: multiply" />{/each}
  {:else if annot.type === "underline" || annot.type === "strikeout"}
    {#each annot.quads as q}
      {@const m = quadSegment(q, annot.type === "underline" ? UNDERLINE_POSITION : STRIKEOUT_POSITION)}
      <line x1={m.seg[0]} y1={m.seg[1]} x2={m.seg[2]} y2={m.seg[3]} stroke={color} stroke-width={m.height * DECORATION_THICKNESS} />
    {/each}
  {:else if annot.type === "note"}
    <g transform="translate({annot.x} {annot.y}) scale({NOTE_SIZE} {-NOTE_SIZE})">
      <path d={iconPath(noteIconPath())} fill={color} stroke={cssColor(shade(annot.color, NOTE_OUTLINE_SHADE))} stroke-width={NOTE_ICON_STROKE} stroke-linejoin="round" />
      <path d={noteLines} fill="none" stroke={cssColor(shade(annot.color, NOTE_LINES_SHADE))} stroke-width={NOTE_ICON_STROKE} stroke-linecap="round" />
    </g>
  {:else if annot.type === "freetext"}
    {#if annot.fill}<rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} fill={fill} />{/if}
    <svg x={x1} y={y1} width={x2 - x1} height={y2 - y1} viewBox="{x1} {y1} {x2 - x1} {y2 - y1}" overflow="hidden">
      {#each text as line}
        <text transform="translate({line.x} {line.y}) scale(1 -1)" font-size={annot.fontSize} fill={color} font-family="Helvetica, Arial, sans-serif" textLength={textWidth(line.text, annot.fontSize) || undefined} lengthAdjust="spacingAndGlyphs" xml:space="preserve">{line.text}</text>
      {/each}
    </svg>
  {:else if annot.type === "ink"}
    {#each annot.paths as path}<path d={inkPath(path)} fill="none" stroke={color} stroke-width={annot.width} stroke-linecap="round" stroke-linejoin="round" />{/each}
  {:else if annot.type === "rect"}
    <rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} fill={fill} stroke={annot.width > 0 ? color : "none"} stroke-width={annot.width} stroke-linejoin="round" />
  {:else if annot.type === "ellipse"}
    <ellipse cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} rx={(x2 - x1) / 2} ry={(y2 - y1) / 2} fill={fill} stroke={annot.width > 0 ? color : "none"} stroke-width={annot.width} />
  {:else if annot.type === "line"}
    <line x1={annot.points[0]} y1={annot.points[1]} x2={annot.points[2]} y2={annot.points[3]} stroke={color} stroke-width={annot.width} stroke-linecap="round" />
    {#if head}<polyline points="{head[0]},{head[1]} {head[2]},{head[3]} {head[4]},{head[5]}" fill="none" stroke={color} stroke-width={annot.width} stroke-linecap="round" stroke-linejoin="round" />{/if}
  {:else if stamp}
    <rect x={x1 + stamp.borderWidth / 2} y={y1 + stamp.borderWidth / 2} width={x2 - x1 - stamp.borderWidth} height={y2 - y1 - stamp.borderWidth} rx={stamp.radius} fill="none" stroke={color} stroke-width={stamp.borderWidth} />
    <text transform="translate({stamp.x} {stamp.y}) scale(1 -1)" font-size={stamp.fontSize} fill={color} font-family="Helvetica, Arial, sans-serif" font-weight="bold" textLength={textWidth(stamp.text, stamp.fontSize, STAMP_FONT) || undefined} lengthAdjust="spacingAndGlyphs">{stamp.text}</text>
  {/if}
</g>
