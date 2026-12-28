/**
 * Sunburst: a watch dial finish. Fine radial brushing (which throws a bright bar of light through the centre that turns
 * as the dial does), a fumé fade from the material colour at the centre to color2 at the rim, and a printed minute
 * track. Made for scale 1 on a disc whose UV centre (0.5, 0.5) is the pinion and whose rim is at radius 0.5.
 */
import {hexToRgb, mixRgb, paintTile, valueNoise} from "./marble.js";

const TRACK_OUTER = 0.478;   // UV radius of the printed minute track's outer line (the rim is 0.5)
const TRACK_INNER = 0.452;   // UV radius where the minute ticks start
const LINE = 0.0022;         // UV width of printed lines (~0.07 mm on a 32 mm dial)
const FIVE_MINUTE_TICK = 2.2;  // five-minute ticks are this many times wider than minute ticks
const HUB_FADE = 0.06;       // UV radius inside which the brushing fades out (it would alias to noise at the pinion)

export default {
  name: "sunburst",
  label: "Sunburst",
  params: {scale: 1, color2: "#050b1c", rays: 900, fume: 0.85, print: "#e8e6e0", roughness: 0.22, bump: 6, seed: 1},
  /**
   * Near-pure function (allocates canvases). The whole dial face.
   *
   * Args:
   *   size (number): canvas side in px
   *   base (string): colour at the centre
   *   params ({color2: colour at the rim, rays: brush lines around, fume: 0..1 strength of the fade,
   *            print: minute track colour, roughness, bump: brushing depth, seed: integer variant})
   *
   * Returns:
   *   {color, roughness, height}: canvases
   *
   * Examples:
   *   >>> // paint({size: 1024, base: "#1d3f8a", params: {color2: "#050b1c", rays: 900, fume: 0.85, print: "#e8e6e0", roughness: 0.22, bump: 6, seed: 1}}) -> blue fumé sunburst dial
   */
  paint({size, base, params}) {
    const centre = hexToRgb(base), rim = hexToRgb(params.color2), ink = hexToRgb(params.print);
    return paintTile(size, (u, v) => {
      const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y), turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;  // 0 at 12, clockwise
      const brush = valueNoise(turn * params.rays, r * 6, params.rays, params.seed, 1e6) * Math.min(1, r / HUB_FADE);
      const fade = Math.pow(Math.min(1, r / 0.5), 1.6) * params.fume;
      let color = mixRgb(centre, rim, fade).map(channel => channel * (0.94 + 0.12 * brush));
      const minute = turn * 60, nearTick = Math.abs(minute - Math.round(minute)) * 2 * Math.PI * r / 60;  // UV distance to the nearest tick line
      const tickWidth = Math.round(minute) % 5 === 0 ? LINE * FIVE_MINUTE_TICK : LINE;
      const ink1 = r > TRACK_INNER && r < TRACK_OUTER && nearTick < tickWidth / 2;
      const ink2 = Math.abs(r - TRACK_OUTER) < LINE / 2;
      const printed = ink1 || ink2;
      if (printed) color = ink;
      return {color, roughness: printed ? 0.5 : params.roughness, height: printed ? 0.5 : 0.5 + (brush - 0.5) * 0.8};
    });
  },
};
