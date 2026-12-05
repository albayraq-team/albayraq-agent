// Mechanical design: a printable chassis sized around the parts the agent
// actually chose (board hole patterns, motor brackets, wheel and caster
// heights, battery bay, sensor mounts), plus an assembly model of the whole
// robot for the 3-D preview. Dimensions are typical module sizes sold in
// Jordan; the design notes say to check them against the real parts.

import type { RobotType } from '../src/types.ts';
import type { QuoteItem } from './engine.ts';
import {
  box,
  circle,
  cylinder,
  cylinderX,
  cylinderY,
  extrude,
  merge,
  mesh,
  plateXZ,
  plateYZ,
  rect,
  roundedRect,
  toStl,
  translate,
  tube,
  volumeCm3,
  type Mesh,
  type P2,
} from './geometry.ts';

// ---------------------------------------------------------------------------
// Part dimensions (mm)
// ---------------------------------------------------------------------------

interface BoardDim {
  l: number;
  w: number;
  h: number;
  /** Mounting-hole centres relative to the board centre; empty = zip-tie slots. */
  holes: P2[];
  color: string;
}

const centred = (dx: number, dy: number): P2[] => [[-dx / 2, -dy / 2], [dx / 2, -dy / 2], [dx / 2, dy / 2], [-dx / 2, dy / 2]];

const BOARDS: Record<string, BoardDim> = {
  'NANO-R3': { l: 45, w: 18, h: 8, holes: centred(40.6, 15.2), color: '#1c7ed6' },
  OWNED: { l: 68.6, w: 53.3, h: 12, holes: [[-20.3, -24.1], [-19, 24.1], [31.8, -18.9], [31.8, 9]], color: '#1c7ed6' },
  'ESP32-DEVKIT': { l: 51.5, w: 28.5, h: 10, holes: centred(46.5, 23.5), color: '#343a40' },
  'PICO-W': { l: 51, w: 21, h: 4, holes: centred(47, 11.4), color: '#2b8a3e' },
  'F411-BLACK-PILL': { l: 53, w: 21, h: 4, holes: [], color: '#212529' },
  'PI-5-4GB': { l: 85, w: 56, h: 18, holes: [[-29, -24.5], [29, -24.5], [29, 24.5], [-29, 24.5]].map(([x, y]) => [x - 10, y] as P2), color: '#2b8a3e' },
  'ORIN-NANO-SUPER': { l: 100, w: 79, h: 30, holes: centred(86, 58), color: '#495057' },
  L298N: { l: 43, w: 43, h: 27, holes: centred(37.5, 37.5), color: '#c92a2a' },
  TB6612FNG: { l: 21, w: 20, h: 4, holes: [], color: '#c92a2a' },
  DRV8833: { l: 18.5, w: 16, h: 4, holes: [], color: '#862e9c' },
  BTS7960: { l: 50, w: 50, h: 22, holes: centred(43, 43), color: '#c92a2a' },
  MDD10A: { l: 84, w: 62, h: 18, holes: centred(76, 54), color: '#c92a2a' },
  'LM2596-5V': { l: 43, w: 21, h: 14, holes: [[-15, -7.5], [15, 7.5]], color: '#1971c2' },
  MP1584: { l: 22, w: 17, h: 4, holes: [], color: '#1971c2' },
  'UBEC-5V-5A': { l: 45, w: 28, h: 10, holes: [], color: '#212529' },
  'HC-05': { l: 44, w: 16, h: 4, holes: [], color: '#1971c2' },
  PCA9685: { l: 62, w: 25, h: 8, holes: centred(56, 19), color: '#1864ab' },
  'ST3215-BUS': { l: 40, w: 30, h: 8, holes: [], color: '#343a40' },
  MPU6050: { l: 21, w: 16, h: 3, holes: [[-8, -6], [8, -6]], color: '#1864ab' },
  MPU9250: { l: 25, w: 16, h: 3, holes: [[-10, -6], [10, -6]], color: '#1864ab' },
  BNO085: { l: 25, w: 18, h: 3, holes: centred(20, 13), color: '#5f3dc4' },
  NRF24L01: { l: 29, w: 15, h: 4, holes: [], color: '#2f9e44' },
  'ELRS-2.4': { l: 20, w: 12, h: 4, holes: [], color: '#2f9e44' },
  'LORA-915': { l: 36, w: 21, h: 4, holes: [], color: '#2f9e44' },
  'ESP32-CAM': { l: 40, w: 27, h: 12, holes: [], color: '#343a40' },
  'TF-LUNA': { l: 35, w: 21, h: 13, holes: [], color: '#212529' },
};

interface BatteryDim { l: number; w: number; h: number; color: string }
const BATTERIES: Record<string, BatteryDim> = {
  'AA-4x': { l: 62, w: 58, h: 16, color: '#212529' },
  'BAT-18650-2S': { l: 77, w: 41, h: 21, color: '#1864ab' },
  '2S-2200': { l: 106, w: 35, h: 20, color: '#495057' },
  '3S-5200': { l: 155, w: 48, h: 26, color: '#495057' },
  '6S-16000': { l: 200, w: 75, h: 60, color: '#495057' },
  '2S-800': { l: 60, w: 30, h: 13, color: '#495057' },
  '3S-1500': { l: 75, w: 35, h: 22, color: '#495057' },
  '4S-1500': { l: 75, w: 35, h: 30, color: '#495057' },
  '6S-1300': { l: 75, w: 38, h: 40, color: '#495057' },
  OWNED_BATTERY: { l: 77, w: 41, h: 21, color: '#495057' },
};

interface MotorDim {
  /** Body length along X, width along Y, height along Z. */
  l: number;
  w: number;
  h: number;
  /** Axle position from the motor's rear end (X) and its height within the body. */
  axleX: number;
  wheelR: number;
  wheelW: number;
  /** Bracket hole positions on the inboard face, from the rear end (x, z from body bottom). */
  bracketHoles: P2[];
  color: string;
}

const MOTORS: Record<string, MotorDim> = {
  'TT-1:48': { l: 64, w: 19, h: 22.5, axleX: 11, wheelR: 32.5, wheelW: 26, bracketHoles: [[21, 11.25 - 8.75], [21, 11.25 + 8.75]], color: '#fcc419' },
  'N20-6V-200': { l: 34, w: 12, h: 10, axleX: 0, wheelR: 17, wheelW: 12, bracketHoles: [], color: '#adb5bd' },
  '37D-30': { l: 70, w: 37, h: 37, axleX: 0, wheelR: 42.5, wheelW: 35, bracketHoles: [], color: '#adb5bd' },
  '5203-ENCODER': { l: 90, w: 38, h: 38, axleX: 0, wheelR: 48, wheelW: 38, bracketHoles: [], color: '#fab005' },
};

const DEFAULT_MOTOR = MOTORS['TT-1:48'];

