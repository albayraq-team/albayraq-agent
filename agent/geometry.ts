// Small solid-modelling kernel for printable robot parts: boxes, cylinders,
// tubes and extruded 2-D outlines with holes, plus STL output. Units are mm.
// X = forward, Y = left, Z = up.

export type V3 = [number, number, number];
export type Tri = [V3, V3, V3];
export type P2 = [number, number];

export interface Mesh {
  tris: Tri[];
}

export const mesh = (tris: Tri[] = []): Mesh => ({ tris });

export function merge(...meshes: Mesh[]): Mesh {
  return { tris: meshes.flatMap((m) => m.tris) };
}

export function mapMesh(m: Mesh, fn: (v: V3) => V3, flip = false): Mesh {
  return {
    tris: m.tris.map(([a, b, c]) => (flip ? [fn(a), fn(c), fn(b)] : [fn(a), fn(b), fn(c)]) as Tri),
  };
}

export const translate = (m: Mesh, dx: number, dy: number, dz: number) =>
  mapMesh(m, ([x, y, z]) => [x + dx, y + dy, z + dz]);

/** Rotate about Z by degrees. */
export function rotateZ(m: Mesh, deg: number): Mesh {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return mapMesh(m, ([x, y, z]) => [x * c - y * s, x * s + y * c, z]);
}

export function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Mesh {
  const p: V3[] = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  const q = (a: number, b: number, c: number, d: number): Tri[] => [
    [p[a], p[b], p[c]],
    [p[a], p[c], p[d]],
  ];
  return {
    tris: [
      ...q(0, 3, 2, 1), // bottom
      ...q(4, 5, 6, 7), // top
      ...q(0, 1, 5, 4),
      ...q(1, 2, 6, 5),
      ...q(2, 3, 7, 6),
      ...q(3, 0, 4, 7),
    ],
  };
}

export function circle(cx: number, cy: number, r: number, seg = 24): P2[] {
  return Array.from({ length: seg }, (_, i) => {
    const a = (i / seg) * Math.PI * 2;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as P2;
  });
}

