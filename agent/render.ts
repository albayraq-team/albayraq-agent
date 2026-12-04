// Render the robot assembly to a shaded SVG image (no WebGL, no native deps):
// perspective camera, painter's algorithm, two-light Lambert shading, a soft
// ground shadow and a studio background. Used for the "robot render" image in
// the design tab, the cost report and the quote package.

import type { MechanicalDesign } from './mechanical.ts';

interface RenderOptions {
  width?: number;
  height?: number;
  yaw?: number;
  pitch?: number;
  printedOnly?: boolean;
  title?: string;
  subtitle?: string;
}

function hex(c: string): [number, number, number] {
  const h = c.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export function renderAssemblySvg(design: MechanicalDesign, opts: RenderOptions = {}): string {
  const W = opts.width ?? 1200;
  const H = opts.height ?? 800;
  const yaw = opts.yaw ?? -2.25;
  const pitch = opts.pitch ?? 0.5;
  const parts = design.assembly.filter((p) => !opts.printedOnly || p.printed);

  // Bounds.
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) for (const t of p.mesh.tris) for (const v of t) for (let i = 0; i < 3; i += 1) {
    min[i] = Math.min(min[i], v[i]);
    max[i] = Math.max(max[i], v[i]);
  }
  const c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const r = Math.max(1, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2);
  const groundZ = min[2];

  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const camDist = r * 4.2;
  const raw = (x: number, y: number, z: number) => {
    const px = x - c[0];
    const py = y - c[1];
    const pz = z - c[2];
    const rx = px * cy - py * sy;
    const ry = px * sy + py * cy;
    const vy = pz * cp + ry * sp;
    const depth = ry * cp - pz * sp;
    const k = camDist / (camDist + depth);
    return [rx * k, -vy * k, depth];
  };
  // Fit the projected robot into the frame (below the title, above the footer).
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
  for (const p of parts) for (const t of p.mesh.tris) for (const v of t) {
    const [u, w] = raw(v[0], v[1], v[2]);
    bx0 = Math.min(bx0, u); bx1 = Math.max(bx1, u); by0 = Math.min(by0, w); by1 = Math.max(by1, w);
  }
  const frameTop = opts.title ? 110 : 40;
  const frameH = H - frameTop - 60;
  const scale = Math.min((W * 0.82) / Math.max(1, bx1 - bx0), frameH / Math.max(1, by1 - by0));
  const ox = W / 2 - ((bx0 + bx1) / 2) * scale;
  const oy = frameTop + frameH / 2 - ((by0 + by1) / 2) * scale;
  const view = (x: number, y: number, z: number) => {
    const [u, w, depth] = raw(x, y, z);
    return [ox + u * scale, oy + w * scale, depth];
  };

  const key = [0.45, -0.5, 0.74];
  const fill = [-0.6, 0.4, 0.5];
  const norm = (v: number[]) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return v.map((x) => x / l);
  };
  const K = norm(key);
  const F = norm(fill);

  // Direction the camera looks along, in world space (gradient of depth).
  const viewDir = [sy * cp, cy * cp, -sp];
  type Poly = { pts: number[][]; depth: number; fill: string };
  const polys: Poly[] = [];
  for (const p of parts) {
    const base = hex(p.color);
    for (const t of p.mesh.tris) {
      const [a, b, d] = t;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-9) continue;
      nx /= len; ny /= len; nz /= len;
      // Back-face culling: skip faces pointing away from the camera.
      if (nx * viewDir[0] + ny * viewDir[1] + nz * viewDir[2] > 0.02) continue;
      const P = [view(a[0], a[1], a[2]), view(b[0], b[1], b[2]), view(d[0], d[1], d[2])];
      const diff = Math.max(0, nx * K[0] + ny * K[1] + nz * K[2]) * 0.72 + Math.max(0, nx * F[0] + ny * F[1] + nz * F[2]) * 0.25 + Math.abs(nx * K[0] + ny * K[1] + nz * K[2]) * 0.08;
      const light = 0.34 + diff;
      const col = base.map((ch) => Math.min(255, Math.round(ch * light + (p.printed ? 6 : 0))));
      polys.push({ pts: P, depth: (P[0][2] + P[1][2] + P[2][2]) / 3, fill: `rgb(${col[0]},${col[1]},${col[2]})` });
    }
  }
  polys.sort((p, q) => q.depth - p.depth);

  // Soft shadow: ellipse under the footprint on the ground plane.
  const g = [
    view(min[0], min[1], groundZ), view(max[0], min[1], groundZ), view(max[0], max[1], groundZ), view(min[0], max[1], groundZ),
  ];
  const gx = g.reduce((s, p) => s + p[0], 0) / 4;
  const gy = g.reduce((s, p) => s + p[1], 0) / 4;
  const rx = (Math.max(...g.map((p) => p[0])) - Math.min(...g.map((p) => p[0]))) * 0.55;
  const ryy = (Math.max(...g.map((p) => p[1])) - Math.min(...g.map((p) => p[1]))) * 0.6;

  const f = (n: number) => n.toFixed(1);
  const body = polys.map((p) => `<path d="M${f(p.pts[0][0])} ${f(p.pts[0][1])}L${f(p.pts[1][0])} ${f(p.pts[1][1])}L${f(p.pts[2][0])} ${f(p.pts[2][1])}Z" fill="${p.fill}" stroke="${p.fill}" stroke-width="0.6" stroke-linejoin="round"/>`).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">
<defs>
<radialGradient id="bg" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#3a1626"/><stop offset="1" stop-color="#140509"/></radialGradient>
<radialGradient id="sh" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs>
<rect width="100%" height="100%" fill="url(#bg)"/>
<ellipse cx="${f(gx)}" cy="${f(gy + 6)}" rx="${f(rx)}" ry="${f(ryy)}" fill="url(#sh)"/>
${body}
${opts.title ? `<text x="36" y="52" font-size="26" font-weight="700" fill="#FFCF94">${esc(opts.title)}</text>` : ''}
${opts.subtitle ? `<text x="36" y="80" font-size="14" fill="#d6c7cd">${esc(opts.subtitle)}</text>` : ''}
<text x="${W - 36}" y="${H - 28}" font-size="12" fill="#99808a" text-anchor="end">Albayraq · concept render from the selected parts (printed parts in cream)</text>
</svg>
`;
}