// ---------------------------------------------------------------------------
// Output types
// ---------------------------------------------------------------------------

export interface AssemblyPart {
  name: string;
  role: string;
  color: string;
  printed: boolean;
  mesh: Mesh;
}

export interface PrintedPart {
  name: string;
  name_ar: string;
  mesh: Mesh;
  volume_cm3: number;
}

/**
 * A flat piece described in 2-D, the same outline and holes the 3-D model is
 * extruded from. Feeds the laser-cut DXF and the parametric OpenSCAD file.
 */
export interface FlatPart {
  id: string;
  name: string;
  name_ar: string;
  quantity: number;
  thickness_mm: number;
  outline: P2[];
  /** Rounded-rectangle outlines are kept as numbers so OpenSCAD can resize them. */
  shape?: { kind: 'rounded_rect'; x0: number; y0: number; x1: number; y1: number; r: number } | { kind: 'circle'; cx: number; cy: number; r: number };
  holes: P2[][];
  /** 3-D-print-only features on top of the plate (laser-cut kits use brass standoffs and screws instead). */
  standoffs?: P2[];
  rails?: Array<[number, number, number, number, number]>;
}

export interface MechanicalDesign {
  family: 'wheeled-2wd' | 'wheeled-4wd' | 'arm' | 'deck';
  flat: FlatPart[];
  plate: { length_mm: number; width_mm: number; thickness_mm: number };
  ground_clearance_mm: number;
  printed: PrintedPart[];
  assembly: AssemblyPart[];
  print: { volume_cm3: number; weight_g: number; cost_jod: number; hours: number; material: string; infill_percent: number };
  notes_en: string[];
  notes_ar: string[];
}

const T = 3; // plate thickness

