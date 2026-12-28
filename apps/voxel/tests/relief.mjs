// Surface detail (textures/relief.js) checks without a browser: the @example lines of its pure functions, and the baked array of the real
// tile atlas (size, determinism, flat cutouts, bold rock).
// Run: node tests/relief.mjs     Exit code 1 when a check fails.
const {TILES} = await import("../src/game/blocks.js"); // blocks first: families.js and the door tiles import it in a cycle
const {paintTileArray} = await import("../src/game/textures.js");
const {makeRng} = await import("../src/game/textures/core.js");
const R = await import("../src/game/textures/relief.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

check("tileLuma white", R.tileLuma(new Uint8Array(1024).fill(255), 0)[0] === 1);
check("tileLuma black", R.tileLuma(Uint8Array.from({length: 1024}, (_, i) => i % 4 === 3 ? 255 : 0), 0)[7] === 0);
const ramp = Float32Array.from({length: 256}, (_, i) => (i % 16) * 0.1);
check("sobelSlopes of a ramp", near(R.sobelSlopes(ramp).du[5 * 16 + 5], 0.1, 1e-5) && near(R.sobelSlopes(ramp).dv[5 * 16 + 5], 0));
check("encodeSlope", R.encodeSlope(0) === 128 && R.encodeSlope(R.SLOPE_RANGE) === 255 && R.encodeSlope(-9) === 1);
check("decodeSlope round trip", R.decodeSlope(128) === 0 && near(R.decodeSlope(R.encodeSlope(1)), 1, 0.017));
check("isSolidTile", R.isSolidTile(new Uint8Array(1024).fill(255), 0) && !R.isSolidTile(new Uint8Array(1024), 0));
check("tileStrength", R.tileStrength("stone") === 1.3 && R.tileStrength("space_regolith") === 1.5 && R.tileStrength("door_book_page") === 0);
check("craterField has bowls", R.craterField(makeRng(1), 3, 2, 4, 0.3).some(v => v < -0.05));
check("plankSeams", near(R.plankSeams(0.3)[3 * 16], -0.3) && R.plankSeams(0.3)[0] === 0);
check("grainField range", R.grainField(makeRng(2), true, 0.2).every(v => v >= 0 && v <= 0.2));
check("sandRipples", R.sandRipples(0.1)[0] === 0);
check("reliefTexels", R.reliefTexels(new Float32Array(256), 1)[0] === 128 && R.reliefTexels(new Float32Array(256), 1)[3] === 255);

const {data, layout} = paintTileArray();
const t0 = performance.now(), a = R.paintRelief(data, layout, TILES), ms = performance.now() - t0, b = R.paintRelief(data, layout, TILES);
check("one relief layer per colour layer", a.length === layout.total * 1024, `${layout.total} layers, ${a.length} bytes, baked in ${ms.toFixed(0)} ms`);
check("deterministic", a.every((v, i) => v === b[i]));
const layerBytes = name => a.slice(TILES.indexOf(name) * 1024, TILES.indexOf(name) * 1024 + 1024);
check("a cutout tile is flat", layerBytes("oak_leaves").every((v, i) => i % 4 === 3 ? v === 255 : i % 4 === 2 ? v === 0 : v === 128));
const steepest = name => Math.max(...Array.from(layerBytes(name)).filter((_, i) => i % 4 < 2).map(v => Math.abs(R.decodeSlope(v))));
check("stone has relief", steepest("stone") > 0.3, `steepest slope ${steepest("stone").toFixed(2)}`);
check("moon dust has more relief than glass", steepest("space_regolith") > 0.3 && steepest("glass") === 0);
process.exit(failed ? 1 : 0);
