// Samples an implicit function on a grid and runs marching cubes (used by the worker and as a fallback).
import { makeFn } from './expr.js';
import { marchingCubes } from './mc.js';

export function runImplicit(job) {
  const { code, P, box, n } = job;
  const fn = makeFn(code, ['x', 'y', 'z'], P);
  const [nx, ny, nz] = n;
  const sx = nx + 1, sy = ny + 1, sz = nz + 1;
  const field = new Float32Array(sx * sy * sz);
  const dx = (box[1] - box[0]) / nx, dy = (box[3] - box[2]) / ny, dz = (box[5] - box[4]) / nz;
  let p = 0;
  for (let k = 0; k < sz; k++) {
    const z = box[4] + k * dz;
    for (let j = 0; j < sy; j++) {
      const y = box[2] + j * dy;
      for (let i = 0; i < sx; i++) {
        let v = fn(box[0] + i * dx, y, z);
        if (v > 1e30) v = 1e30; else if (v < -1e30) v = -1e30;
        field[p++] = v;
      }
    }
  }
  return marchingCubes(field, nx, ny, nz, box);
}