export function roundedRect(x0: number, y0: number, x1: number, y1: number, r: number, seg = 6): P2[] {
  const pts: P2[] = [];
  const corners: Array<[number, number, number]> = [
    [x1 - r, y0 + r, -90],
    [x1 - r, y1 - r, 0],
    [x0 + r, y1 - r, 90],
    [x0 + r, y0 + r, 180],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= seg; i += 1) {
      const a = ((start + (90 * i) / seg) * Math.PI) / 180;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return pts;
}

export function rect(x0: number, y0: number, x1: number, y1: number): P2[] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

const area2 = (poly: P2[]) => poly.reduce((s, [x, y], i) => {
  const [nx, ny] = poly[(i + 1) % poly.length];
  return s + x * ny - nx * y;
}, 0);

const ccw = (poly: P2[]) => (area2(poly) > 0 ? poly : poly.slice().reverse());
const cw = (poly: P2[]) => (area2(poly) < 0 ? poly : poly.slice().reverse());

/** Snap to a 1e-6 mm grid so the same point computed twice is bit-identical. */
const snap = (n: number) => Math.round(n * 1e6) / 1e6;
const snapRing = (ring: P2[]): P2[] => ring.map(([x, y]) => [snap(x), snap(y)] as P2);

/** y of a ring edge at x, always interpolated from its left end so both faces and walls agree. */
function edgeYAt(a: P2, b: P2, x: number): number {
  const [l, r] = a[0] <= b[0] ? [a, b] : [b, a];
  if (x === l[0]) return l[1];
  if (x === r[0]) return r[1];
  return snap(l[1] + ((r[1] - l[1]) * (x - l[0])) / (r[0] - l[0]));
}

/**
 * Triangulate the region inside `outline` and outside `holes` (even-odd) by
 * slab decomposition: cut at every vertex x, and inside each vertical slab
 * every pair of crossing edges bounds a trapezoid. Exact for any set of
 * non-intersecting rings, with no special cases for holes.
 */
export function triangulateRegion(outline: P2[], holes: P2[][]): Array<[P2, P2, P2]> {
  const rings = [outline, ...holes].map(snapRing);
  const edges: Array<[P2, P2]> = [];
  for (const ring of rings) ring.forEach((p, i) => edges.push([p, ring[(i + 1) % ring.length]]));
  const xs = [...new Set(rings.flatMap((r) => r.map((p) => p[0])))].sort((a, b) => a - b);
  const out: Array<[P2, P2, P2]> = [];
  const yAt = ([a, b]: [P2, P2], x: number) => edgeYAt(a, b, x);
  for (let i = 0; i + 1 < xs.length; i += 1) {
    const xa = xs[i];
    const xb = xs[i + 1];
    if (xb - xa < 1e-7) continue;
    const xm = (xa + xb) / 2;
    const crossing = edges
      .filter(([a, b]) => Math.min(a[0], b[0]) < xm && Math.max(a[0], b[0]) > xm)
      .map((e) => ({ ya: yAt(e, xa), yb: yAt(e, xb), ym: yAt(e, xm) }))
      .sort((p, q) => p.ym - q.ym);
    for (let k = 0; k + 1 < crossing.length; k += 2) {
      const lo = crossing[k];
      const hi = crossing[k + 1];
      const p1: P2 = [xa, lo.ya];
      const p2: P2 = [xb, lo.yb];
      const p3: P2 = [xb, hi.yb];
      const p4: P2 = [xa, hi.ya];
      if (hi.yb - lo.yb > 1e-9) out.push([p1, p2, p3]);
      if (hi.ya - lo.ya > 1e-9) out.push([p1, p3, p4]);
    }
  }
  return out;
}

/**
 * Extrude a 2-D outline (with holes) between z0 and z1 as a closed,
 * consistently oriented solid. The slab triangulation puts vertices part-way
 * along vertical cuts and ring edges; every triangle and wall is split at those
 * points so each edge is shared by exactly two faces (no T-junctions), which
 * is what slicers mean by "watertight".
 */
export function extrude(outline: P2[], holes: P2[][], z0: number, z1: number): Mesh {
  const rings = [outline, ...holes].map(snapRing);
  const face = triangulateRegion(rings[0], rings.slice(1));
  const xs = [...new Set(rings.flatMap((r) => r.map((p) => p[0])))].sort((a, b) => a - b);
  // Every face vertex, grouped by x, sorted by y.
  const atX = new Map<number, number[]>();
  for (const t of face) for (const [x, y] of t) {
    const list = atX.get(x) ?? [];
    list.push(y);
    atX.set(x, list);
  }
  for (const [x, list] of atX) atX.set(x, [...new Set(list)].sort((a, b) => a - b));
  /** Points strictly between a and b that other faces put on segment a–b, in order from a. */
  const between = (a: P2, b: P2): P2[] => {
    if (a[0] === b[0]) {
      const lo = Math.min(a[1], b[1]);
      const hi = Math.max(a[1], b[1]);
      const ys = (atX.get(a[0]) ?? []).filter((y) => y > lo && y < hi);
      if (b[1] < a[1]) ys.reverse();
      return ys.map((y) => [a[0], y] as P2);
    }
    const lo = Math.min(a[0], b[0]);
    const hi = Math.max(a[0], b[0]);
    const inner = xs.filter((x) => x > lo && x < hi);
    if (b[0] < a[0]) inner.reverse();
    return inner.map((x) => [x, edgeYAt(a, b, x)] as P2);
  };

  const tris: Tri[] = [];
  const cap = (p: P2[], z: number, up: boolean) => {
    const [a, b, c] = p;
    tris.push(up ? [[a[0], a[1], z], [b[0], b[1], z], [c[0], c[1], z]] : [[a[0], a[1], z], [c[0], c[1], z], [b[0], b[1], z]]);
  };
  for (const t of face) {
    // At most one side of a slab triangle is vertical; split it where the next slab has corners.
    let done = false;
    for (let i = 0; i < 3 && !done; i += 1) {
      const a = t[i];
      const b = t[(i + 1) % 3];
      const c = t[(i + 2) % 3];
      if (a[0] !== b[0]) continue;
      const mids = between(a, b);
      if (!mids.length) continue;
      const chain = [a, ...mids, b];
      for (let k = 0; k + 1 < chain.length; k += 1) {
        cap([chain[k], chain[k + 1], c], z1, true);
        cap([chain[k], chain[k + 1], c], z0, false);
      }
      done = true;
    }
    if (!done) {
      cap(t, z1, true);
      cap(t, z0, false);
    }
  }
  const walls = (ring: P2[]) => {
    ring.forEach((p, i) => {
      const n = ring[(i + 1) % ring.length];
      const chain = [p, ...between(p, n), n];
      for (let k = 0; k + 1 < chain.length; k += 1) {
        const [u, v] = [chain[k], chain[k + 1]];
        tris.push([[u[0], u[1], z0], [v[0], v[1], z0], [v[0], v[1], z1]]);
        tris.push([[u[0], u[1], z0], [v[0], v[1], z1], [u[0], u[1], z1]]);
      }
    });
  };
  walls(ccw(rings[0]));
  rings.slice(1).forEach((h) => walls(cw(h)));
  return { tris };
}

export interface MeshCheck {
  triangles: number;
  /** Directed edges with no matching opposite edge: 0 means closed and consistently oriented. */
  open_edges: number;
  degenerate: number;
  /** Signed volume in cm³; positive means normals point outwards. */
  volume_cm3: number;
  watertight: boolean;
}

/** Slicer-style check on a triangle soup (vertices welded at 0.001 mm, as written to STL). */
export function checkMesh(tris: ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>>): MeshCheck {
  const key = (v: ReadonlyArray<number>) => `${v[0].toFixed(3)},${v[1].toFixed(3)},${v[2].toFixed(3)}`;
  const count = new Map<string, number>();
  let degenerate = 0;
  let vol = 0;
  for (const t of tris) {
    const ks = t.map(key);
    if (ks[0] === ks[1] || ks[1] === ks[2] || ks[0] === ks[2]) {
      degenerate += 1;
      continue;
    }
    for (let i = 0; i < 3; i += 1) {
      const e = `${ks[i]}|${ks[(i + 1) % 3]}`;
      count.set(e, (count.get(e) ?? 0) + 1);
    }
    const [a, b, c] = t;
    vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  let open = 0;
  for (const [e, n] of count) {
    const [a, b] = e.split('|');
    const back = count.get(`${b}|${a}`) ?? 0;
    if (back < n) open += n - back;
  }
  const volume_cm3 = vol / 1000;
  return { triangles: tris.length, open_edges: open, degenerate, volume_cm3, watertight: open === 0 && volume_cm3 > 0 };
}

/** Read an ASCII STL back into triangles (used by the package verifier). */
export function parseStl(text: string): number[][][] {
  const v = [...text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
  const out: number[][][] = [];
  for (let i = 0; i + 2 < v.length; i += 3) out.push([v[i], v[i + 1], v[i + 2]]);
  return out;
}

/** Vertical plate in the X-Z plane (normal along Y), thickness t starting at y0. */
export function plateXZ(outline: P2[], holes: P2[][], y0: number, t: number): Mesh {
  // Build in XY with (x, z) as (x, y), extrude along "z" = Y, then swap axes.
  const m = extrude(outline, holes, y0, y0 + t);
  return mapMesh(m, ([x, y, z]) => [x, z, y], true);
}

/** Vertical plate in the Y-Z plane (normal along X), thickness t starting at x0. */
export function plateYZ(outline: P2[], holes: P2[][], x0: number, t: number): Mesh {
  const m = extrude(outline, holes, x0, x0 + t);
  return mapMesh(m, ([y, z, x]) => [x, y, z]);
}

export function cylinder(cx: number, cy: number, z0: number, z1: number, r: number, seg = 24): Mesh {
  return extrude(circle(cx, cy, r, seg), [], z0, z1);
}

export function tube(cx: number, cy: number, z0: number, z1: number, rOut: number, rIn: number, seg = 20): Mesh {
  return extrude(circle(cx, cy, rOut, seg), [circle(cx, cy, rIn, seg)], z0, z1);
}

/** Cylinder whose axis runs along Y (wheels, motor shafts). */
export function cylinderY(cx: number, cz: number, y0: number, y1: number, r: number, seg = 28): Mesh {
  const m = extrude(circle(cx, cz, r, seg), [], y0, y1);
  return mapMesh(m, ([x, z, y]) => [x, y, z], true);
}

/** Cylinder whose axis runs along X (ultrasonic transducers). */
export function cylinderX(cy: number, cz: number, x0: number, x1: number, r: number, seg = 24): Mesh {
  const m = extrude(circle(cy, cz, r, seg), [], x0, x1);
  return mapMesh(m, ([y, z, x]) => [x, y, z]);
}

function normal([a, b, c]: Tri): V3 {
  const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(...n) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}

export function toStl(name: string, m: Mesh): string {
  const f = (n: number) => (Math.abs(n) < 1e-9 ? 0 : n).toFixed(3);
  const lines = [`solid ${name}`];
  for (const t of m.tris) {
    const n = normal(t);
    lines.push(`  facet normal ${f(n[0])} ${f(n[1])} ${f(n[2])}`, '    outer loop');
    for (const v of t) lines.push(`      vertex ${f(v[0])} ${f(v[1])} ${f(v[2])}`);
    lines.push('    endloop', '  endfacet');
  }
  lines.push(`endsolid ${name}`);
  return lines.join('\n') + '\n';
}

/** Volume in cm³ (sum of bodies; overlaps between separate bodies count twice). */
export function volumeCm3(m: Mesh): number {
  let v = 0;
  for (const [a, b, c] of m.tris) {
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return Math.abs(v) / 1000;
}

export function bounds(m: Mesh) {
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const t of m.tris) for (const p of t) for (let i = 0; i < 3; i += 1) {
    min[i] = Math.min(min[i], p[i]);
    max[i] = Math.max(max[i], p[i]);
  }
  return { min, max };
}
