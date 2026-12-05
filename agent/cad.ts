/**
 * Manufacturing files from the same 2-D pieces the 3-D chassis is built from:
 *  - DXF (R12, mm) laid out on a laser-cutter sheet, inner cuts and outer cuts
 *    on separate layers so the cutter frees holes before the piece drops.
 *  - A parametric OpenSCAD file: thickness, hole size, standoffs and deck
 *    length are variables the user can change, then export a new STL.
 *  - Small readers used by the package verifier.
 */
import type { P2 } from './geometry.ts';
import type { FlatPart, MechanicalDesign } from './mechanical.ts';

const M3_R = 1.6;
const M25_R = 1.4;
const M2_R = 1.1;
const SHEET_W = 600; // common desktop CO2 laser bed (mm)
const SHEET_H = 400;
const GAP = 8;
const MARGIN = 10;
const LABEL_H = 9;

const f = (n: number) => (Math.abs(n) < 1e-9 ? '0' : Number(n.toFixed(3)).toString());

interface Circle {
  cx: number;
  cy: number;
  r: number;
}

/** A hole drawn with circle() is a regular polygon: recover the true circle. */
export function asCircle(poly: P2[]): Circle | null {
  if (poly.length < 8) return null;
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
  const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const d = poly.map(([x, y]) => Math.hypot(x - cx, y - cy));
  const r = d[0];
  if (r <= 0 || d.some((v) => Math.abs(v - r) > r * 1e-6)) return null;
  return { cx, cy, r };
}

const bbox = (pts: P2[]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};

export interface SheetPiece {
  part: FlatPart;
  copy: number;
  dx: number;
  dy: number;
  w: number;
  h: number;
}

export interface SheetLayout {
  pieces: SheetPiece[];
  width: number;
  height: number;
  fits_bed: boolean;
  bed: { w: number; h: number };
}

/** Shelf-pack every copy of every piece onto a sheet, widest rows first. */
export function layoutSheet(flat: FlatPart[]): SheetLayout {
  const items: Array<{ part: FlatPart; copy: number; w: number; h: number; ox: number; oy: number }> = [];
  for (const part of flat) {
    const b = bbox(part.outline);
    for (let c = 0; c < part.quantity; c += 1) items.push({ part, copy: c, w: b.x1 - b.x0, h: b.y1 - b.y0, ox: b.x0, oy: b.y0 });
  }
  items.sort((a, b) => b.h - a.h);
  const pieces: SheetPiece[] = [];
  let x = MARGIN;
  let y = MARGIN;
  let rowH = 0;
  let maxX = 0;
  for (const it of items) {
    if (x > MARGIN && x + it.w > SHEET_W - MARGIN) {
      x = MARGIN;
      y += rowH + GAP + LABEL_H;
      rowH = 0;
    }
    pieces.push({ part: it.part, copy: it.copy, dx: x - it.ox, dy: y + LABEL_H - it.oy, w: it.w, h: it.h });
    x += it.w + GAP;
    rowH = Math.max(rowH, it.h);
    maxX = Math.max(maxX, x - GAP);
  }
  const width = Math.ceil(maxX + MARGIN);
  const height = Math.ceil(y + rowH + LABEL_H + MARGIN);
  return { pieces, width, height, fits_bed: width <= SHEET_W && height <= SHEET_H, bed: { w: SHEET_W, h: SHEET_H } };
}

/** Piece numbers shown on the sheet (copies of a part share its number). */
export function partNumbers(flat: FlatPart[]): Map<string, number> {
  return new Map(flat.map((p, i) => [p.id, i + 1]));
}

function partSize(part: FlatPart) {
  const b = bbox(part.outline);
  return `${f(Math.round((b.x1 - b.x0) * 10) / 10)} x ${f(Math.round((b.y1 - b.y0) * 10) / 10)} mm`;
}

// ---------------------------------------------------------------------------
// DXF
// ---------------------------------------------------------------------------

function dxfPolyline(pts: P2[], layer: string, dx: number, dy: number): string[] {
  const out = ['0', 'POLYLINE', '8', layer, '66', '1', '70', '1', '10', '0', '20', '0', '30', '0'];
  for (const [x, y] of pts) out.push('0', 'VERTEX', '8', layer, '10', f(x + dx), '20', f(y + dy), '30', '0');
  out.push('0', 'SEQEND', '8', layer);
  return out;
}