/** Keep holes that sit fully inside the outline (2 mm margin) and do not touch each other. */
function cleanHoles(outline: P2[], holes: P2[][]): P2[][] {
  const bbox = (pts: P2[]) => {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const inside = (p: P2) => {
    let c = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [xi, yi] = outline[i];
      const [xj, yj] = outline[j];
      if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const kept: P2[][] = [];
  for (const h of holes) {
    const [x0, y0, x1, y1] = bbox(h);
    const corners: P2[] = [[x0 - 2, y0 - 2], [x1 + 2, y0 - 2], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]];
    if (!corners.every(inside)) continue;
    const clash = kept.some((k) => {
      const [a0, b0, a1, b1] = bbox(k);
      return x0 - 1.5 < a1 && a0 < x1 + 1.5 && y0 - 1.5 < b1 && b0 < y1 + 1.5;
    });
    if (!clash) kept.push(h);
  }
  return kept;
}
const HOLE_R = 1.6; // M3 clearance

// ---------------------------------------------------------------------------
// Top-deck packing
// ---------------------------------------------------------------------------

interface Placed {
  item: QuoteItem;
  kind: 'board' | 'battery';
  l: number;
  w: number;
  h: number;
  x: number; // centre
  y: number;
  board?: BoardDim;
  color: string;
}

function deckItems(items: QuoteItem[]) {
  const out: Array<Omit<Placed, 'x' | 'y'>> = [];
  for (const item of items) {
    const n = Math.max(1, item.quantity);
    if (item.role === 'battery') {
      const b = BATTERIES[item.model] ?? BATTERIES.OWNED_BATTERY;
      out.push({ item, kind: 'battery', l: b.l, w: b.w, h: b.h, color: b.color });
      continue;
    }
    const board = BOARDS[item.model] ?? (item.role === 'controller' && item.owned ? BOARDS.OWNED : undefined);
    if (!board) continue;
    if (item.model === 'HC-05' && items.some((i) => i.model === 'ESP32-DEVKIT')) continue;
    for (let k = 0; k < Math.min(n, 2); k += 1) out.push({ item, kind: 'board', l: board.l, w: board.w, h: board.h, board, color: board.color });
  }
  return out;
}

/** Shelf packing across the plate width; returns placements and used length. */
function packDeck(parts: Array<Omit<Placed, 'x' | 'y'>>, width: number, startX: number, gap = 6) {
  // Rotate long parts to lie along X when they would not fit across.
  const prepared = parts.map((p) => (p.w > width - 2 * gap && p.l <= width - 2 * gap ? { ...p, l: p.w, w: p.l, rotated: true } : { ...p, rotated: false }));
  prepared.sort((a, b) => (a.kind === 'battery' ? -1 : b.kind === 'battery' ? 1 : b.l * b.w - a.l * a.w));
  const placed: Array<Placed & { rotated: boolean }> = [];
  let x = startX;
  let rowDepth = 0;
  let y = -width / 2 + gap;
  for (const p of prepared) {
    if (y + p.w > width / 2 - gap + 0.01 && rowDepth > 0) {
      x += rowDepth + gap;
      rowDepth = 0;
      y = -width / 2 + gap;
    }
    placed.push({ ...p, x: x + p.l / 2, y: y + p.w / 2 });
    y += p.w + gap;
    rowDepth = Math.max(rowDepth, p.l);
  }
  // Centre each row across the width.
  const rows = new Map<number, Array<Placed & { rotated: boolean }>>();
  for (const p of placed) {
    const key = Math.round(p.x - p.l / 2);
    rows.set(key, [...(rows.get(key) ?? []), p]);
  }
  for (const row of rows.values()) {
    const minY = Math.min(...row.map((p) => p.y - p.w / 2));
    const maxY = Math.max(...row.map((p) => p.y + p.w / 2));
    const shift = -(minY + maxY) / 2;
    row.forEach((p) => (p.y += shift));
  }
  return { placed, endX: x + rowDepth };
}

function boardHolesWorld(p: Placed & { rotated: boolean }): P2[] {
  if (!p.board) return [];
  return p.board.holes.map(([hx, hy]) => (p.rotated ? [p.x + hy, p.y + hx] : [p.x + hx, p.y + hy]) as P2);
}

function zipSlots(p: Placed): P2[][] {
  // Two slots either side of the part for a cable tie.
  const sx = Math.min(p.l * 0.3, 12);
  return [
    rect(p.x - sx / 2, p.y - p.w / 2 - 5, p.x + sx / 2, p.y - p.w / 2 - 2),
    rect(p.x - sx / 2, p.y + p.w / 2 + 2, p.x + sx / 2, p.y + p.w / 2 + 5),
  ];
}


// ---------------------------------------------------------------------------
// Visual detail for the assembly preview (bought parts). Purely cosmetic:
// recognisable boards, heatsinks, connectors, battery cells, gearmotors.
// ---------------------------------------------------------------------------

type Part = { name: string; role: string; color: string; printed: boolean; mesh: Mesh };

function headerRow(x0: number, x1: number, y: number, z: number, along: 'x' | 'y', span: number): Mesh {
  const pins: Mesh[] = [];
  const n = Math.max(2, Math.floor(span / 2.54));
  for (let i = 0; i < n; i += 1) {
    const c = (along === 'x' ? x0 : x1) + i * 2.54 + 1.27;
    pins.push(along === 'x' ? box(c - 1, y - 1, z, c + 1, y + 1, z + 2.5) : box(x0 - 1, c - 1, z, x0 + 1, c + 1, z + 2.5));
  }
  return merge(...pins);
}

/** A board/module of size l×w×h at (x0,y0,z0), with model-specific features. */
function moduleParts(name: string, role: string, model: string, x0: number, y0: number, z0: number, l: number, w: number, h: number, color: string): Part[] {
  const x1 = x0 + l;
  const y1 = y0 + w;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const parts: Part[] = [];
  const add = (c: string, m: Mesh, n = name) => parts.push({ name: n, role, color: c, printed: false, mesh: m });
  const pcbTop = z0 + 1.6;
  if (role === 'battery') {
    if (model === 'BAT-18650-2S') {
      add('#212529', box(x0, y0, z0, x1, y1, z0 + h * 0.55));
      add('#1971c2', merge(cylinderX(y0 + w * 0.27, z0 + h * 0.5, x0 + 4, x1 - 4, w * 0.22, 18), cylinderX(y0 + w * 0.73, z0 + h * 0.5, x0 + 4, x1 - 4, w * 0.22, 18)));
    } else if (model === 'AA-4x') {
      add('#212529', box(x0, y0, z0, x1, y1, z0 + h * 0.6));
      const cells: Mesh[] = [];
      for (let i = 0; i < 4; i += 1) cells.push(cylinderX(y0 + w * (0.14 + i * 0.24), z0 + h * 0.55, x0 + 3, x1 - 3, w * 0.1, 14));
      add('#2b8a3e', merge(...cells));
    } else {
      add('#adb5bd', box(x0, y0, z0, x1, y1, z0 + h));
      add('#1864ab', box(x0 + l * 0.15, y0 - 0.2, z0 + h * 0.2, x0 + l * 0.75, y1 + 0.2, z0 + h * 0.8));
    }
    add('#e03131', box(x1, cy - 3, z0 + h * 0.4, x1 + 10, cy - 1, z0 + h * 0.4 + 2), 'Battery lead +');
    add('#212529', box(x1, cy + 1, z0 + h * 0.4, x1 + 10, cy + 3, z0 + h * 0.4 + 2), 'Battery lead −');
    return parts;
  }
  add(color, box(x0, y0, z0, x1, y1, pcbTop));
  if (model === 'L298N' || model === 'BTS7960') {
    add('#212529', box(cx - 8, y0 + 4, pcbTop, cx + 8, y1 - 4, pcbTop + 3), 'Heatsink');
    const fins: Mesh[] = [];
    for (let i = 0; i < 6; i += 1) fins.push(box(cx - 8 + i * 3, y0 + 4, pcbTop + 3, cx - 7 + i * 3, y1 - 4, pcbTop + Math.min(22, h)));
    add('#343a40', merge(...fins), 'Heatsink');
    add('#1c7ed6', merge(box(x0 + 1, y0 + 2, pcbTop, x0 + 9, y0 + 12, pcbTop + 9), box(x0 + 1, y1 - 12, pcbTop, x0 + 9, y1 - 2, pcbTop + 9), box(x1 - 9, cy - 8, pcbTop, x1 - 1, cy + 8, pcbTop + 9)), 'Screw terminals');
    return parts;
  }
  if (role === 'regulator') {
    add('#1c7ed6', box(x0 + 3, y0 + 3, pcbTop, x0 + 12, y0 + 9, pcbTop + 9), 'Trimmer');
    add('#495057', box(cx - 5, cy - 5, pcbTop, cx + 5, cy + 5, pcbTop + 6), 'Inductor');
    add('#212529', merge(cylinder(x1 - 6, y0 + 5, pcbTop, pcbTop + 9, 3.5, 14), cylinder(x1 - 6, y1 - 5, pcbTop, pcbTop + 9, 3.5, 14)), 'Capacitors');
    return parts;
  }
  if (role === 'controller' || role === 'flight_controller') {
    if (model === 'ESP32-DEVKIT') add('#ced4da', box(cx - 2, cy - 9, pcbTop, cx + 16, cy + 9, pcbTop + 3), 'RF shield');
    else if (model === 'PICO-W') add('#ced4da', box(cx + 4, cy - 6, pcbTop, cx + 16, cy + 6, pcbTop + 2), 'Wi-Fi shield');
    else add('#212529', box(cx - 4, cy - 4, pcbTop, cx + 4, cy + 4, pcbTop + 1.5), 'MCU');
    add('#dee2e6', box(x0 - 1, cy - 4, pcbTop, x0 + 6, cy + 4, pcbTop + 3), 'USB');
    if (l > 30) add('#343a40', merge(headerRow(x0 + 6, x1, y0 + 1.5, pcbTop, 'x', l - 12), headerRow(x0 + 6, x1, y1 - 1.5, pcbTop, 'x', l - 12)), 'Headers');
    return parts;
  }
  if (model === 'HC-05' || model === 'NRF24L01' || model === 'ELRS-2.4') {
    add('#212529', box(cx - l * 0.2, cy - w * 0.3, pcbTop, cx + l * 0.2, cy + w * 0.3, pcbTop + 1.2), 'Module chip');
    add('#343a40', headerRow(x0 + 1, y0 + 2, x0 + 2, pcbTop, 'y', w - 4), 'Headers');
    return parts;
  }
  add('#212529', box(cx - Math.min(5, l * 0.2), cy - Math.min(5, w * 0.2), pcbTop, cx + Math.min(5, l * 0.2), cy + Math.min(5, w * 0.2), pcbTop + 1.2), 'Chip');
  return parts;
}

function gearmotorParts(name: string, m: MotorDim, xRear: number, y0: number, zBot: number, side: 1 | -1, model: string): Part[] {
  const parts: Part[] = [];
  if (model === 'TT-1:48') {
    const gearL = m.l * 0.58;
    parts.push({ name, role: 'drive_motor', color: m.color, printed: false, mesh: box(xRear, y0, zBot, xRear + gearL, y0 + m.w, zBot + m.h) });
    parts.push({ name, role: 'drive_motor', color: '#adb5bd', printed: false, mesh: cylinderX(y0 + m.w / 2, zBot + m.h / 2, xRear + gearL, xRear + m.l, Math.min(m.w, m.h) / 2 - 0.5, 18) });
  } else {
    parts.push({ name, role: 'drive_motor', color: '#adb5bd', printed: false, mesh: cylinderX(y0 + m.w / 2, zBot + m.h / 2, xRear, xRear + m.l, Math.min(m.w, m.h) / 2, 22) });
    parts.push({ name, role: 'drive_motor', color: '#495057', printed: false, mesh: cylinderX(y0 + m.w / 2, zBot + m.h / 2, xRear + m.l * 0.65, xRear + m.l, Math.min(m.w, m.h) / 2 + 0.3, 22) });
  }
  void side;
  return parts;
}

function wheelParts(axleX: number, axleZ: number, wy0: number, width: number, r: number, side: 1 | -1): Part[] {
  const outer = side === 1 ? wy0 + width : wy0;
  const parts: Part[] = [
    { name: 'Tyre', role: 'wheel', color: '#212529', printed: false, mesh: cylinderY(axleX, axleZ, wy0, wy0 + width, r, 36) },
    { name: 'Rim', role: 'wheel', color: '#fab005', printed: false, mesh: cylinderY(axleX, axleZ, side === 1 ? outer - 1 : outer - 0.6, side === 1 ? outer + 0.6 : outer + 1, r * 0.72, 30) },
    { name: 'Hub', role: 'wheel', color: '#f8f9fa', printed: false, mesh: cylinderY(axleX, axleZ, side === 1 ? outer : outer - 2.5, side === 1 ? outer + 2.5 : outer, r * 0.18, 16) },
  ];
  // Tread blocks around the tyre.
  const treads: Mesh[] = [];
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2;
    const tx = axleX + Math.cos(a) * (r + 0.6);
    const tz = axleZ + Math.sin(a) * (r + 0.6);
    treads.push(box(tx - 1.6, wy0 + 1.5, tz - 1.6, tx + 1.6, wy0 + width - 1.5, tz + 1.6));
  }
  parts.push({ name: 'Tread', role: 'wheel', color: '#343a40', printed: false, mesh: merge(...treads) });
  return parts;
}

