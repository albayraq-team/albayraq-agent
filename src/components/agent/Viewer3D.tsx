import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';

export interface ViewerPart {
  name: string;
  role: string;
  color: string;
  printed: boolean;
  tris: number[];
}

interface Face {
  pts: number[]; // 9 numbers
  color: [number, number, number];
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Lightweight canvas renderer (no WebGL dependency): orthographic projection,
 * painter's algorithm and flat shading. Drag to rotate, wheel to zoom.
 */
export function Viewer3D({
  parts,
  printedOnly,
  labels,
}: {
  parts: ViewerPart[] | null;
  printedOnly: boolean;
  labels: { loading: string; reset: string; hint: string };
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [yaw, setYaw] = useState(-2.3);
  const [pitch, setPitch] = useState(0.55);
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const faces = useMemo<Face[]>(() => {
    if (!parts) return [];
    const out: Face[] = [];
    for (const p of parts) {
      if (printedOnly && !p.printed) continue;
      const rgb = hexToRgb(p.color);
      for (let i = 0; i + 8 < p.tris.length; i += 9) out.push({ pts: p.tris.slice(i, i + 9), color: rgb });
    }
    return out;
  }, [parts, printedOnly]);

  const frame = useMemo(() => {
    let min = [Infinity, Infinity, Infinity];
    let max = [-Infinity, -Infinity, -Infinity];
    for (const f of faces) for (let i = 0; i < 9; i += 1) {
      const a = i % 3;
      min[a] = Math.min(min[a], f.pts[i]);
      max[a] = Math.max(max[a], f.pts[i]);
    }
    if (!faces.length) {
      min = [0, 0, 0];
      max = [1, 1, 1];
    }
    const c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    const r = Math.max(1, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2);
    return { c, r };
  }, [faces]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const scale = ((Math.min(w, h) * 0.66) / frame.r) * zoom;
    // World: X forward, Y left, Z up. View: rotate about Z (yaw) then tilt (pitch).
    const view = (x: number, y: number, z: number) => {
      const px = x - frame.c[0];
      const py = y - frame.c[1];
      const pz = z - frame.c[2];
      const rx = px * cy - py * sy;
      const ry = px * sy + py * cy;
      // Camera above and in front: far points rise on screen, high points are nearer.
      const vy = pz * cp + ry * sp;
      const vz = ry * cp - pz * sp; // depth: larger is farther from the viewer
      return [w / 2 + rx * scale, h / 2 - vy * scale, vz];
    };
    const light = [0.35, -0.55, 0.76];
    const viewDir = [sy * cp, cy * cp, -sp];
    const projected = faces.flatMap((f) => {
      const a = view(f.pts[0], f.pts[1], f.pts[2]);
      const b = view(f.pts[3], f.pts[4], f.pts[5]);
      const c = view(f.pts[6], f.pts[7], f.pts[8]);
      // World-space normal for shading.
      const ux = f.pts[3] - f.pts[0], uy = f.pts[4] - f.pts[1], uz = f.pts[5] - f.pts[2];
      const vx = f.pts[6] - f.pts[0], vy = f.pts[7] - f.pts[1], vz = f.pts[8] - f.pts[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      if (nx * viewDir[0] + ny * viewDir[1] + nz * viewDir[2] > 0.02) return []; // back face
      const shade = 0.36 + 0.64 * Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]) + 0.1;
      return [{ a, b, c, depth: (a[2] + b[2] + c[2]) / 3, color: f.color, shade }];
    });
    projected.sort((p, q) => q.depth - p.depth);

    // Ground shadow-ish line
    for (const t of projected) {
      const [r, g, b] = t.color.map((v) => Math.round(v * t.shade));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.strokeStyle = `rgb(${r},${g},${b})`;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(t.a[0], t.a[1]);
      ctx.lineTo(t.b[0], t.b[1]);
      ctx.lineTo(t.c[0], t.c[1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }, [faces, frame, yaw, pitch, zoom]);

  return (
    <div className="relative rounded-lg border border-white/10 bg-gradient-to-b from-[#2c0f1c] to-[#18070e] overflow-hidden">
      {!parts ? (
        <div className="grid h-[420px] place-items-center text-sm text-muted">
          <span className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" />{labels.loading}</span>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          className="block h-[420px] w-full cursor-grab active:cursor-grabbing touch-none"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, y: e.clientY };
            (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const dx = e.clientX - drag.current.x;
            const dy = e.clientY - drag.current.y;
            drag.current = { x: e.clientX, y: e.clientY };
            setYaw((v) => v + dx * 0.01);
            setPitch((v) => Math.max(-0.2, Math.min(1.5, v + dy * 0.01)));
          }}
          onPointerUp={() => (drag.current = null)}
          onWheel={(e) => setZoom((z) => Math.max(0.4, Math.min(4, z * (e.deltaY > 0 ? 0.9 : 1.1))))}
        />
      )}
      <div className="absolute bottom-2 start-3 text-[11px] text-faint">{labels.hint}</div>
      <button
        type="button"
        onClick={() => {
          setYaw(-2.3);
          setPitch(0.55);
          setZoom(1);
        }}
        className="absolute top-2 end-2 inline-flex items-center gap-1 rounded border border-white/15 bg-black/30 px-2 py-1 text-[11px] text-muted hover:text-ink cursor-pointer"
      >
        <RotateCcw className="size-3" />
        {labels.reset}
      </button>
    </div>
  );
}
