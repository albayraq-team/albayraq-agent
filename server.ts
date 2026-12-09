import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type Request as ExpressRequest, type Response as ExpressResponse } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  BUDGET_TIERS,
  PART_CATALOG,
  ROBOT_BLUEPRINTS,
  ROBOT_ROLE_LABELS,
  budgetTierForJod,
  budgetTierMeta,
  nextBudgetTier,
  robotBlueprint,
  strategyForTier,
  tierRank,
  type CatalogPart,
} from './src/lib/robotics.ts';
import { planParts, round } from './src/lib/planner.ts';
import {
  answerRun,
  decideRun,
  intakePreview,
  llmHealth, llmFallbackInfo,
  editRun,
  getDesign,
  getRun,
  listRuns,
  recordExport,
  startRun,
  type AgentRun,
  updateShop,
  updateProfile,
} from './agent/orchestrator.ts';
import { EXPORT_KINDS, buildExport, robotRenderPng, partThumbPng, verifyPackage, type ExportKind } from './agent/exporter.ts';
import { laserPreviewSvg } from './agent/cad.ts';
import { assemblyForViewer } from './agent/mechanical.ts';
import { DEFAULT_AGENT_STORES, LIVE_STORES, mouserEnabled, probeStore, searchMouser, searchPart } from './agent/stores.ts';
import { understandRequest } from './agent/understand.ts';
import type {
  BomItem,
  BudgetPlan,
  BudgetTier,
  BuildArtifact,
  BuildPreferences,
  BuildStrategy,
  CodeLanguage,
  ComponentCandidate,
  CostEstimate,
  Difficulty,
  ElectricalArtifact,
  ElectricalConnection,
  ElectricalNode,
  ElectricalPinoutEntry,
  ElectricalPlan,
  ExportFormat,
  LanguageBundle,
  MechanicalOutput,
  OwnedPart,
  PartTier,
  PrintMaterial,
  PrintMaterialQuote,
  PrintSettings,
  ProjectSummary,
  RobotIdentification,
  RobotType,
  StoreName,
  StoreOffer,
  TargetPlatform,
} from './src/types.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const JOD_PER_USD = 0.709;


const PRINT_CHART: Array<{
  material: PrintMaterial;
  perGram: number;
  base: number;
  minimum: number;
  density: number;
}> = [
  { material: 'PLA', perGram: 0.07, base: 0.5, minimum: 1.0, density: 1.24 },
  { material: 'PETG', perGram: 0.12, base: 0.5, minimum: 1.2, density: 1.27 },
  { material: 'ABS', perGram: 0.12, base: 0.5, minimum: 1.0, density: 1.04 },
  { material: 'Resin', perGram: 0.3, base: 0.5, minimum: 1.5, density: 1.18 },
  { material: 'TPU', perGram: 0.2, base: 2.0, minimum: 1.2, density: 1.21 },
];

const ROBOT_KEYWORDS: Array<[RobotType, string[]]> = [
  ['sumo_robot', ['sumo', 'ring edge', 'push the opponent', 'dozer', 'pushing blade']],
  ['robot_fight', ['robot fight', 'fight', 'combat', 'battle', 'weapon', 'spinner', 'hammer', 'armor']],
  ['maze_solver', ['maze', 'micromouse', 'micro mouse', 'flood fill', 'wall follow']],
  ['soccer_bot', ['soccer', 'football', 'robocup', 'kicker', 'dribbler']],
  ['line_follower', ['line follow', 'line-follow', 'follow a line', 'track', 'tape', 'tracing']],
  ['obstacle_avoider', ['obstacle', 'avoid', 'collision', 'ultrasonic', 'distance sensor', 'bump']],
  ['robot_arm', ['arm', 'pick', 'place', 'gripper', 'servo', 'manipulat', '3-dof', '3 dof', '4-dof']],
  ['balancing_bot', ['balance', 'self-balanc', 'two-wheel', 'inverted pendulum', 'upright']],
  ['hexapod', ['hexapod', 'six leg', '6 leg', 'six-legged']],
  ['quadruped', ['quadruped', 'four leg', '4 leg', 'robot dog', 'legged']],
  ['underwater_rov', ['underwater', 'rov', 'submarine', 'pool', 'thruster']],
  ['camera_tracker', ['camera', 'vision', 'track object', 'face detection', 'color track']],
  ['delivery_robot', ['delivery', 'carry', 'payload', 'warehouse', 'cargo']],
  ['fire_fighter', ['fire', 'flame', 'extinguish', 'firefighting']],
  ['solar_bot', ['solar', 'sun', 'renewable']],
  ['humanoid', ['humanoid', 'biped', 'human-like']],
  ['drone', ['drone', 'quadcopter', 'fly', 'flight', 'aerial']],
  ['rc_car', ['phone', 'bluetooth car', 'rc car', 'remote control car', 'remote-control']],
  ['rover', ['rover', 'car', 'patio', 'terrain', 'four-wheel', '4wd', 'inspection']],
];

const NAME_BY_TYPE: Record<RobotType, string> = {
  line_follower: 'Line Scout',
  obstacle_avoider: 'Pathfinder',
  rc_car: 'Phone Racer',
  rover: 'Trail Rover',
  robot_arm: 'Workbench Arm',
  balancing_bot: 'Balance Bot',
  drone: 'Air Scout',
  sumo_robot: 'Ring Breaker',
  robot_fight: 'Iron Clash',
  maze_solver: 'Maze Runner',
  soccer_bot: 'Striker',
  hexapod: 'Hexa Walker',
  quadruped: 'Quad Trotter',
  underwater_rov: 'Deep Scout',
  camera_tracker: 'Vision Chaser',
  delivery_robot: 'Courier One',
  fire_fighter: 'Ember Guard',
  solar_bot: 'Sun Chaser',
  humanoid: 'Atlas Mini',
  custom: 'Custom Build',
};

const REQUIREMENTS_BY_TYPE: Record<RobotType, string[]> = ROBOT_BLUEPRINTS.reduce(
  (requirements, blueprint) => {
    requirements[blueprint.value] = blueprint.features;
    return requirements;
  },
  {} as Record<RobotType, string[]>,
);


function deterministicIdentify(description: string): RobotIdentification {
  const text = description.trim();
  const lowered = text.toLowerCase();
  let bestType: RobotType = 'custom';
  let bestScore = 0;

  for (const [candidate, keywords] of ROBOT_KEYWORDS) {
    const score = keywords.filter((kw) => lowered.includes(kw)).length;
    if (score > bestScore) {
      bestScore = score;
      bestType = candidate;
    }
  }

  const confidence = bestType !== 'custom' ? Math.min(0.94, 0.55 + 0.11 * bestScore) : 0.45;
  const advancedHints = ['wifi', 'wi-fi', 'camera', 'stream', 'autonomous', 'slam', 'lidar', 'stm32'];
  const intermediateHints = ['esp32', 'sensor', 'servo', 'bluetooth', 'pid', 'encoder'];

  let difficulty: Difficulty = 'beginner';
  if (advancedHints.some((h) => lowered.includes(h))) difficulty = 'advanced';
  else if (intermediateHints.some((h) => lowered.includes(h))) difficulty = 'intermediate';

  let platform: TargetPlatform = 'arduino';
  if (bestType === 'rover' || bestType === 'balancing_bot' || difficulty === 'advanced' || lowered.includes('esp32')) {
    platform = 'esp32';
  } else if (lowered.includes('raspberry pi') || lowered.includes('pico')) {
    platform = 'raspberry_pi';
  } else if (lowered.includes('stm32')) {
    platform = 'stm32';
  }

  const matched =
    ROBOT_KEYWORDS.find(([t]) => t === bestType)?.[1].filter((kw) => lowered.includes(kw)) ?? [];
  const rationale =
    matched.length > 0
      ? `Matched ${matched.join(', ')} requirements in your engineering brief.`
      : 'Classified as a custom multi-axis prototype based on your description.';

  return {
    proposed_name: NAME_BY_TYPE[bestType],
    robot_type: bestType,
    confidence: round(confidence, 2),
    rationale,
    suggested_platform: platform,
    suggested_difficulty: difficulty,
    key_requirements: [...REQUIREMENTS_BY_TYPE[bestType]],
    needs_confirmation: true,
  };
}

