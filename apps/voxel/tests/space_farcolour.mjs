// The cube a world is seen as from space has the colours of its land (owner msg 295: "the colours of the cube don't match the colours of the world").
// The faces are coloured with the far land's palette and sampler (space/farcolour.js), not one fixed colour per block. Run: node tests/space_farcolour.mjs
import assert from "node:assert/strict";
import {createTerrain} from "../src/game/terrain.js";
import {paintTileArray, TILE_SIZE} from "../src/game/textures.js";
import {FACE_TILE, BLOCK_COUNT, ID, blocks} from "../src/game/blocks.js";
import {buildPalette} from "../src/game/lod/palette.js";
import {createSampler} from "../src/game/lod/sample.js";
import {toSrgbByte} from "../src/game/lod/mesh.js";
import {CUBE_WORLDS, HOME_BODY, cubeWorld} from "../src/game/space/worlds.js";
import {homeFaceOffset} from "../src/game/space/belt.js";
import {cubeLinearAt, homeLinearAt, texelColour, blurFace, CUBE_LATTICE} from "../src/game/space/farcolour.js";
import {ageSeed} from "../src/game/ages/catalog.js";

const palette = buildPalette(paintTileArray().data, TILE_SIZE, FACE_TILE, BLOCK_COUNT, ID), GRID = 24, ok = name => console.log("ok", name);
/** Pure function. The colour a block's own fixed colour gives (what the cube used to show), as bytes. */
const blockBytes = key => { const c = blocks[ID[key]].color; return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); };

// every cube world, every face: bytes, and not one flat colour
const seen = {};
for (const W of CUBE_WORLDS) {
  const terrain = createTerrain(ageSeed(W.id, "penguin")), at = cubeLinearAt(terrain, W, palette), step = W.N / GRID, distinct = new Set();
  for (let face = 0; face < 6; face++) for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const c = texelColour((u, v) => at(face, u, v), i * step, j * step, step, CUBE_LATTICE);
    assert.ok(c.every(b => Number.isInteger(b) && b >= 0 && b <= 255), `${W.id} face ${face}: ${c}`);
    distinct.add(c.join());
  }
  assert.ok(distinct.size > 8, `${W.id} is more than a few colours (${distinct.size})`);
  seen[W.id] = distinct.size;
}
ok(`every cube world is coloured from its land (colours seen per world: ${Object.entries(seen).map(([k, v]) => `${k} ${v}`).join(", ")})`);

// the Ember Cube's sea is lava, not water
{
  const W = cubeWorld("ember"), terrain = createTerrain(ageSeed("ember", "penguin")), at = cubeLinearAt(terrain, W, palette), step = W.N / GRID;
  let lava = 0, water = 0;
  for (let face = 0; face < 6; face++) for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const [r, g, b] = at(face, (i + 0.5) * step, (j + 0.5) * step);
    if (r > 0.9 && g < 0.3 && b < 0.1) lava++; else if (b > r * 2 && b > 0.3) water++;
  }
  assert.ok(lava > 0, "the Ember Cube shows lava");
  assert.equal(water, 0, "the Ember Cube has no water seas");
  ok(`the Ember Cube's sea is lava (${lava} of ${6 * GRID * GRID} samples)`);
}

// the home cube's colour is the far land's colour at the same place, and differs from the fixed grass colour where the land is not bare grass (trees, snow, sea)
{
  const terrain = createTerrain("penguin"), at = homeLinearAt(terrain, palette, [0, 0], homeFaceOffset, HOME_BODY.N), sampler = createSampler(createTerrain("penguin"), palette), step = HOME_BODY.N / GRID;
  let differs = 0, total = 0;
  const grass = blockBytes("grass");
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const u = (i + 0.5) * step, v = (j + 0.5) * step, [ox, oz] = homeFaceOffset(2), c = at(2, u, v), want = sampler.point(Math.floor(ox + u - HOME_BODY.N / 2), Math.floor(oz + v - HOME_BODY.N / 2)).rgb;
    assert.deepEqual([...c], [...want], "the home cube takes the far land's colour at its place");
    const bytes = c.map(toSrgbByte); total++;
    if (Math.hypot(...bytes.map((b, k) => b - grass[k])) > 25) differs++;
  }
  assert.ok(differs > total / 4, `the home cube is not one grass colour (${differs} of ${total} samples differ from it)`);
  ok(`the home cube shows the land's colours: ${differs} of ${total} samples differ clearly from the old fixed grass colour`);
}

// texelColour averages in linear light
assert.deepEqual(texelColour((u, v) => [u < 1 ? 1 : 0, 0, 0], 0, 0, 2, 2), [188, 0, 0]);
assert.deepEqual(texelColour(() => [0.2159, 0.2159, 0.2159], 0, 0, 16, 1), [128, 128, 128]);
ok("texelColour averages in linear light");

// blurFace: a bright texel in the middle of a dark face is spread to its neighbours in linear light; a corner keeps its own share
{
  const n = 3, data = new Uint8Array(n * n * 4).fill(0); for (let i = 0; i < n * n; i++) data[i * 4 + 3] = 255;
  data.set([255, 255, 255], 4 * 4);
  blurFace(data, n);
  assert.deepEqual([data[4 * 4], data[1 * 4], data[0]], [137, 99, 71].map(v => v), "middle, beside, corner");
  assert.equal(data[3], 255, "alpha is left alone");
  assert.equal(blurFace(Uint8Array.of(90, 90, 90, 255), 1)[0], 90);
  ok("blurFace spreads a bright texel by a 1-2-1 kernel in linear light");
}