// ---------------------------------------------------------------------------
// Designs
// ---------------------------------------------------------------------------

function wheeled(type: RobotType, items: QuoteItem[], fourWheel: boolean): MechanicalDesign {
  const motorItem = items.find((i) => i.role === 'drive_motor');
  const m = (motorItem && MOTORS[motorItem.model]) || DEFAULT_MOTOR;
  const deck = deckItems(items);
  const hasLine = items.some((i) => i.role === 'line_sensor');
  const lineSensor = items.find((i) => i.role === 'line_sensor');
  const ultrasonic = items.find((i) => i.model === 'HC-SR04');
  const tof = items.find((i) => ['VL53L0X', 'TF-LUNA'].includes(i.model));
  const servo = items.find((i) => i.role === 'servo');
  const isSumo = type === 'sumo_robot' || type === 'robot_fight';

  const W = Math.max(fourWheel ? 130 : 110, Math.max(...deck.map((d) => Math.min(d.l, d.w))) + 20, 2 * m.w + 50);
  const rearMargin = 8;
  const { placed, endX } = packDeck(deck, W, rearMargin);
  const frontAllowance = (ultrasonic ? 22 : tof ? 14 : 8) + (servo && ultrasonic ? 18 : 0);
  let L = Math.max(endX + frontAllowance, fourWheel ? 2 * m.l + 50 : m.l + 70);
  if (isSumo) L = Math.max(L, 120);
  const oversize = isSumo && (L > 200 || W > 200);
  const x0 = 0;
  const x1 = L;

  // Motor positions under the plate (body top touches the plate bottom).
  const motorZTop = 0;
  const motorZBot = -m.h;
  const axleZ = motorZBot + m.h / 2;
  const groundZ = axleZ - m.wheelR;
  const motorInnerY = W / 2 - m.w - 3; // inboard face of the motor
  const motorSlots: Array<{ xRear: number; side: 1 | -1 }> = [];
  const rearAxleX = rearMargin + 12;
  // Motor body extends forward from its axle so the axle sits near the rear.
  const rearMotorXRear = rearAxleX - m.axleX;
  motorSlots.push({ xRear: rearMotorXRear, side: 1 }, { xRear: rearMotorXRear, side: -1 });
  if (fourWheel) {
    const frontAxleX = L - rearMargin - 12;
    // Front motors mirrored: body extends backward from the front axle.
    motorSlots.push({ xRear: frontAxleX + m.axleX - m.l, side: 1 }, { xRear: frontAxleX + m.axleX - m.l, side: -1 });
  }

  // ---- Plate outline and holes ------------------------------------------
  const outline: P2[] = roundedRect(x0, -W / 2, x1, W / 2, 8);
  const holes: P2[][] = [];
  for (const p of placed) {
    const hw = boardHolesWorld(p);
    if (hw.length) hw.forEach(([hx, hy]) => holes.push(circle(hx, hy, HOLE_R, 14)));
    else if (p.kind === 'board') holes.push(...zipSlots(p));
  }
  // Battery strap slots.
  for (const p of placed.filter((pp) => pp.kind === 'battery')) {
    holes.push(rect(p.x - 10, p.y - p.w / 2 - 6, p.x - 2, p.y - p.w / 2 - 2));
    holes.push(rect(p.x - 10, p.y + p.w / 2 + 2, p.x - 2, p.y + p.w / 2 + 6));
  }
  // Cable pass-through holes near the motors.
  holes.push(roundedRect(rearAxleX + 16, -7, rearAxleX + 30, 7, 3));
  if (fourWheel) holes.push(roundedRect(L - rearAxleX - 30, -7, L - rearAxleX - 16, 7, 3));

  // Caster (2WD): 3/4" ball caster, 2× M3 on 32 mm.
  const casterX = L - 18;
  const casterHeight = 20; // ball caster body height incl. ball
  const casterPillar = Math.max(0, -groundZ - casterHeight);
  if (!fourWheel) {
    holes.push(circle(casterX, -16, HOLE_R, 14), circle(casterX, 16, HOLE_R, 14));
  }

  const printed: PrintedPart[] = [];
  const deckHoles = cleanHoles(outline, holes);
  const plate = extrude(outline, deckHoles, 0, T);
  const flat: FlatPart[] = [];

  // Standoffs for boards with hole patterns (6 mm tall, M3 heat-set friendly).
  const standoffs: Mesh[] = [];
  for (const p of placed) for (const [hx, hy] of boardHolesWorld(p)) standoffs.push(tube(hx, hy, T, T + 6, 3.2, HOLE_R, 16));

  // Battery bay: low rails on the long sides.
  const bayRails: Mesh[] = [];
  const railBoxes: Array<[number, number, number, number, number]> = [];
  for (const p of placed.filter((pp) => pp.kind === 'battery')) {
    railBoxes.push([p.x - p.l / 2, p.y - p.w / 2 - 3, p.x + p.l / 2, p.y - p.w / 2 - 1, 8]);
    railBoxes.push([p.x - p.l / 2, p.y + p.w / 2 + 1, p.x + p.l / 2, p.y + p.w / 2 + 3, 8]);
    railBoxes.push([p.x - p.l / 2 - 3, p.y - p.w / 2 - 3, p.x - p.l / 2 - 1, p.y + p.w / 2 + 3, 8]);
  }
  for (const [rx0, ry0, rx1, ry1, rh] of railBoxes) bayRails.push(box(rx0, ry0, T, rx1, ry1, T + rh));
  flat.push({
    id: 'main_deck',
    name: 'Main deck',
    name_ar: 'الصفيحة الرئيسية',
    quantity: 1,
    thickness_mm: T,
    outline,
    shape: { kind: 'rounded_rect', x0, y0: -W / 2, x1, y1: W / 2, r: 8 },
    holes: deckHoles,
    standoffs: placed.flatMap((p) => boardHolesWorld(p)),
    rails: railBoxes,
  });

  // Motor brackets: a vertical tab on the inboard face of each motor with the
  // motor's through-bolt holes, plus a short outboard lip.
  const brackets: Mesh[] = [];
  for (const slot of motorSlots) {
    const tabL = Math.min(m.l - 6, 34);
    const tabX0 = slot.xRear + (m.axleX > 0 ? m.axleX + 3 : 3);
    const holesTab: P2[][] = m.bracketHoles.length
      ? m.bracketHoles.map(([hx, hz]) => circle(slot.xRear + hx, motorZBot + hz, HOLE_R, 14))
      : [circle(tabX0 + tabL / 2, motorZBot + m.h / 2, 2.6, 16)];
    const yFace = slot.side === 1 ? motorInnerY - T : -motorInnerY;
    brackets.push(plateXZ(rect(tabX0, motorZBot, tabX0 + tabL, 0), holesTab, yFace, T));
    if (slot === motorSlots[0]) {
      flat.push({
        id: 'motor_bracket',
        name: 'Motor bracket',
        name_ar: 'حامل الموتور',
        quantity: motorSlots.length,
        thickness_mm: T,
        outline: rect(tabX0, motorZBot, tabX0 + tabL, 0),
        holes: holesTab,
      });
    }
    // Gusset tying the tab to the plate.
    const gy = slot.side === 1 ? yFace - 6 : yFace + T;
    brackets.push(box(tabX0 + tabL / 2 - 2, gy, -6, tabX0 + tabL / 2 + 2, gy + 6, 0));
    if (!m.bracketHoles.length) {
      // Round-motor clamp: a ring section around the body.
      const ringY = slot.side === 1 ? W / 2 - m.w / 2 - 3 : -(W / 2 - m.w / 2 - 3);
      brackets.push(translate(plateYZ(rect(ringY - m.w / 2 - 3, motorZBot - 3, ringY + m.w / 2 + 3, 0), [circle(ringY, axleZ, m.h / 2 + 0.3, 28)], tabX0, 8), 0, 0, 0));
    }
  }

  // Caster pillar.
  const casterParts: Mesh[] = [];
  if (!fourWheel && casterPillar > 1) {
    casterParts.push(tube(casterX, -16, -casterPillar, 0, 4, HOLE_R, 16));
    casterParts.push(tube(casterX, 16, -casterPillar, 0, 4, HOLE_R, 16));
    casterParts.push(extrude(roundedRect(casterX - 6, -22, casterX + 6, 22, 3), [circle(casterX, -16, HOLE_R, 14), circle(casterX, 16, HOLE_R, 14)], -casterPillar - 3, -casterPillar));
    flat.push({
      id: 'caster_plate',
      name: 'Caster plate',
      name_ar: 'صفيحة العجلة الكروية',
      quantity: 1,
      thickness_mm: T,
      outline: roundedRect(casterX - 6, -22, casterX + 6, 22, 3),
      holes: [circle(casterX, -16, HOLE_R, 14), circle(casterX, 16, HOLE_R, 14)],
    });
  }

  // Front sensor mounts.
  const sensorParts: Mesh[] = [];
  if (ultrasonic) {
    // Vertical HC-SR04 holder at the front edge: two Ø16.5 openings, 26 mm apart.
    const sx = L - 6;
    const holder = plateYZ(rect(-24, T, 24, T + 24), [circle(-13, T + 12, 8.3, 28), circle(13, T + 12, 8.3, 28)], sx, 3);
    flat.push({ id: 'sonar_holder', name: 'Ultrasonic sensor holder', name_ar: 'حامل حساس المسافة', quantity: 1, thickness_mm: 3, outline: rect(-24, T, 24, T + 24), holes: [circle(-13, T + 12, 8.3, 28), circle(13, T + 12, 8.3, 28)] });
    sensorParts.push(holder, box(sx - 10, -24, T, sx, -21, T + 10), box(sx - 10, 21, T, sx, 24, T + 10));
  } else if (tof) {
    sensorParts.push(plateYZ(rect(-12, T, 12, T + 18), [circle(-8, T + 13, HOLE_R, 12), circle(8, T + 13, HOLE_R, 12)], L - 6, 3));
    flat.push({ id: 'tof_holder', name: 'Distance sensor holder', name_ar: 'حامل حساس المسافة', quantity: 1, thickness_mm: 3, outline: rect(-12, T, 12, T + 18), holes: [circle(-8, T + 13, HOLE_R, 12), circle(8, T + 13, HOLE_R, 12)] });
  }
  let lineDrop = 0;
  if (hasLine) {
    // Drop bracket so the IR array rides 5 mm above the floor in front of the plate.
    const targetZ = groundZ + 5 + 2;
    lineDrop = -targetZ;
    const armX0 = L - 14;
    const armX1 = L + 14;
    const sensorW = lineSensor?.model === 'TCRT5000-5CH' ? 80 : lineSensor?.model === 'LINE-16CH' ? 110 : 76;
    sensorParts.push(box(armX0, -10, 0, L - 2, 10, T)); // tongue under the plate
    sensorParts.push(box(L - 2, -10, targetZ, L + 2, 10, T)); // vertical drop
    sensorParts.push(extrude(rect(L - 2, -sensorW / 2, armX1, sensorW / 2), [circle(L + 8, -sensorW / 2 + 5, HOLE_R, 12), circle(L + 8, sensorW / 2 - 5, HOLE_R, 12)], targetZ, targetZ + T));
    flat.push({ id: 'line_sensor_plate', name: 'Line sensor plate', name_ar: 'صفيحة حساس الخط', quantity: 1, thickness_mm: T, outline: rect(L - 2, -sensorW / 2, armX1, sensorW / 2), holes: [circle(L + 8, -sensorW / 2 + 5, HOLE_R, 12), circle(L + 8, sensorW / 2 - 5, HOLE_R, 12)] });
  }
  if (isSumo) {
    // Low pushing wedge across the front.
    sensorParts.push(plateYZ([[-W / 2, groundZ + 2], [W / 2, groundZ + 2], [W / 2, 0], [-W / 2, 0]], [], L, 3));
    flat.push({ id: 'sumo_wedge', name: 'Front wedge', name_ar: 'الإسفين الأمامي', quantity: 1, thickness_mm: 3, outline: [[-W / 2, groundZ + 2], [W / 2, groundZ + 2], [W / 2, 0], [-W / 2, 0]], holes: [] });
  }

  const chassisMesh = merge(plate, ...standoffs, ...bayRails, ...(m.bracketHoles.length ? [] : []));
  printed.push({ name: 'Main deck', name_ar: 'الصفيحة الرئيسية', mesh: chassisMesh, volume_cm3: volumeCm3(chassisMesh) });
  const bracketMesh = merge(...brackets);
  printed.push({ name: `Motor brackets ×${motorSlots.length}`, name_ar: `حوامل المواتير ×${motorSlots.length}`, mesh: bracketMesh, volume_cm3: volumeCm3(bracketMesh) });
  if (casterParts.length) {
    const c = merge(...casterParts);
    printed.push({ name: 'Caster pillar', name_ar: 'عمود العجلة الكروية', mesh: c, volume_cm3: volumeCm3(c) });
  }
  if (sensorParts.length) {
    const s = merge(...sensorParts);
    printed.push({ name: 'Sensor mounts', name_ar: 'حوامل الحساسات', mesh: s, volume_cm3: volumeCm3(s) });
  }

  // ---- Assembly (purchased parts as simple solids) ------------------------
  const assembly: AssemblyPart[] = printed.map((p) => ({ name: p.name, role: 'printed', color: '#FFCF94', printed: true, mesh: p.mesh }));
  for (const slot of motorSlots) {
    const y0 = slot.side === 1 ? motorInnerY : -motorInnerY - m.w;
    assembly.push(...gearmotorParts(motorItem?.name ?? 'Motor', m, slot.xRear, y0, motorZBot, slot.side, motorItem?.model ?? 'TT-1:48'));
    void motorZTop;
    const axleX = slot.xRear + (m.axleX || m.l - 8);
    const wy0 = slot.side === 1 ? W / 2 + 2 : -W / 2 - 2 - m.wheelW;
    assembly.push(...wheelParts(axleX, axleZ, wy0, m.wheelW, m.wheelR, slot.side));
  }
  if (!fourWheel) {
    assembly.push({ name: 'Ball caster', role: 'caster', color: '#868e96', printed: false, mesh: cylinder(casterX, 0, groundZ + 9, -casterPillar - 3, 11, 20) });
    assembly.push({ name: 'Ball', role: 'caster', color: '#dee2e6', printed: false, mesh: merge(cylinder(casterX, 0, groundZ + 2, groundZ + 9, 7.5, 18), cylinder(casterX, 0, groundZ, groundZ + 2, 5, 14)) });
  }
  for (const p of placed) {
    const z0 = p.kind === 'board' && boardHolesWorld(p).length ? T + 6 : T;
    assembly.push(...moduleParts(p.item.name, p.item.role, p.item.model, p.x - p.l / 2, p.y - p.w / 2, z0, p.l, p.w, Math.min(p.h, 30), p.color));
  }
  if (ultrasonic) {
    const sx = L - 3;
    assembly.push({ name: ultrasonic.name, role: 'distance_sensor', color: '#1c7ed6', printed: false, mesh: box(sx - 4, -22.5, T + 2, sx - 2, 22.5, T + 22) });
    assembly.push({ name: ultrasonic.name, role: 'distance_sensor', color: '#ced4da', printed: false, mesh: merge(cylinderX(-13, T + 12, sx - 2, sx + 12, 8, 24), cylinderX(13, T + 12, sx - 2, sx + 12, 8, 24)) });
    assembly.push({ name: ultrasonic.name, role: 'distance_sensor', color: '#495057', printed: false, mesh: merge(cylinderX(-13, T + 12, sx + 12, sx + 12.4, 6, 20), cylinderX(13, T + 12, sx + 12, sx + 12.4, 6, 20)) });
  } else if (tof) {
    assembly.push({ name: tof.name, role: 'distance_sensor', color: '#212529', printed: false, mesh: box(L - 2, -10, T + 6, L, 10, T + 18) });
  }
  if (hasLine) {
    const sensorW = lineSensor?.model === 'TCRT5000-5CH' ? 80 : lineSensor?.model === 'LINE-16CH' ? 110 : 76;
    const z = -lineDrop;
    assembly.push({ name: lineSensor?.name ?? 'Line sensor', role: 'line_sensor', color: '#2b8a3e', printed: false, mesh: box(L + 2, -sensorW / 2 + 2, z - 3, L + 14, sensorW / 2 - 2, z) });
  }
  if (servo && ultrasonic) {
    assembly.push({ name: servo.name, role: 'servo', color: '#1c7ed6', printed: false, mesh: box(L - 30, -6, T, L - 18, 6, T + 22) });
  }

  const notes_en = [
    `Deck ${L.toFixed(0)} × ${W.toFixed(0)} mm, ${T} mm thick; ${motorSlots.length} motors under the deck, ground clearance ${(-groundZ - m.h).toFixed(0)} mm under the motors.`,
    `Board standoffs follow each module's hole pattern; modules without holes get cable-tie slots.`,
    !fourWheel ? `Front ball caster on a ${casterPillar.toFixed(0)} mm pillar keeps the deck level with ${m.wheelR * 2} mm wheels.` : 'Four-wheel layout: no caster needed.',
    hasLine ? 'The IR array is held 5 mm above the floor by the front drop bracket.' : '',
    oversize ? `Footprint is over the 20 × 20 cm sumo class limit with these parts; use a smaller battery or stack the boards.` : '',
    'Holes are M3 clearance (3.2 mm). Check every module against these sizes before printing; module sizes vary between sellers.',
  ].filter(Boolean);
  const notes_ar = [
    `الصفيحة ${L.toFixed(0)} × ${W.toFixed(0)} ملم بسماكة ${T} ملم، و${motorSlots.length} مواتير تحتها، والارتفاع عن الأرض تحت المواتير ${(-groundZ - m.h).toFixed(0)} ملم.`,
    'أعمدة تثبيت اللوحات على نفس مواقع ثقوبها، واللوحات اللي بدون ثقوب إلها فتحات لربطات بلاستيك.',
    !fourWheel ? `العجلة الكروية قدّام على عمود ${casterPillar.toFixed(0)} ملم عشان الصفيحة تضل مستوية مع عجلات ${m.wheelR * 2} ملم.` : 'التصميم رباعي العجلات، ما في داعي لعجلة كروية.',
    hasLine ? 'حامل أمامي نازل بيثبت حساس الخط على ارتفاع 5 ملم عن الأرض.' : '',
    oversize ? 'المقاس أكبر من حد فئة السومو 20 × 20 سم بهالقطع؛ استخدم بطارية أصغر أو ركّب اللوحات فوق بعض.' : '',
    'الثقوب مقاس M3 (3.2 ملم). قيس كل موديول قبل الطباعة لأن المقاسات بتختلف بين البائعين.',
  ].filter(Boolean);

  return finish(fourWheel ? 'wheeled-4wd' : 'wheeled-2wd', { length_mm: L, width_mm: W, thickness_mm: T }, -groundZ, printed, assembly, notes_en, notes_ar, flat);
}

