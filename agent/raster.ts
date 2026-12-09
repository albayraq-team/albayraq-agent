// Server-side renderer with a real depth buffer, so faces never cut through
// each other the way a painter's sort does. Renders at 2x and averages down
// (anti-aliasing), lights each face with a key and fill light, and draws
// outlines from the depth and normal buffers (silhouettes, corners, part
// borders), never along the inside of a flat face. Output is a PNG.

import { deflateSync } from 'node:zlib';
import type { MechanicalDesign } from './mechanical.ts';

export interface RasterOptions {
  width?: number;
  height?: number;
  yaw?: number;
  pitch?: number;
  printedOnly?: boolean;
  /** Space kept free at the top for a title drawn over the image (px). */
  top?: number;
  /** Transparent background instead of the studio gradient. */
  transparent?: boolean;
}

function hex(c: string): [number, number, number] {
  const h = c.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
/** Minimal RGBA PNG encoder. */
export function encodePng(w: number, h: number, rgba: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y += 1) {
    const row = y * (w * 4 + 1);
    raw[row] = 1; // Sub filter: compresses smooth gradients well
    for (let x = 0; x < w * 4; x += 1) {
      const v = rgba[y * w * 4 + x];
      const left = x >= 4 ? rgba[y * w * 4 + x - 4] : 0;
      raw[row + 1 + x] = (v - left) & 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// One design object per generated design, so the picture cache follows it.
const cache = new WeakMap<object, Map<string, Buffer>>();

export function renderAssemblyPng(design: MechanicalDesign, opts: RasterOptions = {}): Buffer {
  const key = JSON.stringify(opts);
  const hit = cache.get(design)?.get(key);
  if (hit) return hit;
  const W = opts.width ?? 1600;
  const H = opts.height ?? 1060;
  const S = 2; // supersampling factor
  const w = W * S;
  const h = H * S;
  const yaw = opts.yaw ?? -2.25;
  const pitch = opts.pitch ?? 0.5;
  const parts = design.assembly.filter((p) => !opts.printedOnly || p.printed);

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) for (const t of p.mesh.tris) for (const v of t) for (let i = 0; i < 3; i += 1) {
    min[i] = Math.min(min[i], v[i]);
    max[i] = Math.max(max[i], v[i]);
  }
  if (!Number.isFinite(min[0])) { min.fill(0); max.fill(1); }
  const c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const r = Math.max(1, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const camDist = r * 4.2;
  const raw = (x: number, y: number, z: number): [number, number, number] => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const rx = px * cy - py * sy;
    const ry = px * sy + py * cy;
    const vy = pz * cp + ry * sp;
    const depth = ry * cp - pz * sp;
    const k = camDist / (camDist + depth);
    return [rx * k, -vy * k, depth];
  };
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
  for (const p of parts) for (const t of p.mesh.tris) for (const v of t) {
    const [u, q] = raw(v[0], v[1], v[2]);
    bx0 = Math.min(bx0, u); bx1 = Math.max(bx1, u); by0 = Math.min(by0, q); by1 = Math.max(by1, q);
  }
  const top = (opts.top ?? 0) * S;
  const margin = 0.06;
  const frameH = h - top - h * margin * 2;
  const scale = Math.min((w * (1 - margin * 2)) / Math.max(1e-6, bx1 - bx0), frameH / Math.max(1e-6, by1 - by0));
  const ox = w / 2 - ((bx0 + bx1) / 2) * scale;
  const oy = top + h * margin + frameH / 2 - ((by0 + by1) / 2) * scale;

  const depth = new Float32Array(w * h).fill(Infinity);
  const color = new Uint8Array(w * h * 3);
  const normal = new Int8Array(w * h * 3);
  const partId = new Int16Array(w * h).fill(-1);

  const norm = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return v.map((x) => x / l); };
  const K = norm([0.45, -0.5, 0.74]);
  const F = norm([-0.6, 0.4, 0.5]);
  const viewDir = [sy * cp, cy * cp, -sp];

  parts.forEach((p, pi) => {
    const base = hex(p.color);
    for (const t of p.mesh.tris) {
      const [a, b, d] = t;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-12) continue;
      nx /= len; ny /= len; nz /= len;
      // Two-sided: light the side that faces the camera.
      if (nx * viewDir[0] + ny * viewDir[1] + nz * viewDir[2] > 0) { nx = -nx; ny = -ny; nz = -nz; }
      const dk = nx * K[0] + ny * K[1] + nz * K[2];
      const df = nx * F[0] + ny * F[1] + nz * F[2];
      const light = 0.36 + Math.max(0, dk) * 0.66 + Math.max(0, df) * 0.22 + Math.abs(dk) * 0.06;
      const col = base.map((ch) => Math.min(255, Math.round(ch * light + (p.printed ? 6 : 0))));
      const pa = raw(a[0], a[1], a[2]), pb = raw(b[0], b[1], b[2]), pd = raw(d[0], d[1], d[2]);
      const ax = ox + pa[0] * scale, ay = oy + pa[1] * scale, az = pa[2];
      const bx = ox + pb[0] * scale, by = oy + pb[1] * scale, bz = pb[2];
      const cx = ox + pd[0] * scale, cy2 = oy + pd[1] * scale, cz = pd[2];
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy2)));
      const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy2)));
      if (x0 > x1 || y0 > y1) continue;
      const area = (bx - ax) * (cy2 - ay) - (cx - ax) * (by - ay);
      if (Math.abs(area) < 1e-9) continue;
      const inv = 1 / area;
      const n0 = Math.round(nx * 127), n1 = Math.round(ny * 127), n2 = Math.round(nz * 127);
      const c0 = col[0], c1 = col[1], c2 = col[2];
      // Edge functions are linear in x and y: step them instead of recomputing.
      const e0dx = -(cy2 - by) * inv, e0dy = (cx - bx) * inv;
      const e1dx = -(ay - cy2) * inv, e1dy = (ax - cx) * inv;
      const px0 = x0 + 0.5, py0 = y0 + 0.5;
      let r0 = ((bx - px0) * (cy2 - py0) - (cx - px0) * (by - py0)) * inv;
      let r1 = ((cx - px0) * (ay - py0) - (ax - px0) * (cy2 - py0)) * inv;
      const eps = -1e-6;
      const e2dx = -e0dx - e1dx;
      for (let y = y0; y <= y1; y += 1, r0 += e0dy, r1 += e1dy) {
        // Only the part of the row inside all three edges (scanline span).
        let lo = 0, hi = x1 - x0;
        const r2 = 1 - r0 - r1;
        for (let k = 0; k < 3; k += 1) {
          const v = k === 0 ? r0 : k === 1 ? r1 : r2;
          const dv = k === 0 ? e0dx : k === 1 ? e1dx : e2dx;
          if (dv > -1e-12 && dv < 1e-12) { if (v < eps) { lo = 1; hi = 0; } continue; }
          const t = (eps - v) / dv; // where this edge function crosses zero
          if (dv > 0) { const c = Math.ceil(t - 1e-9); if (c > lo) lo = c; }
          else { const f = Math.floor(t + 1e-9); if (f < hi) hi = f; }
        }
        if (lo > hi) continue;
        let w0 = r0 + e0dx * lo, w1 = r1 + e1dx * lo;
        let i = y * w + x0 + lo;
        for (let x = x0 + lo; x <= x0 + hi; x += 1, w0 += e0dx, w1 += e1dx, i += 1) {
          const w2 = 1 - w0 - w1;
          if (w0 < eps || w1 < eps || w2 < eps) continue;
          const z = w0 * az + w1 * bz + w2 * cz;
          if (z >= depth[i]) continue;
          depth[i] = z;
          const k = i * 3;
          color[k] = c0; color[k + 1] = c1; color[k + 2] = c2;
          normal[k] = n0; normal[k + 1] = n1; normal[k + 2] = n2;
          partId[i] = pi;
        }
      }
    }
  });

  // Outlines: a pixel next to a depth jump, a different part, or a turn in
  // the surface of more than ~30° is darkened.
  const edge = new Uint8Array(w * h);
  const gap = r * 0.012;
  const differs = (i: number, j: number) => {
    if (partId[i] < 0 && partId[j] < 0) return false;
    if (partId[i] !== partId[j]) return true;
    const dot = (normal[i * 3] * normal[j * 3] + normal[i * 3 + 1] * normal[j * 3 + 1] + normal[i * 3 + 2] * normal[j * 3 + 2]) / (127 * 127);
    if (dot < 0.86) return true;
    return Math.abs(depth[i] - depth[j]) > gap;
  };
  for (let y = 0; y < h - 1; y += 1) for (let x = 0; x < w - 1; x += 1) {
    const i = y * w + x;
    if (differs(i, i + 1) || differs(i, i + w)) {
      // Mark the nearer pixel so the line sits on the front object.
      const j = differs(i, i + 1) ? i + 1 : i + w;
      edge[depth[i] <= depth[j] ? i : j] = 1;
    }
  }

  // Ground shadow: soft ellipse under the footprint.
  const g = [raw(min[0], min[1], min[2]), raw(max[0], min[1], min[2]), raw(max[0], max[1], min[2]), raw(min[0], max[1], min[2])].map(([u, q]) => [ox + u * scale, oy + q * scale]);
  const gx = g.reduce((s, p) => s + p[0], 0) / 4;
  const gy = g.reduce((s, p) => s + p[1], 0) / 4 + 6 * S;
  const srx = (Math.max(...g.map((p) => p[0])) - Math.min(...g.map((p) => p[0]))) * 0.58;
  const sry = (Math.max(...g.map((p) => p[1])) - Math.min(...g.map((p) => p[1]))) * 0.62;

  // Resolve: background, shadow, model, outlines, then average 2x2.
  const out = new Uint8Array(W * H * 4);
  for (let Y = 0; Y < H; Y += 1) for (let X = 0; X < W; X += 1) {
    let rr = 0, gg = 0, bb = 0, aa = 0;
    for (let sy2 = 0; sy2 < S; sy2 += 1) for (let sx = 0; sx < S; sx += 1) {
      const x = X * S + sx, y = Y * S + sy2, i = y * w + x;
      let pr: number, pg: number, pb: number, pa = 255;
      if (partId[i] >= 0) {
        pr = color[i * 3]; pg = color[i * 3 + 1]; pb = color[i * 3 + 2];
        if (edge[i]) { pr *= 0.3; pg *= 0.3; pb *= 0.3; }
      } else {
        const dx = (x - gx) / srx, dy = (y - gy) / sry;
        const shadow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy)) * 0.55;
        if (opts.transparent) {
          pr = 0; pg = 0; pb = 0; pa = Math.round(255 * shadow);
        } else {
          // Radial studio background (#3a1626 centre to #140509 edge).
          const fx = x / w - 0.5, fy = y / h - 0.38;
          const t = Math.min(1, Math.sqrt(fx * fx + fy * fy) / 0.75);
          pr = (0x3a + (0x14 - 0x3a) * t) * (1 - shadow);
          pg = (0x16 + (0x05 - 0x16) * t) * (1 - shadow);
          pb = (0x26 + (0x09 - 0x26) * t) * (1 - shadow);
        }
      }
      rr += pr * pa; gg += pg * pa; bb += pb * pa; aa += pa;
    }
    const o = (Y * W + X) * 4;
    const n = S * S;
    out[o] = aa ? Math.round(rr / aa) : 0;
    out[o + 1] = aa ? Math.round(gg / aa) : 0;
    out[o + 2] = aa ? Math.round(bb / aa) : 0;
    out[o + 3] = Math.round(aa / n);
  }
  const png = encodePng(W, H, out);
  if (!cache.has(design)) cache.set(design, new Map());
  cache.get(design)!.set(key, png);
  return png;
}
