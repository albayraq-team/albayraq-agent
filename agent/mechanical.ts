// Mechanical design: a printable chassis sized around the parts the agent
// actually chose (board hole patterns, motor brackets, wheel and caster
// heights, battery bay, sensor mounts), plus an assembly model of the whole
// robot for the 3-D preview. Dimensions are typical module sizes sold in
// Jordan; the design notes say to check them against the real parts.

import type { RobotType } from '../src/types.ts';
import type { QuoteItem } from './engine.ts';
import {
  bounds,
  checkMesh,
  mapMesh,
  rotateZ,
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

/** Screw clearance hole and the standoff boss that goes with it (radii, mm). */
export const SCREWS = {
  M2: { r: 1.1, boss: 2.7 },
  'M2.5': { r: 1.4, boss: 3.0 },
  M3: { r: 1.6, boss: 3.2 },
} as const;
export type Screw = keyof typeof SCREWS;

interface BoardDim {
  l: number;
  w: number;
  h: number;
  /** Mounting-hole centres relative to the board centre; empty = zip-tie slots. */
  holes: P2[];
  /** Screw size the board's mounting holes take (default M3). */
  screw?: Screw;
  color: string;
  /** Where the size and hole pattern come from. */
  src: string;
}

const centred = (dx: number, dy: number): P2[] => [[-dx / 2, -dy / 2], [dx / 2, -dy / 2], [dx / 2, dy / 2], [-dx / 2, dy / 2]];

// Sizes and hole patterns from the makers' mechanical drawings where one is
// published (src says which); "typical module" means sizes vary by seller.
const BOARDS: Record<string, BoardDim> = {
  'NANO-R3': { l: 43.2, w: 18.5, h: 8, holes: centred(40.6, 15.2), screw: 'M2', color: '#1c7ed6', src: 'Arduino Nano drawing (Ø1.78 mm holes)' },
  'UNO-R3': { l: 68.6, w: 53.3, h: 12, holes: [[-20.3, -24.1], [-19, 24.1], [31.8, -18.9], [31.8, 9]], screw: 'M3', color: '#1c7ed6', src: 'Arduino Uno Rev3 drawing (Ø3.2 mm holes)' },
  OWNED: { l: 68.6, w: 53.3, h: 12, holes: [[-20.3, -24.1], [-19, 24.1], [31.8, -18.9], [31.8, 9]], screw: 'M3', color: '#1c7ed6', src: 'Arduino Uno Rev3 drawing (Ø3.2 mm holes)' },
  'ESP32-DEVKIT': { l: 51.5, w: 28.5, h: 10, holes: [], color: '#343a40', src: 'ESP32 DevKit: most versions have no mounting holes, so cable-tie slots' },
  'PICO-W': { l: 51, w: 21, h: 4, holes: centred(47, 11.4), screw: 'M2', color: '#2b8a3e', src: 'Raspberry Pi Pico W datasheet (Ø2.1 mm holes)' },
  'F411-BLACK-PILL': { l: 53, w: 21, h: 4, holes: [], color: '#212529', src: 'WeAct Black Pill (no mounting holes)' },
  'PI-5-4GB': { l: 85, w: 56, h: 18, holes: [[-29, -24.5], [29, -24.5], [29, 24.5], [-29, 24.5]].map(([x, y]) => [x - 10, y] as P2), screw: 'M2.5', color: '#2b8a3e', src: 'Raspberry Pi 5 mechanical drawing (58 × 49 mm, M2.5)' },
  'ORIN-NANO-SUPER': { l: 100, w: 79, h: 30, holes: centred(86, 58), screw: 'M3', color: '#495057', src: 'Jetson Orin Nano developer kit carrier' },
  L298N: { l: 43, w: 43, h: 27, holes: centred(37.5, 37.5), screw: 'M3', color: '#c92a2a', src: 'typical L298N module (Ø3 mm corner holes)' },
  TB6612FNG: { l: 21, w: 20, h: 4, holes: [], color: '#c92a2a', src: 'SparkFun/Pololu breakout (header-mounted)' },
  DRV8833: { l: 18.5, w: 16, h: 4, holes: [], color: '#862e9c', src: 'typical breakout (header-mounted)' },
  BTS7960: { l: 50, w: 50, h: 22, holes: centred(43, 43), screw: 'M3', color: '#c92a2a', src: 'typical IBT-2 module' },
  MDD10A: { l: 84, w: 62, h: 18, holes: centred(76, 54), screw: 'M3', color: '#c92a2a', src: 'Cytron MDD10A user manual' },
  'RELAY-1CH': { l: 50, w: 26, h: 19, holes: centred(44, 20), screw: 'M3', color: '#1864ab', src: 'typical 1-channel relay module (Ø3 mm corner holes)' },
  'RELAY-2CH': { l: 50, w: 38, h: 19, holes: centred(44.5, 32.5), screw: 'M3', color: '#1864ab', src: 'typical 2-channel relay module' },
  'RELAY-4CH': { l: 75, w: 55, h: 19, holes: centred(69.5, 49.5), screw: 'M3', color: '#1864ab', src: 'typical 4-channel relay module' },
  'LM2596-5V': { l: 43, w: 21, h: 14, holes: [[-15, -7.5], [15, 7.5]], screw: 'M3', color: '#1971c2', src: 'typical LM2596 module (two diagonal holes)' },
  MP1584: { l: 22, w: 17, h: 4, holes: [], color: '#1971c2', src: 'typical module (no holes)' },
  'UBEC-5V-5A': { l: 45, w: 28, h: 10, holes: [], color: '#212529', src: 'shrink-wrapped, cable ties' },
  'BEC-20A': { l: 50, w: 28, h: 13, holes: [], color: '#1b1e22', src: 'shrink-wrapped, cable ties' },
  'HC-05': { l: 44, w: 16, h: 4, holes: [], color: '#1971c2', src: 'typical module (no holes)' },
  PCA9685: { l: 62.2, w: 25.4, h: 8, holes: centred(55.9, 19.1), screw: 'M2.5', color: '#1864ab', src: 'Adafruit PCA9685 drawing' },
  'ST3215-BUS': { l: 40, w: 30, h: 8, holes: [], color: '#343a40', src: 'Waveshare bus adapter' },
  MPU6050: { l: 21, w: 16, h: 3, holes: [[-8, -6], [8, -6]], screw: 'M3', color: '#1864ab', src: 'GY-521 module' },
  MPU9250: { l: 25, w: 16, h: 3, holes: [[-10, -6], [10, -6]], screw: 'M3', color: '#1864ab', src: 'GY-9250 module' },
  BNO085: { l: 25.4, w: 17.8, h: 3, holes: centred(20.3, 12.7), screw: 'M2.5', color: '#5f3dc4', src: 'Adafruit BNO085 drawing' },
  NRF24L01: { l: 29, w: 15, h: 4, holes: [], color: '#2f9e44', src: 'typical module' },
  'ELRS-2.4': { l: 20, w: 12, h: 4, holes: [], color: '#2f9e44', src: 'typical receiver' },
  'LORA-915': { l: 36, w: 21, h: 4, holes: [], color: '#2f9e44', src: 'typical module' },
  'ESP32-CAM': { l: 40, w: 27, h: 12, holes: [], color: '#343a40', src: 'AI-Thinker ESP32-CAM (no holes)' },
  'TF-LUNA': { l: 35, w: 21, h: 13, holes: [], color: '#212529', src: 'Benewake TF-Luna manual' },
  'CAM-V3': { l: 25, w: 24, h: 11.5, holes: [[-10.5, -10], [10.5, -10], [10.5, 2.5], [-10.5, 2.5]], screw: 'M2', color: '#2b8a3e', src: 'Raspberry Pi Camera Module 3 drawing (21 × 12.5 mm, M2)' },
  'F4-FC': { l: 36, w: 36, h: 6, holes: centred(30.5, 30.5), screw: 'M3', color: '#212529', src: '30.5 × 30.5 mm flight-stack standard' },
  'ESC-4IN1-20A': { l: 26, w: 26, h: 5, holes: centred(20, 20), screw: 'M2', color: '#343a40', src: '20 × 20 mm whoop-stack standard' },
  'ESC-4IN1-45A': { l: 37, w: 37, h: 6, holes: centred(30.5, 30.5), screw: 'M3', color: '#343a40', src: '30.5 × 30.5 mm flight-stack standard' },
  'ESC-4IN1-60A': { l: 42, w: 42, h: 7, holes: centred(30.5, 30.5), screw: 'M3', color: '#343a40', src: '30.5 × 30.5 mm flight-stack standard' },
  'PIXHAWK-6C': { l: 84.8, w: 44, h: 12.4, holes: [], color: '#495057', src: 'Holybro Pixhawk 6C (foam-tape mounted)' },
};

/** Typical masses (g) used for the balance and drive checks. */
const MASS_G: Record<string, number> = {
  'NANO-R3': 7, 'UNO-R3': 25, OWNED: 25, 'ESP32-DEVKIT': 10, 'PICO-W': 4, 'F411-BLACK-PILL': 5, 'PI-5-4GB': 46, 'ORIN-NANO-SUPER': 176,
  L298N: 30, TB6612FNG: 3, DRV8833: 2, BTS7960: 66, MDD10A: 60, 'LM2596-5V': 12, MP1584: 2, 'UBEC-5V-5A': 12, 'BEC-20A': 25,
  'HC-05': 3, PCA9685: 9, MPU6050: 3, MPU9250: 3, BNO085: 3, NRF24L01: 4, 'ELRS-2.4': 2, 'HC-SR04': 9, VL53L0X: 1, 'TF-LUNA': 5,
  'ESP32-CAM': 10, 'CAM-V3': 4, 'TCRT5000-5CH': 8, 'QTR-8RC': 3, 'LINE-16CH': 15, SG90: 9, MG90S: 14, MG996R: 55,
  'AA-4x': 120, 'BAT-18650-2S': 110, '2S-2200': 125, '3S-5200': 380, '6S-16000': 2000, OWNED_BATTERY: 110,
  'F4-FC': 8, 'ESC-4IN1-20A': 6, 'ESC-4IN1-45A': 12, 'ESC-4IN1-60A': 16, 'PIXHAWK-6C': 60,
};

/** Line sensors: board width, mounting-hole spacing and screw, and the ride height the maker recommends. */
const LINE_SENSORS: Record<string, { w: number; d: number; hole_dx: number; screw: Screw; gap: number; gap_range: [number, number]; src: string }> = {
  'QTR-8RC': { w: 74.9, d: 12.7, hole_dx: 69.9, screw: 'M2', gap: 3, gap_range: [2, 6], src: 'Pololu QTR-8RC (best at 3 mm, up to 6 mm)' },
  'TCRT5000-5CH': { w: 80, d: 18, hole_dx: 70, screw: 'M3', gap: 5, gap_range: [2, 10], src: 'typical TCRT5000 5-channel module (2–10 mm)' },
  'LINE-16CH': { w: 110, d: 20, hole_dx: 100, screw: 'M3', gap: 5, gap_range: [3, 10], src: 'typical 16-channel bar' },
};
const DEFAULT_LINE = { w: 76, d: 14, hole_dx: 66, screw: 'M3' as Screw, gap: 5, gap_range: [2, 10] as [number, number], src: 'typical IR array' };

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
  /**
   * Bracket hole positions on the inboard face, from the rear end (x, z from
   * body bottom). Empty means a round gearmotor: its shaft comes out of the
   * end of the body, so it is mounted across the robot in printed clamps.
   */
  bracketHoles: P2[];
  color: string;
  /** Catalog stall torque (kg·cm) and no-load speed (rpm) at rated voltage. */
  stall_kgcm: number;
  rpm: number;
  mass_g: number;
  wheel_mass_g: number;
}

const MOTORS: Record<string, MotorDim> = {
  'TT-1:48': { l: 64, w: 19, h: 22.5, axleX: 11, wheelR: 32.5, wheelW: 26, bracketHoles: [[21, 11.25 - 8.75], [21, 11.25 + 8.75]], color: '#fcc419', stall_kgcm: 0.8, rpm: 200, mass_g: 29, wheel_mass_g: 25 },
  'N20-6V-200': { l: 34, w: 12, h: 10, axleX: 0, wheelR: 17, wheelW: 12, bracketHoles: [], color: '#adb5bd', stall_kgcm: 1.6, rpm: 200, mass_g: 10, wheel_mass_g: 8 },
  '37D-30': { l: 70, w: 37, h: 37, axleX: 0, wheelR: 42.5, wheelW: 35, bracketHoles: [], color: '#adb5bd', stall_kgcm: 9, rpm: 350, mass_g: 155, wheel_mass_g: 60 },
  '5203-ENCODER': { l: 90, w: 38, h: 38, axleX: 0, wheelR: 48, wheelW: 38, bracketHoles: [], color: '#fab005', stall_kgcm: 18, rpm: 300, mass_g: 340, wheel_mass_g: 70 },
};

const PRINT_BED = { x: 220, y: 220, z: 250 }; // common desktop printers (Ender-3, Prusa MK4, Bambu A1)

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
  /** Print upside down (the flat flange goes on the bed). */
  flip?: boolean;
}

/** One line of the engineering check shown with the design. */
export interface DesignCheck {
  id: string;
  status: 'ok' | 'warn' | 'info';
  label_en: string;
  label_ar: string;
  value_en: string;
  value_ar: string;
}

export interface DesignAnalysis {
  mass_g: number;
  /** Parts in the quote with no known weight (left out of mass_g). */
  unweighed: number;
  cog_mm: [number, number];
  /** Share of the weight on the driven wheels (0–1). */
  drive_share: number | null;
  max_slope_deg: number | null;
  top_speed_mps: number | null;
  push_kgf: number | null;
  footprint_mm: [number, number];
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
  /** Screw size of each standoff (same order); M3 when missing. */
  standoff_screws?: Screw[];
  rails?: Array<[number, number, number, number, number]>;
}

export interface MechanicalDesign {
  family: 'wheeled-2wd' | 'wheeled-4wd' | 'arm' | 'deck' | 'enclosure';
  flat: FlatPart[];
  checks: DesignCheck[];
  analysis: DesignAnalysis | null;
  plate: { length_mm: number; width_mm: number; thickness_mm: number };
  ground_clearance_mm: number;
  printed: PrintedPart[];
  assembly: AssemblyPart[];
  print: { volume_cm3: number; weight_g: number; cost_jod: number; hours: number; material: string; infill_percent: number };
  notes_en: string[];
  notes_ar: string[];
}

const T = 3; // plate thickness