function armDesign(items: QuoteItem[]): MechanicalDesign {
  const servoItem = items.find((i) => i.role === 'servo');
  const big = servoItem && ['MG996R', 'DS3218', 'ST3215'].includes(servoItem.model);
  const sv = big ? { l: 40.7, w: 19.7, h: 42.9, tab: 54.5 } : { l: 22.8, w: 12.2, h: 28.5, tab: 32.5 };
  const deck = deckItems(items);
  const R = 75;
  const outline = circle(0, 0, R, 64);
  const holes: P2[][] = [rect(-sv.l / 2 - 0.4, -sv.w / 2 - 0.4, sv.l / 2 + 0.4, sv.w / 2 + 0.4)];
  holes.push(circle(-sv.tab / 2 + 2.5, 0, HOLE_R, 12), circle(sv.tab / 2 - 2.5, 0, HOLE_R, 12));
  [45, 135, 225, 315].forEach((a) => holes.push(circle(Math.cos((a * Math.PI) / 180) * (R - 8), Math.sin((a * Math.PI) / 180) * (R - 8), HOLE_R, 12)));
  const baseHoles = cleanHoles(outline, holes);
  const base = extrude(outline, baseHoles, 0, T);
  // Electronics tray behind the base.
  const { placed, endX } = packDeck(deck, 110, R + 6);
  const trayOutline = roundedRect(R - 10, -55, Math.max(endX + 6, R + 40), 55, 6);
  const trayHoles = cleanHoles(trayOutline, placed.flatMap((p) => {
    const hw = boardHolesWorld(p);
    return hw.length ? hw.map(([x, y]) => circle(x, y, HOLE_R, 12)) : zipSlots(p);
  }));
  const tray = extrude(trayOutline, trayHoles, 0, T);
  const armFlat: FlatPart[] = [
    { id: 'arm_base', name: 'Arm base', name_ar: 'قاعدة الذراع', quantity: 1, thickness_mm: T, outline, shape: { kind: 'circle', cx: 0, cy: 0, r: R }, holes: baseHoles },
    { id: 'electronics_tray', name: 'Electronics tray', name_ar: 'صينية الإلكترونيات', quantity: 1, thickness_mm: T, outline: trayOutline, shape: { kind: 'rounded_rect', x0: R - 10, y0: -55, x1: Math.max(endX + 6, R + 40), y1: 55, r: 6 }, holes: trayHoles, standoffs: placed.flatMap((p) => boardHolesWorld(p)) },
  ];
  const standoffs = placed.flatMap((p) => boardHolesWorld(p).map(([x, y]) => tube(x, y, T, T + 6, 3.2, HOLE_R, 16)));
  const skirt = tube(0, 0, -sv.h + 8, 0, R, R - 3, 64);
  const printedMesh = merge(base, tray, ...standoffs, skirt);
  const printed: PrintedPart[] = [{ name: 'Arm base and electronics tray', name_ar: 'قاعدة الذراع وصينية الإلكترونيات', mesh: printedMesh, volume_cm3: volumeCm3(printedMesh) }];
  const assembly: AssemblyPart[] = [{ name: 'Base', role: 'printed', color: '#FFCF94', printed: true, mesh: printedMesh }];
  // Simplified arm: base servo, two links, gripper.
  const n = Math.max(3, servoItem?.quantity ?? 4);
  assembly.push({ name: 'Base servo', role: 'servo', color: '#1c7ed6', printed: false, mesh: box(-sv.l / 2, -sv.w / 2, -sv.h + 10, sv.l / 2, sv.w / 2, T + 10) });
  assembly.push({ name: 'Turntable', role: 'printed', color: '#FFCF94', printed: true, mesh: cylinder(0, 0, T + 10, T + 16, 30, 40) });
  let z = T + 16;
  const linkLen = big ? 105 : 70;
  for (let k = 1; k < n - 1; k += 1) {
    assembly.push({ name: `Joint servo ${k}`, role: 'servo', color: '#1c7ed6', printed: false, mesh: box(-sv.h / 2, -sv.w / 2, z, sv.h / 2, sv.w / 2, z + sv.l) });
    assembly.push({ name: `Link ${k}`, role: 'printed', color: '#FFCF94', printed: true, mesh: box(-6, -sv.w / 2 - 3, z + sv.l, 6, -sv.w / 2, z + sv.l + linkLen) });
    assembly.push({ name: `Link ${k}`, role: 'printed', color: '#FFCF94', printed: true, mesh: box(-6, sv.w / 2, z + sv.l, 6, sv.w / 2 + 3, z + sv.l + linkLen) });
    z += sv.l + linkLen;
  }
  assembly.push({ name: 'Gripper', role: 'gripper', color: '#868e96', printed: false, mesh: merge(box(-15, -4, z, 15, 4, z + 8), box(-15, -4, z + 8, -10, 4, z + 40), box(10, -4, z + 8, 15, 4, z + 40)) });
  for (const p of placed) assembly.push(...moduleParts(p.item.name, p.item.role, p.item.model, p.x - p.l / 2, p.y - p.w / 2, T + 6, p.l, p.w, Math.min(p.h, 25), p.color));
  return finish('arm', { length_mm: Math.max(endX + 6, R + 40) + R, width_mm: 2 * R, thickness_mm: T }, sv.h - 8, printed, assembly,
    [`Ø${2 * R} mm base with a pocket for the ${servoItem?.name ?? 'base servo'} and four M3 table-mount holes; electronics tray behind it.`, 'Links and gripper are shown for scale; print the base first and size the links to the reach you need.'],
    [`قاعدة قطرها ${2 * R} ملم فيها مكان لـ ${servoItem?.name ?? 'سيرفو القاعدة'} وأربع ثقوب M3 لتثبيتها على الطاولة، ووراها صينية للإلكترونيات.`, 'الأذرع والماسكة معروضة للتوضيح؛ اطبع القاعدة أول، وبعدين حدد طول الأذرع حسب المدى اللي بدك إياه.'], armFlat);
}

