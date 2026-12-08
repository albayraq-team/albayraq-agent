import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';

export interface ViewerPart {
  name: string;
  role: string;
  color: string;
  printed: boolean;
  tris: number[];
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

interface Geometry {
  tri: Float32Array; // x y z nx ny nz r g b per vertex
  triCount: number;
  lines: Float32Array; // x y z r g b per vertex
  lineCount: number;
  center: [number, number, number];
  radius: number;
}

/**
 * Builds GPU buffers: flat-shaded triangles, plus "feature" edges only where
 * the surface really turns (outline of every part, corners, hole rims), so
 * the long thin triangles of a flat face never show as lines.
 */
function buildGeometry(parts: ViewerPart[], printedOnly: boolean): Geometry {
  const tri: number[] = [];
  const lines: number[] = [];
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    if (printedOnly && !p.printed) continue;
    const [r, g, b] = hexToRgb(p.color);
    const edgeColor = [r * 0.32, g * 0.32, b * 0.32];
    const edges = new Map<string, { n: number[][]; a: number[]; b: number[] }>();
    const key = (v: number[]) => `${v[0].toFixed(1)},${v[1].toFixed(1)},${v[2].toFixed(1)}`;
    for (let i = 0; i + 8 < p.tris.length; i += 9) {
      const v = [p.tris.slice(i, i + 3), p.tris.slice(i + 3, i + 6), p.tris.slice(i + 6, i + 9)];
      const ux = v[1][0] - v[0][0], uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2];
      const wx = v[2][0] - v[0][0], wy = v[2][1] - v[0][1], wz = v[2][2] - v[0][2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-9) continue;
      const longest = Math.max(Math.hypot(ux, uy, uz), Math.hypot(wx, wy, wz), Math.hypot(v[2][0] - v[1][0], v[2][1] - v[1][1], v[2][2] - v[1][2]));
      const sliver = len / longest < 0.2; // thinner than 0.2 mm: its normal is noise after rounding
      nx /= len; ny /= len; nz /= len;
      for (const q of v) {
        tri.push(q[0], q[1], q[2], nx, ny, nz, r, g, b);
        for (let a = 0; a < 3; a += 1) {
          min[a] = Math.min(min[a], q[a]);
          max[a] = Math.max(max[a], q[a]);
        }
      }
      for (let e = 0; e < 3; e += 1) {
        const a = v[e];
        const c = v[(e + 1) % 3];
        const ka = key(a);
        const kc = key(c);
        if (ka === kc) continue;
        const k = ka < kc ? `${ka}|${kc}` : `${kc}|${ka}`;
        const entry = edges.get(k) ?? { n: [], a, b: c };
        if (!sliver) entry.n.push([nx, ny, nz]);
        else entry.n.push([NaN, NaN, NaN]);
        edges.set(k, entry);
      }
    }
    for (const { n, a, b: c } of edges.values()) {
      // Boundary edge, or faces meeting at more than ~25°. Coplanar faces
      // (including overlapping copies, or thin triangles that flipped when
      // rounded) are not an edge, and neither is an edge touching a sliver.
      if (n.some((m) => Number.isNaN(m[0]))) continue;
      let sharp = n.length === 1;
      for (let x = 0; x < n.length && !sharp; x += 1)
        for (let y = x + 1; y < n.length; y += 1)
          if (Math.abs(n[x][0] * n[y][0] + n[x][1] * n[y][1] + n[x][2] * n[y][2]) < 0.9) sharp = true;
      if (!sharp) continue;
      lines.push(a[0], a[1], a[2], ...edgeColor, c[0], c[1], c[2], ...edgeColor);
    }
  }
  if (!tri.length) {
    min.splice(0, 3, 0, 0, 0);
    max.splice(0, 3, 1, 1, 1);
  }
  return {
    tri: new Float32Array(tri),
    triCount: tri.length / 9,
    lines: new Float32Array(lines),
    lineCount: lines.length / 6,
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    radius: Math.max(1, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2),
  };
}