const bboxOf = (pts: P2[]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

function insidePoly(outline: P2[], p: P2): boolean {
  let c = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, yi] = outline[i];
    const [xj, yj] = outline[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** A hole is fine if it sits 2 mm inside the outline and 1.5 mm clear of every hole already kept. */
function holeFits(outline: P2[], kept: P2[][], h: P2[]): boolean {
  const [x0, y0, x1, y1] = bboxOf(h);
  const corners: P2[] = [[x0 - 2, y0 - 2], [x1 + 2, y0 - 2], [x1 + 2, y1 + 2], [x0 - 2, y1 + 2]];
  if (!corners.every((c) => insidePoly(outline, c))) return false;
  return !kept.some((k) => {
    const [a0, b0, a1, b1] = bboxOf(k);
    return x0 - 1.5 < a1 && a0 < x1 + 1.5 && y0 - 1.5 < b1 && b0 < y1 + 1.5;
  });
}

/** Keep holes that sit fully inside the outline (2 mm margin) and do not touch each other. */
function cleanHoles(outline: P2[], holes: P2[][]): P2[][] {
  const kept: P2[][] = [];
  for (const h of holes) if (holeFits(outline, kept, h)) kept.push(h);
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

type Packed = Placed & { rotated: boolean };

/** Shelf packing across the plate width with one orientation rule; returns placements and used length. */
function packWith(parts: Array<Omit<Placed, 'x' | 'y'>>, width: number, startX: number, gap: number, rule: 'needed' | 'across' | 'greedy', batteryLast = false) {
  const across = width - 2 * gap;
  const flip = (p: Omit<Placed, 'x' | 'y'>) => ({ ...p, l: p.w, w: p.l });
  const prepared = parts.map((p) => {
    const canFlip = p.l <= across;
    if (p.w > across && canFlip) return { ...flip(p), rotated: true };
    if (rule === 'across' && canFlip && p.l > p.w) return { ...flip(p), rotated: true }; // long side across the deck
    return { ...p, rotated: false };
  });
  const bat = batteryLast ? 1 : -1;
  prepared.sort((a, b) => (a.kind === 'battery' && b.kind !== 'battery' ? bat : b.kind === 'battery' && a.kind !== 'battery' ? -bat : b.l * b.w - a.l * a.w));
  const placed: Packed[] = [];
  let x = startX;
  let rowDepth = 0;
  let y = -width / 2 + gap;
  for (let p of prepared) {
    if (rule === 'greedy') {
      // Pick the orientation that fits the current row and deepens it least.
      const options = [p, ...(p.w <= across && p.l <= across ? [{ ...flip(p), rotated: !p.rotated }] : [])];
      const fit = options.filter((o) => y + o.w <= width / 2 - gap + 0.01).sort((a, b) => Math.max(rowDepth, a.l) - Math.max(rowDepth, b.l) || a.w - b.w);
      p = fit[0] ?? options.sort((a, b) => a.l - b.l)[0];
    }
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
  const rows = new Map<number, Packed[]>();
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

/** Shelf packing: tries three orientation rules and keeps the shortest deck. */
function packDeck(parts: Array<Omit<Placed, 'x' | 'y'>>, width: number, startX: number, gap = 6, batteryLast = false) {
  const tries = (['needed', 'across', 'greedy'] as const).map((rule) => packWith(parts, width, startX, gap, rule, batteryLast));
  return tries.reduce((best, t) => (t.endX < best.endX - 0.5 ? t : best), tries[0]);
}

/** Holes one placed part puts in the deck (board screws, cable-tie slots or battery strap slots). */
function partHoles(p: Packed): P2[][] {
  if (p.kind === 'battery') return [rect(p.x - 10, p.y - p.w / 2 - 6, p.x - 2, p.y - p.w / 2 - 2), rect(p.x - 10, p.y + p.w / 2 + 2, p.x - 2, p.y + p.w / 2 + 6)];
  const hw = boardHolesWorld(p);
  if (hw.length) return hw.map(([x, y]) => circle(x, y, SCREWS[p.board?.screw ?? 'M3'].r, 14));
  return zipSlots(p);
}

/**
 * Slide each part a few millimetres, if needed, so its holes clear the
 * structural holes (bracket screws, slots) and the other parts, without
 * leaving its zone of the deck. Keeps every board fully screwed down.
 */
function settleParts(placed: Packed[], outline: P2[], fixed: P2[][], xMin: number, xMax: number, halfW: number) {
  const kept = cleanHoles(outline, fixed);
  const steps = [0, 2, -2, 4, -4, 6, -6, 8, -8, 10, -10, 12, -12];
  const offsets = steps.flatMap((dx) => steps.map((dy) => [dx, dy] as P2)).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const clear = (p: Packed, others: Packed[]) => p.x - p.l / 2 >= xMin && p.x + p.l / 2 <= xMax && Math.abs(p.y) + p.w / 2 <= halfW &&
    others.every((o) => o === p || p.x + p.l / 2 + 2 <= o.x - o.l / 2 || o.x + o.l / 2 + 2 <= p.x - p.l / 2 || p.y + p.w / 2 + 2 <= o.y - o.w / 2 || o.y + o.w / 2 + 2 <= p.y - p.w / 2);
  for (const p of placed) {
    const [x, y] = [p.x, p.y];
    let done = false;
    for (const [dx, dy] of offsets) {
      p.x = x + dx;
      p.y = y + dy;
      if (!clear(p, placed)) continue;
      const hs = partHoles(p);
      const trial: P2[][] = [...kept];
      if (hs.every((h) => (holeFits(outline, trial, h) ? (trial.push(h), true) : false))) {
        kept.push(...hs);
        done = true;
        break;
      }
    }
    if (!done) {
      p.x = x;
      p.y = y;
    }
  }
}

function boardHolesWorld(p: Placed & { rotated: boolean }): P2[] {
  if (!p.board) return [];
  // Rotated a quarter turn (not mirrored), so asymmetric patterns like the Uno's stay right.
  return p.board.holes.map(([hx, hy]) => (p.rotated ? [p.x - hy, p.y + hx] : [p.x + hx, p.y + hy]) as P2);
}

interface Standoff { at: P2; screw: Screw }

/** Deck holes for every placed board (its own screw size) and the standoffs that go with them. */
function boardMounts(placed: Packed[]) {
  const holes: P2[][] = [];
  const standoffs: Standoff[] = [];
  for (const p of placed) {
    const hw = boardHolesWorld(p);
    const screw = p.board?.screw ?? 'M3';
    if (hw.length) {
      hw.forEach((at) => {
        holes.push(circle(at[0], at[1], SCREWS[screw].r, 14));
        standoffs.push({ at, screw });
      });
    } else if (p.kind === 'board') holes.push(...zipSlots(p));
  }
  return { holes, standoffs };
}

const centroid = (poly: P2[]): P2 => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];

/** Standoffs whose deck hole survived cleanHoles (a standoff over no hole would block the screw). */
function keptStandoffs(standoffs: Standoff[], kept: P2[][]): Standoff[] {
  const centres = kept.map(centroid);
  return standoffs.filter((s) => centres.some(([x, y]) => Math.abs(x - s.at[0]) < 0.01 && Math.abs(y - s.at[1]) < 0.01));
}

/** Printed standoff: M-size boss 6 mm tall with a 1.2 mm collar at the root so it does not snap off. */
function standoffMesh(s: Standoff, z0: number): Mesh {
  const { r, boss } = SCREWS[s.screw];
  // The boss sinks 0.6 mm into the plate and the collar overlaps the boss, so
  // the pieces overlap as volumes and never share an edge (a shared edge is a
  // non-manifold edge that some slicers flag). The pilot is 2 % narrower than
  // the plate hole so the two holes do not share faces either.
  return merge(tube(s.at[0], s.at[1], z0 - 0.6, z0 + 6, boss, r * 0.98, 16), tube(s.at[0], s.at[1], z0 - 0.3, z0 + 1.2, boss + 1.2, boss - 0.5, 16));
}

/** Triangular rib in the X-Z plane (corner at (x, z), legs dx and dz), t thick from y0. */
function ribXZ(x: number, z: number, dx: number, dz: number, y0: number, t: number): Mesh {
  const tri: P2[] = [[x, z], [x + dx, z], [x, z + dz]];
  return plateXZ(dx * dz > 0 ? tri : [tri[0], tri[2], tri[1]], [], y0, t);
}

/** Triangular rib in the Y-Z plane (corner at (y, z), legs dy and dz), t thick from x0. */
function ribYZ(y: number, z: number, dy: number, dz: number, x0: number, t: number): Mesh {
  const tri: P2[] = [[y, z], [y + dy, z], [y, z + dz]];
  return plateYZ(dy * dz > 0 ? tri : [tri[0], tri[2], tri[1]], [], x0, t);
}

/** A rectangle (in a plate's own 2-D frame) with tabs on its top or bottom edge for tab-and-slot assembly. */
function tabbedRect(x0: number, y0: number, x1: number, y1: number, tabs: Array<[number, number]>, edge: 'top' | 'bottom', depth: number): P2[] {
  const sorted = tabs.slice().sort((a, b) => a[0] - b[0]);
  if (edge === 'top') {
    const pts: P2[] = [[x0, y0], [x1, y0], [x1, y1]];
    for (const [a, b] of sorted.slice().reverse()) pts.push([b, y1], [b, y1 + depth], [a, y1 + depth], [a, y1]);
    pts.push([x0, y1]);
    return pts;
  }
  const pts: P2[] = [[x0, y0]];
  for (const [a, b] of sorted) pts.push([a, y0], [a, y0 - depth], [b, y0 - depth], [b, y0]);
  pts.push([x1, y0], [x1, y1], [x0, y1]);
  return pts;
}

/** Deck slot that a laser-cut tab of thickness t drops into (0.15 mm clearance each side). */
const slot = (xa: number, xb: number, ya: number, yb: number): P2[] => rect(Math.min(xa, xb) - 0.15, Math.min(ya, yb) - 0.15, Math.max(xa, xb) + 0.15, Math.max(ya, yb) + 0.15);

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
    add('#e03131', box(x1, cy - 3, z0 + h * 0.4, x1 + 10, cy - 1, z0 + h * 0.4 + 2), `${name} · battery lead +`);
    add('#212529', box(x1, cy + 1, z0 + h * 0.4, x1 + 10, cy + 3, z0 + h * 0.4 + 2), `${name} · battery lead −`);
    return parts;
  }
  add(color, box(x0, y0, z0, x1, y1, pcbTop));
  if (model === 'L298N' || model === 'BTS7960') {
    add('#212529', box(cx - 8, y0 + 4, pcbTop, cx + 8, y1 - 4, pcbTop + 3), `${name} · heatsink`);
    const fins: Mesh[] = [];
    for (let i = 0; i < 6; i += 1) fins.push(box(cx - 8 + i * 3, y0 + 4, pcbTop + 3, cx - 7 + i * 3, y1 - 4, pcbTop + Math.min(22, h)));
    add('#343a40', merge(...fins), `${name} · heatsink`);
    add('#1c7ed6', merge(box(x0 + 1, y0 + 2, pcbTop, x0 + 9, y0 + 12, pcbTop + 9), box(x0 + 1, y1 - 12, pcbTop, x0 + 9, y1 - 2, pcbTop + 9), box(x1 - 9, cy - 8, pcbTop, x1 - 1, cy + 8, pcbTop + 9)), `${name} · screw terminals`);
    return parts;
  }
  if (role === 'regulator') {
    add('#1c7ed6', box(x0 + 3, y0 + 3, pcbTop, x0 + 12, y0 + 9, pcbTop + 9), `${name} · trimmer`);
    add('#495057', box(cx - 5, cy - 5, pcbTop, cx + 5, cy + 5, pcbTop + 6), `${name} · inductor`);
    add('#212529', merge(cylinder(x1 - 6, y0 + 5, pcbTop, pcbTop + 9, 3.5, 14), cylinder(x1 - 6, y1 - 5, pcbTop, pcbTop + 9, 3.5, 14)), `${name} · capacitors`);
    return parts;
  }
  if (role === 'controller' || role === 'flight_controller') {
    if (model === 'ESP32-DEVKIT') add('#ced4da', box(cx - 2, cy - 9, pcbTop, cx + 16, cy + 9, pcbTop + 3), `${name} · rf shield`);
    else if (model === 'PICO-W') add('#ced4da', box(cx + 4, cy - 6, pcbTop, cx + 16, cy + 6, pcbTop + 2), `${name} · wi-fi shield`);
    else add('#212529', box(cx - 4, cy - 4, pcbTop, cx + 4, cy + 4, pcbTop + 1.5), `${name} · mcu`);
    add('#dee2e6', box(x0 - 1, cy - 4, pcbTop, x0 + 6, cy + 4, pcbTop + 3), `${name} · usb`);
    if (l > 30) add('#343a40', merge(headerRow(x0 + 6, x1, y0 + 1.5, pcbTop, 'x', l - 12), headerRow(x0 + 6, x1, y1 - 1.5, pcbTop, 'x', l - 12)), `${name} · headers`);
    return parts;
  }
  if (model === 'HC-05' || model === 'NRF24L01' || model === 'ELRS-2.4') {
    add('#212529', box(cx - l * 0.2, cy - w * 0.3, pcbTop, cx + l * 0.2, cy + w * 0.3, pcbTop + 1.2), `${name} · module chip`);
    add('#343a40', headerRow(x0 + 1, y0 + 2, x0 + 2, pcbTop, 'y', w - 4), `${name} · headers`);
    return parts;
  }
  add('#212529', box(cx - Math.min(5, l * 0.2), cy - Math.min(5, w * 0.2), pcbTop, cx + Math.min(5, l * 0.2), cy + Math.min(5, w * 0.2), pcbTop + 1.2), `${name} · chip`);
  return parts;
}

interface MotorSlot {
  xRear: number;
  side: 1 | -1;
  /** Front motors face backwards (axle near their front end). */
  mirrored: boolean;
  axleX: number;
}

function gearmotorParts(name: string, m: MotorDim, s: MotorSlot, motorZBot: number, W: number): Part[] {
  const parts: Part[] = [];
  const add = (color: string, mesh: Mesh) => parts.push({ name, role: 'drive_motor', color, printed: false, mesh });
  if (!m.bracketHoles.length) {
    // Round gearmotor across the robot, gearbox at the wheel end, shaft out to the hub.
    const r = m.h / 2;
    const zc = motorZBot + r;
    const [yIn, yOut] = s.side === 1 ? [W / 2 - 3 - m.l, W / 2 - 3] : [-W / 2 + 3, -W / 2 + 3 + m.l];
    const gearL = m.l * 0.4;
    const can = s.side === 1 ? [yIn, yOut - gearL] : [yIn + gearL, yOut];
    const gear = s.side === 1 ? [yOut - gearL, yOut] : [yIn, yIn + gearL];
    add('#adb5bd', cylinderY(s.axleX, zc, can[0], can[1], r, 22));
    add('#495057', cylinderY(s.axleX, zc, gear[0], gear[1], r + 0.3, 22));
    const shaft = s.side === 1 ? [yOut, W / 2 + 2] : [-W / 2 - 2, yIn];
    add('#dee2e6', cylinderY(s.axleX, zc, shaft[0], shaft[1], 2, 10));
    return parts;
  }
  // TT gearmotor along the side, gearbox (yellow) at the axle end.
  const y0 = s.side === 1 ? W / 2 - 3 - m.w : -W / 2 + 3;
  const gearL = m.l * 0.58;
  const gear = s.mirrored ? [s.xRear + m.l - gearL, s.xRear + m.l] : [s.xRear, s.xRear + gearL];
  const can = s.mirrored ? [s.xRear, s.xRear + m.l - gearL] : [s.xRear + gearL, s.xRear + m.l];
  add(m.color, box(gear[0], y0, motorZBot, gear[1], y0 + m.w, motorZBot + m.h));
  add('#adb5bd', cylinderX(y0 + m.w / 2, motorZBot + m.h / 2, can[0], can[1], Math.min(m.w, m.h) / 2 - 0.5, 18));
  return parts;
}

function wheelParts(axleX: number, axleZ: number, wy0: number, width: number, r: number, side: 1 | -1): Part[] {
  const outer = side === 1 ? wy0 + width : wy0;
  const parts: Part[] = [
    { name: 'Tyre', role: 'wheel', color: '#212529', printed: false, mesh: cylinderY(axleX, axleZ, wy0, wy0 + width, r, 36) },
    { name: 'Rim', role: 'wheel', color: '#fab005', printed: false, mesh: cylinderY(axleX, axleZ, side === 1 ? outer - 1 : outer - 0.6, side === 1 ? outer + 0.6 : outer + 1, r * 0.72, 30) },
    { name: 'Hub', role: 'wheel', color: '#f8f9fa', printed: false, mesh: cylinderY(axleX, axleZ, side === 1 ? outer : outer - 2.5, side === 1 ? outer + 2.5 : outer, r * 0.18, 16) },
  ];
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

/** Clip a convex outline to the half-plane x <= c (left) or x >= c (right). */
function clipX(poly: P2[], c: number, left: boolean): P2[] {
  const inside = (p: P2) => (left ? p[0] <= c : p[0] >= c);
  const out: P2[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (inside(p)) out.push(p);
    if (inside(p) !== inside(q)) out.push([c, p[1] + ((q[1] - p[1]) * (c - p[0])) / (q[0] - p[0])]);
  });
  return out;
}

/** Where to cut a too-long deck: both halves fit the bed, nothing crosses the cut, splice screws fit. */
function findSplit(outline: P2[], L: number, W: number, holes: P2[][], standoffs: Standoff[], rails: Array<[number, number, number, number, number]>) {
  const order = Array.from({ length: 121 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2));
  for (const d of order) {
    const c = Math.round(L / 2) + d;
    if (c > PRINT_BED.x - 2 || L - c > PRINT_BED.x - 2) continue;
    if (holes.some((h) => { const [x0, , x1] = bboxOf(h); return x0 < c + 4 && x1 > c - 4; })) continue;
    if (standoffs.some((s) => Math.abs(s.at[0] - c) < 6)) continue;
    if (rails.some((r) => r[0] < c + 1 && r[2] > c - 1)) continue;
    for (const yy of [W / 2 - 20, W / 2 - 28, W / 2 - 36, 20, 12]) {
      const hs = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => circle(c + sx * 8, sy * yy, HOLE_R, 14)));
      const kept = [...holes];
      if (hs.every((h) => (holeFits(outline, kept, h) ? (kept.push(h), true) : false))) return { x: c, holes: hs };
    }
  }
  return null;
}