function dxfCircle(c: Circle, layer: string, dx: number, dy: number): string[] {
  return ['0', 'CIRCLE', '8', layer, '10', f(c.cx + dx), '20', f(c.cy + dy), '30', '0', '40', f(c.r)];
}

function dxfText(text: string, x: number, y: number, height: number): string[] {
  const ascii = text.replace(/[^\x20-\x7e]/g, '').trim();
  return ['0', 'TEXT', '8', 'LABELS', '10', f(x), '20', f(y), '30', '0', '40', f(height), '1', ascii];
}

export function chassisDxf(robotName: string, design: MechanicalDesign): string {
  const sheet = layoutSheet(design.flat);
  const nums = partNumbers(design.flat);
  const ents: string[] = [];
  for (const pc of sheet.pieces) {
    for (const h of pc.part.holes) {
      const c = asCircle(h);
      ents.push(...(c ? dxfCircle(c, 'CUT_INNER', pc.dx, pc.dy) : dxfPolyline(h, 'CUT_INNER', pc.dx, pc.dy)));
    }
    const oc = pc.part.shape?.kind === 'circle' ? pc.part.shape : null;
    ents.push(...(oc ? dxfCircle(oc, 'CUT_OUTER', pc.dx, pc.dy) : dxfPolyline(pc.part.outline, 'CUT_OUTER', pc.dx, pc.dy)));
    const b = bbox(pc.part.outline);
    ents.push(...dxfText(String(nums.get(pc.part.id)), b.x0 + pc.dx, b.y1 + pc.dy + 2, 4));
  }
  // Legend under the sheet, on the LABELS layer (not cut).
  ents.push(...dxfText(`Albayraq - ${robotName} - ${design.flat[0]?.thickness_mm ?? 3} mm acrylic or plywood - units mm - cut CUT_INNER first, then CUT_OUTER`, MARGIN, -8, 3));
  design.flat.forEach((part, i) => ents.push(...dxfText(`${i + 1}  ${part.name} x${part.quantity}  (${partSize(part)})`, MARGIN, -14 - i * 5, 3)));
  const layer = (name: string, color: number) => ['0', 'LAYER', '2', name, '70', '0', '62', String(color), '6', 'CONTINUOUS'];
  return [
    '0', 'SECTION', '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1009',
    '9', '$INSUNITS', '70', '4',
    '9', '$EXTMIN', '10', '0', '20', f(-16 - design.flat.length * 5), '30', '0',
    '9', '$EXTMAX', '10', f(sheet.width), '20', f(sheet.height), '30', '0',
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LAYER', '70', '3',
    ...layer('CUT_INNER', 1), ...layer('CUT_OUTER', 5), ...layer('LABELS', 3),
    '0', 'ENDTAB',
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    ...ents,
    '0', 'ENDSEC',
    '0', 'EOF',
  ].join('\n') + '\n';
}

export interface DxfSummary {
  closed_polylines: number;
  circles: number;
  texts: number;
  layers: string[];
  max_x: number;
  max_y: number;
  min_x: number;
  min_y: number;
  finite: boolean;
}

/** Read a DXF back (group-code pairs) for the package verifier. */
export function readDxf(text: string): DxfSummary {
  const lines = text.split(/\r?\n/);
  const s: DxfSummary = { closed_polylines: 0, circles: 0, texts: 0, layers: [], max_x: -Infinity, max_y: -Infinity, min_x: Infinity, min_y: Infinity, finite: true };
  let entity = '';
  let inEntities = false;
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim();
    const value = lines[i + 1].trim();
    if (code === '2' && value === 'ENTITIES') inEntities = true;
    if (code === '0') {
      entity = value;
      if (inEntities && value === 'CIRCLE') s.circles += 1;
      if (inEntities && value === 'TEXT') s.texts += 1;
      if (value === 'ENDSEC') inEntities = false;
      continue;
    }
    if (code === '2' && entity === 'LAYER') s.layers.push(value);
    if (!inEntities) continue;
    if (entity === 'POLYLINE' && code === '70' && (Number(value) & 1) === 1) s.closed_polylines += 1;
    if ((entity === 'VERTEX' || entity === 'CIRCLE') && (code === '10' || code === '20')) {
      const n = Number(value);
      if (!Number.isFinite(n)) s.finite = false;
      if (code === '10') {
        s.max_x = Math.max(s.max_x, n);
        s.min_x = Math.min(s.min_x, n);
      } else {
        s.max_y = Math.max(s.max_y, n);
        s.min_y = Math.min(s.min_y, n);
      }
    }
  }
  return s;
}