const VERT = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
uniform mat3 uRot;
uniform vec3 uCenter;
uniform vec3 uScale;
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  vec3 p = uRot * (aPos - uCenter);
  gl_Position = vec4(p.x * uScale.x, p.y * uScale.y, p.z * uScale.z, 1.0);
  vNormal = aNormal;
  vColor = aColor;
}`;
const FRAG = `
precision mediump float;
varying vec3 vNormal;
varying vec3 vColor;
uniform vec3 uView;
uniform float uLit;
void main() {
  vec3 n = normalize(vNormal);
  if (dot(n, uView) > 0.0) n = -n; // two-sided, for open surfaces
  vec3 key = normalize(vec3(0.35, -0.55, 0.76));
  vec3 fill = normalize(vec3(-0.6, 0.5, 0.3));
  float d = 0.38 + 0.55 * max(0.0, dot(n, key)) + 0.18 * max(0.0, dot(n, fill));
  float rim = pow(1.0 - abs(dot(n, -uView)), 3.0) * 0.12;
  vec3 c = mix(vColor, vColor * d + rim, uLit);
  gl_FragColor = vec4(c, 1.0);
}`;

function compile(gl: WebGLRenderingContext) {
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
}

/**
 * WebGL viewer with a real depth buffer: drag to rotate, wheel to zoom.
 * Falls back to a message if the browser has no WebGL.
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
  const [noGl, setNoGl] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const pinch = useRef<number | null>(null);
  const glRef = useRef<{ gl: WebGLRenderingContext; prog: WebGLProgram; tri: WebGLBuffer; lines: WebGLBuffer } | null>(null);

  const geo = useMemo(() => (parts ? buildGeometry(parts, printedOnly) : null), [parts, printedOnly]);

  // GL setup and buffer upload when the model changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !geo) return;
    let state = glRef.current;
    if (!state) {
      const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
      if (!gl) {
        setNoGl(true);
        return;
      }
      const prog = compile(gl);
      if (!prog) {
        setNoGl(true);
        return;
      }
      state = { gl, prog, tri: gl.createBuffer()!, lines: gl.createBuffer()! };
      glRef.current = state;
    }
    const { gl } = state;
    gl.bindBuffer(gl.ARRAY_BUFFER, state.tri);
    gl.bufferData(gl.ARRAY_BUFFER, geo.tri, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, state.lines);
    gl.bufferData(gl.ARRAY_BUFFER, geo.lines, gl.STATIC_DRAW);
  }, [geo]);

  // Draw on every view change.
  useEffect(() => {
    const canvas = canvasRef.current;
    const state = glRef.current;
    if (!canvas || !state || !geo) return;
    const { gl, prog } = state;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.useProgram(prog);

    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // Same camera as before: rotate about Z (yaw), tilt (pitch); z = depth (larger is farther).
    const rot = new Float32Array([
      cy, sp * sy, cp * sy,
      -sy, sp * cy, cp * cy,
      0, cp, -sp,
    ]);
    const pxScale = ((Math.min(w, h) * 0.66) / geo.radius) * zoom;
    gl.uniformMatrix3fv(gl.getUniformLocation(prog, 'uRot'), false, rot);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uCenter'), geo.center);
    gl.uniform3f(gl.getUniformLocation(prog, 'uScale'), (pxScale * 2) / w, (pxScale * 2) / h, 1 / (geo.radius * 2.2));
    gl.uniform3f(gl.getUniformLocation(prog, 'uView'), sy * cp, cy * cp, -sp);

    const aPos = gl.getAttribLocation(prog, 'aPos');
    const aNormal = gl.getAttribLocation(prog, 'aNormal');
    const aColor = gl.getAttribLocation(prog, 'aColor');
    // Faces, pushed slightly back so the edge lines draw cleanly on top.
    gl.bindBuffer(gl.ARRAY_BUFFER, state.tri);
    gl.enableVertexAttribArray(aPos);
    gl.enableVertexAttribArray(aNormal);
    gl.enableVertexAttribArray(aColor);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 36, 0);
    gl.vertexAttribPointer(aNormal, 3, gl.FLOAT, false, 36, 12);
    gl.vertexAttribPointer(aColor, 3, gl.FLOAT, false, 36, 24);
    gl.uniform1f(gl.getUniformLocation(prog, 'uLit'), 1);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, geo.triCount);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // Feature edges.
    if (geo.lineCount) {
      gl.bindBuffer(gl.ARRAY_BUFFER, state.lines);
      gl.disableVertexAttribArray(aNormal);
      gl.vertexAttrib3f(aNormal, 0, 0, 1);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(aColor, 3, gl.FLOAT, false, 24, 12);
      gl.uniform1f(gl.getUniformLocation(prog, 'uLit'), 0);
      gl.drawArrays(gl.LINES, 0, geo.lineCount);
    }
  }, [geo, yaw, pitch, zoom]);

  useEffect(() => {
    const onResize = () => setZoom((z) => z); // redraw at the new size
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <div className="relative rounded-lg border border-white/10 bg-gradient-to-b from-[#2c0f1c] to-[#18070e] overflow-hidden">
      {!parts ? (
        <div className="grid h-[420px] place-items-center text-sm text-muted">
          <span className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" />{labels.loading}</span>
        </div>
      ) : noGl ? (
        <div className="grid h-[420px] place-items-center px-6 text-center text-sm text-muted">This browser has no WebGL; open the picture tab instead.</div>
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
          onTouchMove={(e) => {
            if (e.touches.length !== 2) return;
            const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            if (pinch.current) setZoom((z) => Math.max(0.4, Math.min(4, z * (d / pinch.current!))));
            pinch.current = d;
          }}
          onTouchEnd={() => (pinch.current = null)}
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