function wheeled(type: RobotType, items: QuoteItem[], fourWheel: boolean): MechanicalDesign {
  const motorItem = items.find((i) => i.role === 'drive_motor');
  const m = (motorItem && MOTORS[motorItem.model]) || DEFAULT_MOTOR;
  const roundMotor = m.bracketHoles.length === 0;
  const deck = deckItems(items);
  const lineSensor = items.find((i) => i.role === 'line_sensor');
  const ls = lineSensor ? LINE_SENSORS[lineSensor.model] ?? DEFAULT_LINE : null;
  const ultrasonic = items.find((i) => i.model === 'HC-SR04');
  const sonarCount = ultrasonic ? Math.min(2, Math.max(1, ultrasonic.quantity)) : 0;
  const tof = items.find((i) => ['VL53L0X', 'TF-LUNA'].includes(i.model));
  const servo = items.find((i) => i.role === 'servo');
  const isSumo = type === 'sumo_robot' || type === 'robot_fight';
  const balancing = type === 'balancing_bot';
  const useCaster = !fourWheel && !isSumo && !balancing;
  const R = m.h / 2 + 0.3; // clamp bore for round motors

  // Heights. TT motors sit right under the deck; round motors hang 3 mm lower in clamps.
  const motorZTop = roundMotor ? -T - 3 : 0;
  const motorZBot = motorZTop - m.h;
  const axleZ = motorZBot + m.h / 2;
  const groundZ = axleZ - m.wheelR;
  const wedgeRun = isSumo ? -(groundZ + 0.3) / Math.tan((35 * Math.PI) / 180) : 0;

  // Deck size: pack the boards, then (sumo) try wider decks to stay inside
  // 20 × 20 cm, and (caster robots) put the battery where the weight split is best.
  const rearMargin = 8;
  const frontAllowance = (ultrasonic ? 22 : tof ? 16 : 8) + (servo && ultrasonic ? 18 : 0) + (isSumo ? 6 : 0);
  const motorSpan = roundMotor ? 2 * R + 28 : m.l;
  const minW = Math.max(fourWheel ? 130 : 110, Math.max(...deck.map((d) => Math.min(d.l, d.w))) + 20, roundMotor ? 2 * m.l + 16 : 2 * m.w + 50);
  const lengthFor = (endX: number) => Math.max(endX + frontAllowance, fourWheel ? 2 * motorSpan + 50 : motorSpan + 70, isSumo ? 120 : 0);
  const rearAxle = roundMotor ? Math.max(rearMargin + 12, R + 15) : rearMargin + 12;
  const motorG = 2 * (m.mass_g + m.wheel_mass_g);
  const driveShare = (pk: ReturnType<typeof packDeck>, len: number) => {
    // Quick balance estimate: boards and battery where packed, motors at the axle, deck in the middle.
    const items2 = pk.placed.map((p) => ({ g: MASS_G[p.item.model] ?? (p.kind === 'battery' ? 110 : 10), x: p.x }));
    const frontG = sonarCount * 9 + (lineSensor ? MASS_G[lineSensor.model] ?? 8 : 0) + (servo ? MASS_G[servo.model] ?? 10 : 0) + (tof ? 4 : 0);
    const deckG = len * 0.45; // printed parts, roughly proportional to deck length
    const casterG = useCaster ? 15 : 0;
    const g = items2.reduce((a, b) => a + b.g, 0) + motorG + deckG + frontG + casterG;
    const cx = (items2.reduce((a, b) => a + b.g * b.x, 0) + motorG * rearAxle + deckG * len / 2 + frontG * (len - 4) + casterG * (len - 18)) / g;
    const front = isSumo ? len + wedgeRun : len - 18;
    return (front - cx) / (front - rearAxle);
  };
  type Option = { W: number; pk: ReturnType<typeof packDeck>; L: number; score: number; batteryLast: boolean };
  const options: Option[] = [];
  const widths = isSumo ? [minW, minW + 10, minW + 20, minW + 30, minW + 40, minW + 50, minW + 60].filter((w) => w + 2 * (m.wheelW + 2) <= 200 || w === minW) : [minW];
  for (const w of widths) for (const batteryLast of useCaster || isSumo ? [false, true] : [false]) {
    const pk = packDeck(deck, w, rearMargin, 6, batteryLast);
    const len = lengthFor(pk.endX);
    const share = driveShare(pk, len);
    const balance = useCaster || isSumo ? Math.abs(share - 0.72) * 200 : 0; // mm-equivalent penalty
    const size = isSumo ? Math.max(len + wedgeRun, w + 2 * (m.wheelW + 2)) + (len + wedgeRun > 200 ? 500 : 0) : len;
    options.push({ W: w, pk, L: len, score: size + balance, batteryLast });
  }
  const best = options.reduce((a, b) => (b.score < a.score - 0.5 ? b : a), options[0]);
  const W = best.W;
  const { placed } = best.pk;
  const L = best.L;
  const motorInnerY = W / 2 - m.w - 3; // inboard face of a TT motor

  const rearAxleX = rearAxle;
  const slots: MotorSlot[] = [
    { side: 1, mirrored: false, axleX: rearAxleX, xRear: rearAxleX - m.axleX },
    { side: -1, mirrored: false, axleX: rearAxleX, xRear: rearAxleX - m.axleX },
  ];
  if (fourWheel) {
    const fx = L - rearAxleX;
    slots.push({ side: 1, mirrored: true, axleX: fx, xRear: fx + m.axleX - m.l }, { side: -1, mirrored: true, axleX: fx, xRear: fx + m.axleX - m.l });
  }

  // Holes that hold the structure together come first, so a board hole that
  // lands on one is the one dropped (and reported).
  const structural: P2[][] = [];
  const flat: FlatPart[] = [];
  const bracketMeshes: Mesh[] = [];
  let motorFlat: FlatPart | null = null;

  for (const s of slots) {
    if (!roundMotor) {
      // TT: vertical plate on the motor's inboard face (its two through-bolts),
      // a flange under the deck with two M3 screws, and two corner ribs.
      const tabL = Math.min(m.l - 6, 34);
      const tabX0 = s.mirrored ? s.xRear + m.l - m.axleX - 3 - tabL : s.xRear + m.axleX + 3;
      const holesTab = m.bracketHoles.map(([hx, hz]) => circle(s.mirrored ? s.xRear + m.l - hx : s.xRear + hx, motorZBot + hz, HOLE_R, 14));
      const inner = s.side === 1 ? motorInnerY : -motorInnerY;
      const yFace = s.side === 1 ? inner - T : inner;
      const tabInner = s.side === 1 ? yFace : yFace + T;
      const inward = -s.side;
      bracketMeshes.push(plateXZ(rect(tabX0, motorZBot, tabX0 + tabL, 0), holesTab, yFace, T));
      const fy0 = Math.min(tabInner, tabInner + inward * 12);
      const fy1 = Math.max(tabInner, tabInner + inward * 12);
      const fyc = (fy0 + fy1) / 2;
      const screwXs = [tabX0 + tabL / 2 - 8, tabX0 + tabL / 2 + 8];
      bracketMeshes.push(extrude(rect(tabX0, fy0, tabX0 + tabL, fy1), screwXs.map((x) => circle(x, fyc, HOLE_R, 14)), -T, 0));
      for (const rx of [tabX0 + 1, tabX0 + tabL - 3.5]) bracketMeshes.push(ribYZ(tabInner, -T, inward * 9, -9, rx, 2.5));
      structural.push(...screwXs.map((x) => circle(x, fyc, HOLE_R, 14)));
      // Laser-cut kit: the same plate with two tabs that drop into deck slots.
      const tabs: Array<[number, number]> = [[tabX0 + 3, tabX0 + 9], [tabX0 + tabL - 9, tabX0 + tabL - 3]];
      for (const [a, b] of tabs) structural.push(slot(a, b, yFace, yFace + T));
      motorFlat ??= { id: 'motor_bracket', name: 'Motor bracket', name_ar: 'حامل الموتور', quantity: slots.length, thickness_mm: T, outline: tabbedRect(tabX0, motorZBot, tabX0 + tabL, 0, tabs, 'top', T), holes: holesTab };
    } else {
      // Round gearmotor across the robot: two ring clamps per motor, each with
      // a flange under the deck and two M3 screws.
      const innerEnd = s.side === 1 ? W / 2 - 3 - m.l : -W / 2 + 3 + m.l;
      const bx0 = s.axleX - R - 3;
      const bx1 = s.axleX + R + 3;
      const ringT = 8;
      for (const f of [0.25, 0.7]) {
        const yc = innerEnd + s.side * f * m.l;
        bracketMeshes.push(plateXZ(rect(bx0, motorZBot - 3, bx1, -T + 1), [circle(s.axleX, axleZ, R, 32)], yc - ringT / 2, ringT));
        const screwXs = [s.axleX - R - 7, s.axleX + R + 7];
        bracketMeshes.push(extrude(rect(s.axleX - R - 11, yc - ringT / 2, s.axleX + R + 11, yc + ringT / 2), screwXs.map((x) => circle(x, yc, HOLE_R, 14)), -T, 0));
        structural.push(...screwXs.map((x) => circle(x, yc, HOLE_R, 14)));
        const tabs: Array<[number, number]> = [[bx0 + 1, bx0 + 6], [bx1 - 6, bx1 - 1]];
        for (const [a, b] of tabs) structural.push(slot(a, b, yc - T / 2, yc + T / 2));
        motorFlat ??= { id: 'motor_clamp', name: 'Motor clamp', name_ar: 'مشبك الموتور', quantity: 2 * slots.length, thickness_mm: T, outline: tabbedRect(bx0, motorZBot - 3, bx1, 0, tabs, 'top', T), holes: [circle(s.axleX, axleZ, R, 32)] };
      }
    }
  }

  // ---- Front: caster, sensors, wedge ---------------------------------------
  const casterX = L - 18;
  const casterHeight = 20; // 3/4" ball caster body incl. ball
  const casterPillar = Math.max(0, -groundZ - casterHeight);
  const casterMeshes: Mesh[] = [];
  const casterFlat: FlatPart[] = [];
  if (useCaster) {
    structural.push(circle(casterX, -16, HOLE_R, 14), circle(casterX, 16, HOLE_R, 14));
    if (casterPillar > 1) {
      casterMeshes.push(tube(casterX, -16, -casterPillar, 0, 4, HOLE_R, 16), tube(casterX, 16, -casterPillar, 0, 4, HOLE_R, 16));
      casterMeshes.push(extrude(roundedRect(casterX - 6, -22, casterX + 6, 22, 3), [circle(casterX, -16, HOLE_R, 14), circle(casterX, 16, HOLE_R, 14)], -casterPillar - 3, -casterPillar));
      casterFlat.push({ id: 'caster_plate', name: 'Caster plate', name_ar: 'صفيحة العجلة الكروية', quantity: 1, thickness_mm: T, outline: roundedRect(casterX - 6, -22, casterX + 6, 22, 3), holes: [circle(casterX, -16, HOLE_R, 14), circle(casterX, 16, HOLE_R, 14)] });
    }
  }

  const sensorMeshes: Mesh[] = [];
  const sensorFlat: FlatPart[] = [];
  const sonarYs = sonarCount === 2 ? [-26, 26] : sonarCount === 1 ? [0] : [];
  const sx = L - 6; // front holders stand on [sx, sx + 3]
  for (const yc of sonarYs) {
    // HC-SR04: two Ø16.6 openings 26 mm apart, on a foot with two M3 screws and a rib.
    const plate = rect(yc - 24, T, yc + 24, T + 24);
    const eyes = [circle(yc - 13, T + 12, 8.3, 28), circle(yc + 13, T + 12, 8.3, 28)];
    sensorMeshes.push(plateYZ(plate, eyes, sx, 3));
    const feet = [circle(sx - 5, yc - 18, HOLE_R, 14), circle(sx - 5, yc + 18, HOLE_R, 14)];
    sensorMeshes.push(extrude(rect(sx - 10, yc - 24, sx, yc + 24), feet, T, 2 * T));
    sensorMeshes.push(ribXZ(sx, 2 * T, -8, 10, yc - 1, 2));
    structural.push(...feet.map((h) => h.slice()));
    const tabs: Array<[number, number]> = [[yc - 18, yc - 12], [yc + 12, yc + 18]];
    for (const [a, b] of tabs) structural.push(slot(sx, sx + 3, a, b));
    if (yc === sonarYs[0]) sensorFlat.push({ id: 'sonar_holder', name: 'Ultrasonic sensor holder', name_ar: 'حامل حساس المسافة', quantity: sonarYs.length, thickness_mm: 3, outline: tabbedRect(yc - 24, T, yc + 24, T + 24, tabs, 'bottom', T), holes: eyes });
  }
  if (!sonarYs.length && tof) {
    const plate = rect(-12, T, 12, T + 18);
    const pins = [circle(-8, T + 13, HOLE_R, 12), circle(8, T + 13, HOLE_R, 12)];
    sensorMeshes.push(plateYZ(plate, pins, sx, 3));
    const feet = [circle(sx - 4, -11, HOLE_R, 14), circle(sx - 4, 11, HOLE_R, 14)];
    sensorMeshes.push(extrude(rect(sx - 8, -15, sx, 15), feet, T, 2 * T));
    sensorMeshes.push(ribXZ(sx, 2 * T, -6, 8, -1, 2));
    structural.push(...feet.map((h) => h.slice()));
    const tabs: Array<[number, number]> = [[-9, -4], [4, 9]];
    for (const [a, b] of tabs) structural.push(slot(sx, sx + 3, a, b));
    sensorFlat.push({ id: 'tof_holder', name: 'Distance sensor holder', name_ar: 'حامل حساس المسافة', quantity: 1, thickness_mm: 3, outline: tabbedRect(-12, T, 12, T + 18, tabs, 'bottom', T), holes: pins });
  }

  let lineGap: number | null = null;
  let lineBox: Mesh | null = null;
  if (ls) {
    const st = 3; // sensor board plus emitters
    const holes = [circle(0, -ls.hole_dx / 2, SCREWS[ls.screw].r, 14), circle(0, ls.hole_dx / 2, SCREWS[ls.screw].r, 14)];
    const targetZ = groundZ + ls.gap + st; // underside of the sensor plate
    lineGap = targetZ - st - groundZ;
    if (!isSumo) {
      // Line follower: the array rides ahead of the deck on a drop bracket
      // (tongue under the deck with two M3 screws, upright, plate, two ribs).
      const px = L + 2 + ls.d / 2 + 2;
      sensorMeshes.push(extrude(rect(L - 16, -10, L - 2, 10), [circle(L - 9, -5, HOLE_R, 14), circle(L - 9, 5, HOLE_R, 14)], -T, 0));
      sensorMeshes.push(box(L - 2, -10, targetZ + T, L + 2, 10, 0));
      const outline = rect(L - 2, -ls.w / 2 - 2, L + ls.d + 6, ls.w / 2 + 2);
      const plateHoles = holes.map((h) => h.map(([x, y]) => [x + px, y] as P2));
      sensorMeshes.push(extrude(outline, plateHoles, targetZ, targetZ + T));
      for (const y0 of [-10, 8]) sensorMeshes.push(ribXZ(L + 2, targetZ + T, 8, Math.min(8, -targetZ - T - 1), y0, 2));
      structural.push(circle(L - 9, -5, HOLE_R, 14), circle(L - 9, 5, HOLE_R, 14));
      sensorFlat.push({ id: 'line_sensor_plate', name: 'Line sensor plate', name_ar: 'صفيحة حساس الخط', quantity: 1, thickness_mm: T, outline, holes: plateHoles });
      lineBox = box(px - ls.d / 2, -ls.w / 2, targetZ - st, px + ls.d / 2, ls.w / 2, targetZ);
    } else {
      // Sumo edge sensor: under the deck, behind the wedge, hung on two posts.
      const x1 = L - 14;
      const x0 = x1 - ls.d - 8;
      const px = (x0 + x1) / 2;
      const postY = Math.min(25, ls.hole_dx / 2 - 8);
      const posts = [circle(px, -postY, HOLE_R, 14), circle(px, postY, HOLE_R, 14)];
      const outline = rect(x0, -ls.w / 2 - 2, x1, ls.w / 2 + 2);
      const plateHoles = [...holes.map((h) => h.map(([x, y]) => [x + px, y] as P2)), ...posts];
      sensorMeshes.push(extrude(outline, plateHoles, targetZ, targetZ + T));
      for (const y of [-postY, postY]) sensorMeshes.push(tube(px, y, targetZ + T, 0, 4, HOLE_R, 16));
      structural.push(...posts.map((h) => h.slice()));
      sensorFlat.push({ id: 'edge_sensor_plate', name: 'Edge sensor plate', name_ar: 'صفيحة حساس الحافة', quantity: 1, thickness_mm: T, outline, holes: plateHoles });
      lineBox = box(px - ls.d / 2, -ls.w / 2, targetZ - st, px + ls.d / 2, ls.w / 2, targetZ);
    }
  }

  let wedgeTipX = L;
  if (isSumo) {
    // Angled wedge (about 35°) under the front edge; its lip rides on the floor
    // and is the robot's front support. Flange under the deck, three M3 screws.
    const zb = groundZ + 0.3;
    const run = wedgeRun;
    wedgeTipX = L + run;
    const half = W / 2 - 2;
    const screws = [-(W / 2 - 6), 0, W / 2 - 6].map((y) => circle(L - 7, y, HOLE_R, 14));
    sensorMeshes.push(extrude(rect(L - 12, -half, L, half), screws, -T, 0)); // flange under the deck
    const profile: P2[] = [[L, -T], [L + run, zb], [L + run, zb + 1.2], [L + 3, 0], [L, 0]];
    sensorMeshes.push(plateXZ(profile, [], -half, 2 * half)); // the blade
    structural.push(...screws.map((h) => h.slice()));
    sensorFlat.push({ id: 'sumo_wedge', name: 'Front wedge (bend or print)', name_ar: 'الإسفين الأمامي', quantity: 1, thickness_mm: 3, outline: rect(-half, 0, half, Math.hypot(run, -zb) + 12), holes: [] });
  }

  // ---- Deck ------------------------------------------------------------------
  const outline: P2[] = roundedRect(0, -W / 2, L, W / 2, 8);
  settleParts(placed, outline, structural, 2, L - frontAllowance, W / 2 - 3);
  const mounts = boardMounts(placed);
  const extras: P2[][] = [];
  for (const p of placed.filter((pp) => pp.kind === 'battery')) {
    extras.push(rect(p.x - 10, p.y - p.w / 2 - 6, p.x - 2, p.y - p.w / 2 - 2));
    extras.push(rect(p.x - 10, p.y + p.w / 2 + 2, p.x - 2, p.y + p.w / 2 + 6));
  }
  // Cable pass-through near each axle: first free spot, left out if there is none.
  const taken = cleanHoles(outline, [...structural, ...mounts.holes, ...extras]);
  const passX = [rearAxleX + R + 14, ...(fourWheel ? [L - rearAxleX - R - 28] : [])];
  for (const px of passX) {
    for (const [dx, dy] of [[0, 0], [6, 0], [-6, 0], [0, 12], [0, -12], [12, 0], [6, 12], [6, -12], [18, 0], [-12, 0]]) {
      const h = roundedRect(px + dx, -7 + dy, px + dx + 14, 7 + dy, 3);
      if (holeFits(outline, taken, h)) {
        taken.push(h);
        extras.push(h);
        break;
      }
    }
  }
  const wanted = [...structural, ...mounts.holes, ...extras];
  const deckHoles = cleanHoles(outline, wanted);
  const structuralKept = cleanHoles(outline, structural).length;
  const standoffs = keptStandoffs(mounts.standoffs, deckHoles);
  const railBoxes: Array<[number, number, number, number, number]> = [];
  for (const p of placed.filter((pp) => pp.kind === 'battery')) {
    railBoxes.push([p.x - p.l / 2, p.y - p.w / 2 - 3, p.x + p.l / 2, p.y - p.w / 2 - 1, 8]);
    railBoxes.push([p.x - p.l / 2, p.y + p.w / 2 + 1, p.x + p.l / 2, p.y + p.w / 2 + 3, 8]);
    railBoxes.push([p.x - p.l / 2 - 3, p.y - p.w / 2 - 3, p.x - p.l / 2 - 1, p.y + p.w / 2 + 3, 8]);
  }
  // A deck longer than the printer bed is cut in two where no hole, standoff
  // or battery rail crosses, and joined by a splice plate underneath.
  const split = L > PRINT_BED.x - 2 ? findSplit(outline, L, W, deckHoles, standoffs, railBoxes) : null;
  if (split) deckHoles.push(...split.holes);
  const rails = railBoxes.map(([rx0, ry0, rx1, ry1, rh]) => box(rx0, ry0, T, rx1, ry1, T + rh));
  flat.push({
    id: 'main_deck',
    name: 'Main deck',
    name_ar: 'الصفيحة الرئيسية',
    quantity: 1,
    thickness_mm: T,
    outline,
    shape: { kind: 'rounded_rect', x0: 0, y0: -W / 2, x1: L, y1: W / 2, r: 8 },
    holes: deckHoles,
    standoffs: standoffs.map((s) => s.at),
    standoff_screws: standoffs.map((s) => s.screw),
    rails: railBoxes,
  });
  if (motorFlat) flat.push(motorFlat);
  flat.push(...casterFlat, ...sensorFlat);

  const printed: PrintedPart[] = [];
  if (split) {
    const c = split.x;
    const side = (left: boolean) => {
      const outl = clipX(outline, c, left);
      const hs = deckHoles.filter((h) => (left ? bboxOf(h)[2] < c : bboxOf(h)[0] > c));
      const so = standoffs.filter((s) => (left ? s.at[0] < c : s.at[0] > c));
      const rs = railBoxes.filter((r) => (left ? r[2] < c : r[0] > c)).map(([rx0, ry0, rx1, ry1, rh]) => box(rx0, ry0, T, rx1, ry1, T + rh));
      return merge(extrude(outl, hs, 0, T), ...so.map((s) => standoffMesh(s, T)), ...rs);
    };
    const rear = side(true);
    const front = side(false);
    const splice = extrude(roundedRect(c - 14, -W / 2 + 12, c + 14, W / 2 - 12, 4), split.holes.map((h) => h.slice()), -T, 0);
    printed.push({ name: 'Main deck, rear half', name_ar: 'الصفيحة الرئيسية، النص الخلفي', mesh: rear, volume_cm3: volumeCm3(rear) });
    printed.push({ name: 'Main deck, front half', name_ar: 'الصفيحة الرئيسية، النص الأمامي', mesh: front, volume_cm3: volumeCm3(front) });
    printed.push({ name: 'Splice plate', name_ar: 'صفيحة الوصل', mesh: splice, volume_cm3: volumeCm3(splice) });
  } else {
    const deckMesh = merge(extrude(outline, deckHoles, 0, T), ...standoffs.map((s) => standoffMesh(s, T)), ...rails);
    printed.push({ name: 'Main deck', name_ar: 'الصفيحة الرئيسية', mesh: deckMesh, volume_cm3: volumeCm3(deckMesh) });
  }
  const bracketMesh = merge(...bracketMeshes);
  const bracketName = roundMotor ? `Motor clamps ×${2 * slots.length}` : `Motor brackets ×${slots.length}`;
  const bracketNameAr = roundMotor ? `مشابك المواتير ×${2 * slots.length}` : `حوامل المواتير ×${slots.length}`;
  printed.push({ name: bracketName, name_ar: bracketNameAr, mesh: bracketMesh, volume_cm3: volumeCm3(bracketMesh), flip: true });
  if (casterMeshes.length) {
    const c = merge(...casterMeshes);
    printed.push({ name: 'Caster pillar', name_ar: 'عمود العجلة الكروية', mesh: c, volume_cm3: volumeCm3(c) });
  }
  if (sensorMeshes.length) {
    const s = merge(...sensorMeshes);
    printed.push({ name: isSumo ? 'Wedge and sensor mounts' : 'Sensor mounts', name_ar: isSumo ? 'الإسفين وحوامل الحساسات' : 'حوامل الحساسات', mesh: s, volume_cm3: volumeCm3(s) });
  }

  // ---- Assembly (purchased parts as simple solids) ------------------------
  const assembly: AssemblyPart[] = printed.map((p) => ({ name: p.name, role: 'printed', color: '#FFCF94', printed: true, mesh: p.mesh }));
  for (const s of slots) {
    assembly.push(...gearmotorParts(motorItem?.name ?? 'Motor', m, s, motorZBot, W));
    const wy0 = s.side === 1 ? W / 2 + 2 : -W / 2 - 2 - m.wheelW;
    assembly.push(...wheelParts(s.axleX, axleZ, wy0, m.wheelW, m.wheelR, s.side));
  }
  if (useCaster) {
    assembly.push({ name: 'Ball caster', role: 'caster', color: '#868e96', printed: false, mesh: cylinder(casterX, 0, groundZ + 9, -casterPillar - 3, 11, 20) });
    assembly.push({ name: 'Ball', role: 'caster', color: '#dee2e6', printed: false, mesh: merge(cylinder(casterX, 0, groundZ + 2, groundZ + 9, 7.5, 18), cylinder(casterX, 0, groundZ, groundZ + 2, 5, 14)) });
  }
  for (const p of placed) {
    const z0 = p.kind === 'board' && boardHolesWorld(p).length ? T + 6 : T;
    assembly.push(...moduleParts(p.item.name, p.item.role, p.item.model, p.x - p.l / 2, p.y - p.w / 2, z0, p.l, p.w, Math.min(p.h, 30), p.color));
  }
  for (const yc of sonarYs) {
    const ax = sx + 3;
    assembly.push({ name: ultrasonic!.name, role: 'distance_sensor', color: '#1c7ed6', printed: false, mesh: box(ax, yc - 22.5, T + 2, ax + 1.6, yc + 22.5, T + 22) });
    assembly.push({ name: ultrasonic!.name, role: 'distance_sensor', color: '#ced4da', printed: false, mesh: merge(cylinderX(yc - 13, T + 12, ax - 3, ax + 12, 8, 24), cylinderX(yc + 13, T + 12, ax - 3, ax + 12, 8, 24)) });
    assembly.push({ name: ultrasonic!.name, role: 'distance_sensor', color: '#495057', printed: false, mesh: merge(cylinderX(yc - 13, T + 12, ax + 12, ax + 12.4, 6, 20), cylinderX(yc + 13, T + 12, ax + 12, ax + 12.4, 6, 20)) });
  }
  if (!sonarYs.length && tof) assembly.push({ name: tof.name, role: 'distance_sensor', color: '#212529', printed: false, mesh: box(sx + 3, -10, T + 6, sx + 5, 10, T + 18) });
  if (lineBox) assembly.push({ name: lineSensor?.name ?? 'Line sensor', role: 'line_sensor', color: '#2b8a3e', printed: false, mesh: lineBox });
  if (servo && ultrasonic) assembly.push({ name: servo.name, role: 'servo', color: '#1c7ed6', printed: false, mesh: box(L - 30, -6, T, L - 18, 6, T + 22) });

  // ---- Engineering checks --------------------------------------------------
  const footprint: [number, number] = [Math.round(Math.max(wedgeTipX, ls && !isSumo ? L + ls.d + 6 : L, ultrasonic ? sx + 15.4 : L)), Math.round(W + 2 * (m.wheelW + 2))];
  const support = useCaster ? { front: casterX, rear: rearAxleX } : isSumo ? { front: wedgeTipX, rear: rearAxleX } : fourWheel ? { front: L - rearAxleX, rear: rearAxleX } : null;
  const masses: Array<{ g: number; x: number; y: number }> = [];
  for (const p of printed) masses.push({ g: p.volume_cm3 * 1.24 * 0.6, x: L / 2, y: 0 });
  for (const s of slots) masses.push({ g: m.mass_g + m.wheel_mass_g, x: s.axleX, y: s.side * (W / 2) });
  if (useCaster) masses.push({ g: 15, x: casterX, y: 0 });
  for (const p of placed) masses.push({ g: MASS_G[p.item.model] ?? MASS_G[p.item.role === 'battery' ? 'OWNED_BATTERY' : 'OWNED'] ?? 10, x: p.x, y: p.y });
  for (const yc of sonarYs) masses.push({ g: MASS_G['HC-SR04'], x: sx, y: yc });
  if (tof && !sonarYs.length) masses.push({ g: MASS_G[tof.model] ?? 3, x: sx, y: 0 });
  if (lineSensor && lineBox) masses.push({ g: MASS_G[lineSensor.model] ?? 8, x: isSumo ? L - 26 : L + 10, y: 0 });
  if (servo) masses.push({ g: (MASS_G[servo.model] ?? 10) * Math.max(1, servo.quantity), x: L - 24, y: 0 });
  const placedIds = new Set([...placed.map((p) => p.item), ultrasonic, tof, lineSensor, servo, motorItem].filter(Boolean));
  const unweighed = items.filter((i) => !placedIds.has(i) && !['chassis', 'frame_kit', 'drone_frame'].includes(i.role) && i.role !== 'drive_motor');
  for (const i of unweighed) if (MASS_G[i.model]) masses.push({ g: MASS_G[i.model] * Math.max(1, i.quantity), x: L / 2, y: 0 });
  const analysis = analyse(masses, unweighed.filter((i) => !MASS_G[i.model]).length, m, slots.length, support, fourWheel, footprint);

  const checks = commonChecks(printed, wanted.length + (split?.holes.length ?? 0), deckHoles.length, structural.length - structuralKept);
  checks.push(...driveChecks(analysis, m, useCaster, isSumo, balancing, fourWheel));
  if (ls && lineGap !== null) {
    const ok = lineGap >= ls.gap_range[0] && lineGap <= ls.gap_range[1];
    checks.push({ id: 'line_gap', status: ok ? 'ok' : 'warn', label_en: 'Line sensor height', label_ar: 'ارتفاع حساس الخط', value_en: `${lineGap.toFixed(1)} mm above the floor (${ls.src})`, value_ar: `${lineGap.toFixed(1)} ملم عن الأرض (المدى المناسب ${ls.gap_range[0]}–${ls.gap_range[1]} ملم)` });
  }
  if (sonarYs.length) {
    const h = T + 12 - groundZ;
    checks.push({ id: 'sonar_height', status: h >= 25 ? 'ok' : 'warn', label_en: 'Ultrasonic sensor height', label_ar: 'ارتفاع حساس المسافة', value_en: `${h.toFixed(0)} mm above the floor${h >= 25 ? ', high enough that the floor does not echo' : '; below 25 mm the floor can echo back'}`, value_ar: `${h.toFixed(0)} ملم عن الأرض${h >= 25 ? '، كافي عشان الأرض ما تعطي صدى' : '؛ أقل من 25 ملم ممكن الأرض ترجع صدى'}` });
  }
  const clearance = roundMotor ? m.wheelR - m.h / 2 - 3.3 : m.wheelR - m.h / 2;
  checks.push({ id: 'clearance', status: clearance >= 5 ? 'ok' : 'warn', label_en: 'Ground clearance', label_ar: 'الارتفاع عن الأرض', value_en: `${clearance.toFixed(0)} mm under the lowest motor part`, value_ar: `${clearance.toFixed(0)} ملم تحت أوطى نقطة بالمواتير` });
  if (isSumo) {
    const ok = footprint[0] <= 200 && footprint[1] <= 200 && analysis.mass_g <= 3000;
    checks.push({ id: 'sumo_class', status: ok ? 'ok' : 'warn', label_en: 'Sumo class (20 × 20 cm, 3 kg)', label_ar: 'فئة السومو (20 × 20 سم، 3 كغ)', value_en: `${footprint[0]} × ${footprint[1]} mm with wheels and wedge, about ${analysis.mass_g} g`, value_ar: `${footprint[0]} × ${footprint[1]} ملم مع العجلات والإسفين، تقريباً ${analysis.mass_g} غرام` });
  }

  const dropped = wanted.length - deckHoles.length;
  const notes_en = [
    `Deck ${L.toFixed(0)} × ${W.toFixed(0)} mm, ${T} mm thick; overall ${footprint[0]} × ${footprint[1]} mm with wheels.`,
    roundMotor
      ? `${slots.length} round gearmotors mounted across the robot (shaft to the wheel) in ${2 * slots.length} ring clamps, each screwed to the deck with two M3 screws.`
      : `${slots.length} TT motors on L-brackets: the motor's two through-bolts on the upright, two M3 screws through the deck into the flange, two ribs in the corner.`,
    'Each board stands on its own screw size (M2, M2.5 or M3, from the maker\'s drawing); boards without holes get cable-tie slots.',
    useCaster ? `Front ball caster on a ${casterPillar.toFixed(0)} mm pillar keeps the deck level with ${m.wheelR * 2} mm wheels.` : isSumo ? 'No caster: the wedge lip rides on the floor and is the front support.' : fourWheel ? 'Four-wheel layout: no caster needed.' : 'No caster: a balancing robot stands on its two wheels.',
    ls && lineGap !== null ? `${isSumo ? 'Edge' : 'Line'} sensor held ${lineGap.toFixed(1)} mm above the floor.` : '',
    split ? `The deck is longer than a ${PRINT_BED.x} mm printer bed, so it prints in two halves cut at ${split.x.toFixed(0)} mm and joined by a splice plate with four M3 screws (the laser-cut deck stays one piece).` : '',
    'Laser-cut kit: brackets and holders have tabs that drop into slots in the deck.',
    dropped ? `${dropped} board hole(s) overlapped a structural hole and were left out; fix that board with a cable tie.` : '',
    'Check each module against these sizes before printing; module sizes vary between sellers.',
  ].filter(Boolean);
  const notes_ar = [
    `الصفيحة ${L.toFixed(0)} × ${W.toFixed(0)} ملم بسماكة ${T} ملم؛ المقاس الكلي مع العجلات ${footprint[0]} × ${footprint[1]} ملم.`,
    roundMotor
      ? `${slots.length} مواتير دائرية مركبة بالعرض (المحور طالع للعجلة) بـ ${2 * slots.length} مشابك حلقية، كل مشبك بينربط بالصفيحة ببرغيين M3.`
      : `${slots.length} مواتير TT على حوامل L: براغي الموتور بالجزء القائم، وبرغيين M3 من الصفيحة للشفة، وضلعين تقوية بالزاوية.`,
    'كل لوحة إلها أعمدة بمقاس براغيها (M2 أو M2.5 أو M3 حسب رسمة الشركة)، واللوحات اللي بدون ثقوب إلها فتحات لربطات بلاستيك.',
    useCaster ? `العجلة الكروية قدّام على عمود ${casterPillar.toFixed(0)} ملم عشان الصفيحة تضل مستوية مع عجلات ${m.wheelR * 2} ملم.` : isSumo ? 'ما في عجلة كروية: طرف الإسفين بيمشي على الأرض وهو السند الأمامي.' : fourWheel ? 'التصميم رباعي العجلات، ما في داعي لعجلة كروية.' : 'ما في عجلة كروية: روبوت التوازن واقف على عجلتين.',
    ls && lineGap !== null ? `حساس ${isSumo ? 'الحافة' : 'الخط'} على ارتفاع ${lineGap.toFixed(1)} ملم عن الأرض.` : '',
    split ? `الصفيحة أطول من طابعة ${PRINT_BED.x} ملم، فبتنطبع نصّين مقصوصين عند ${split.x.toFixed(0)} ملم وبينوصلوا بصفيحة وصل وأربع براغي M3 (نسخة الليزر قطعة وحدة).` : '',
    'نسخة القص بالليزر: الحوامل إلها ألسنة بتدخل بفتحات بالصفيحة.',
    dropped ? `${dropped} ثقب للوحات كان فوق ثقب تثبيت فانشال؛ اربط هاللوحة بربطة بلاستيك.` : '',
    'قيس كل موديول قبل الطباعة لأن المقاسات بتختلف بين البائعين.',
  ].filter(Boolean);

  return finish(fourWheel ? 'wheeled-4wd' : 'wheeled-2wd', { length_mm: L, width_mm: W, thickness_mm: T }, -groundZ, printed, assembly, notes_en, notes_ar, flat, checks, analysis);
}