function deckDesign(type: RobotType, items: QuoteItem[]): MechanicalDesign {
  const deck = deckItems(items);
  const W = Math.max(90, ...deck.map((d) => Math.min(d.l, d.w) + 20));
  const { placed, endX } = packDeck(deck, W, 8);
  const L = Math.max(endX + 8, 90);
  const holes: P2[][] = placed.flatMap((p) => {
    const hw = boardHolesWorld(p);
    return hw.length ? hw.map(([x, y]) => circle(x, y, HOLE_R, 12)) : zipSlots(p);
  });
  // Frame-mount pattern: 30.5 mm stack holes for drones, corner holes otherwise.
  const mount = type === 'drone' ? centred(30.5, 30.5).map(([x, y]) => [x + L / 2, y] as P2) : [[6, -W / 2 + 6], [L - 6, -W / 2 + 6], [L - 6, W / 2 - 6], [6, W / 2 - 6]] as P2[];
  mount.forEach(([x, y]) => holes.push(circle(x, y, HOLE_R, 12)));
  const deckOutline = roundedRect(0, -W / 2, L, W / 2, 6);
  const deckHoles = cleanHoles(deckOutline, holes);
  const plate = extrude(deckOutline, deckHoles, 0, T);
  const standoffs = placed.flatMap((p) => boardHolesWorld(p).map(([x, y]) => tube(x, y, T, T + 6, 3.2, HOLE_R, 16)));
  const deckFlat: FlatPart[] = [{ id: 'electronics_deck', name: 'Electronics deck', name_ar: 'صفيحة الإلكترونيات', quantity: 1, thickness_mm: T, outline: deckOutline, shape: { kind: 'rounded_rect', x0: 0, y0: -W / 2, x1: L, y1: W / 2, r: 6 }, holes: deckHoles, standoffs: placed.flatMap((p) => boardHolesWorld(p)) }];
  const printedMesh = merge(plate, ...standoffs);
  const printed: PrintedPart[] = [{ name: 'Electronics deck', name_ar: 'صفيحة الإلكترونيات', mesh: printedMesh, volume_cm3: volumeCm3(printedMesh) }];
  const assembly: AssemblyPart[] = [{ name: 'Electronics deck', role: 'printed', color: '#FFCF94', printed: true, mesh: printedMesh }];
  for (const p of placed) assembly.push(...moduleParts(p.item.name, p.item.role, p.item.model, p.x - p.l / 2, p.y - p.w / 2, T + 6, p.l, p.w, Math.min(p.h, 30), p.color));
  if (type === 'drone') {
    const arm = 110;
    for (const a of [45, 135, 225, 315]) {
      const r = (a * Math.PI) / 180;
      const cx = L / 2 + Math.cos(r) * arm;
      const cy = Math.sin(r) * arm;
      assembly.push({ name: 'Arm', role: 'frame', color: '#343a40', printed: false, mesh: box(Math.min(L / 2, cx) - 4, Math.min(0, cy) - 4, -6, Math.max(L / 2, cx) + 4, Math.max(0, cy) + 4, -2) });
      assembly.push({ name: 'Motor', role: 'drive_motor', color: '#adb5bd', printed: false, mesh: cylinder(cx, cy, -2, 14, 14, 20) });
      assembly.push({ name: 'Prop', role: 'props', color: '#ced4da', printed: false, mesh: cylinder(cx, cy, 14, 16, 62, 32) });
    }
  }
  return finish('deck', { length_mm: L, width_mm: W, thickness_mm: T }, 0, printed, assembly,
    [`${L.toFixed(0)} × ${W.toFixed(0)} mm electronics deck with standoffs for every board; it bolts to the ${type.replace(/_/g, ' ')} frame kit${type === 'drone' ? ' on the 30.5 mm stack pattern' : ' at the four corners'}.`],
    [`صفيحة إلكترونيات ${L.toFixed(0)} × ${W.toFixed(0)} ملم فيها أعمدة تثبيت لكل لوحة، وبتنربط على الفريم الجاهز${type === 'drone' ? ' على نمط ثقوب 30.5 ملم' : ' من الزوايا الأربع'}.`], deckFlat);
}