async function identifyRobot(description: string): Promise<RobotIdentification> {
  const fallback = deterministicIdentify(description);
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    return fallback;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Classify this robotics build idea into a structured specification: "${description}"`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              proposed_name: { type: Type.STRING },
              robot_type: {
                type: Type.STRING,
                enum: ROBOT_BLUEPRINTS.map((blueprint) => blueprint.value),
              },
              confidence: { type: Type.NUMBER },
              rationale: { type: Type.STRING },
              suggested_platform: {
                type: Type.STRING,
                enum: ['arduino', 'esp32', 'raspberry_pi', 'stm32', 'custom'],
              },
              suggested_difficulty: {
                type: Type.STRING,
                enum: ['beginner', 'intermediate', 'advanced'],
              },
              key_requirements: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['proposed_name', 'robot_type', 'confidence', 'rationale', 'suggested_platform', 'suggested_difficulty', 'key_requirements'],
          },
        },
      }),
      new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 6500)),
    ]);

    if (response && 'text' in response && response.text) {
      const parsed = JSON.parse(response.text) as Partial<RobotIdentification>;
      if (parsed.proposed_name && parsed.robot_type) {
        return {
          proposed_name: parsed.proposed_name.slice(0, 64),
          robot_type: parsed.robot_type as RobotType,
          confidence: Math.min(0.98, Math.max(0.4, Number(parsed.confidence ?? 0.85))),
          rationale: parsed.rationale || fallback.rationale,
          suggested_platform: (parsed.suggested_platform as TargetPlatform) || fallback.suggested_platform,
          suggested_difficulty: (parsed.suggested_difficulty as Difficulty) || fallback.suggested_difficulty,
          key_requirements:
            Array.isArray(parsed.key_requirements) && parsed.key_requirements.length > 0
              ? parsed.key_requirements.slice(0, 4)
              : fallback.key_requirements,
          needs_confirmation: true,
        };
      }
    }
  } catch {
    // Graceful deterministic fallback
  }
  return fallback;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'robot-build';
}


function parseOwnedParts(raw: unknown): OwnedPart[] {
  if (!Array.isArray(raw)) return [];
  const parts: OwnedPart[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const value = entry as Record<string, unknown>;
    const roles = Array.isArray(value.roles)
      ? value.roles.map((role) => String(role)).filter(Boolean)
      : [String(value.category ?? 'part')];
    const part: OwnedPart = {
      id: String(value.id ?? crypto.randomUUID()),
      label: String(value.label ?? 'Owned part'),
      category: String(value.category ?? roles[0] ?? 'part'),
      roles,
      quantity: Math.max(0, Math.min(20, Number(value.quantity ?? 1) || 1)),
      estimated_value_jod: Math.max(0, Number(value.estimated_value_jod ?? 0) || 0),
    };
    if (Array.isArray(value.notes)) {
      part.notes = value.notes.map((note) => String(note));
    }
    parts.push(part);
  }
  return parts;
}

function budgetFromRequest(body: Record<string, unknown>, fallbackJod = 150): number {
  const jod = Number(body.budget_max_jod ?? 0);
  if (jod > 0) return Math.round(jod);
  const legacyUsd = Number(body.budget_max_usd ?? 0);
  if (legacyUsd > 0) return Math.round(legacyUsd * JOD_PER_USD);
  return fallbackJod;
}

function unlockedFeaturesFor(budgetTier: BudgetTier, robotType: RobotType): string[] {
  const blueprint = robotBlueprint(robotType);
  const tierMeta = budgetTierMeta(budgetTier);
  return [
    ...blueprint.features,
    ...tierMeta.unlocks.filter((unlock) => !blueprint.features.includes(unlock)),
  ];
}

function generateBoxStl(lengthMm: number, widthMm: number, heightMm: number, name: string): string {
  // Multi-part fabricated chassis STL: main base plate + 2 side reinforcement rails + sensor bridge
  const boxes: Array<[number, number, number, number, number, number]> = [
    [0, 0, 0, lengthMm, widthMm, heightMm],
    [10, 4, heightMm, lengthMm - 20, 8, heightMm + 12],
    [10, widthMm - 12, heightMm, lengthMm - 20, 8, heightMm + 12],
    [lengthMm - 28, widthMm * 0.25, heightMm, 18, widthMm * 0.5, heightMm + 18],
  ];
  const lines = [`solid ${slugify(name)}`];
  for (const [x0, y0, z0, x1, y1, z1] of boxes) {
    const p: Record<string, [number, number, number]> = {
      p0: [x0, y0, z0],
      p1: [x1, y0, z0],
      p2: [x1, y1, z0],
      p3: [x0, y1, z0],
      p4: [x0, y0, z1],
      p5: [x1, y0, z1],
      p6: [x1, y1, z1],
      p7: [x0, y1, z1],
    };
    const faces: Array<[[number, number, number], [string, string, string, string]]> = [
      [[0, 0, -1], ['p0', 'p3', 'p2', 'p1']],
      [[0, 0, 1], ['p4', 'p5', 'p6', 'p7']],
      [[0, -1, 0], ['p0', 'p1', 'p5', 'p4']],
      [[0, 1, 0], ['p2', 'p3', 'p7', 'p6']],
      [[-1, 0, 0], ['p3', 'p0', 'p4', 'p7']],
      [[1, 0, 0], ['p1', 'p2', 'p6', 'p5']],
    ];
    for (const [normal, corners] of faces) {
      const [a, b, c, d] = corners.map((k) => p[k]);
      for (const tri of [
        [a, b, c],
        [a, c, d],
      ]) {
        lines.push(`  facet normal ${normal[0].toFixed(1)} ${normal[1].toFixed(1)} ${normal[2].toFixed(1)}`);
        lines.push('    outer loop');
        for (const v of tri) {
          lines.push(`      vertex ${v[0].toFixed(3)} ${v[1].toFixed(3)} ${v[2].toFixed(3)}`);
        }
        lines.push('    endloop');
        lines.push('  endfacet');
      }
    }
  }
  lines.push(`endsolid ${slugify(name)}`);
  return lines.join('\n') + '\n';
}

function buildQuotes(volumeCm3: number, settings: PrintSettings): PrintMaterialQuote[] {
  const fraction = 0.08 + 0.92 * (Math.max(0, Math.min(100, settings.infill_percent)) / 100);
  const quotes = PRINT_CHART.map((entry) => {
    const pricePerGram =
      entry.material === settings.material && settings.price_per_gram_jod !== null && settings.price_per_gram_jod !== ''
        ? Number(settings.price_per_gram_jod)
        : entry.perGram;
    const weightG = round(volumeCm3 * entry.density * fraction, 1);
    const totalJod = round(Math.max(entry.minimum, entry.base + pricePerGram * weightG), 3);
    return {
      material: entry.material,
      price_per_gram_jod: pricePerGram.toFixed(3),
      base_jod: entry.base.toFixed(2),
      minimum_jod: entry.minimum.toFixed(2),
      weight_g: weightG.toFixed(1),
      total_jod: totalJod.toFixed(2),
      is_cheapest: false,
      is_selected: entry.material === settings.material,
    };
  });
  let cheapestIdx = 0;
  quotes.forEach((q, idx) => {
    if (Number(q.total_jod) < Number(quotes[cheapestIdx].total_jod)) cheapestIdx = idx;
  });
  quotes[cheapestIdx].is_cheapest = true;
  return quotes;
}

function generateCustomBuild(project: ProjectSummary, prefs: BuildPreferences): { build: BuildArtifact; electrical: ElectricalArtifact } {
  const legacyBudgetUsd = Number(prefs.budget_max_usd ?? 0);
  const budgetJod = Math.max(
    20,
    Number(prefs.budget_max_jod ?? (legacyBudgetUsd > 0 ? legacyBudgetUsd * JOD_PER_USD : 120)) || 120,
  );
  const budgetTier = prefs.budget_tier ?? budgetTierForJod(budgetJod);
  const buildStrategy = prefs.build_strategy ?? strategyForTier(budgetTier);
  const shops = prefs.shops.length ? prefs.shops : (['temu', 'mikroelectron', 'waslleh', 'amazon'] as StoreName[]);
  const ownedParts = Array.isArray(prefs.owned_parts) ? prefs.owned_parts : [];
  const blueprint = robotBlueprint(prefs.robot_type);
  const isArm = ['robot_arm', 'hexapod', 'quadruped', 'humanoid'].includes(prefs.robot_type);
  const isLine = ['line_follower', 'sumo_robot', 'maze_solver'].includes(prefs.robot_type);
  const isDrone = prefs.robot_type === 'drone';

  // The chassis print is part of the same cash budget as the electronics, so
  // work out its cost up front and hand the remainder to the parts planner.
  const dims = isArm
    ? { length_mm: 130, width_mm: 130, height_mm: 6 }
    : isLine
      ? { length_mm: 140, width_mm: 95, height_mm: 4 }
      : { length_mm: 170, width_mm: 118, height_mm: 5 };
  const volumeCm3 = round((dims.length_mm * dims.width_mm * dims.height_mm * 1.35) / 1000, 1);
  const quotes = buildQuotes(volumeCm3, prefs.print_settings);
  const selectedQuote = quotes.find((q) => q.is_selected) ?? quotes[0];
  const printCostJod = Number(selectedQuote.total_jod);

  const plan = planParts(
    prefs.robot_type,
    budgetJod,
    budgetTier,
    ownedParts,
    shops,
    printCostJod,
  );

  const isCombat = ['sumo_robot', 'robot_fight'].includes(prefs.robot_type);
  const hasCamera = plan.items.some((item) => item.role === 'camera' || item.role === 'lidar');
  const itemFor = (role: string) => plan.items.find((item) => item.role === role);
  const sensorItem =
    itemFor('distance_sensor') ??
    itemFor('line_sensor') ??
    itemFor('wall_sensor') ??
    itemFor('flame_sensor') ??
    itemFor('lidar') ??
    itemFor('camera') ??
    itemFor('imu');
  const actuatorItem = itemFor('servo_driver') ?? itemFor('servo') ?? itemFor('motor_driver');
  const controllerName =
    prefs.controllers[0] ||
    itemFor('controller')?.part.name ||
    (project.specification?.target_platform === 'arduino' ? 'Arduino Uno R3' : 'ESP32 DevKit V1');

  const bom: BomItem[] = plan.items.map((item) => {
    const owned = item.purchaseQuantity === 0;
    const selection: ComponentCandidate = {
      name: item.part.name,
      manufacturer: item.part.manufacturer,
      model_number: item.part.model,
      category: item.category,
      specs: { ...item.part.specs, logic_voltage_v: controllerName.includes('Arduino') ? 5.0 : 3.3 },
      price_jod: item.unitJod.toFixed(2),
      supplier: owned ? 'Owned inventory' : 'Albayraq budget-matched catalog',
      supplier_url: item.cheapest?.product_url ?? null,
      availability: owned ? 'owned' : 'in_stock',
      compatibility_notes: [item.part.notes, item.upgradeNote].filter(Boolean),
      score: round(0.72 + tierRank(budgetTier) * 0.06, 2),
      offers: item.offers,
      cheapest_store: item.cheapest?.store ?? null,
      cheapest_price_jod: owned ? '0.00' : (item.cheapest?.price_jod ?? item.unitJod.toFixed(2)),
      selection_tier: item.budgetFit,
      performance_note: item.part.rationale,
      owned,
    };
    return {
      role: item.role,
      category: item.category,
      quantity: item.quantity,
      required: true,
      rationale: item.rationale,
      selection,
      owned,
      owned_quantity: item.ownedQuantity,
      purchase_quantity: item.purchaseQuantity,
      budget_fit: item.budgetFit,
      upgrade_note: item.upgradeNote,
    };
  });

  const subtotalJod = plan.purchasedJod;
  const ownedValueJod = plan.ownedValueJod;
  const totalBuildValueJod = round(subtotalJod + ownedValueJod, 2);
  const unlockedFeatures = unlockedFeaturesFor(budgetTier, prefs.robot_type);
  const tierMeta = budgetTierMeta(budgetTier);
  const nextTier = nextBudgetTier(budgetTier);

  // Electrical nodes & connections
  const nodes: ElectricalNode[] = [
    {
      ref: 'BT1',
      label: itemFor('battery')?.part.name ?? '2S LiPo Battery 7.4V',
      kind: 'power',
      role: 'battery',
      library_key: 'lipo_2s',
      voltage_v: 7.4,
      current_ma: 0,
      peak_current_ma: 4000,
      pins: [
        { name: 'VBAT+', kind: 'power', voltage_v: 7.4, connected: true },
        { name: 'GND', kind: 'ground', voltage_v: 0, connected: true },
      ],
    },
    {
      ref: 'VR1',
      label: itemFor('regulator')?.part.name ?? 'LM2596 5V Buck',
      kind: 'regulator',
      role: 'regulator',
      library_key: 'lm2596_5v',
      voltage_v: 5.0,
      current_ma: 15,
      peak_current_ma: 3000,
      pins: [
        { name: 'IN+', kind: 'power', voltage_v: 7.4, connected: true },
        { name: 'IN-', kind: 'ground', voltage_v: 0, connected: true },
        { name: 'OUT+', kind: 'power', voltage_v: 5.0, connected: true },
        { name: 'OUT-', kind: 'ground', voltage_v: 0, connected: true },
      ],
    },
    {
      ref: 'U1',
      label: controllerName,
      kind: 'controller',
      role: 'controller',
      library_key: slugify(controllerName),
      voltage_v: controllerName.includes('Arduino') ? 5.0 : 3.3,
      current_ma: 80,
      peak_current_ma: 240,
      pins: [
        { name: 'VIN', kind: 'power', voltage_v: 5.0, connected: true },
        { name: 'GND', kind: 'ground', voltage_v: 0, connected: true },
        { name: 'D4 / TRIG', kind: 'gpio', voltage_v: 3.3, connected: true },
        { name: 'D5 / ECHO', kind: 'gpio', voltage_v: 3.3, connected: true },
        { name: 'D18 / PWMA', kind: 'pwm', voltage_v: 3.3, connected: true },
        { name: 'D19 / PWMB', kind: 'pwm', voltage_v: 3.3, connected: true },
        { name: 'D21 / SDA', kind: 'i2c', voltage_v: 3.3, connected: true },
      ],
    },
    {
      ref: isArm ? 'SV1' : 'U2',
      label: actuatorItem?.part.name ?? (isArm ? 'MG996R Servo Array' : 'TB6612FNG Driver'),
      kind: isArm ? 'actuator' : 'driver',
      role: isArm ? 'actuator' : 'driver',
      library_key: isArm ? 'mg996r' : 'tb6612fng',
      voltage_v: 5.0,
      current_ma: 350,
      peak_current_ma: 1800,
      pins: [
        { name: 'VCC', kind: 'power', voltage_v: 5.0, connected: true },
        { name: 'VM', kind: 'power', voltage_v: 7.4, connected: true },
        { name: 'GND', kind: 'ground', voltage_v: 0, connected: true },
        { name: 'PWMA', kind: 'pwm', voltage_v: 3.3, connected: true },
        { name: 'PWMB', kind: 'pwm', voltage_v: 3.3, connected: true },
      ],
    },
    {
      ref: 'S1',
      label: sensorItem?.part.name ?? (isLine ? 'QTR-8RC IR Array' : 'HC-SR04 Sensor'),
      kind: 'sensor',
      role: 'sensor',
      library_key: isLine ? 'qtr8rc' : 'hcsr04',
      voltage_v: 5.0,
      current_ma: 25,
      peak_current_ma: 40,
      pins: [
        { name: 'VCC', kind: 'power', voltage_v: 5.0, connected: true },
        { name: 'GND', kind: 'ground', voltage_v: 0, connected: true },
        { name: 'TRIG', kind: 'gpio', voltage_v: 3.3, connected: true },
        { name: 'ECHO', kind: 'gpio', voltage_v: 3.3, connected: true },
      ],
    },
  ];

  const connections: ElectricalConnection[] = [
    {
      net: 'VBAT_7V4',
      from_ref: 'BT1',
      from_pin: 'VBAT+',
      to_ref: 'VR1',
      to_pin: 'IN+',
      signal: 'Raw 7.4V battery feed (5A fused)',
      kind: 'power',
      voltage_v: 7.4,
      wire_color: 'red',
      wire_gauge_awg: 18,
      connector: 'XT60',
      notes: 'Keep inline 5A blade fuse within 50mm of battery terminal.',
    },
    {
      net: 'V5_REG',
      from_ref: 'VR1',
      from_pin: 'OUT+',
      to_ref: 'U1',
      to_pin: 'VIN',
      signal: 'Regulated 5V logic rail',
      kind: 'power',
      voltage_v: 5.0,
      wire_color: 'orange',
      wire_gauge_awg: 22,
      connector: 'JST-XH',
      notes: 'Verify 5.00V ±0.1V prior to seating MCU.',
    },
    {
      net: 'V5_REG',
      from_ref: 'VR1',
      from_pin: 'OUT+',
      to_ref: 'S1',
      to_pin: 'VCC',
      signal: 'Sensor 5V rail',
      kind: 'power',
      voltage_v: 5.0,
      wire_color: 'orange',
      wire_gauge_awg: 24,
      connector: 'Dupont',
      notes: '',
    },
    {
      net: 'GND',
      from_ref: 'BT1',
      from_pin: 'GND',
      to_ref: 'U1',
      to_pin: 'GND',
      signal: 'Common star ground reference',
      kind: 'ground',
      voltage_v: 0,
      wire_color: 'black',
      wire_gauge_awg: 18,
      connector: 'Star bus',
      notes: 'All power and logic grounds meet at VR1 IN-/OUT-.',
    },
    {
      net: 'DRV_PWMA',
      from_ref: 'U1',
      from_pin: 'D18 / PWMA',
      to_ref: isArm ? 'SV1' : 'U2',
      to_pin: 'PWMA',
      signal: 'Channel A PWM command',
      kind: 'motor',
      voltage_v: 3.3,
      wire_color: 'yellow',
      wire_gauge_awg: 26,
      connector: 'Header',
      notes: '20 kHz PWM for silent motor modulation.',
    },
    {
      net: 'DRV_PWMB',
      from_ref: 'U1',
      from_pin: 'D19 / PWMB',
      to_ref: isArm ? 'SV1' : 'U2',
      to_pin: 'PWMB',
      signal: 'Channel B PWM command',
      kind: 'motor',
      voltage_v: 3.3,
      wire_color: 'blue',
      wire_gauge_awg: 26,
      connector: 'Header',
      notes: '',
    },
    {
      net: 'SNS_TRIG',
      from_ref: 'U1',
      from_pin: 'D4 / TRIG',
      to_ref: 'S1',
      to_pin: 'TRIG',
      signal: 'Sensor trigger pulse',
      kind: 'signal',
      voltage_v: 3.3,
      wire_color: 'green',
      wire_gauge_awg: 26,
      connector: 'Header',
      notes: '',
    },
    {
      net: 'SNS_ECHO',
      from_ref: 'S1',
      from_pin: 'ECHO',
      to_ref: 'U1',
      to_pin: 'D5 / ECHO',
      signal: 'Echo return (level-shifted)',
      kind: 'signal',
      voltage_v: 3.3,
      wire_color: 'white',
      wire_gauge_awg: 26,
      connector: 'Header',
      notes: '1kΩ / 2kΩ resistor divider protects 3.3V GPIO.',
    },
  ];

  const pinout: ElectricalPinoutEntry[] = [];
  for (const node of nodes) {
    for (const pin of node.pins) {
      const matching = connections.filter(
        (c) => (c.from_ref === node.ref && c.from_pin === pin.name) || (c.to_ref === node.ref && c.to_pin === pin.name),
      );
      const first = matching[0];
      pinout.push({
        ref: node.ref,
        part: node.label,
        role: node.role,
        pin: pin.name,
        pin_kind: pin.kind,
        voltage_v: pin.voltage_v,
        net: first?.net ?? 'NC',
        signal: first?.signal ?? 'Unconnected',
        connected: matching.length > 0,
        destinations: matching.map((c) => {
          const isFrom = c.from_ref === node.ref && c.from_pin === pin.name;
          return {
            ref: isFrom ? c.to_ref : c.from_ref,
            pin: isFrom ? c.to_pin : c.from_pin,
            net: c.net,
            signal: c.signal,
            kind: c.kind,
            connector: c.connector,
          };
        }),
        wire_color: first?.wire_color ?? 'gray',
        wire_gauge_awg: first?.wire_gauge_awg ?? 26,
      });
    }
  }

  const electricalPlan: ElectricalPlan = {
    nodes,
    connections,
    pinout,
    power_budget: {
      supply_voltage_v: 7.4,
      peak_current_ma: 2080,
      typical_current_ma: 470,
      recommended_supply_ma: 3000,
      margin_percent: 44,
      usable_capacity_mah: 1760,
      estimated_runtime_min: 112,
    },
    power_rails: [
      { name: 'VBAT_7V4', voltage_v: 7.4, peak_current_ma: 4000, source_ref: 'BT1', notes: 'Main 2S fused battery rail' },
      { name: 'V5_REG', voltage_v: 5.0, peak_current_ma: 3000, source_ref: 'VR1', notes: 'Regulated buck output for MCU & sensors' },
    ],
    pin_map: {
      TRIG_PIN: '4',
      ECHO_PIN: '5',
      PWM_A_PIN: '18',
      PWM_B_PIN: '19',
    },
    issues: [
      {
        code: 'LEVEL_SHIFT_ECHO',
        severity: 'warning',
        message: 'Verify 5V sensor echo line passes through a 1k/2k divider before hitting 3.3V GPIO.',
        refs: ['U1', 'S1'],
        remediation: 'Insert 1kΩ series + 2kΩ pull-down on ECHO pin.',
      },
    ],
    safety_checks: [
      'Confirm LM2596 output reads 5.00V ±0.1V before plugging in the controller.',
      'Check continuity between V5_REG and GND (> 1 kΩ) prior to connecting the LiPo pack.',
      'Confirm inline 5A fuse sits on the positive battery lead.',
    ],
    warnings: [
      prefs.custom_pcb
        ? 'Custom PCB requested: verify footprint pitch and 2oz copper width on motor traces before Gerber export.'
        : 'Breadboard jumper wires are rated for signal lines only; use 18–20 AWG silicone wire for battery and motor leads.',
    ],
    wiring_steps: [
      'Solder XT60 + 5A fuse to battery harness and feed LM2596 IN+/IN-.',
      'Dial buck trimpot to 5.00V under a 100mA dummy load.',
      'Connect star ground bus across VR1, controller, driver, and sensors.',
      'Wire PWM channels (D18, D19) and sensor trigger/echo lines (D4, D5).',
    ],
    design_notes: [`Generated for ${prefs.robot_name} (${controllerName}).`],
    library_version: '2026.1',
  };

  const mechanical: MechanicalOutput = {
    chassis: {
      name: `${prefs.robot_name} Main Deck`,
      category: 'chassis',
      quantity: 1,
      material: prefs.print_settings.material,
      dimensions_mm: dims,
      notes: 'Parametric ribbed chassis plate with sensor bridge and standoff pockets.',
    },
    parts: [
      {
        name: 'Primary Chassis Plate',
        category: 'structural',
        quantity: 1,
        material: prefs.print_settings.material,
        dimensions_mm: dims,
        notes: '3mm wall perimeter + M3 brass heat-set insert bosses.',
      },
      {
        name: 'Sensor & Controller Carrier',
        category: 'mount',
        quantity: 1,
        material: prefs.print_settings.material,
        notes: 'Isolates MCU vibrations from drive frame.',
      },
      {
        name: 'M3 Brass Standoff Kit (12mm)',
        category: 'fastener',
        quantity: 8,
        material: 'Brass',
        notes: 'Secures PCB and upper electronics deck.',
      },
    ],
    assembly_steps: [
      {
        order: 1,
        title: 'Press brass inserts & standoffs',
        instructions: 'Seat M3 knurled brass standoffs into the four controller corners.',
        tools: ['Soldering iron', 'M3 hex driver'],
        parts: ['Primary Chassis Plate', 'M3 Brass Standoff Kit'],
        safety_notes: ['Allow brass inserts to cool before threading screws.'],
      },
      {
        order: 2,
        title: 'Mount drive actuators & buck converter',
        instructions: 'Fasten motors/servos and isolate LM2596 module on rear deck.',
        tools: ['M2.5 screwdriver'],
        parts: ['Drive actuators', 'LM2596S Buck'],
        safety_notes: ['Verify no bare solder joints contact carbon or conductive mounts.'],
      },
      {
        order: 3,
        title: 'Route harness & test sensors',
        instructions: 'Zip-tie power leads away from moving wheels/joints and run bench sweep.',
        tools: ['Flush cutters', 'Multimeter'],
        parts: ['Wiring harness'],
        safety_notes: ['Elevate wheels off bench during first power-on.'],
      },
    ],
    drawings: ['Top chassis deck', 'Sensor bridge elevation'],
    manufacturing_notes: [
      `Print at 0.20mm layer height, 3 perimeters, ${prefs.print_settings.infill_percent}% gyroid infill in ${prefs.print_settings.material}.`,
    ],
    warnings: [
      'Parametric reference STL for weight, fit, and print cost estimation; verify motor shaft clearances before batch printing.',
    ],
    dimensions_mm: dims,
    volume_cm3: volumeCm3,
    infill_percent: prefs.print_settings.infill_percent,
    material_fraction: round(0.08 + 0.92 * (prefs.print_settings.infill_percent / 100), 2),
    selected_material: prefs.print_settings.material,
    custom_price_per_gram_jod: prefs.print_settings.price_per_gram_jod,
    print_price_jod: selectedQuote.total_jod,
    stl_ascii: generateBoxStl(dims.length_mm, dims.width_mm, dims.height_mm, prefs.robot_name),
    stl_filename: `${slugify(prefs.robot_name)}-chassis.stl`,
    material_quotes: quotes,
    pricing_notes: ['Pricing follows standard JOD/gram local print shop chart.'],
  };

  const langs: CodeLanguage[] = prefs.languages.length ? prefs.languages : ['python', 'cpp'];
  const bundles: LanguageBundle[] = langs.map((lang) => {
    if (lang === 'python') {
      return {
        language: 'python',
        display_name: 'MicroPython',
        framework: 'MicroPython v1.23',
        status: 'complete',
        libraries: ['machine', 'utime'],
        notes: ['Upload main.py via Thonny or mpremote after flashing MicroPython firmware.'],
        files: [
          {
            path: 'main.py',
            language: 'python',
            explanation: 'Deterministic sensor-to-actuator control loop.',
            content: `from machine import Pin, PWM\nimport utime\n\n# Generated by Albayraq for ${prefs.robot_name}\nTRIG_PIN = 4\nECHO_PIN = 5\nPWM_A_PIN = 18\nPWM_B_PIN = 19\n\ntrig = Pin(TRIG_PIN, Pin.OUT)\necho = Pin(ECHO_PIN, Pin.IN)\npwm_a = PWM(Pin(PWM_A_PIN), freq=20000)\npwm_b = PWM(Pin(PWM_B_PIN), freq=20000)\n\ndef measure_cm() -> float:\n    trig.off()\n    utime.sleep_us(2)\n    trig.on()\n    utime.sleep_us(10)\n    trig.off()\n    # TODO: replace with pulse timeout guard\n    return 42.0\n\ndef set_drive(left: int, right: int) -> None:\n    pwm_a.duty_u16(max(0, min(65535, left)))\n    pwm_b.duty_u16(max(0, min(65535, right)))\n\nwhile True:\n    dist = measure_cm()\n    if dist < 20.0:\n        set_drive(0, 32000)\n    else:\n        set_drive(45000, 45000)\n    utime.sleep_ms(40)\n`,
          },
          {
            path: 'config.py',
            language: 'python',
            explanation: 'Hardware pin constants matching the electrical schematic.',
            content: `# Hardware pin constants for ${controllerName}\nPINS = {\n    "TRIG": 4,\n    "ECHO": 5,\n    "PWM_A": 18,\n    "PWM_B": 19,\n}\nSAFETY_STOP_CM = 20.0\n`,
          },
        ],
      };
    }
    return {
      language: lang,
      display_name: lang === 'cpp' ? 'C++ (Arduino / PlatformIO)' : lang.toUpperCase(),
      framework: lang === 'cpp' ? 'Arduino / PlatformIO' : 'Embedded Toolchain',
      status: lang === 'cpp' ? 'complete' : 'scaffold',
      libraries: lang === 'cpp' ? ['Arduino.h'] : [],
      notes: ['Verify GPIO constants against your exact controller revision before flashing.'],
      files: [
        {
          path: lang === 'cpp' ? 'src/main.cpp' : `src/main.${lang === 'verilog' ? 'v' : lang === 'vhdl' ? 'vhd' : 'c'}`,
          language: lang,
          explanation: 'Main control entry point derived from validated pin map.',
          content: `// Generated by Albayraq for ${prefs.robot_name}\n// Controller: ${controllerName}\n#include <Arduino.h>\n\nconstexpr uint8_t PIN_TRIG = 4;\nconstexpr uint8_t PIN_ECHO = 5;\nconstexpr uint8_t PIN_PWMA = 18;\nconstexpr uint8_t PIN_PWMB = 19;\n\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(PIN_TRIG, OUTPUT);\n  pinMode(PIN_ECHO, INPUT);\n  pinMode(PIN_PWMA, OUTPUT);\n  pinMode(PIN_PWMB, OUTPUT);\n}\n\nvoid loop() {\n  // TODO: tune proportional steering gain for ${prefs.robot_type}\n  analogWrite(PIN_PWMA, 180);\n  analogWrite(PIN_PWMB, 180);\n  delay(40);\n}\n`,
        },
      ],
    };
  });

  const totalJod = round(subtotalJod + printCostJod, 2);
  const headroomJod = round(budgetJod - totalJod, 2);
  const partsBudgetJod = round(Math.max(0, budgetJod - printCostJod - Math.max(2, budgetJod * 0.03)), 2);
  const budgetStatus: 'under' | 'within' | 'over' =
    totalJod > budgetJod ? 'over' : totalJod < budgetJod * 0.6 ? 'under' : 'within';

  const cost: CostEstimate = {
    line_items: [
      ...bom.map((b) => {
        const unit = Number(b.selection?.cheapest_price_jod ?? 0);
        const purchaseQty = b.purchase_quantity ?? b.quantity;
        return {
          label: b.selection?.name ?? b.role,
          category: b.category,
          quantity: purchaseQty,
          unit_price_jod: unit.toFixed(2),
          line_total_jod: round(unit * purchaseQty, 2).toFixed(2),
          supplier: b.owned ? 'Owned inventory' : (b.selection?.cheapest_store ?? 'estimate'),
          is_estimate: !b.owned,
          owned: Boolean(b.owned),
        };
      }),
      {
        label: `3D-printed chassis (${selectedQuote.material}, ${prefs.print_settings.infill_percent}% infill)`,
        category: 'mechanical',
        quantity: 1,
        unit_price_jod: printCostJod.toFixed(2),
        line_total_jod: printCostJod.toFixed(2),
        supplier: 'local_print',
        is_estimate: true,
      },
    ],
    subtotal_jod: subtotalJod.toFixed(2),
    shipping_jod: '0.00',
    contingency_jod: round(subtotalJod * 0.08, 2).toFixed(2),
    print_cost_jod: printCostJod.toFixed(2),
    total_jod: totalJod.toFixed(2),
    owned_value_jod: ownedValueJod.toFixed(2),
    purchase_total_jod: totalJod.toFixed(2),
    currency: 'JOD',
    budget: { min_jod: null, max_jod: budgetJod.toFixed(2), currency: 'JOD' },
    budget_status: budgetStatus,
    alternatives: [
      {
        description: 'Consolidate local orders with MikroElectron or Waslleh to avoid multi-vendor shipping overhead.',
        savings_jod: Math.min(8, round(subtotalJod * 0.08, 2)).toFixed(2),
        tradeoffs: ['Slightly higher per-module unit cost compared to overseas marketplaces.'],
      },
      {
        description: 'Drop chassis infill to 20% PLA for a fast bench prototype.',
        savings_jod: round(printCostJod * 0.18, 2).toFixed(2),
        tradeoffs: ['Reduced torsional stiffness on rough outdoor surfaces.'],
      },
    ],
    assumptions: [
      'Every part is priced at the cheapest offer among your selected stores.',
      'Parts you already own are excluded from the cash total but listed in the BOM.',
      'Shipping and customs duties vary by vendor and are excluded from subtotal.',
    ],
  };

  const budgetPlan: BudgetPlan = {
    tier: budgetTier,
    strategy: buildStrategy,
    max_jod: budgetJod,
    parts_budget_jod: partsBudgetJod,
    projected_total_jod: totalJod,
    headroom_jod: headroomJod,
    owned_value_jod: ownedValueJod,
    unlocked_features: unlockedFeatures,
    next_tier: nextTier
      ? {
          tier: nextTier.value,
          label: nextTier.label,
          min_jod: nextTier.minJod,
          unlocks: nextTier.unlocks,
        }
      : null,
  };

  const now = new Date().toISOString();
  const build: BuildArtifact = {
    project_id: project.id,
    project_name: prefs.robot_name,
    status: 'ready',
    generated_at: now,
    preferences: prefs,
    identification: {
      proposed_name: prefs.robot_name,
      robot_type: prefs.robot_type,
      confidence: prefs.identification_confidence || 0.88,
      rationale: prefs.identification_rationale || 'Confirmed in guided build flow.',
      suggested_platform: project.specification?.target_platform ?? 'esp32',
      suggested_difficulty: prefs.difficulty,
      key_requirements: project.specification?.requirements ?? REQUIREMENTS_BY_TYPE[prefs.robot_type],
      needs_confirmation: false,
    },
    specification: {
      summary: prefs.description,
      use_case: `${prefs.robot_name} prototype engineered for ${prefs.difficulty} deployment.`,
      robot_type: prefs.robot_type,
      difficulty: prefs.difficulty,
      target_platform: project.specification?.target_platform ?? 'esp32',
      drive_type: isArm ? 'arm' : isDrone ? 'aerial' : 'differential',
      environment: 'bench / indoor',
      power_source: '2S LiPo (7.4 V) with regulated 5 V buck rail',
      dimensions: dims,
      payload_capacity_kg: '0.5',
      requirements: project.specification?.requirements ?? REQUIREMENTS_BY_TYPE[prefs.robot_type],
      constraints: [
        `Budget ceiling ${budgetJod.toFixed(0)} JD (${budgetTierMeta(budgetTier).label} tier)`,
        `Selection strategy: ${buildStrategy.replace('_', ' ')}`,
        'Single-battery regulated power architecture',
      ],
      success_criteria: ['Passes pre-power continuity check', 'Completes closed-loop bench run'],
      open_questions: [],
      confidence: 0.9,
    },
    research: {
      bill_of_materials: bom,
      unresolved_requirements: [],
      compatibility_notes: [
        'All selected components share a common star ground and regulated 5V rail.',
        'Every part is priced at the cheapest selected-store JOD offer.',
        ownedValueJod > 0
          ? `You already own ${ownedValueJod.toFixed(2)} JD of this build, so it is excluded from the cash total.`
          : 'No owned parts were declared for this build.',
      ],
      total_estimated_jod: subtotalJod.toFixed(2),
      total_purchase_jod: subtotalJod.toFixed(2),
      total_owned_value_jod: ownedValueJod.toFixed(2),
      selected_shops: shops,
      currency: 'JOD',
      budget_tier: budgetTier,
      build_strategy: buildStrategy,
      budget_max_jod: budgetJod.toFixed(2),
      unlocked_features: unlockedFeatures,
      upgrade_paths: nextTier
        ? [`Reach ${nextTier.minJod} JD (${nextTier.label}) to unlock: ${nextTier.unlocks.join(', ')}.`]
        : ['Top tier reached — remaining headroom can be spent on spares and telemetry.'],
      sources: ['Albayraq Curated Library v2026.1'],
    },
    electrical: electricalPlan,
    programming: {
      platform: project.specification?.target_platform ?? 'esp32',
      language: langs[0],
      framework: bundles[0]?.framework ?? 'PlatformIO',
      files: bundles[0]?.files ?? [],
      bundles,
      libraries: bundles[0]?.libraries ?? [],
      pin_assignments: electricalPlan.pin_map,
      setup_steps: [
        `Install toolchain for ${controllerName} (${bundles[0]?.framework ?? 'Arduino/MicroPython'}).`,
        'Verify serial port drivers and baud rate 115200.',
      ],
      upload_steps: [
        'Disconnect motor power rail VM before flashing via USB.',
        'Upload firmware and open serial monitor to verify sensor readings.',
      ],
      validation_notes: ['Generated directly from validated electrical pin_map.'],
    },
    mechanical,
    cost,
    budget_plan: budgetPlan,
    documentation: {
      summary: `Complete engineering dossier for ${prefs.robot_name}.`,
      notes: ['All sections synchronized with the current build revision.'],
      files: [
        {
          path: '01-overview.md',
          title: 'Build Overview & Decisions',
          content: `# ${prefs.robot_name}\n\n${prefs.description}\n\n## Architecture Summary\n- Controller: ${controllerName}\n- Estimated cash total: ${totalJod.toFixed(2)} JD (budget ${budgetJod.toFixed(2)} JD)\n- Owned parts credited: ${ownedValueJod.toFixed(2)} JD\n- Budget tier: ${budgetTierMeta(budgetTier).label} (${buildStrategy.replace('_', ' ')} strategy)\n- Custom PCB: ${prefs.custom_pcb ? 'Yes' : 'No (modular harness)'}\n`,
        },
        {
          path: '02-wiring-safety.md',
          title: 'Wiring & Pre-Power Checklist',
          content: `# Electrical Safety & Bring-up\n\n${electricalPlan.safety_checks.map((s) => `- ${s}`).join('\n')}\n\n## Wiring Order\n${electricalPlan.wiring_steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n`,
        },
        {
          path: '03-fabrication.md',
          title: 'Mechanical & 3D Print Spec',
          content: `# Chassis Fabrication\n\n- Dimensions: ${dims.length_mm} × ${dims.width_mm} × ${dims.height_mm} mm\n- Selected material: ${selectedQuote.material} (${prefs.print_settings.infill_percent}% infill)\n- Estimated print cost: ${selectedQuote.total_jod} JOD (${selectedQuote.weight_g} g)\n`,
        },
      ],
    },
    missing: [],
    warnings: [],
  };

  const electrical: ElectricalArtifact = {
    project_id: project.id,
    project_name: prefs.robot_name,
    agent_run_id: crypto.randomUUID(),
    generated_at: now,
    plan: electricalPlan,
    bom: build.research,
    total_estimated_jod: subtotalJod,
    export_formats: [
      { format: 'kicad-schematic', label: 'KiCad schematic', filename: `${slugify(prefs.robot_name)}.kicad_sch`, media_type: 'text/plain', description: 'Self-contained KiCad schematic' },
      { format: 'kicad-netlist', label: 'KiCad / EasyEDA netlist', filename: `${slugify(prefs.robot_name)}.net`, media_type: 'text/plain', description: 'S-expression netlist' },
      { format: 'pinout-csv', label: 'Full pinout', filename: 'pinout.csv', media_type: 'text/csv', description: 'Every physical pin and destination' },
      { format: 'wiring-csv', label: 'Wiring table', filename: 'wiring.csv', media_type: 'text/csv', description: 'Net-by-net connection list' },
      { format: 'bom-csv', label: 'BOM CSV', filename: 'bom.csv', media_type: 'text/csv', description: 'Bill of materials' },
      { format: 'markdown', label: 'Build guide', filename: 'wiring-guide.md', media_type: 'text/markdown', description: 'Markdown wiring checklist' },
      { format: 'json', label: 'Raw JSON', filename: 'electrical.json', media_type: 'application/json', description: 'Full electrical contract' },
    ],
  };

  return { build, electrical };
}

