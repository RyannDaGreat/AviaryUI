/**
 * Worker: slices models to G-code, or parses a G-code file, off the main thread.
 * Messages in:  {type: "slice", objects: [{name, triangles}], settings} | {type: "parse", text}
 * Messages out: {type: "progress", fraction, stage} | {type: "done", gcode, warnings, stats, parsed} | {type: "error", message}
 * `parsed` is the typed-array preview data of gcode/parse.js; its buffers are transferred, not copied.
 */
import {sliceObjects} from "../engine/slicer.js";
import {parseGcode} from "../gcode/parse.js";

/** Pure function. Every ArrayBuffer behind the typed arrays of a (flat) result object, for transfer. */
const buffersOf = parsed => Object.values(parsed).filter(value => ArrayBuffer.isView(value)).map(view => view.buffer);

/** Command. Posts the result with its typed arrays transferred. */
function finish(gcode, warnings, stats, filamentDiameter) {
  const parsed = parseGcode(gcode, {filamentDiameter});
  self.postMessage({type: "done", gcode, warnings, stats, parsed}, buffersOf(parsed));
}

self.onmessage = ({data}) => {
  try {
    if (data.type === "slice") {
      const result = sliceObjects({
        objects: data.objects,
        settings: data.settings,
        onProgress: (fraction, stage) => self.postMessage({type: "progress", fraction, stage}),
      });
      self.postMessage({type: "progress", fraction: 1, stage: "Preparing preview"});
      finish(result.gcode, result.warnings, result.stats, data.settings.filamentDiameter);
    } else if (data.type === "parse") {
      finish(data.text, [], null, undefined);
    } else {
      throw new Error(`unknown message ${data.type}`);
    }
  } catch (error) {
    console.error(error);
    self.postMessage({type: "error", message: error.message});
  }
};