// ---------------------------------------------------------------------------
// Engineering checks
// ---------------------------------------------------------------------------

const G = 9.81;

function analyse(
  masses: Array<{ g: number; x: number; y: number }>,
  unweighed: number,
  m: MotorDim | null,
  driven: number,
  support: { front: number; rear: number } | null,
  allDriven: boolean,
  footprint: [number, number],
): DesignAnalysis {
  const total = masses.reduce((s, p) => s + p.g, 0) * 1.08; // + wires, screws, nuts
  const cx = masses.reduce((s, p) => s + p.g * p.x, 0) / Math.max(1, masses.reduce((s, p) => s + p.g, 0));
  const cy = masses.reduce((s, p) => s + p.g * p.y, 0) / Math.max(1, masses.reduce((s, p) => s + p.g, 0));
  let share: number | null = null;
  if (support) share = allDriven ? 1 : Math.min(1, Math.max(0, (support.front - cx) / (support.front - support.rear)));
  let slope: number | null = null;
  let speed: number | null = null;
  let push: number | null = null;
  if (m && driven) {
    const kg = total / 1000;
    const r = m.wheelR / 1000;
    const usable = m.stall_kgcm * 0.5 * 0.0980665; // N·m, half of stall for continuous driving
    const drive = (driven * usable) / r; // N at the floor
    const crr = 0.02;
    const k = drive / (kg * G);
    const motorLimit = k >= Math.sqrt(1 + crr * crr) ? 90 : (Math.asin(k / Math.sqrt(1 + crr * crr)) - Math.atan(crr)) * (180 / Math.PI);
    const mu = 0.7; // rubber on wood or vinyl
    const grip = Math.atan(mu * (share ?? 1)) * (180 / Math.PI);
    slope = Math.max(0, Math.round(Math.min(motorLimit, grip, 45)));
    speed = Math.round(((m.rpm / 60) * 2 * Math.PI * r) * 100) / 100;
    const stallForce = (driven * m.stall_kgcm * 0.0980665) / r;
    push = Math.round((Math.min(stallForce, mu * (share ?? 1) * kg * G) / G) * 100) / 100;
  }
  return { mass_g: Math.round(total), unweighed, cog_mm: [Math.round(cx), Math.round(cy)], drive_share: share === null ? null : Math.round(share * 100) / 100, max_slope_deg: slope, top_speed_mps: speed, push_kgf: push, footprint_mm: footprint };
}