/** Expected cut entities for a design (outlines + holes, every copy). */
export function expectedCuts(design: MechanicalDesign) {
  let polylines = 0;
  let circles = 0;
  for (const part of design.flat) {
    const holeCircles = part.holes.filter((h) => asCircle(h)).length;
    const outlineIsCircle = part.shape?.kind === 'circle' ? 1 : 0;
    circles += part.quantity * (holeCircles + outlineIsCircle);
    polylines += part.quantity * (part.holes.length - holeCircles + (1 - outlineIsCircle));
  }
  return { polylines, circles };
}

/** Preview of the cutting sheet for the website (SVG, y up flipped to screen). */
export function laserPreviewSvg(robotName: string, design: MechanicalDesign): string {
  const sheet = layoutSheet(design.flat);
  const nums = partNumbers(design.flat);
  const s = 1.6;
  const W = sheet.width * s;
  const H = sheet.height * s;
  const Y = (y: number) => H - y * s;
  const path = (pts: P2[], dx: number, dy: number) => `M${pts.map(([x, y]) => `${f((x + dx) * s)} ${f(Y(y + dy))}`).join('L')}Z`;
  let body = '';
  for (const pc of sheet.pieces) {
    const oc = pc.part.shape?.kind === 'circle' ? pc.part.shape : null;
    body += oc
      ? `<circle cx="${f((oc.cx + pc.dx) * s)}" cy="${f(Y(oc.cy + pc.dy))}" r="${f(oc.r * s)}" fill="#fff7ec" stroke="#1c7ed6" stroke-width="1.4"/>`
      : `<path d="${path(pc.part.outline, pc.dx, pc.dy)}" fill="#fff7ec" stroke="#1c7ed6" stroke-width="1.4"/>`;
    for (const h of pc.part.holes) {
      const c = asCircle(h);
      body += c
        ? `<circle cx="${f((c.cx + pc.dx) * s)}" cy="${f(Y(c.cy + pc.dy))}" r="${f(c.r * s)}" fill="#fff" stroke="#e03131" stroke-width="1.1"/>`
        : `<path d="${path(h, pc.dx, pc.dy)}" fill="#fff" stroke="#e03131" stroke-width="1.1"/>`;
    }
    const b = bbox(pc.part.outline);
    const cx = ((b.x0 + b.x1) / 2 + pc.dx) * s;
    const cy = Y(b.y1 + pc.dy) - 9;
    body += `<circle cx="${f(cx)}" cy="${f(cy)}" r="8" fill="#18070e"/><text x="${f(cx)}" y="${f(cy + 4)}" font-size="11" font-weight="700" fill="#ffcf94" text-anchor="middle">${nums.get(pc.part.id)}</text>`;
  }
  const pad = 40;
  const listY = H + 26;
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const list = design.flat.map((part, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = col * Math.max(300, W / 2);
    const y = listY + row * 18;
    return `<circle cx="${f(x + 8)}" cy="${f(y - 4)}" r="8" fill="#18070e"/><text x="${f(x + 8)}" y="${f(y)}" font-size="11" font-weight="700" fill="#ffcf94" text-anchor="middle">${i + 1}</text><text x="${f(x + 22)}" y="${f(y)}" font-size="12" fill="#343a40">${esc(part.name)} ×${part.quantity} · ${esc(partSize(part))}</text>`;
  }).join('');
  const listH = Math.ceil(design.flat.length / 2) * 18 + 10;
  const legendY = listY + listH + 14;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${f(Math.max(W, 620) + 2 * pad)}" height="${f(legendY + pad)}" viewBox="${-pad} ${-pad} ${f(Math.max(W, 620) + 2 * pad)} ${f(legendY + 2 * pad)}" font-family="ui-monospace,Menlo,Consolas,monospace">
<rect x="${-pad}" y="${-pad}" width="${f(Math.max(W, 620) + 2 * pad)}" height="${f(legendY + 2 * pad)}" fill="#f7f3ee"/>
<rect x="0" y="0" width="${f(W)}" height="${f(H)}" fill="#fff" stroke="#adb5bd" stroke-dasharray="6 5"/>
<text x="0" y="-14" font-size="13" font-weight="700" fill="#18070e">${robotName.replace(/&/g, '&amp;').replace(/</g, '&lt;')} — laser-cut sheet ${sheet.width} × ${sheet.height} mm (${design.flat[0]?.thickness_mm ?? 3} mm)</text>
${body}
${list}
<g font-size="11" fill="#495057"><line x1="0" y1="${legendY - 4}" x2="22" y2="${legendY - 4}" stroke="#e03131" stroke-width="2"/><text x="28" y="${legendY}">cut first (holes)</text>
<line x1="170" y1="${legendY - 4}" x2="192" y2="${legendY - 4}" stroke="#1c7ed6" stroke-width="2"/><text x="198" y="${legendY}">cut last (outlines)</text>
<text x="360" y="${legendY}">${sheet.fits_bed ? `fits a ${sheet.bed.w} × ${sheet.bed.h} mm bed` : `larger than a ${sheet.bed.w} × ${sheet.bed.h} mm bed: split across two sheets`}</text></g>
</svg>`;
}

// ---------------------------------------------------------------------------
// OpenSCAD
// ---------------------------------------------------------------------------

const ident = (id: string) => id.replace(/[^a-z0-9_]/gi, '_').toLowerCase();
const pts = (p: P2[]) => `[${p.map(([x, y]) => `[${f(x)}, ${f(y)}]`).join(', ')}]`;

function scadOutline(part: FlatPart, isMain: boolean): string {
  const sh = part.shape;
  if (sh?.kind === 'circle') return `translate([${f(sh.cx)}, ${f(sh.cy)}]) circle(r = ${f(sh.r)}, $fn = 128);`;
  if (sh?.kind === 'rounded_rect') {
    const len = `${f(sh.x1 - sh.x0)}${isMain ? ' + extra_length' : ''}`;
    const r = isMain ? 'corner_radius' : f(sh.r);
    return `translate([${f(sh.x0)}, ${f(sh.y0)}]) offset(r = ${r}) offset(delta = -${r}) square([${len}, ${f(sh.y1 - sh.y0)}]);`;
  }
  return `polygon(${pts(part.outline)});`;
}

function scadHoles(part: FlatPart): { code: string[]; m3: number; other: number } {
  const code: string[] = [];
  let m3 = 0;
  let other = 0;
  for (const h of part.holes) {
    const c = asCircle(h);
    if (c && Math.abs(c.r - M3_R) < 0.01) {
      code.push(`    translate([${f(c.cx)}, ${f(c.cy)}, -1]) cylinder(d = m3_hole, h = thickness + 2);`);
      m3 += 1;
    } else if (c && Math.abs(c.r - M25_R) < 0.01) {
      code.push(`    translate([${f(c.cx)}, ${f(c.cy)}, -1]) cylinder(d = m25_hole, h = thickness + 2);`);
      other += 1;
    } else if (c && Math.abs(c.r - M2_R) < 0.01) {
      code.push(`    translate([${f(c.cx)}, ${f(c.cy)}, -1]) cylinder(d = m2_hole, h = thickness + 2);`);
      other += 1;
    } else if (c) {
      code.push(`    translate([${f(c.cx)}, ${f(c.cy)}, -1]) cylinder(r = ${f(c.r)}, h = thickness + 2);`);
      other += 1;
    } else {
      code.push(`    translate([0, 0, -1]) linear_extrude(thickness + 2) polygon(${pts(h)});`);
      other += 1;
    }
  }
  return { code, m3, other };
}

export function chassisScad(robotName: string, design: MechanicalDesign): string {
  const main = design.flat[0];
  const lines: string[] = [
    `// Albayraq — ${robotName}: parametric chassis`,
    '// Open in OpenSCAD (free, openscad.org). Change a value below, press F6 (render),',
    '// then File > Export > Export as STL. All sizes are in millimetres.',
    '// Hole and standoff positions come from the boards the agent chose; keep them unless you change a board.',
    '',
    '/* [Plate] */',
    `thickness = ${f(main?.thickness_mm ?? 3)};      // plate thickness`,
    'extra_length = 0;   // adds length at the front edge of the main deck (holes stay where they are)',
    `corner_radius = ${f(main?.shape?.kind === 'rounded_rect' ? main.shape.r : 6)};   // main deck corner radius`,
    '',
    '/* [Holes] */',
    'm3_hole = 3.2;      // M3 clearance; try 3.4 if your printer makes holes small',
    'm25_hole = 2.8;     // M2.5 (Raspberry Pi, PCA9685, BNO085)',
    'm2_hole = 2.2;      // M2 (Nano, Pico, Pi camera, QTR sensors)',
    '',
    '/* [Standoffs and battery bay] */',
    'standoff_height = 6;',
    'standoff_diameter = 6.4;',
    'rail_height = 8;    // battery bay rails',
    '',
    '/* [Layout] */',
    'part_gap = 10;      // space between parts on the print bed',
    '$fn = 48;',
    '',
  ];
  const calls: string[] = [];
  let offsetY = 0;
  design.flat.forEach((part, idx) => {
    const name = ident(part.id);
    const isMain = idx === 0;
    const holes = scadHoles(part);
    lines.push(`// ${part.name}${part.quantity > 1 ? ` (make ${part.quantity})` : ''}: ${holes.m3} M3 holes, ${holes.other} other openings`);
    lines.push(`module ${name}() {`);
    lines.push('  difference() {');
    lines.push(`    linear_extrude(thickness) ${scadOutline(part, isMain)}`);
    lines.push(...holes.code);
    lines.push('  }');
    if (part.standoffs?.length) {
      // One loop per screw size; the boss is the hole plus a 1.6 mm wall.
      const groups = new Map<string, typeof part.standoffs>();
      part.standoffs.forEach((p, i) => {
        const screw = part.standoff_screws?.[i] ?? 'M3';
        groups.set(screw, [...(groups.get(screw) ?? []), p]);
      });
      for (const [screw, list] of groups) {
        const hole = screw === 'M2' ? 'm2_hole' : screw === 'M2.5' ? 'm25_hole' : 'm3_hole';
        const boss = screw === 'M3' ? 'standoff_diameter' : `${hole} + 3.2`;
        lines.push(`  for (p = ${pts(list)}) // ${screw}`);
        lines.push('    translate([p[0], p[1], thickness]) difference() {');
        lines.push(`      cylinder(d = ${boss}, h = standoff_height);`);
        lines.push(`      translate([0, 0, -1]) cylinder(d = ${hole}, h = standoff_height + 2);`);
        lines.push('    }');
      }
    }
    if (part.rails?.length) {
      lines.push(`  for (r = [${part.rails.map(([a, b, c, d]) => `[${f(a)}, ${f(b)}, ${f(c)}, ${f(d)}]`).join(', ')}])`);
      lines.push('    translate([r[0], r[1], thickness]) cube([r[2] - r[0], r[3] - r[1], rail_height]);');
    }
    lines.push('}');
    lines.push('');
    const b = bbox(part.outline);
    for (let c = 0; c < part.quantity; c += 1) {
      calls.push(`translate([${f(-b.x0)}, ${f(-b.y0)} + ${f(offsetY)} + ${calls.length} * part_gap, 0]) ${name}();`);
      offsetY += b.y1 - b.y0;
    }
  });
  lines.push('// Every part laid flat, side by side, ready to print.');
  lines.push(...calls);
  lines.push('');
  return lines.join('\n');
}

export interface ScadSummary {
  modules_defined: string[];
  modules_called: string[];
  balanced: boolean;
  parameters: string[];
  m3_holes: number;
}

export function readScad(text: string): ScadSummary {
  const code = text.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const count = (ch: string) => code.split(ch).length - 1;
  const defined = [...code.matchAll(/module\s+(\w+)\s*\(/g)].map((m) => m[1]);
  const called = [...new Set([...code.matchAll(/\)\s*(\w+)\(\);/g)].map((m) => m[1]).filter((n) => defined.includes(n)))];
  return {
    modules_defined: defined,
    modules_called: called,
    balanced: count('{') === count('}') && count('(') === count(')') && count('[') === count(']'),
    parameters: [...code.matchAll(/^(\w+)\s*=\s*[^;]+;/gm)].map((m) => m[1]),
    m3_holes: (code.match(/cylinder\(d = m3_hole, h = thickness \+ 2\)/g) ?? []).length,
  };
}
