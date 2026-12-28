/**
 * Values computed from the project, kept up to date by Svelte. Read them in components as `calc.netlist`, `calc.pads`, ...
 */
import {app, fillsNow} from "./store.svelte.js";
import {buildNetlist} from "../core/netlist.js";
import {placedPads} from "../core/board.js";
import {computeConnectivity} from "../core/connectivity.js";

class Calc {
  netlist = $derived.by(() => buildNetlist($state.snapshot(app.project.schematic)));
  pads = $derived.by(() => placedPads($state.snapshot(app.project.board), $state.snapshot(app.project.library.footprints)));
  connectivity = $derived.by(() => computeConnectivity($state.snapshot(app.project.board), this.pads, fillsNow()));
  /** Pad count per net, for the nets list. */
  netCounts = $derived.by(() => { const m = new Map(); for (const p of this.pads) if (p.net) m.set(p.net, (m.get(p.net) ?? 0) + 1); return m; });
}

export const calc = new Calc();