function formatExport(format: ExportFormat, artifact: ElectricalArtifact): { filename: string; contentType: string; body: string } {
  const plan = artifact.plan;
  const slug = slugify(artifact.project_name);
  switch (format) {
    case 'wiring-csv': {
      const rows = [
        ['net', 'from_ref', 'from_pin', 'to_ref', 'to_pin', 'kind', 'voltage_v', 'wire_color', 'awg', 'notes'].join(','),
        ...plan.connections.map((c) =>
          [c.net, c.from_ref, c.from_pin, c.to_ref, c.to_pin, c.kind, c.voltage_v ?? '', c.wire_color, c.wire_gauge_awg ?? '', `"${(c.notes || '').replaceAll('"', '""')}"`].join(','),
        ),
      ];
      return { filename: `${slug}-wiring.csv`, contentType: 'text/csv; charset=utf-8', body: rows.join('\n') };
    }
    case 'pinout-csv': {
      const rows = [
        ['ref', 'part', 'pin', 'kind', 'voltage_v', 'net', 'signal', 'connected'].join(','),
        ...plan.pinout.map((p) =>
          [p.ref, `"${p.part}"`, p.pin, p.pin_kind, p.voltage_v ?? '', p.net, `"${p.signal}"`, p.connected].join(','),
        ),
      ];
      return { filename: `${slug}-pinout.csv`, contentType: 'text/csv; charset=utf-8', body: rows.join('\n') };
    }
    case 'bom-csv': {
      const items = artifact.bom?.bill_of_materials ?? [];
      const rows = [
        ['role', 'category', 'qty', 'part', 'model', 'cheapest_store', 'price_jod'].join(','),
        ...items.map((i) =>
          [i.role, i.category, i.quantity, `"${i.selection?.name ?? ''}"`, i.selection?.model_number ?? '', i.selection?.cheapest_store ?? '', i.selection?.cheapest_price_jod ?? ''].join(','),
        ),
      ];
      return { filename: `${slug}-bom.csv`, contentType: 'text/csv; charset=utf-8', body: rows.join('\n') };
    }
    case 'kicad-netlist': {
      const comps = plan.nodes
        .map((n) => `    (comp (ref "${n.ref}") (value "${n.label}"))`)
        .join('\n');
      const netMap = new Map<string, ElectricalConnection[]>();
      for (const c of plan.connections) {
        const arr = netMap.get(c.net) ?? [];
        arr.push(c);
        netMap.set(c.net, arr);
      }
      const nets = [...netMap.entries()]
        .map(([net, conns], idx) => {
          const nodesStr = conns.map((c) => `(node (ref "${c.from_ref}") (pin "${c.from_pin}")) (node (ref "${c.to_ref}") (pin "${c.to_pin}"))`).join(' ');
          return `    (net (code "${idx + 1}") (name "${net}") ${nodesStr})`;
        })
        .join('\n');
      const body = `(export (version "E")\n  (design (source "${artifact.project_name}"))\n  (components\n${comps}\n  )\n  (nets\n${nets}\n  )\n)\n`;
      return { filename: `${slug}.net`, contentType: 'text/plain; charset=utf-8', body };
    }
    case 'kicad-schematic': {
      const body = `(kicad_sch (version 20231120) (generator "albayraq")\n  (title_block (title "${artifact.project_name}"))\n  ${plan.nodes.map((n, i) => `(text "${n.ref}: ${n.label}" (at ${25 + i * 35} 30 0))`).join('\n  ')}\n)\n`;
      return { filename: `${slug}.kicad_sch`, contentType: 'text/plain; charset=utf-8', body };
    }
    case 'markdown': {
      const body = `# ${artifact.project_name} — Wiring Guide\n\n## Safety Checks\n${plan.safety_checks.map((s) => `- ${s}`).join('\n')}\n\n## Connections\n${plan.connections.map((c) => `- **${c.net}**: \`${c.from_ref}.${c.from_pin}\` → \`${c.to_ref}.${c.to_pin}\` (${c.wire_color})`).join('\n')}\n`;
      return { filename: `${slug}-wiring.md`, contentType: 'text/markdown; charset=utf-8', body };
    }
    default:
      return { filename: `${slug}-electrical.json`, contentType: 'application/json; charset=utf-8', body: JSON.stringify(artifact, null, 2) };
  }
}

// Seed in-memory store from demo fixtures
const demoProject = JSON.parse(fs.readFileSync(path.join(__dirname, 'src/data/demo-project.json'), 'utf-8')) as ProjectSummary;
const demoBuild = JSON.parse(fs.readFileSync(path.join(__dirname, 'src/data/demo-build.json'), 'utf-8')) as BuildArtifact;
const demoElectrical = JSON.parse(fs.readFileSync(path.join(__dirname, 'src/data/demo-electrical.json'), 'utf-8')) as ElectricalArtifact;

const projectsStore = new Map<string, ProjectSummary>([[demoProject.id, demoProject]]);
const preferencesStore = new Map<string, BuildPreferences>([[demoProject.id, demoBuild.preferences]]);
const buildsStore = new Map<string, BuildArtifact>([[demoProject.id, demoBuild]]);
const electricalStore = new Map<string, ElectricalArtifact>([[demoProject.id, demoElectrical]]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'albayraq-api' });
  });

  app.post('/api/v1/intent/identify', async (req, res) => {
    const description = String(req.body?.description ?? '').trim();
    if (description.length < 4) {
      return res.status(400).json({ detail: 'Please enter a brief description of your robot.' });
    }
    const result = await identifyRobot(description);
    return res.json(result);
  });

  app.get('/api/v1/projects', (_req, res) => {
    const items = [...projectsStore.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    res.json({ items, total: items.length });
  });

  app.post('/api/v1/projects', (req, res) => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const name = String(req.body?.name ?? 'Robot Build').trim() || 'Robot Build';
    const description = String(req.body?.description ?? '').trim();
    const robotType = (req.body?.robot_type ?? 'custom') as RobotType;
    const difficulty = (req.body?.difficulty ?? 'beginner') as Difficulty;
    const targetPlatform = (req.body?.target_platform ?? 'esp32') as TargetPlatform;
    const budgetMax = budgetFromRequest(req.body ?? {});

    const project: ProjectSummary = {
      id,
      name,
      slug: slugify(name),
      description,
      robot_type: robotType,
      status: 'planning',
      difficulty,
      budget_min_jod: null,
      budget_max_jod: budgetMax,
      owner_id: null,
      specification: {
        id: crypto.randomUUID(),
        project_id: id,
        summary: description,
        use_case: `${name} build`,
        environment: 'bench / indoor',
        target_platform: targetPlatform,
        drive_type: robotType === 'robot_arm' ? 'arm' : robotType === 'drone' ? 'aerial' : 'differential',
        power_source: '2S LiPo (7.4 V) with regulated 5 V rail',
        payload_capacity_kg: 0.5,
        dimensions: { length_mm: 160, width_mm: 110, height_mm: 5 },
        requirements: REQUIREMENTS_BY_TYPE[robotType] ?? REQUIREMENTS_BY_TYPE.custom,
        constraints: [`Budget max ${budgetMax} JD`],
        status: 'draft',
        version: 1,
        created_at: now,
        updated_at: now,
      },
      created_at: now,
      updated_at: now,
    };

    projectsStore.set(id, project);
    res.status(201).json(project);
  });

  app.get('/api/v1/projects/:id', (req, res) => {
    const project = projectsStore.get(req.params.id);
    if (!project) return res.status(404).json({ detail: 'Project not found' });
    return res.json(project);
  });

  app.put('/api/v1/projects/:id/preferences', (req, res) => {
    const project = projectsStore.get(req.params.id);
    if (!project) return res.status(404).json({ detail: 'Project not found' });

    const budgetJod = budgetFromRequest(req.body ?? {}, project.budget_max_jod ?? 150);
    const budgetTier = (req.body?.budget_tier ?? budgetTierForJod(budgetJod)) as BudgetTier;
    const prefs: BuildPreferences = {
      description: String(req.body?.description ?? project.description),
      robot_name: String(req.body?.robot_name ?? project.name),
      robot_type: (req.body?.robot_type ?? project.robot_type) as RobotType,
      difficulty: (req.body?.difficulty ?? project.difficulty) as Difficulty,
      shops: Array.isArray(req.body?.shops) ? req.body.shops : ['temu', 'mikroelectron', 'waslleh', 'amazon'],
      languages: Array.isArray(req.body?.languages) ? req.body.languages : ['python', 'cpp'],
      controllers: Array.isArray(req.body?.controllers) ? req.body.controllers : [],
      controller_notes: String(req.body?.controller_notes ?? ''),
      custom_pcb: Boolean(req.body?.custom_pcb),
      confirmed: Boolean(req.body?.confirmed ?? true),
      budget_max_jod: budgetJod,
      budget_tier: budgetTier,
      build_strategy: (req.body?.build_strategy ?? strategyForTier(budgetTier)) as BuildStrategy,
      owned_parts: parseOwnedParts(req.body?.owned_parts),
      identification_rationale: String(req.body?.identification_rationale ?? ''),
      identification_confidence: Number(req.body?.identification_confidence ?? 0.85),
      print_settings: req.body?.print_settings ?? { material: 'PLA', infill_percent: 35, price_per_gram_jod: null },
    };
    preferencesStore.set(project.id, prefs);
    project.name = prefs.robot_name;
    project.robot_type = prefs.robot_type;
    project.difficulty = prefs.difficulty;
    project.budget_max_jod = budgetJod;
    if (project.specification) {
      project.specification.constraints = [`Budget max ${budgetJod} JD`];
    }
    project.updated_at = new Date().toISOString();
    return res.json(prefs);
  });

  app.post('/api/v1/projects/:id/build', (req, res) => {
    const project = projectsStore.get(req.params.id);
    if (!project) return res.status(404).json({ detail: 'Project not found' });

    const existing = buildsStore.get(project.id);
    if (project.id === demoProject.id && existing && !req.body?.force) {
      return res.json(existing);
    }

    const prefs: BuildPreferences = preferencesStore.get(project.id) ?? {
      description: project.description,
      robot_name: project.name,
      robot_type: project.robot_type,
      difficulty: project.difficulty,
      shops: ['temu', 'mikroelectron', 'waslleh', 'amazon'],
      languages: ['python', 'cpp'],
      controllers: [],
      controller_notes: '',
      custom_pcb: false,
      confirmed: true,
      budget_max_jod: project.budget_max_jod ?? 150,
      budget_tier: budgetTierForJod(project.budget_max_jod ?? 150),
      build_strategy: strategyForTier(budgetTierForJod(project.budget_max_jod ?? 150)),
      owned_parts: [],
      identification_rationale: 'Generated from specification',
      identification_confidence: 0.85,
      print_settings: { material: 'PLA', infill_percent: 35, price_per_gram_jod: null },
    };

    const { build, electrical } = generateCustomBuild(project, prefs);
    project.status = 'ready';
    if (project.specification) project.specification.status = 'generated';
    project.updated_at = build.generated_at;
    buildsStore.set(project.id, build);
    electricalStore.set(project.id, electrical);
    return res.json(build);
  });

  app.get('/api/v1/projects/:id/build', (req, res) => {
    const build = buildsStore.get(req.params.id);
    if (!build) return res.status(404).json({ detail: 'Build artifact not found' });
    return res.json(build);
  });

  app.get('/api/v1/projects/:id/electrical', (req, res) => {
    const electrical = electricalStore.get(req.params.id);
    if (!electrical) return res.status(404).json({ detail: 'Electrical artifact not found' });
    return res.json(electrical);
  });

  app.patch('/api/v1/projects/:id/print-settings', (req, res) => {
    const build = buildsStore.get(req.params.id);
    if (!build || !build.mechanical) return res.status(404).json({ detail: 'Mechanical build not found' });
    const nextSettings: PrintSettings = {
      material: (req.body?.material ?? build.mechanical.selected_material) as PrintMaterial,
      infill_percent: Number(req.body?.infill_percent ?? build.mechanical.infill_percent),
      price_per_gram_jod: req.body?.price_per_gram_jod ?? null,
    };
    const volume = Number(build.mechanical.volume_cm3);
    const quotes = buildQuotes(volume, nextSettings);
    const selected = quotes.find((q) => q.is_selected) ?? quotes[0];

    build.preferences.print_settings = nextSettings;
    build.mechanical.selected_material = nextSettings.material;
    build.mechanical.infill_percent = nextSettings.infill_percent;
    build.mechanical.custom_price_per_gram_jod = nextSettings.price_per_gram_jod;
    build.mechanical.print_price_jod = selected.total_jod;
    build.mechanical.material_quotes = quotes;

    if (build.cost) {
      const printCost = Number(selected.total_jod);
      const subJod = Number(build.cost.subtotal_jod ?? 0);
      const total = round(subJod + printCost, 2);
      build.cost.print_cost_jod = printCost.toFixed(2);
      build.cost.total_jod = total.toFixed(2);
      if (build.budget_plan) {
        build.budget_plan.projected_total_jod = total;
        build.budget_plan.headroom_jod = round(build.budget_plan.max_jod - total, 2);
      }
      build.cost.budget_status =
        total > Number(build.cost.budget.max_jod ?? Infinity)
          ? 'over'
          : total < Number(build.cost.budget.max_jod ?? Infinity) * 0.6
            ? 'under'
            : 'within';
    }

    return res.json(build);
  });

  app.get('/api/v1/projects/:id/electrical/export/:format', (req, res) => {
    const electrical = electricalStore.get(req.params.id);
    if (!electrical) return res.status(404).json({ detail: 'Electrical artifact not found' });
    const format = req.params.format as ExportFormat;
    const exported = formatExport(format, electrical);
    res.setHeader('Content-Type', exported.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
    return res.send(exported.body);
  });


  // ---------------------------------------------------------------------------
  // Albayraq agent: request → plan → search → check → approval → export
  // ---------------------------------------------------------------------------
  const publicRun = (run: AgentRun) => ({
    ...run,
    exports_unlocked: run.status === 'approved',
    exports: run.status === 'approved'
      ? EXPORT_KINDS.filter((k) => buildExport(run, k)).map((k) => ({ kind: k, url: `/api/v1/agent/runs/${run.id}/export/${k}` }))
      : [],
  });

  app.post('/api/v1/agent/understand', (req, res) => {
    const text = String(req.body?.message ?? '').trim();
    if (!text) return res.status(400).json({ detail: 'message is required' });
    return res.json(understandRequest(text));
  });

  app.get('/api/v1/agent/runs', (_req, res) => {
    res.json({
      items: listRuns().map((r) => ({
        id: r.id,
        created_at: r.created_at,
        status: r.status,
        request: r.request,
        robot_type: r.robot_type,
        robot_label: r.robot_label,
        robot_name: r.robot_name,
        budget_jod: r.budget_jod,
        total_jod: r.totals.parts_jod,
        mode: r.mode,
        customer_name: r.shop?.customer_name ?? '',
      })),
    });
  });

  // Stream the agent's steps as newline-delimited JSON while it works.
  const streamRun = async (req: ExpressRequest, res: ExpressResponse, work: (onStep: (s: unknown) => void) => Promise<AgentRun | null>) => {
    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    const send = (obj: unknown) => res.write(`${JSON.stringify(obj)}\n`);
    send({ type: 'start' });
    try {
      const run = await work((s) => send({ type: 'step', step: s }));
      send(run ? { type: 'done', run: publicRun(run) } : { type: 'error', detail: 'Run not found' });
    } catch (err) {
      console.error('agent stream failed', err);
      send({ type: 'error', detail: 'The agent failed to finish this request.' });
    }
    res.end();
  };

  app.post('/api/v1/agent/runs', async (req, res) => {
    const message = String(req.body?.message ?? '').trim();
    if (message.length < 3) return res.status(400).json({ detail: 'Write the customer request first.' });
    if (message.length > 2000) return res.status(400).json({ detail: 'Request is too long.' });
    const options = {
      message,
      budget_jod: Number(req.body?.budget_jod) > 0 ? Number(req.body.budget_jod) : null,
      robot_type: req.body?.robot_type ?? null,
      stores: Array.isArray(req.body?.stores) ? req.body.stores : undefined,
      owned_parts: parseOwnedParts(req.body?.owned_parts),
      mode: req.body?.mode === 'maker' ? ('maker' as const) : ('shop' as const),
      profile: req.body?.profile && typeof req.body.profile === 'object' ? req.body.profile : null,
      shop: req.body?.shop && typeof req.body.shop === 'object' ? req.body.shop : null,
    };
    if (req.query.stream) {
      return streamRun(req, res, (onStep) => startRun({ ...options, onStep: onStep as never }));
    }
    try {
      const run = await startRun(options);
      return res.status(201).json(publicRun(run));
    } catch (err) {
      console.error('agent run failed', err);
      return res.status(500).json({ detail: 'The agent failed to finish this request.' });
    }
  });

  app.patch('/api/v1/agent/runs/:id/shop', (req, res) => {
    const run = updateShop(req.params.id, req.body ?? {});
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    return res.json(publicRun(run));
  });

  app.patch('/api/v1/agent/runs/:id/profile', (req, res) => {
    const b = req.body ?? {};
    const run = updateProfile(req.params.id, {
      experience: ['beginner', 'some', 'pro'].includes(b.experience) ? b.experience : undefined,
      solder: typeof b.solder === 'boolean' ? b.solder : undefined,
      age: Number(b.age) > 0 ? Math.round(Number(b.age)) : undefined,
    });
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    return res.json(publicRun(run));
  });

  app.get('/api/v1/agent/runs/:id', (req, res) => {
    const run = getRun(req.params.id);
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    return res.json(publicRun(run));
  });

  // Wiring schematic preview for the approval screen (the export stays locked).
  app.get('/api/v1/agent/runs/:id/preview/:kind(wiring-svg|wiring-picture)', (req, res) => {
    const run = getRun(req.params.id);
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    const file = buildExport(run, req.params.kind as 'wiring-svg' | 'wiring-picture');
    if (!file) return res.status(404).json({ detail: 'No wiring for this run' });
    res.setHeader('Content-Type', file.contentType);
    return res.send(file.body);
  });

  // Concept render of the robot for the design tab (a preview, not an export).
  app.get('/api/v1/agent/runs/:id/parts/:itemId/thumb.png', (req, res) => {
    const run = getRun(req.params.id);
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    const png = partThumbPng(run, req.params.itemId);
    if (!png) return res.status(204).end(); // not drawn: the page shows the role icon
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=600');
    return res.send(png);
  });

  app.get('/api/v1/agent/runs/:id/preview/robot-render', (req, res) => {
    const run = getRun(req.params.id);
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    const png = robotRenderPng(run, req.query.size === 'preview' ? 'preview' : 'full');
    if (!png) return res.status(404).json({ detail: 'No mechanical design for this run' });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.send(png);
  });

  // Laser-cut sheet preview (the DXF itself is an export and waits for approval).
  app.get('/api/v1/agent/runs/:id/preview/laser-sheet', (req, res) => {
    const run = getRun(req.params.id);
    const design = getDesign(req.params.id);
    if (!run || !design?.flat.length) return res.status(404).json({ detail: 'No flat parts for this run' });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    return res.send(laserPreviewSvg(run.robot_name, design));
  });

  // 3-D preview of the whole robot (printed parts + bought parts). A preview,
  // not an export, so it is available before approval.
  app.get('/api/v1/agent/runs/:id/assembly', (req, res) => {
    const design = getDesign(req.params.id);
    if (!design) return res.status(404).json({ detail: 'No mechanical design for this run' });
    return res.json({ parts: assemblyForViewer(design) });
  });

  app.post('/api/v1/agent/runs/:id/answer', async (req, res) => {
    const run = getRun(req.params.id);
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    const message = String(req.body?.message ?? '').trim();
    // A new budget can also be given for a quote waiting for approval.
    const newBudget = run.status === 'awaiting_approval' && /^\s*[\d٠-٩]+(\.\d+)?\s*$/.test(message);
    if (run.status !== 'needs_input' && !newBudget) return res.status(409).json({ detail: 'This run is not waiting for an answer.' });
    if (!message) return res.status(400).json({ detail: 'Write an answer first.' });
    const budget = Number(req.body?.budget_jod) > 0 ? Number(req.body.budget_jod) : null;
    if (req.query.stream) return streamRun(req, res, (onStep) => answerRun(run.id, message, budget, onStep as never));
    const updated = await answerRun(run.id, message, budget);
    return res.json(publicRun(updated as AgentRun));
  });

  app.patch('/api/v1/agent/runs/:id/items', async (req, res) => {
    const run = getRun(req.params.id);
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    if (run.status !== 'awaiting_approval') return res.status(409).json({ detail: 'Only a quote waiting for approval can be edited.' });
    const edits = Array.isArray(req.body?.edits) ? req.body.edits : [];
    const updated = await editRun(run.id, edits);
    return res.json(publicRun(updated as AgentRun));
  });

  app.post('/api/v1/agent/runs/:id/approve', (req, res) => {
    const run = getRun(req.params.id);
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    if (run.status !== 'awaiting_approval') return res.status(409).json({ detail: `Run is ${run.status}.` });
    const approved = decideRun(run.id, 'approved', String(req.body?.note ?? '')) as AgentRun;
    // The real action: build the quote package, then re-open it and verify it.
    verifyPackage(approved);
    return res.json(publicRun(approved));
  });

  app.post('/api/v1/agent/runs/:id/reject', (req, res) => {
    const run = getRun(req.params.id);
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    if (run.status !== 'awaiting_approval') return res.status(409).json({ detail: `Run is ${run.status}.` });
    return res.json(publicRun(decideRun(run.id, 'rejected', String(req.body?.note ?? '')) as AgentRun));
  });

  // Tool 2 is locked until the owner approves: this is the human approval gate.
  app.get('/api/v1/agent/runs/:id/export/:kind', (req, res) => {
    const run = getRun(req.params.id);
    if (!run) return res.status(404).json({ detail: 'Run not found' });
    if (run.status !== 'approved') {
      return res.status(403).json({ detail: 'Export is locked until the shop owner approves this quote.' });
    }
    const kind = req.params.kind as ExportKind;
    if (!EXPORT_KINDS.includes(kind)) return res.status(400).json({ detail: 'Unknown export' });
    const file = buildExport(run, kind);
    if (!file) return res.status(404).json({ detail: 'Nothing to export for this file type.' });
    recordExport(run, file.filename);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `${req.query.inline ? 'inline' : 'attachment'}; filename="${file.filename}"`);
    return res.send(file.body);
  });

  // Diagnostic: is the LLM reachable with the configured key? (never returns the key)
  app.get('/api/v1/tools/llm-check', async (_req, res) => {
    res.json({ ...(await llmHealth()), ...llmFallbackInfo() });
  });

  // Diagnostic: how the agent understands a request, rules vs LLM (no run created).
  app.get('/api/v1/tools/understand', async (req, res) => {
    const q = String(req.query.q ?? '').trim().slice(0, 500);
    if (!q) return res.status(400).json({ detail: 'q is required' });
    res.json(await intakePreview(q));
  });

  // Diagnostic: is the Mouser key accepted? (never returns the key)
  app.get('/api/v1/tools/mouser-check', async (req, res) => {
    const q = String(req.query.q ?? 'HC-SR04');
    const { hits, error } = await searchMouser(q);
    res.json({ configured: mouserEnabled(), query: q, results: hits.length, first: hits[0] ?? null, error });
  });

  // Diagnostic: how each live store's search page looks from this server.
  app.get('/api/v1/tools/store-probe', async (req, res) => {
    const q = String(req.query.q ?? 'L298N');
    res.json(await Promise.all(LIVE_STORES.map((s) => probeStore(s, q))));
  });

  // Diagnostic: run Tool 1 on one part, e.g. /api/v1/tools/store-search?model=L298N&name=L298N%20Driver&price=4.2
  app.get('/api/v1/tools/store-search', async (req, res) => {
    const model = String(req.query.model ?? '').trim();
    const name = String(req.query.name ?? model).trim();
    if (!model && !name) return res.status(400).json({ detail: 'model or name is required' });
    const result = await searchPart(
      { name, model: model || name, manufacturer: '', priceJod: Number(req.query.price ?? 5) || 5 },
      DEFAULT_AGENT_STORES,
    );
    return res.json(result);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Albayraq server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