function finish(
  family: MechanicalDesign['family'],
  plate: MechanicalDesign['plate'],
  clearance: number,
  printed: PrintedPart[],
  assembly: AssemblyPart[],
  notes_en: string[],
  notes_ar: string[],
  flat: FlatPart[] = [],
): MechanicalDesign {
  const infill = 30;
  const solidVolume = printed.reduce((s, p) => s + p.volume_cm3, 0);
  // Walls and skins print solid; infill applies to the rest (thin parts are mostly walls).
  const effective = solidVolume * (0.45 + 0.55 * (infill / 100));
  const weight = effective * 1.24;
  const cost = Math.max(1, 0.5 + 0.07 * weight);
  return {
    family,
    flat,
    plate: { length_mm: Math.round(plate.length_mm), width_mm: Math.round(plate.width_mm), thickness_mm: plate.thickness_mm },
    ground_clearance_mm: Math.round(clearance),
    printed,
    assembly,
    print: {
      volume_cm3: Math.round(solidVolume * 10) / 10,
      weight_g: Math.round(weight),
      cost_jod: Math.round(cost * 100) / 100,
      hours: Math.round((weight / 11) * 10) / 10,
      material: 'PLA',
      infill_percent: infill,
    },
    notes_en,
    notes_ar,
  };
}

