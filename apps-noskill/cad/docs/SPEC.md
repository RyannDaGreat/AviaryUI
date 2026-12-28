# Penguin CAD – shared data model (authoritative)

All code is plain ES modules (JS, no TypeScript) under `src/lib/`. Pure logic modules must run in Node (for tests)
AND in the browser (no DOM access at import time).

## Sketch

A sketch lives on a plane with a right-handed frame: `frame = {o:[x,y,z], x:[..], y:[..], n:[..]}` (n = x × y).
2D sketch coordinates (u,v) map to world as `o + u*x + v*y`. Units: millimetres, angles in degrees at the UI/JSON level.

```
sketch = {
  id, type:'sketch', name,
  plane: {kind:'std', name:'XY'|'XZ'|'YZ', offset:'0'} | {kind:'face', frame:{o,x,y,n}},   // (app resolves to frame)
  entities: Entity[], constraints: Constraint[]
}
```

### Entities (ids are unique strings within the sketch)
* `{id, type:'point', x, y, fixed?:boolean}`
* `{id, type:'line', a:ptId, b:ptId, construction?:boolean}`
* `{id, type:'circle', c:ptId, r:number, construction?}`           (r is a solver variable)
* `{id, type:'arc', c:ptId, a:ptId, b:ptId, construction?}`        counter-clockwise from a (start) to b (end) around c.
   Implicit: |c-a| == |c-b| (the solver must always enforce this itself; radius = |c-a|).
* `{id, type:'spline', pts:[ptId,...], closed?:boolean, construction?}`  interpolating spline through the points (>=2). Solver treats the points as ordinary unknowns; the curve itself has no residual.
* `{id, type:'gear', c:ptId, ...}` parametric profile generator; solver only cares about its centre point `c` (an ordinary point). Ignore everything else.
* Every sketch always contains reference entities: point `O` (fixed at 0,0), points `AXa`(-1e4,0) `AXb`(1e4,0) `AYa`(0,-1e4) `AYb`(0,1e4) (all fixed) and lines
  `AX`(AXa→AXb) and `AY`(AYa→AYb) with `ref:true`. They can be used in constraints like any other entities (e.g. horizontal-distance from O, symmetric about AY, point on AX).

### Constraints: `{id, type, refs:[ids], value?:number, expr?:string}`
`value` is the already-resolved number (the app evaluates `expr` before calling the solver). Dimensions (marked D) are "driving".
| type | refs | meaning |
|---|---|---|
| coincident | [pt,pt] | same position |
| pointOn | [pt, line|circle|arc] | point lies on the (infinite, for line) curve / full circle of arc |
| horizontal | [line] or [pt,pt] | same y |
| vertical | [line] or [pt,pt] | same x |
| parallel | [line,line] | |
| perpendicular | [line,line] | |
| collinear | [line,line] | |
| tangent | [lineOrCircleOrArc, lineOrCircleOrArc] | line–circle/arc: dist(center,line)=r; circle/arc–circle/arc: |c1c2| = r1±r2 (pick sign from current geometry). Typically combined with a coincident at the shared end point. |
| equal | [line,line] (length) or [circleOrArc,circleOrArc] (radius) | |
| symmetric | [pt,pt,line] mirror about line; or [pt,pt,pt] about a point | |
| midpoint | [pt,line] | point at the middle of the segment |
| concentric | [circleOrArc, circleOrArc] | centres coincide |
| fixed | [pt] | locks the point at its current position |
| distance (D) | [pt,pt] or [line] (length) or [pt,line] (perpendicular distance) | value ≥ 0 |
| hdist (D) | [pt,pt] | x(b) - x(a) = value (signed) |
| vdist (D) | [pt,pt] | y(b) - y(a) = value (signed) |
| radius (D) | [circle|arc] | |
| diameter (D) | [circle|arc] | |
| angle (D) | [line,line] | angle from direction of line1 (a→b) to direction of line2 (a→b), degrees CCW, value in (-180,180]; compare modulo 360 |

Dimensional constraints may also carry placement info for drawing (`off:[du,dv]`, ignored by solver).

## Project

```
project = {
  app:'penguin-cad', version:1, name,
  params: [{name, expr, note?}],           // global named parameters; expr evaluated in order (may reference earlier params)
  features: Feature[]                      // ordered
}
Feature = {id, type, name, suppressed?:boolean, ...}
```
Feature types (all numeric fields are expression strings so they can reference params):
* `sketch` (above)
* `extrude {sketch:id, regions:'all'|number[], dist:'10', dist2:'0', mode:'one'|'sym'|'two'|'through', reverse:false, taper:'0', op:'new'|'join'|'cut'|'intersect', target:'all'|bodyId}`
* `revolve {sketch:id, regions, axis:entityId (in that sketch), angle:'360', reverse:false, op, target}`
* `fillet {target:bodyId|'all', mode:'fillet'|'chamfer', size:'2', edges:[{p:[x,y,z] (mid), q:[x,y,z] (a point at ~25% along), len:number}]}`
* `pattern {kind:'linear'|'circular', source:featureId, dir:'X'|'Y'|'Z'|[x,y,z], count:'3', spacing:'10' (linear) | angle:'360' + center:[x,y,z] axis dir (circular)}`
* `mirror {source:featureId|'body', plane:'XY'|'XZ'|'YZ', offset:'0'}`
* `move {target:bodyId, tx,ty,tz:'0', rx,ry,rz:'0' (deg, about body bbox centre)}`

## Solver API (src/lib/solver.js)
```
export function solveSketch(sketch, opts?) -> result
  // mutates point.x/y and circle.r in place with the solved values.
  opts = {drag?:{id:ptId,x,y}, maxIter?:number}
  result = { ok:boolean, dof:number, status:'ok'|'under'|'full'|'over'|'conflict',
             conflicts:string[]   // constraint ids that cannot be satisfied / are redundant-conflicting
             free:string[]        // ids of points that still have freedom (non-zero null-space component) — for colouring
             iterations:number, residual:number }
```