/** Bounding box of a part as it sits on the print bed. */
function bedSize(p: PrintedPart): [number, number, number] {
  const b = bounds(p.mesh);
  return [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
}

function commonChecks(printed: PrintedPart[], holesWanted: number, holesKept: number, structuralLost: number): DesignCheck[] {
  const checks: DesignCheck[] = [];
  const meshes = printed.map((p) => ({ p, c: checkMesh(p.mesh.tris) }));
  const closed = meshes.filter((x) => x.c.watertight).length;
  checks.push({
    id: 'watertight',
    status: closed === printed.length ? 'ok' : 'warn',
    label_en: 'Printable mesh (closed, outward normals)',
    label_ar: 'المجسم جاهز للطباعة (مغلق واتجاهاته صح)',
    value_en: `${closed}/${printed.length} parts closed, ${meshes.reduce((s, x) => s + x.c.open_edges, 0)} open edges`,
    value_ar: `${closed}/${printed.length} قطع مغلقة، ${meshes.reduce((s, x) => s + x.c.open_edges, 0)} حواف مفتوحة`,
  });
  const sizes = printed.map((p) => ({ p, s: bedSize(p) }));
  const fits = (s: [number, number, number]) => {
    const [a, b] = [Math.max(s[0], s[1]), Math.min(s[0], s[1])];
    return a <= PRINT_BED.x && b <= PRINT_BED.y && s[2] <= PRINT_BED.z;
  };
  const big = sizes.filter((x) => !fits(x.s));
  const largest = sizes.reduce((a, b) => (b.s[0] * b.s[1] > a.s[0] * a.s[1] ? b : a), sizes[0]);
  checks.push({
    id: 'bed',
    status: big.length ? 'warn' : 'ok',
    label_en: `Fits a ${PRINT_BED.x} × ${PRINT_BED.y} mm printer`,
    label_ar: `بتنطبع على طابعة ${PRINT_BED.x} × ${PRINT_BED.y} ملم`,
    value_en: big.length ? `${big.map((x) => x.p.name).join(', ')} too large: print in two halves or laser-cut` : `largest part ${largest.s[0].toFixed(0)} × ${largest.s[1].toFixed(0)} × ${largest.s[2].toFixed(0)} mm`,
    value_ar: big.length ? `${big.map((x) => x.p.name_ar).join('، ')} أكبر من الطابعة: اطبعها نصّين أو قصها ليزر` : `أكبر قطعة ${largest.s[0].toFixed(0)} × ${largest.s[1].toFixed(0)} × ${largest.s[2].toFixed(0)} ملم`,
  });
  checks.push({
    id: 'holes',
    status: holesKept === holesWanted && structuralLost === 0 ? 'ok' : 'warn',
    label_en: 'Holes clear of each other and the edge',
    label_ar: 'الثقوب بعيدة عن بعض وعن الحافة',
    value_en: `${holesKept}/${holesWanted} holes kept (≥ 2 mm to the edge, ≥ 1.5 mm apart)${structuralLost ? `; ${structuralLost} mounting hole(s) lost` : ''}`,
    value_ar: `${holesKept}/${holesWanted} ثقب انحفظ (2 ملم عن الحافة و1.5 ملم بين الثقوب على الأقل)${structuralLost ? `؛ ${structuralLost} ثقب تثبيت انشال` : ''}`,
  });
  return checks;
}

function driveChecks(a: DesignAnalysis, m: MotorDim, caster: boolean, sumo: boolean, balancing: boolean, fourWheel: boolean): DesignCheck[] {
  const out: DesignCheck[] = [];
  const share = a.drive_share;
  out.push({
    id: 'mass',
    status: 'info',
    label_en: 'Estimated mass and balance point',
    label_ar: 'الوزن التقديري ونقطة الاتزان',
    value_en: `about ${a.mass_g} g; balance point ${a.cog_mm[0]} mm from the rear, ${Math.abs(a.cog_mm[1])} mm off centre${a.unweighed ? ` (${a.unweighed} part(s) without a known weight left out)` : ''}`,
    value_ar: `تقريباً ${a.mass_g} غرام؛ نقطة الاتزان على بعد ${a.cog_mm[0]} ملم من الخلف و${Math.abs(a.cog_mm[1])} ملم عن المنتصف${a.unweighed ? ` (${a.unweighed} قطعة وزنها مش معروف ما انحسبت)` : ''}`,
  });
  if (share !== null && !balancing && !fourWheel) {
    const ok = share >= (sumo ? 0.6 : 0.55) && share <= 0.9;
    out.push({
      id: 'traction',
      status: ok ? 'ok' : 'warn',
      label_en: 'Weight on the driven wheels',
      label_ar: 'الوزن على العجلات المحرّكة',
      value_en: `${Math.round(share * 100)}%${ok ? '' : share < 0.55 ? `: too much on the ${caster ? 'caster' : 'wedge'}, the wheels may slip; move the battery back` : ': the front is light and can lift; move the battery forward'}`,
      value_ar: `${Math.round(share * 100)}%${ok ? '' : share < 0.55 ? `: الوزن كثير على ${caster ? 'العجلة الكروية' : 'الإسفين'} والعجلات ممكن تتزحلق؛ رجّع البطارية لورا` : ': المقدمة خفيفة وممكن ترتفع؛ قدّم البطارية لقدّام'}`,
    });
  }
  if (a.max_slope_deg !== null) {
    out.push({
      id: 'climb',
      status: a.max_slope_deg >= 10 ? 'ok' : 'warn',
      label_en: 'Steepest ramp it can climb',
      label_ar: 'أقصى ميلان بيقدر يطلعه',
      value_en: `about ${a.max_slope_deg}° (${m.stall_kgcm} kg·cm motors at half stall, grip μ 0.7)`,
      value_ar: `حوالي ${a.max_slope_deg}° (مواتير ${m.stall_kgcm} كغ·سم على نص عزم التوقف، احتكاك 0.7)`,
    });
  }
  if (a.top_speed_mps !== null) {
    out.push({ id: 'speed', status: 'info', label_en: 'Top speed (no load)', label_ar: 'السرعة القصوى (بدون حمل)', value_en: `${a.top_speed_mps} m/s at ${m.rpm} rpm with ${m.wheelR * 2} mm wheels`, value_ar: `${a.top_speed_mps} م/ث على ${m.rpm} دورة/دقيقة وعجلات ${m.wheelR * 2} ملم` });
  }
  if (sumo && a.push_kgf !== null) {
    out.push({ id: 'push', status: 'info', label_en: 'Pushing force', label_ar: 'قوة الدفع', value_en: `about ${a.push_kgf} kgf before the wheels slip or the motors stall`, value_ar: `حوالي ${a.push_kgf} كغ قوة قبل ما تتزحلق العجلات أو توقف المواتير` });
  }
  return out;
}

function armDesign(items: QuoteItem[]): MechanicalDesign {
  const servoItem = items.find((i) => i.role === 'servo');
  const big = servoItem && ['MG996R', 'DS3218', 'ST3215'].includes(servoItem.model);
  // Servo body, mounting-ear span and height from the MG996R / SG90 drawings.
  const sv = big ? { l: 40.7, w: 19.7, h: 42.9, tab: 54.5 } : { l: 22.8, w: 12.2, h: 28.5, tab: 32.5 };
  const deck = deckItems(items);
  const R = 75;
  const outline = circle(0, 0, R, 64);
  const join = [circle(R - 7, -12, HOLE_R, 14), circle(R - 7, 12, HOLE_R, 14)];
  const holes: P2[][] = [rect(-sv.l / 2 - 0.4, -sv.w / 2 - 0.4, sv.l / 2 + 0.4, sv.w / 2 + 0.4)];
  holes.push(circle(-sv.tab / 2 + 2.5, 0, HOLE_R, 12), circle(sv.tab / 2 - 2.5, 0, HOLE_R, 12));
  [45, 135, 225, 315].forEach((a) => holes.push(circle(Math.cos((a * Math.PI) / 180) * (R - 8), Math.sin((a * Math.PI) / 180) * (R - 8), HOLE_R, 12)));
  holes.push(...join);
  const baseHoles = cleanHoles(outline, holes);
  const base = extrude(outline, baseHoles, 0, T);
  // Ribs under the base, from the servo pocket out to the skirt, so it does not flex.
  const ribs: Mesh[] = [];
  for (const a of [0, 90, 180, 270]) {
    const r0 = sv.l / 2 + 4;
    const rib = box(r0, -1.25, -sv.h + 8, R - 2, 1.25, 0);
    ribs.push(rotateZ(rib, a + 45));
  }
  const skirt = tube(0, 0, -sv.h + 8, 0, R, R - 3, 64);
  const baseMesh = merge(base, skirt, ...ribs);

  // Electronics tray: overlaps the base edge by 14 mm, sits on top of it and
  // is held by two M3 screws through both.
  const { placed, endX } = packDeck(deck, 110, R + 6, 8);
  const tx0 = R - 14;
  const tx1 = Math.max(endX + 6, R + 40);
  const trayOutline = roundedRect(tx0, -55, tx1, 55, 6);
  settleParts(placed, trayOutline, join, R + 2, tx1 - 2, 52);
  const mounts = boardMounts(placed);
  const trayWanted = [...join.map((h) => h.slice()), ...mounts.holes];
  const trayHoles = cleanHoles(trayOutline, trayWanted);
  const standoffs = keptStandoffs(mounts.standoffs, trayHoles);
  const tray = merge(extrude(trayOutline, trayHoles, T, 2 * T), ...standoffs.map((s) => standoffMesh(s, 2 * T)));
  const armFlat: FlatPart[] = [
    { id: 'arm_base', name: 'Arm base', name_ar: 'قاعدة الذراع', quantity: 1, thickness_mm: T, outline, shape: { kind: 'circle', cx: 0, cy: 0, r: R }, holes: baseHoles },
    { id: 'electronics_tray', name: 'Electronics tray', name_ar: 'صينية الإلكترونيات', quantity: 1, thickness_mm: T, outline: trayOutline, shape: { kind: 'rounded_rect', x0: tx0, y0: -55, x1: tx1, y1: 55, r: 6 }, holes: trayHoles, standoffs: standoffs.map((s) => s.at), standoff_screws: standoffs.map((s) => s.screw) },
  ];
  const printed: PrintedPart[] = [
    { name: 'Arm base', name_ar: 'قاعدة الذراع', mesh: baseMesh, volume_cm3: volumeCm3(baseMesh), flip: true },
    { name: 'Electronics tray', name_ar: 'صينية الإلكترونيات', mesh: tray, volume_cm3: volumeCm3(tray) },
  ];
  const assembly: AssemblyPart[] = printed.map((p) => ({ name: p.name, role: 'printed', color: '#FFCF94', printed: true, mesh: p.mesh }));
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
  for (const p of placed) assembly.push(...moduleParts(p.item.name, p.item.role, p.item.model, p.x - p.l / 2, p.y - p.w / 2, 2 * T + 6, p.l, p.w, Math.min(p.h, 25), p.color));

  // Tipping: the arm at full reach must not pull the base over its edge
  // (only screwed to a table if it does).
  const oneServo = MASS_G[servoItem?.model ?? ''] ?? (big ? 55 : 9);
  const servoMass = oneServo * n;
  const masses = [{ g: volumeCm3(baseMesh) * 1.24 * 0.6 + volumeCm3(tray) * 1.24 * 0.6, x: R / 2, y: 0 }, ...placed.map((p) => ({ g: MASS_G[p.item.model] ?? MASS_G[p.item.role === 'battery' ? 'OWNED_BATTERY' : 'OWNED'] ?? 10, x: p.x, y: p.y }))];
  const reach = (n - 2) * (sv.l + linkLen) + 40;
  const baseMass = masses.reduce((s, p) => s + p.g, 0) + oneServo;
  // Worst case: arm stretched sideways, tipping about the base rim at distance R.
  const armMoment = (servoMass - oneServo) * Math.max(0, reach / 2 - R) + 30 * Math.max(0, reach - R); // + a 30 g object in the gripper
  const holdMoment = baseMass * R;
  const tips = armMoment > holdMoment;
  const analysis = analyse([...masses, { g: servoMass, x: 0, y: 0 }], 0, null, 0, null, false, [Math.round(tx1 + R), 2 * R]);
  const checks = commonChecks(printed, holes.length + trayWanted.length, baseHoles.length + trayHoles.length, 0);
  checks.push({ id: 'mass', status: 'info', label_en: 'Estimated mass', label_ar: 'الوزن التقديري', value_en: `about ${analysis.mass_g} g with ${n} servos`, value_ar: `تقريباً ${analysis.mass_g} غرام مع ${n} سيرفو` });
  checks.push({ id: 'tipping', status: tips ? 'warn' : 'ok', label_en: 'Stays upright at full reach', label_ar: 'ما بينقلب لما الذراع ممدود', value_en: tips ? `reach about ${reach} mm outweighs the base: screw it to the table (four M3 holes) or add weight` : `reach about ${reach} mm, the base holds it`, value_ar: tips ? `المدى حوالي ${reach} ملم أثقل من القاعدة: ثبّتها بالطاولة (أربع ثقوب M3) أو زيد وزن` : `المدى حوالي ${reach} ملم، والقاعدة ماسكته` });
  return finish('arm', { length_mm: tx1 + R, width_mm: 2 * R, thickness_mm: T }, sv.h - 8, printed, assembly,
    [`Ø${2 * R} mm base with a pocket for the ${servoItem?.name ?? 'base servo'}, four ribs and four M3 table-mount holes; the electronics tray screws on top of its edge.`, 'Links and gripper are shown for scale; print the base first and size the links to the reach you need.'],
    [`قاعدة قطرها ${2 * R} ملم فيها مكان لـ ${servoItem?.name ?? 'سيرفو القاعدة'} وأربع أضلاع تقوية وأربع ثقوب M3 لتثبيتها على الطاولة، وصينية الإلكترونيات بتنربط فوق طرفها.`, 'الأذرع والماسكة معروضة للتوضيح؛ اطبع القاعدة أول، وبعدين حدد طول الأذرع حسب المدى اللي بدك إياه.'], armFlat, checks, analysis);
}

const STACK = new Set(['F4-FC', 'ESC-4IN1-20A', 'ESC-4IN1-45A', 'ESC-4IN1-60A']);

function deckDesign(type: RobotType, items: QuoteItem[]): MechanicalDesign {
  // Flight stack (FC on top of the 4-in-1 ESC) shares one hole pattern at the front.
  const stack = type === 'drone' ? items.filter((i) => STACK.has(i.model)).sort((a, b) => (a.model === 'F4-FC' ? 1 : b.model === 'F4-FC' ? -1 : 0)) : [];
  const deck = deckItems(items.filter((i) => !stack.includes(i)));
  const stackBoard = stack.length ? BOARDS[stack[stack.length - 1].model] : null;
  const stackSize = stack.length ? Math.max(...stack.map((i) => BOARDS[i.model].l)) : 0;
  const W = Math.max(90, ...deck.map((d) => Math.min(d.l, d.w) + 20), stackSize + 30);
  const start = stack.length ? 8 + stackSize + 8 : 8;
  const { placed, endX } = packDeck(deck, W, start);
  const L = Math.max(endX + 8, 90, start + 8);
  const stackC: P2 = [8 + stackSize / 2, 0];
  const stackHoles: Standoff[] = stackBoard ? stackBoard.holes.map(([x, y]) => ({ at: [x + stackC[0], y] as P2, screw: stackBoard.screw ?? 'M3' })) : [];
  // Frame mount: four corners (the deck sits on the frame's top plate).
  const corners = [[6, -W / 2 + 6], [L - 6, -W / 2 + 6], [L - 6, W / 2 - 6], [6, W / 2 - 6]] as P2[];
  const structural = [...corners.map(([x, y]) => circle(x, y, HOLE_R, 14)), ...stackHoles.map((s) => circle(s.at[0], s.at[1], SCREWS[s.screw].r, 14))];
  const deckOutline = roundedRect(0, -W / 2, L, W / 2, 6);
  settleParts(placed, deckOutline, structural, start - 4, L - 2, W / 2 - 3);
  const mounts = boardMounts(placed);
  const wanted = [...structural, ...mounts.holes];
  const deckHoles = cleanHoles(deckOutline, wanted);
  const standoffs = keptStandoffs([...stackHoles, ...mounts.standoffs], deckHoles);
  const plate = extrude(deckOutline, deckHoles, 0, T);
  const deckFlat: FlatPart[] = [{ id: 'electronics_deck', name: 'Electronics deck', name_ar: 'صفيحة الإلكترونيات', quantity: 1, thickness_mm: T, outline: deckOutline, shape: { kind: 'rounded_rect', x0: 0, y0: -W / 2, x1: L, y1: W / 2, r: 6 }, holes: deckHoles, standoffs: standoffs.map((s) => s.at), standoff_screws: standoffs.map((s) => s.screw) }];
  const printedMesh = merge(plate, ...standoffs.map((s) => standoffMesh(s, T)));
  const printed: PrintedPart[] = [{ name: 'Electronics deck', name_ar: 'صفيحة الإلكترونيات', mesh: printedMesh, volume_cm3: volumeCm3(printedMesh) }];
  const assembly: AssemblyPart[] = [{ name: 'Electronics deck', role: 'printed', color: '#FFCF94', printed: true, mesh: printedMesh }];
  for (const p of placed) assembly.push(...moduleParts(p.item.name, p.item.role, p.item.model, p.x - p.l / 2, p.y - p.w / 2, T + 6, p.l, p.w, Math.min(p.h, 30), p.color));
  stack.forEach((i, k) => {
    const b = BOARDS[i.model];
    assembly.push(...moduleParts(i.name, i.role, i.model, stackC[0] - b.l / 2, -b.w / 2, T + 6 + k * 9, b.l, b.w, b.h, b.color));
  });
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
  const masses = [{ g: volumeCm3(printedMesh) * 1.24 * 0.6, x: L / 2, y: 0 }, ...placed.map((p) => ({ g: MASS_G[p.item.model] ?? 10, x: p.x, y: p.y })), ...stack.map((i) => ({ g: MASS_G[i.model] ?? 8, x: stackC[0], y: 0 }))];
  const analysis = analyse(masses, 0, null, 0, null, false, [Math.round(L), Math.round(W)]);
  const checks = commonChecks(printed, wanted.length, deckHoles.length, structural.length - cleanHoles(deckOutline, structural).length);
  checks.push({ id: 'mass', status: 'info', label_en: 'Deck and electronics mass', label_ar: 'وزن الصفيحة والإلكترونيات', value_en: `about ${analysis.mass_g} g, balance point ${analysis.cog_mm[0]} mm from the rear edge (deck centre ${Math.round(L / 2)} mm)`, value_ar: `تقريباً ${analysis.mass_g} غرام، ونقطة الاتزان على ${analysis.cog_mm[0]} ملم من الطرف الخلفي (منتصف الصفيحة ${Math.round(L / 2)} ملم)` });
  const stackNote = stack.length ? ` The ${stack.map((i) => i.name).join(' and ')} stack on one ${stackBoard?.holes.length ? (Math.abs(stackBoard.holes[0][0]) * 2).toFixed(1) : ''} mm pattern with nylon standoffs.` : '';
  const stackNoteAr = stack.length ? ` ${stack.map((i) => i.name).join(' و')} فوق بعض على نفس نمط الثقوب بأعمدة نايلون.` : '';
  return finish('deck', { length_mm: L, width_mm: W, thickness_mm: T }, 0, printed, assembly,
    [type === 'smart_device'
      ? `${L.toFixed(0)} × ${W.toFixed(0)} mm mounting plate with standoffs sized to each board's screws; screw it inside a box or onto a wall through the four corner holes.`
      : `${L.toFixed(0)} × ${W.toFixed(0)} mm electronics deck with standoffs sized to each board's screws; it bolts to the ${type.replace(/_/g, ' ')} frame at the four corners.${stackNote}`],
    [type === 'smart_device'
      ? `صفيحة تركيب ${L.toFixed(0)} × ${W.toFixed(0)} ملم فيها أعمدة بمقاس براغي كل لوحة، بتنربط جوّا علبة أو على الحيط من الزوايا الأربع.`
      : `صفيحة إلكترونيات ${L.toFixed(0)} × ${W.toFixed(0)} ملم فيها أعمدة بمقاس براغي كل لوحة، وبتنربط على الفريم من الزوايا الأربع.${stackNoteAr}`], deckFlat, checks, analysis);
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
  checks: DesignCheck[] = [],
  analysis: DesignAnalysis | null = null,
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
    checks,
    analysis,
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

// ---------------------------------------------------------------------------
// Enclosure for electronics projects that stay in one place
// ---------------------------------------------------------------------------
//
// A printed box (floor, four walls with openings, corner posts) and a flat
// lid. Boards that only need wires sit on the floor; parts that must see,
// smell, show or be touched sit under the lid behind an opening sized to
// them; distance sensors look through the front wall; anything outside the
// box (probes, pumps, locks, strips) gets a cable hole. The laser-cut version
// is the same floor and lid as two plates on four M3 spacers.

type Cut =
  | { shape: 'rect'; w: number; h: number }
  | { shape: 'circle'; d: number }
  | { shape: 'grill'; d: number }
  | { shape: 'row'; n: number; d: number; pitch: number };

interface EnclosurePart {
  place: 'floor' | 'lid' | 'front' | 'cable';
  l: number;
  w: number;
  h: number;
  cut?: Cut;
  /** Screw holes for the module, relative to its centre (lid modules). */
  screws?: P2[];
  color: string;
}

const ENCLOSURE_PARTS: Record<string, EnclosurePart> = {
  // Lid: displays (window), sensors that need air or light, inputs.
  'OLED-096': { place: 'lid', l: 27, w: 27, h: 4, cut: { shape: 'rect', w: 26, h: 15 }, screws: centred(23, 23), color: '#1864ab' },
  'LCD1602-I2C': { place: 'lid', l: 80, w: 36, h: 20, cut: { shape: 'rect', w: 66, h: 18 }, screws: centred(75, 31), color: '#2b8a3e' },
  'LCD2004-I2C': { place: 'lid', l: 98, w: 60, h: 20, cut: { shape: 'rect', w: 77, h: 26 }, screws: centred(93, 55), color: '#2b8a3e' },
  TM1637: { place: 'lid', l: 42, w: 24, h: 10, cut: { shape: 'rect', w: 31, h: 13 }, screws: centred(38, 20), color: '#c92a2a' },
  'TFT-28': { place: 'lid', l: 86, w: 50, h: 8, cut: { shape: 'rect', w: 60, h: 45 }, color: '#212529' },
  MAX7219: { place: 'lid', l: 32, w: 32, h: 12, cut: { shape: 'rect', w: 32, h: 32 }, color: '#c92a2a' },
  'MQ-2': { place: 'lid', l: 32, w: 22, h: 26, cut: { shape: 'circle', d: 20 }, color: '#495057' },
  'MQ-135': { place: 'lid', l: 32, w: 22, h: 26, cut: { shape: 'circle', d: 20 }, color: '#495057' },
  'MQ-7': { place: 'lid', l: 32, w: 22, h: 26, cut: { shape: 'circle', d: 20 }, color: '#495057' },
  'MQ-3': { place: 'lid', l: 32, w: 22, h: 26, cut: { shape: 'circle', d: 20 }, color: '#495057' },
  'MQ-4': { place: 'lid', l: 32, w: 22, h: 26, cut: { shape: 'circle', d: 20 }, color: '#495057' },
  GP2Y1010: { place: 'lid', l: 46, w: 30, h: 18, cut: { shape: 'circle', d: 12 }, color: '#212529' },
  'HC-SR501': { place: 'lid', l: 32, w: 24, h: 26, cut: { shape: 'circle', d: 23 }, color: '#f8f9fa' },
  'LDR-MOD': { place: 'lid', l: 30, w: 14, h: 8, cut: { shape: 'circle', d: 6 }, color: '#1864ab' },
  BH1750: { place: 'lid', l: 19, w: 14, h: 4, cut: { shape: 'circle', d: 8 }, color: '#1864ab' },
  'GUVA-S12SD': { place: 'lid', l: 24, w: 18, h: 4, cut: { shape: 'circle', d: 8 }, color: '#1864ab' },
  'KY-038': { place: 'lid', l: 34, w: 15, h: 10, cut: { shape: 'circle', d: 10 }, color: '#1864ab' },
  MAX4466: { place: 'lid', l: 20, w: 14, h: 8, cut: { shape: 'circle', d: 8 }, color: '#5f3dc4' },
  MAX30102: { place: 'lid', l: 14, w: 14, h: 4, cut: { shape: 'circle', d: 10 }, color: '#5f3dc4' },
  'PULSE-SENSOR': { place: 'lid', l: 16, w: 16, h: 4, cut: { shape: 'circle', d: 16 }, color: '#2b8a3e' },
  'BUZZER-ACTIVE': { place: 'lid', l: 25, w: 13, h: 12, cut: { shape: 'grill', d: 12 }, color: '#212529' },
  'BUZZER-PASSIVE': { place: 'lid', l: 25, w: 13, h: 12, cut: { shape: 'grill', d: 12 }, color: '#212529' },
  DFPLAYER: { place: 'lid', l: 40, w: 40, h: 18, cut: { shape: 'grill', d: 36 }, color: '#212529' },
  'RGB-LED': { place: 'lid', l: 20, w: 15, h: 8, cut: { shape: 'circle', d: 6 }, color: '#f8f9fa' },
  'BUTTONS-4': { place: 'lid', l: 64, w: 16, h: 12, cut: { shape: 'row', n: 4, d: 12.5, pitch: 16 }, color: '#212529' },
  JOYSTICK: { place: 'lid', l: 34, w: 26, h: 30, cut: { shape: 'circle', d: 26 }, color: '#212529' },
  'KY-040': { place: 'lid', l: 32, w: 19, h: 25, cut: { shape: 'circle', d: 7.5 }, color: '#212529' },
  'IR-KIT': { place: 'lid', l: 20, w: 10, h: 8, cut: { shape: 'circle', d: 6 }, color: '#212529' },
  AS608: { place: 'lid', l: 28, w: 20, h: 22, cut: { shape: 'rect', w: 20, h: 18 }, color: '#495057' },
  'KEYPAD-4X4': { place: 'lid', l: 69, w: 77, h: 1, cut: { shape: 'rect', w: 22, h: 3 }, color: '#212529' },
  TTP223: { place: 'lid', l: 24, w: 16, h: 4, color: '#c92a2a' }, // senses through 2 mm of plastic
  RC522: { place: 'lid', l: 60, w: 40, h: 4, color: '#1864ab' }, // reads through the lid
  // Front wall: distance sensors look out.
  'HC-SR04': { place: 'front', l: 45, w: 20, h: 15, color: '#1c7ed6' },
  'JSN-SR04T': { place: 'cable', l: 41, w: 28, h: 12, color: '#212529' },
  TCS3200: { place: 'front', l: 33, w: 33, h: 12, color: '#212529' },
  'ESP32-CAM': { place: 'front', l: 40, w: 27, h: 12, color: '#343a40' },
  // Floor: wired only.
  'RELAY-1CH': { place: 'floor', l: 50, w: 26, h: 19, color: '#1864ab' },
  'RELAY-2CH': { place: 'floor', l: 50, w: 38, h: 19, color: '#1864ab' },
  'RELAY-4CH': { place: 'floor', l: 75, w: 55, h: 19, color: '#1864ab' },
  DS3231: { place: 'floor', l: 38, w: 22, h: 14, color: '#1864ab' },
  'SD-MODULE': { place: 'floor', l: 42, w: 24, h: 5, color: '#1864ab' },
  'HX711-5KG': { place: 'floor', l: 33, w: 20, h: 4, color: '#2b8a3e' },
  'HX711-200KG': { place: 'floor', l: 33, w: 20, h: 4, color: '#2b8a3e' },
  'NEO-6M': { place: 'floor', l: 36, w: 26, h: 10, color: '#1864ab' },
  'NEO-M8N': { place: 'floor', l: 36, w: 26, h: 10, color: '#1864ab' },
  SIM800L: { place: 'floor', l: 25, w: 23, h: 6, color: '#212529' },
  A7670: { place: 'floor', l: 52, w: 35, h: 8, color: '#212529' },
  'ACS712-20A': { place: 'floor', l: 31, w: 13, h: 10, color: '#c92a2a' },
  INA219: { place: 'floor', l: 26, w: 23, h: 4, color: '#5f3dc4' },
  DHT11: { place: 'floor', l: 28, w: 12, h: 10, color: '#1c7ed6' },
  DHT22: { place: 'floor', l: 40, w: 23, h: 10, color: '#f8f9fa' },
  BME280: { place: 'floor', l: 13, w: 11, h: 3, color: '#5f3dc4' },
  SHT31: { place: 'floor', l: 13, w: 11, h: 3, color: '#1864ab' },
  AHT20: { place: 'floor', l: 15, w: 11, h: 3, color: '#2b8a3e' },
  'RCWL-0516': { place: 'floor', l: 36, w: 17, h: 4, color: '#1864ab' }, // sees through plastic
  'SW-420': { place: 'floor', l: 32, w: 14, h: 8, color: '#1864ab' },
  'STEPPER-28BYJ': { place: 'floor', l: 35, w: 32, h: 12, color: '#2b8a3e' }, // the ULN2003 board; motor is outside
  'NEMA17-A4988': { place: 'floor', l: 20, w: 15, h: 12, color: '#5f3dc4' },
  'VIBRO-COIN': { place: 'floor', l: 10, w: 10, h: 3, color: '#adb5bd' },
  'LM2596-5V': { place: 'floor', l: 43, w: 21, h: 14, color: '#1971c2' },
  MP1584: { place: 'floor', l: 22, w: 17, h: 4, color: '#1971c2' },
  'FAN-5V': { place: 'front', l: 40, w: 40, h: 10, color: '#212529' },
  // Outside the box: a cable hole each.
  DS18B20: { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  'SOIL-CAP': { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  'SOIL-RES': { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  'RAIN-FC37': { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  'WATER-LEVEL': { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  'FLOAT-SWITCH': { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  'YF-S201': { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  'PH-SENSOR': { place: 'cable', l: 43, w: 32, h: 10, color: '#2b8a3e' },
  'TDS-SENSOR': { place: 'cable', l: 42, w: 32, h: 10, color: '#2b8a3e' },
  'PUMP-5V': { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  'PUMP-12V': { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  'LOCK-12V': { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  'WS2812B-1M': { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  SG90: { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  MG90S: { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
  MG996R: { place: 'cable', l: 0, w: 0, h: 0, color: '#212529' },
};

/** Where an item of the quote goes in the box (null: not in the box at all). */
function enclosurePlace(item: QuoteItem): (EnclosurePart & { board?: BoardDim }) | null {
  if (['power_supply', 'wiring_kit', 'wifi', 'chassis', 'regulator'].includes(item.role) && !ENCLOSURE_PARTS[item.model]) return null;
  const known = ENCLOSURE_PARTS[item.model];
  if (known) return known.place === 'floor' && BOARDS[item.model] ? { ...known, board: BOARDS[item.model] } : known;
  const board = BOARDS[item.model] ?? (item.role === 'controller' && item.owned ? BOARDS.OWNED : undefined);
  if (board) return { place: 'floor', l: board.l, w: board.w, h: board.h, color: board.color, board };
  if (item.unverified) return { place: 'floor', l: 30, w: 20, h: 8, color: '#868e96' };
  return null;
}


/** Rotates a mesh about the Y axis (degrees) around a point. */
function rotateYAbout(m: Mesh, deg: number, cx: number, cz: number): Mesh {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r);
  return mapMesh(m, ([x, y, z]) => [cx + (x - cx) * c + (z - cz) * sn, y, cz - (x - cx) * sn + (z - cz) * c]);
}

const SERVO_SIZE: Record<string, { l: number; w: number; h: number }> = {
  SG90: { l: 23, w: 12.5, h: 22.5 },
  MG90S: { l: 23, w: 12.5, h: 22.5 },
  MG996R: { l: 40.5, w: 20, h: 38 },
};
const PANEL_SIZE: Record<string, { l: number; w: number }> = { 'SOLAR-1W': { l: 110, w: 60 }, 'SOLAR-20W': { l: 420, w: 300 } };

/**
 * Parts that live outside the box, drawn behind it where their cables come
 * out: a sun tracker (panel on a servo and its printed mount), pumps, probes,
 * servos, locks, motors and LED strips. Returns the extra printed parts too.
 */
function outsideParts(items: QuoteItem[], Wo: number): { assembly: AssemblyPart[]; printed: PrintedPart[]; flat: FlatPart[]; notes_en: string[]; notes_ar: string[] } {
  const assembly: AssemblyPart[] = [];
  const printed: PrintedPart[] = [];
  const flat: FlatPart[] = [];
  const notes_en: string[] = [];
  const notes_ar: string[] = [];
  let y = -Wo / 2; // walk along the back of the box
  const gapX = -40; // behind the back wall
  const panel = items.find((i) => i.role === 'solar_panel');
  const servo = items.find((i) => i.role === 'servo');
  if (panel) {
    const ps = PANEL_SIZE[panel.model] ?? { l: 120, w: 80 };
    // Big panels are drawn at a reduced size so the box stays visible.
    const k = ps.l > 200 ? 0.35 : 1;
    const pl = ps.l * k, pw = ps.w * k;
    const cx = gapX - pl / 2 - 10, cy = 0;
    if (servo) {
      const sv = SERVO_SIZE[servo.model] ?? SERVO_SIZE.SG90;
      // Printed mount: a base plate with the servo standing in a pocket frame.
      const baseL = sv.l + 30, baseW = sv.w + 30;
      const base = merge(
        box(cx - baseL / 2, cy - baseW / 2, 0, cx + baseL / 2, cy + baseW / 2, 4),
        box(cx - sv.l / 2 - 3, cy - sv.w / 2 - 3, 3.6, cx - sv.l / 2 - 0.2, cy + sv.w / 2 + 3, 4 + sv.h * 0.6),
        box(cx + sv.l / 2 + 0.2, cy - sv.w / 2 - 3, 3.6, cx + sv.l / 2 + 3, cy + sv.w / 2 + 3, 4 + sv.h * 0.6),
      );
      const top = 4 + sv.h;
      const cradleL = Math.min(pl, 120), cradleW = Math.min(pw, 70);
      const cradle = merge(
        box(cx - 6, cy - 6, top + 2, cx + 6, cy + 6, top + 10),
        box(cx - cradleL / 2, cy - cradleW / 2, top + 9.6, cx + cradleL / 2, cy + cradleW / 2, top + 12),
        box(cx - cradleL / 2, cy - cradleW / 2, top + 11.6, cx - cradleL / 2 + 3, cy + cradleW / 2, top + 16),
        box(cx + cradleL / 2 - 3, cy - cradleW / 2, top + 11.6, cx + cradleL / 2, cy + cradleW / 2, top + 16),
      );
      assembly.push({ name: 'Servo mount', role: 'printed', color: '#FFCF94', printed: true, mesh: base });
      assembly.push({ name: servo.name, role: 'servo', color: '#1c3d5a', printed: false, mesh: merge(box(cx - sv.l / 2, cy - sv.w / 2, 4, cx + sv.l / 2, cy + sv.w / 2, top), cylinder(cx, cy, top, top + 2, 5, 18)) });
      const tilt = 25;
      assembly.push({ name: 'Panel cradle', role: 'printed', color: '#FFCF94', printed: true, mesh: rotateYAbout(cradle, tilt, cx, top + 6) });
      assembly.push({ name: panel.name, role: 'solar_panel', color: '#1d3a6e', printed: false, mesh: rotateYAbout(box(cx - pl / 2, cy - pw / 2, top + 12, cx + pl / 2, cy + pw / 2, top + 15), tilt, cx, top + 6) });
      printed.push({ name: 'Servo mount', name_ar: 'قاعدة السيرفو', mesh: base, volume_cm3: volumeCm3(base) });
      // Laser-cut version: a base plate the servo drops through, and a cradle plate on the horn.
      flat.push({ id: 'servo_base', name: 'Servo base', name_ar: 'قاعدة السيرفو', quantity: 1, thickness_mm: 3, outline: roundedRect(0, 0, baseL, baseW, 3), shape: { kind: 'rounded_rect', x0: 0, y0: 0, x1: baseL, y1: baseW, r: 3 }, holes: [rect(baseL / 2 - sv.l / 2 - 0.3, baseW / 2 - sv.w / 2 - 0.3, baseL / 2 + sv.l / 2 + 0.3, baseW / 2 + sv.w / 2 + 0.3), circle(5, 5, 1.6, 12), circle(baseL - 5, 5, 1.6, 12), circle(5, baseW - 5, 1.6, 12), circle(baseL - 5, baseW - 5, 1.6, 12)] });
      flat.push({ id: 'panel_cradle', name: 'Panel cradle', name_ar: 'حامل اللوح', quantity: 1, thickness_mm: 3, outline: roundedRect(0, 0, cradleL, cradleW, 3), shape: { kind: 'rounded_rect', x0: 0, y0: 0, x1: cradleL, y1: cradleW, r: 3 }, holes: [circle(cradleL / 2, cradleW / 2, 1.1, 12), circle(cradleL / 2 - 7, cradleW / 2, 1.1, 12), circle(cradleL / 2 + 7, cradleW / 2, 1.1, 12)] });
      printed.push({ name: 'Panel cradle', name_ar: 'حامل اللوح', mesh: cradle, volume_cm3: volumeCm3(cradle) });
      notes_en.push(`Sun tracker: the panel sits in a printed cradle on the ${servo.model} horn; the servo stands in a printed base. Screw the base down outdoors and run the cables to the box.${k < 1 ? ' (The panel is drawn smaller than real.)' : ''}`);
      notes_ar.push(`متتبع الشمس: اللوح بينحط بحامل مطبوع فوق ذراع السيرفو ${servo.model}، والسيرفو واقف بقاعدة مطبوعة. ثبّت القاعدة برا ومدّ الأسلاك للعلبة.${k < 1 ? ' (اللوح مرسوم أصغر من حجمه الحقيقي.)' : ''}`);
    } else {
      assembly.push({ name: panel.name, role: 'solar_panel', color: '#1d3a6e', printed: false, mesh: rotateYAbout(box(cx - pl / 2, cy - pw / 2, 20, cx + pl / 2, cy + pw / 2, 23), 25, cx, 20) });
      assembly.push({ name: 'Stand', role: 'frame', color: '#868e96', printed: false, mesh: box(cx - 3, cy - 3, 0, cx + 3, cy + 3, 22) });
    }
    y = Wo / 2 + 10;
  }
  // Other outside parts in a row behind the box.
  let x = gapX - (panel ? 0 : 0);
  let row = -Wo / 2;
  const place = (len: number) => {
    const at = row;
    row += len + 12;
    return at;
  };
  for (const item of items) {
    const m = item.model;
    if (item === panel || (panel && item === servo)) continue;
    let mesh: Mesh | null = null;
    let color = '#495057';
    if (/^PUMP/.test(m)) { const y0 = place(40); mesh = merge(cylinderX(y0 + 12, 14, x - 45, x - 5, 12, 24), cylinderX(y0 + 12, 14, x - 5, x + 5, 3, 12)); color = '#343a40'; }
    else if (/^(SOIL|RAIN|WATER-LEVEL)/.test(m)) { const y0 = place(25); mesh = merge(box(x - 4, y0, 0, x - 2, y0 + 20, 60), box(x - 6, y0, 60, x, y0 + 20, 75)); color = '#2b6cb0'; }
    else if (m === 'DS18B20' || m === 'FLOAT-SWITCH' || m === 'YF-S201') { const y0 = place(15); mesh = cylinder(x - 8, y0 + 7, 0, 40, 3.5, 16); color = '#adb5bd'; }
    else if (/^(SG90|MG90S|MG996R)$/.test(m)) { const sv = SERVO_SIZE[m]; const y0 = place(sv.w); mesh = merge(box(x - sv.l, y0, 0, x, y0 + sv.w, sv.h), cylinder(x - sv.l + 6, y0 + sv.w / 2, sv.h, sv.h + 3, 4, 16)); color = '#1c3d5a'; }
    else if (m === 'LOCK-12V') { const y0 = place(28); mesh = box(x - 55, y0, 0, x, y0 + 28, 27); color = '#868e96'; }
    else if (m === 'WS2812B-1M') { const y0 = place(12); mesh = box(x - 120, y0, 0, x, y0 + 10, 3); color = '#f8f9fa'; }
    else if (item.role === 'drive_motor') { const y0 = place(25); mesh = merge(cylinderX(y0 + 12, 12, x - 50, x - 10, 11, 20), cylinderX(y0 + 12, 12, x - 10, x, 1.5, 10)); color = '#adb5bd'; }
    if (mesh) assembly.push({ name: item.name, role: item.role, color, printed: false, mesh });
  }
  void y;
  return { assembly, printed, flat, notes_en, notes_ar };
}

const WALL = 2.4;

function cutHoles(cut: Cut | undefined, cx: number, cy: number): P2[][] {
  if (!cut) return [];
  switch (cut.shape) {
    case 'rect':
      return [roundedRect(cx - cut.w / 2, cy - cut.h / 2, cx + cut.w / 2, cy + cut.h / 2, 1)];
    case 'circle':
      return [circle(cx, cy, cut.d / 2, cut.d > 15 ? 32 : 18)];
    case 'grill': {
      // Hexagonal pattern of 2.5 mm holes inside the given diameter.
      const out: P2[][] = [];
      const step = 4.6;
      for (let y = -cut.d / 2; y <= cut.d / 2; y += step * 0.866) {
        const row = Math.round((y + cut.d / 2) / (step * 0.866));
        for (let x = -cut.d / 2 + (row % 2 ? step / 2 : 0); x <= cut.d / 2; x += step) {
          if (Math.hypot(x, y) <= cut.d / 2 - 1.25) out.push(circle(cx + x, cy + y, 1.25, 10));
        }
      }
      return out;
    }
    case 'row':
      return Array.from({ length: cut.n }, (_, k) => circle(cx + (k - (cut.n - 1) / 2) * cut.pitch, cy, cut.d / 2, 24));
  }
}

function enclosureDesign(items: QuoteItem[], title: string): MechanicalDesign {
  const floorParts: Array<Omit<Placed, 'x' | 'y'>> = [];
  const lidParts: Array<{ item: QuoteItem; spec: EnclosurePart }> = [];
  const frontParts: Array<{ item: QuoteItem; spec: EnclosurePart }> = [];
  const cables: QuoteItem[] = [];
  for (const item of items) {
    const spec = enclosurePlace(item);
    if (!spec) continue;
    const n = Math.min(2, Math.max(1, item.quantity));
    for (let k = 0; k < n; k += 1) {
      if (spec.place === 'floor') {
        const board: BoardDim = spec.board ?? { l: spec.l, w: spec.w, h: spec.h, holes: [], color: spec.color, src: 'typical module (fix with double-sided tape)' };
        floorParts.push({ item, kind: 'board', l: board.l, w: board.w, h: board.h, board, color: board.color });
      } else if (spec.place === 'lid') lidParts.push({ item, spec });
      else if (spec.place === 'front') frontParts.push({ item, spec });
      else cables.push(item);
      if (spec.place === 'cable' && spec.l > 0) floorParts.push({ item, kind: 'board', l: spec.l, w: spec.w, h: spec.h, board: { l: spec.l, w: spec.w, h: spec.h, holes: [], color: spec.color, src: 'signal board of an outside probe' }, color: spec.color });
      if (spec.place === 'cable') break;
    }
  }

  // Inner size: floor packing, lid modules in one or two rows along the length,
  // front sensors side by side across the width.
  const span = (p: { spec: EnclosurePart }) => Math.max(p.spec.l, p.spec.cut && 'w' in p.spec.cut ? p.spec.cut.w : p.spec.cut && 'd' in p.spec.cut ? p.spec.cut.d : 0) + 8;
  const oneRow = lidParts.reduce((s, p) => s + span(p), 0);
  const lidRows = lidParts.length >= 2 && (oneRow > 120 || lidParts.length > 4) ? 2 : 1;
  const perRow = Math.ceil(lidParts.length / lidRows);
  const rowLen = Math.max(0, ...Array.from({ length: lidRows }, (_, r) => lidParts.slice(r * perRow, (r + 1) * perRow).reduce((s, p) => s + span(p), 0)));
  const lidDepth = Math.max(0, ...lidParts.map((p) => p.spec.w)) + 10;
  const frontW = frontParts.reduce((s, p) => s + p.spec.l + 8, 8);
  const Wi = Math.max(60, frontW, lidRows * lidDepth + 8, Math.max(0, ...floorParts.map((p) => Math.min(p.l, p.w))) + 20);
  const pk = packDeck(floorParts, Wi, 4, 5);
  const frontReserve = frontParts.length ? Math.max(...frontParts.map((p) => p.spec.w)) + 4 : 0;
  const Li = Math.max(70, pk.endX + 4 + frontReserve, rowLen + 2 * 4.2 + 12);
  const floorTop = WALL;
  const standoffH = 6;
  const floorH = Math.max(0, ...pk.placed.map((p) => p.h)) + standoffH;
  const lidH = Math.max(0, ...lidParts.map((p) => p.spec.h));
  const Hi = Math.max(30, floorH + 4, lidH + 6, floorH + lidH * 0.6);
  const Lo = Li + 2 * WALL;
  const Wo = Wi + 2 * WALL;
  const Ho = Hi + WALL; // floor plus walls; the lid sits on top
  // Shift floor parts into box coordinates (x from the rear outer face).
  for (const p of pk.placed) {
    p.x += WALL;
  }
  const floorOutline = roundedRect(0, -Wo / 2, Lo, Wo / 2, 4);
  const postR = 4.2;
  const posts: P2[] = [[WALL + postR, -Wi / 2 + postR], [Lo - WALL - postR, -Wi / 2 + postR], [Lo - WALL - postR, Wi / 2 - postR], [WALL + postR, Wi / 2 - postR]];
  // Corner posts are keep-out zones for board holes and tie slots.
  const postZones = posts.map(([x, y]) => circle(x, y, postR + 0.5, 16));
  const inner = roundedRect(WALL, -Wi / 2, Lo - WALL - frontReserve, Wi / 2, 2);
  settleParts(pk.placed, inner, postZones, WALL + 2, Lo - WALL - frontReserve - 2, Wi / 2 - 7); // 7 mm leaves room for tie slots
  const mounts = boardMounts(pk.placed);
  const floorAll = cleanHoles(inner, [...postZones, ...mounts.holes]);
  const floorHoles = floorAll.filter((h) => !postZones.includes(h));
  const standoffs = keptStandoffs(mounts.standoffs, floorHoles);

  // Lid: openings laid out in rows, screw holes at the posts.
  const lidOutline = roundedRect(0, -Wo / 2, Lo, Wo / 2, 4);
  const lidHoles: P2[][] = posts.map(([x, y]) => circle(x, y, HOLE_R, 14));
  const lidPlaced: Array<{ item: QuoteItem; spec: EnclosurePart; x: number; y: number }> = [];
  {
    const rowsY = lidRows === 1 ? [0] : [-Wi / 4, Wi / 4];
    lidParts.forEach((p, k) => {
      const row = Math.floor(k / perRow);
      const before = lidParts.slice(row * perRow, k).reduce((s, q) => s + span(q), 0);
      const cx = WALL + 2 * 4.2 + 4 + before + span(p) / 2;
      lidPlaced.push({ ...p, x: cx, y: rowsY[row] ?? 0 });
    });
  }
  for (const p of lidPlaced) {
    lidHoles.push(...cutHoles(p.spec.cut, p.x, p.y));
    for (const [sx, sy] of p.spec.screws ?? []) lidHoles.push(circle(p.x + sx, p.y + sy, p.spec.l > 60 ? HOLE_R : 1.1, 12));
  }
  const lidKept = cleanHoles(lidOutline, lidHoles);


  // Walls with openings. Front wall (x = Lo): distance sensors and fan; rear wall (x = 0): USB / DC, cable holes.
  const wallMeshes: Mesh[] = [];
  const frontHoles: P2[][] = []; // in the wall's (y, z) frame
  {
    let y = -Wi / 2 + 6;
    const zc = floorTop + Math.max(18, Hi / 2);
    for (const p of frontParts) {
      const cy = y + p.spec.l / 2;
      if (p.item.model === 'HC-SR04') frontHoles.push(circle(cy - 13, zc, 8.3, 28), circle(cy + 13, zc, 8.3, 28));
      else if (p.item.model === 'FAN-5V') frontHoles.push(...cutHoles({ shape: 'grill', d: 36 }, cy, zc));
      else if (p.item.model === 'ESP32-CAM') frontHoles.push(circle(cy, zc, 4.5, 18));
      else frontHoles.push(circle(cy, zc, 7, 20));
      y += p.spec.l + 8;
    }
  }
  const rearHoles: P2[][] = [];
  const ctrl = pk.placed.find((p) => p.item.role === 'controller');
  const twelveV = items.some((i) => i.model === 'ADAPTER-12V-2A');
  if (ctrl) {
    // USB opening level with the controller's connector.
    const zUsb = floorTop + standoffH + 6;
    rearHoles.push(roundedRect(ctrl.y - 7, zUsb - 5.5, ctrl.y + 7, zUsb + 5.5, 1.5));
  }
  let cy = -Wi / 2 + 10;
  if (twelveV) {
    rearHoles.push(circle(cy, floorTop + Hi / 2, 4, 18)); // DC jack
    cy += 14;
  }
  for (const c of cables) {
    if (cy > Wi / 2 - 10) break;
    if (ctrl && Math.abs(cy - ctrl.y) < 14) cy = ctrl.y + 16;
    if (cy > Wi / 2 - 10) break;
    rearHoles.push(circle(cy, floorTop + 10, 3.5, 16)); // cable hole for a probe or load
    cy += 12;
  }
  // Side vents for gas, climate and anything that warms up.
  const vents = items.some((i) => ['gas_sensor', 'dust_sensor', 'temp_sensor', 'relay', 'regulator', 'gsm'].includes(i.role));
  const ventHoles: P2[][] = [];
  if (vents) {
    for (let x = WALL + 12; x + 3 < Lo - WALL - 12; x += 6) ventHoles.push(roundedRect(x, floorTop + Hi * 0.35, x + 2.4, floorTop + Hi * 0.8, 1.1));
  }
  // Rear and front walls span the full width (y), side walls fit between them.
  wallMeshes.push(plateYZ(rect(-Wo / 2, 0, Wo / 2, Ho), cleanHoles(rect(-Wo / 2, 0, Wo / 2, Ho), rearHoles), 0, WALL));
  wallMeshes.push(plateYZ(rect(-Wo / 2, 0, Wo / 2, Ho), cleanHoles(rect(-Wo / 2, 0, Wo / 2, Ho), frontHoles), Lo - WALL, WALL));
  for (const side of [-1, 1] as const) {
    const y0 = side === -1 ? -Wo / 2 : Wo / 2 - WALL;
    // 0.5 mm into the front and rear walls: overlapping volumes, no shared corner edges.
    wallMeshes.push(plateXZ(rect(WALL - 0.5, 0, Lo - WALL + 0.5, Ho), cleanHoles(rect(WALL - 0.5, 0, Lo - WALL + 0.5, Ho), ventHoles), y0, WALL));
  }
  const floorMesh = extrude(floorOutline, floorHoles, 0, floorTop);
  const postMeshes = posts.map(([x, y]) => tube(x, y, floorTop, Ho, postR, 1.25, 18)); // M3 thread-forming screw pilot
  const box = merge(floorMesh, ...wallMeshes, ...postMeshes, ...standoffs.map((s) => standoffMesh(s, floorTop)));
  const lid = extrude(lidOutline, lidKept, 0, WALL);

  const printed: PrintedPart[] = [
    { name: 'Enclosure box', name_ar: 'العلبة', mesh: box, volume_cm3: volumeCm3(box) },
    { name: 'Lid', name_ar: 'الغطا', mesh: lid, volume_cm3: volumeCm3(lid) },
  ];

  // Assembly: box, modules inside, lid lifted 40 mm so the inside shows.
  const lift = Ho + 40;
  const assembly: AssemblyPart[] = [
    { name: 'Enclosure box', role: 'printed', color: '#FFCF94', printed: true, mesh: box },
    { name: 'Lid', role: 'printed', color: '#FFCF94', printed: true, mesh: translate(lid, 0, 0, lift) },
  ];
  for (const p of pk.placed) {
    const z0 = boardHolesWorld(p).length ? floorTop + standoffH : floorTop;
    assembly.push(...moduleParts(p.item.name, p.item.role, p.item.model, p.x - p.l / 2, p.y - p.w / 2, z0, p.l, p.w, Math.min(p.h, Hi - 4), p.color));
  }
  for (const p of lidPlaced) {
    assembly.push({ name: p.item.name, role: p.item.role, color: p.spec.color, printed: false, mesh: box3(p.x - p.spec.l / 2, p.y - p.spec.w / 2, lift - Math.min(p.spec.h, 8), p.x + p.spec.l / 2, p.y + p.spec.w / 2, lift) });
    if (p.spec.cut?.shape === 'circle' && p.spec.cut.d >= 15) assembly.push({ name: p.item.name, role: p.item.role, color: p.item.model.startsWith('MQ') ? '#adb5bd' : '#f8f9fa', printed: false, mesh: cylinder(p.x, p.y, lift, lift + WALL + 4, p.spec.cut.d / 2 - 0.5, 24) });
  }
  const outside = outsideParts(items, Wo);
  assembly.push(...outside.assembly);
  printed.push(...outside.printed);
  {
    let y = -Wi / 2 + 6;
    for (const p of frontParts) {
      assembly.push({ name: p.item.name, role: p.item.role, color: p.spec.color, printed: false, mesh: box3(Lo - WALL - p.spec.w, y, floorTop + 6, Lo - WALL - 1, y + p.spec.l, floorTop + 6 + Math.min(Hi - 8, 26)) });
      y += p.spec.l + 8;
    }
  }

  const flat: FlatPart[] = [
    { id: 'enclosure_base', name: 'Base plate', name_ar: 'الصفيحة السفلية', quantity: 1, thickness_mm: 3, outline: floorOutline, shape: { kind: 'rounded_rect', x0: 0, y0: -Wo / 2, x1: Lo, y1: Wo / 2, r: 4 }, holes: cleanHoles(floorOutline, [...posts.map(([x, y]) => circle(x, y, HOLE_R, 14)), ...floorHoles]), standoffs: standoffs.map((s) => s.at), standoff_screws: standoffs.map((s) => s.screw), rails: [[0, -Wo / 2, Lo, -Wo / 2 + WALL, Ho], [0, Wo / 2 - WALL, Lo, Wo / 2, Ho], [0, -Wo / 2, WALL, Wo / 2, Ho], [Lo - WALL, -Wo / 2, Lo, Wo / 2, Ho]] },
    { id: 'enclosure_lid', name: 'Lid', name_ar: 'الغطا', quantity: 1, thickness_mm: 3, outline: lidOutline, shape: { kind: 'rounded_rect', x0: 0, y0: -Wo / 2, x1: Lo, y1: Wo / 2, r: 4 }, holes: lidKept },
  ];

  flat.push(...outside.flat);
  const masses = [{ g: (volumeCm3(box) + volumeCm3(lid)) * 1.24 * 0.6, x: Lo / 2, y: 0 }, ...pk.placed.map((p) => ({ g: MASS_G[p.item.model] ?? 8, x: p.x, y: p.y }))];
  const analysis = analyse(masses, 0, null, 0, null, false, [Math.round(Lo), Math.round(Wo)]);
  const wanted = mounts.holes.length + lidHoles.length;
  const kept = floorHoles.length + lidKept.length;
  const checks = commonChecks(printed, wanted, kept, 0);
  const openings = lidPlaced.filter((p) => p.spec.cut).length + frontParts.length;
  checks.push({ id: 'openings', status: 'ok', label_en: 'Openings for what must see, sense or be touched', label_ar: 'فتحات للقطع اللي لازم تشوف أو تحس أو تنلمس', value_en: `${openings} opening(s) on the lid and front, ${cables.length} cable hole(s), USB${twelveV ? ' and DC jack' : ''} at the back`, value_ar: `${openings} فتحة بالغطا والواجهة، و${cables.length} فتحة أسلاك، ومدخل USB${twelveV ? ' وجاك كهربا' : ''} من ورا` });
  if (items.some((i) => ['gas_sensor', 'dust_sensor', 'temp_sensor'].includes(i.role))) {
    checks.push({ id: 'airflow', status: vents ? 'ok' : 'warn', label_en: 'Air reaches the sensors', label_ar: 'الهوا بيوصل للحساسات', value_en: vents ? `vent slots on both sides${lidParts.some((p) => p.item.role === 'gas_sensor') ? '; gas sensor head through the lid' : ''}` : 'no vents', value_ar: vents ? `فتحات تهوية على الجانبين${lidParts.some((p) => p.item.role === 'gas_sensor') ? '، ورأس حساس الغاز طالع من الغطا' : ''}` : 'ما في فتحات تهوية' });
  }
  checks.push({ id: 'fit', status: 'ok', label_en: 'Room inside', label_ar: 'المساحة جوّا', value_en: `${Li.toFixed(0)} × ${Wi.toFixed(0)} × ${Hi.toFixed(0)} mm inside; tallest floor part ${(floorH - standoffH).toFixed(0)} mm on ${standoffH} mm standoffs`, value_ar: `${Li.toFixed(0)} × ${Wi.toFixed(0)} × ${Hi.toFixed(0)} ملم من جوّا؛ أعلى قطعة ${(floorH - standoffH).toFixed(0)} ملم فوق أعمدة ${standoffH} ملم` });

  return finish('enclosure', { length_mm: Lo, width_mm: Wo, thickness_mm: WALL }, 0, printed, assembly,
    [
      `${title}: ${Lo.toFixed(0)} × ${Wo.toFixed(0)} × ${(Ho + WALL).toFixed(0)} mm box with a screw-on lid (four M3 thread-forming screws into the corner posts).`,
      lidPlaced.length ? `Lid openings: ${lidPlaced.map((p) => p.item.name).join(', ')}. Fix lid modules behind their opening with M2 screws or hot glue.` : 'Plain lid.',
      frontParts.length ? `Front wall: ${frontParts.map((p) => p.item.name).join(', ')}.` : '',
      `Back wall: USB opening for the board${twelveV ? ', a hole for the 12 V jack' : ''}${cables.length ? `, and ${cables.length} cable hole(s) for ${cables.map((c) => c.name).join(', ')}` : ''}.`,
      vents ? 'Vent slots on both sides keep sensors in fresh air and the relay or regulator cool.' : '',
      ...outside.notes_en,
      'Laser-cut version: the base and lid as two 3 mm plates held by four M3 spacers.',
      'Check each module against these sizes before printing; module sizes vary between sellers.',
    ].filter(Boolean),
    [
      `${title}: علبة ${Lo.toFixed(0)} × ${Wo.toFixed(0)} × ${(Ho + WALL).toFixed(0)} ملم بغطا بيتسكّر بأربع براغي M3 بالأعمدة اللي بالزوايا.`,
      lidPlaced.length ? `فتحات الغطا: ${lidPlaced.map((p) => p.item.name).join('، ')}. ثبّت القطع ورا فتحاتها ببراغي M2 أو غراء حراري.` : 'غطا بدون فتحات.',
      frontParts.length ? `الواجهة: ${frontParts.map((p) => p.item.name).join('، ')}.` : '',
      `الجدار الخلفي: فتحة USB للوحة${twelveV ? '، وفتحة لجاك الـ 12 فولت' : ''}${cables.length ? `، و${cables.length} فتحة أسلاك لـ ${cables.map((c) => c.name).join('، ')}` : ''}.`,
      vents ? 'فتحات تهوية على الجانبين عشان الحساسات تاخذ هوا والريليه والمنظم يضلوا باردين.' : '',
      ...outside.notes_ar,
      'نسخة الليزر: صفيحة تحت وصفيحة فوق 3 ملم مع أربع أعمدة M3 بالنص.',
      'قيس كل موديول قبل الطباعة لأن المقاسات بتختلف بين البائعين.',
    ].filter(Boolean),
    flat, checks, analysis);
}

/** Axis-aligned box (alias kept short for the enclosure assembly). */
const box3 = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => box(x0, y0, z0, x1, y1, z1);


export function designMechanical(type: RobotType, items: QuoteItem[], title = 'Enclosure'): MechanicalDesign {
  if (type === 'smart_device') return enclosureDesign(items, title);
  if (items.some((i) => i.role === 'flight_controller')) return deckDesign('drone', items);
  if (['robot_arm'].includes(type)) return armDesign(items);
  if (['hexapod', 'quadruped', 'humanoid', 'underwater_rov'].includes(type)) return deckDesign(type, items);
  const motors = items.find((i) => i.role === 'drive_motor');
  if (!motors) return deckDesign(type, items);
  return wheeled(type, items, motors.quantity >= 4);
}

/** A printed part turned the way it should sit on the bed (flange or base down). */
export function printOrientation(p: PrintedPart): Mesh {
  return p.flip ? mapMesh(p.mesh, ([x, y, z]) => [x, y, -z], true) : p.mesh;
}

export function chassisStl(name: string, design: MechanicalDesign): string {
  // All printed parts in one file, each turned flat side down, side by side.
  let offset = 0;
  const parts: Mesh[] = [];
  for (const p of design.printed) {
    const m = printOrientation(p);
    const b = bounds(m);
    parts.push(translate(m, -b.min[0], -b.min[1] + offset, -b.min[2]));
    offset += b.max[1] - b.min[1] + 10;
  }
  return toStl(name, merge(...parts));
}

/** Compact assembly for the browser viewer: flat triangle arrays per part. */
export function assemblyForViewer(design: MechanicalDesign) {
  const round = (n: number) => Math.round(n * 100) / 100; // 0.01 mm keeps thin triangles the right way up
  return design.assembly.map((p) => ({
    name: p.name,
    role: p.role,
    color: p.color,
    printed: p.printed,
    tris: p.mesh.tris.flatMap((t) => t.flatMap((v) => [round(v[0]), round(v[1]), round(v[2])])),
  }));
}

export const emptyMesh = mesh;