export function designMechanical(type: RobotType, items: QuoteItem[]): MechanicalDesign {
  if (items.some((i) => i.role === 'flight_controller')) return deckDesign('drone', items);
  if (['robot_arm'].includes(type)) return armDesign(items);
  if (['hexapod', 'quadruped', 'humanoid', 'underwater_rov'].includes(type)) return deckDesign(type, items);
  const motors = items.find((i) => i.role === 'drive_motor');
  if (!motors) return deckDesign(type, items);
  return wheeled(type, items, motors.quantity >= 4);
}

export function chassisStl(name: string, design: MechanicalDesign): string {
  // All printed parts in one file, laid out side by side on the bed.
  let offset = 0;
  const parts: Mesh[] = [];
  for (const p of design.printed) {
    const min = p.mesh.tris.reduce((acc, t) => t.reduce((a, v) => [Math.min(a[0], v[0]), Math.min(a[1], v[1]), Math.min(a[2], v[2])], acc), [Infinity, Infinity, Infinity] as [number, number, number]);
    const maxY = p.mesh.tris.reduce((acc, t) => t.reduce((a, v) => Math.max(a, v[1]), acc), -Infinity);
    parts.push(translate(p.mesh, -min[0], -min[1] + offset, -min[2]));
    offset += maxY - min[1] + 10;
  }
  return toStl(name, merge(...parts));
}

/** Compact assembly for the browser viewer: flat triangle arrays per part. */
export function assemblyForViewer(design: MechanicalDesign) {
  const round = (n: number) => Math.round(n * 10) / 10;
  return design.assembly.map((p) => ({
    name: p.name,
    role: p.role,
    color: p.color,
    printed: p.printed,
    tris: p.mesh.tris.flatMap((t) => t.flatMap((v) => [round(v[0]), round(v[1]), round(v[2])])),
  }));
}

export const emptyMesh = mesh;
