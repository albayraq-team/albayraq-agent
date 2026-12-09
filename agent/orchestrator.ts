// The Albayraq quoting agent.
//
// Goal → plan → search & compare (Tool 1) → check & design (engine) →
// STOP for the owner's approval → export (Tool 2, only after approval).
//
// Every decision is written to a trace so the shop owner (and the judges) can
// see what the agent decided, based on what, and which tool returned what.

import { buildGuide, mergeProfile, profileFromText, EMPTY_PROFILE, type BuildGuide, type BuilderProfile, type Mode } from './buildguide.ts';
import crypto from 'node:crypto';
import { catalogForRole, planParts, round, upgradeOrderFor } from '../src/lib/planner.ts';
import {
  PART_CATALOG,
  ROBOT_BLUEPRINTS,
  budgetTierForJod,
  budgetTierMeta,
  robotBlueprint,
  type CatalogPart,
} from '../src/lib/robotics.ts';
import type { OwnedPart, RobotType, StoreName } from '../src/types.ts';
import { robotLabel, roleLabel } from '../src/lib/labels.ts';
import { generateCode, type CodeFile } from './codegen.ts';
import { buildToolchain } from './libraries.ts';
import { designMechanical, type MechanicalDesign } from './mechanical.ts';
import { layoutSheet } from './cad.ts';
import { buildWiring, runChecks, type Check, type QuoteItem, type Wiring } from './engine.ts';
import { wiringGuide, type NumberedWire, type WiringStep } from './wiringview.ts';
import { DEFAULT_AGENT_STORES, LIVE_STORES, pickOffer, searchPart } from './stores.ts';
import { CONTROLLERS, PERIPHERALS, guessSpec } from './specs.ts';
import { renderAssemblyPng } from './raster.ts';
import { ALARM_SENSORS, FUNCTIONS, MEASURE_SENSORS, NOT_ELECTRONICS_AR, NOT_ELECTRONICS_EN, OUTPUT_ROLES, REFUSED_AR, REFUSED_EN, understandRequest, type Understanding } from './understand.ts';

export type RunStatus = 'needs_input' | 'awaiting_approval' | 'approved' | 'rejected';

export interface TraceStep {
  step: 'understand' | 'plan' | 'search' | 'check' | 'fix' | 'approval' | 'export' | 'edit';
  title_en: string;
  title_ar: string;
  decided_en: string;
  decided_ar: string;
  based_on: string;
  tool: string | null;
  output: string;
  ms: number;
  at: string;
}

export interface AgentRun {
  id: string;
  created_at: string;
  updated_at: string;
  status: RunStatus;
  engine: 'gemini+rules' | 'fallback+rules' | 'rules';
  messages: Array<{ from: 'owner' | 'agent'; text: string; text_en?: string; at: string }>;
  request: string;
  understanding: Understanding;
  question_ar: string | null;
  question_en: string | null;
  robot_type: RobotType | null;
  robot_label: string | null;
  robot_name: string;
  budget_jod: number | null;
  budget_tier: string | null;
  stores: StoreName[];
  subsystems: Array<{ role: string; quantity: number; budget_share_jod: number }>;
  items: QuoteItem[];
  /** Wireless features the project uses. They come with the controller, never as a separate part. */
  features: WirelessFeature[];
  removed: QuoteItem[];
  alternatives: Record<string, Array<{ model: string; name: string; tier: string; catalog_price_jod: number }>>;
  checks: Check[];
  totals: { parts_jod: number; budget_jod: number; headroom_jod: number; live_priced: number; estimated: number; owned: number };
  wiring: Wiring | null;
  wiring_guide: { wires: NumberedWire[]; steps: WiringStep[] } | null;
  code: CodeFile | null;
  mechanical: {
    family: MechanicalDesign['family'];
    plate: MechanicalDesign['plate'];
    ground_clearance_mm: number;
    printed: Array<{ name: string; name_ar: string; volume_cm3: number }>;
    print: MechanicalDesign['print'];
    notes_en: string[];
    notes_ar: string[];
    /** Laser-cut kit: the same flat pieces, laid out on one sheet. */
    laser: { sheet_w: number; sheet_h: number; fits_bed: boolean; pieces: number; parts: Array<{ name: string; name_ar: string; quantity: number }> } | null;
    /** Engineering checks on the design: printable mesh, bed fit, holes, balance, climbing, sensor heights. */
    checks: MechanicalDesign['checks'];
    analysis: MechanicalDesign['analysis'];
  } | null;
  trace: TraceStep[];
  summary_ar: string;
  summary_en: string;
  approval: { decision: 'approved' | 'rejected'; at: string; note: string } | null;
  /** shop: the owner quotes a customer. maker: someone building it themselves. */
  mode: Mode;
  profile: BuilderProfile;
  shop: ShopInfo | null;
  build_guide: BuildGuide | null;
}

export interface ShopInfo {
  shop_name: string;
  shop_phone: string;
  customer_name: string;
  labor_jod: number;
  margin_pct: number;
  valid_days: number;
}

export function customerQuote(run: AgentRun) {
  const parts = run.totals.parts_jod;
  const margin = Math.round(parts * ((run.shop?.margin_pct ?? 0) / 100) * 100) / 100;
  const labor = Math.round((run.shop?.labor_jod ?? 0) * 100) / 100;
  return { parts_jod: parts, margin_jod: margin, labor_jod: labor, total_jod: Math.round((parts + margin + labor) * 100) / 100 };
}

function cleanShop(input: Partial<ShopInfo> | null | undefined, base: ShopInfo | null): ShopInfo | null {
  if (!input && !base) return null;
  const num = (v: unknown, d: number, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : d;
  };
  const str = (v: unknown, d: string, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : d);
  const b = base ?? { shop_name: '', shop_phone: '', customer_name: '', labor_jod: 0, margin_pct: 0, valid_days: 7 };
  return {
    shop_name: str(input?.shop_name, b.shop_name, 80),
    shop_phone: str(input?.shop_phone, b.shop_phone, 20).replace(/[^\d+]/g, ''),
    customer_name: str(input?.customer_name, b.customer_name, 80),
    labor_jod: num(input?.labor_jod, b.labor_jod, 1000),
    margin_pct: num(input?.margin_pct, b.margin_pct, 200),
    valid_days: Math.round(num(input?.valid_days, b.valid_days, 90)) || 7,
  };
}

const runs = new Map<string, AgentRun>();
const designs = new Map<string, MechanicalDesign>();

export function getDesign(id: string): MechanicalDesign | undefined {
  return designs.get(id);
}
const MAX_RUNS = 200;

export function getRun(id: string): AgentRun | undefined {
  return runs.get(id);
}

export function listRuns(): AgentRun[] {
  return [...runs.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function saveRun(run: AgentRun) {
  run.updated_at = new Date().toISOString();
  runs.set(run.id, run);
  if (runs.size > MAX_RUNS) {
    const oldest = listRuns().at(-1);
    if (oldest) {
      runs.delete(oldest.id);
      designs.delete(oldest.id);
    }
  }
}

// Live listeners: the API streams each step to the browser as it happens.
const listeners = new Map<string, (s: TraceStep) => void>();

function step(run: AgentRun, s: Omit<TraceStep, 'at' | 'ms'>, started: number) {
  const entry = { ...s, ms: Date.now() - started, at: new Date().toISOString() };
  run.trace.push(entry);
  try {
    listeners.get(run.id)?.(entry);
  } catch {
    // a closed stream must never break the agent
  }
}

// ---------------------------------------------------------------------------
// Optional LLM understanding (Gemini). The rules engine always runs; Gemini
// only fills gaps when the rules could not classify the request.
// ---------------------------------------------------------------------------

function geminiKey(): string | null {
  const key = process.env.GEMINI_API_KEY;
  return key && key !== 'MY_GEMINI_API_KEY' && key.trim().length >= 10 ? key : null;
}

// Preferred model first; Google retires model names for new accounts, so the
// agent walks this list once and remembers the first one that answers.
const MODEL_CANDIDATES = [
  ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
];
let activeModel: string | null = null;
export let LLM_MODEL = MODEL_CANDIDATES[0];

/** Generation config that suits the model family (Gemini 3 has no thinking budget). */
function modelConfig(model: string): Record<string, unknown> {
  return model.startsWith('gemini-2.5') ? { thinkingConfig: { thinkingBudget: 0 } } : {};
}

const modelGone = (msg: string) => /no longer available|not found|is not supported|404/i.test(msg);

/**
 * Google keys come as "AIza…" (Gemini API) or "AQ.…". AI Studio now issues
 * "AQ." keys for the Gemini API too, while Vertex AI express keys share the
 * prefix. Try the Gemini API first, then Vertex, and remember what worked.
 */
let keyMode: 'gemini' | 'vertex' | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function geminiClient(GoogleGenAI: any, key: string, mode: 'gemini' | 'vertex' = keyMode ?? 'gemini') {
  return mode === 'vertex' ? new GoogleGenAI({ vertexai: true, apiKey: key }) : new GoogleGenAI({ apiKey: key });
}

/** Run a Gemini call across key routes and models until one answers. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function withGemini<T>(key: string, fn: (ai: any, model: string) => Promise<T>): Promise<T> {
  const { GoogleGenAI } = await import('@google/genai');
  const modes: Array<'gemini' | 'vertex'> = keyMode ? [keyMode] : key.startsWith('AQ.') ? ['gemini', 'vertex'] : ['gemini'];
  const models = activeModel ? [activeModel] : MODEL_CANDIDATES;
  const errors: string[] = [];
  for (const mode of modes) {
    const ai = geminiClient(GoogleGenAI, key, mode);
    for (const model of models) {
      try {
        const result = await fn(ai, model);
        keyMode = mode;
        activeModel = model;
        LLM_MODEL = model;
        return result;
      } catch (err) {
        const msg = (err instanceof Error ? err.message : String(err)).slice(0, 220);
        errors.push(`[${mode} ${model}] ${msg}`);
        if (!modelGone(msg)) break; // auth/billing problems: other models won't help on this route
      }
    }
  }
  throw new Error(errors.join(' || '));
}

let lastLlmError: string | null = null;

/** Diagnostic: how the rules and the LLM each read a request (no run is created). */
export async function intakePreview(text: string) {
  const started = Date.now();
  const rules = understandRequest(text);
  const llm = await geminiUnderstand(text);
  return {
    rules: { robot_type: rules.robot_type, budget_jod: rules.budget_jod, extra_roles: rules.extra_roles, out_of_scope: rules.out_of_scope, missing: rules.missing },
    llm,
    model: llm ? activeModel : null,
    llm_error: llm ? null : lastLlmError,
    ms: Date.now() - started,
  };
}

/** Diagnostic: one tiny call to the LLM, reporting success without exposing the key. */
export function llmFallbackInfo() {
  return {
    fallback_configured: Boolean(process.env.LLM_FALLBACK_KEY && process.env.LLM_FALLBACK_KEY.trim().length >= 10),
    fallback_model: process.env.LLM_FALLBACK_MODEL || 'llama-3.3-70b-versatile',
    gemini_paused: Date.now() < geminiPausedUntil,
    cached_answers: intakeCache.size,
  };
}

export async function llmHealth(): Promise<{ configured: boolean; key_kind: string | null; model: string; ok: boolean; ms: number; error: string | null; last_error: string | null }> {
  const key = geminiKey();
  const kind = key ? (key.startsWith('AQ.') ? 'AQ-key' : 'AIza-key') : null;
  if (!key) return { configured: false, key_kind: null, model: LLM_MODEL, ok: false, ms: 0, error: 'GEMINI_API_KEY not set', last_error: lastLlmError };
  const started = Date.now();
  try {
    const r = await withGemini<{ text?: string }>(key, (ai, model) => ai.models.generateContent({ model, contents: 'Reply with the single word: ok', config: { temperature: 0, ...modelConfig(model) } }));
    const text = String(r?.text ?? '').trim().toLowerCase();
    return { configured: true, key_kind: `${kind} via ${keyMode ?? '?'}`, model: activeModel ?? LLM_MODEL, ok: text.includes('ok'), ms: Date.now() - started, error: text.includes('ok') ? null : `unexpected reply: ${text.slice(0, 60)}`, last_error: lastLlmError };
  } catch (err) {
    return { configured: true, key_kind: kind, model: LLM_MODEL, ok: false, ms: Date.now() - started, error: (err instanceof Error ? err.message : String(err)).slice(0, 1500), last_error: lastLlmError };
  }
}
const EXTRA_ROLE_OPTIONS = [...new Set(['pump', 'servo', 'camera', 'gripper', 'flame_sensor', 'distance_sensor', 'line_sensor', 'imu', 'telemetry', 'encoders', ...FUNCTIONS.map((f) => f.role)])];

interface LlmIntake {
  in_scope: boolean;
  /** Harmful or illegal device: refuse. */
  refuse: boolean;
  portable: boolean;
  mains: boolean;
  named_parts: Array<{ name: string; iface: string; supply_v: number; price_jod: number; purpose: string }>;
  robot_type: RobotType | null;
  budget_jod: number | null;
  extra_roles: string[];
  bluetooth: boolean;
  reasoning: string;
}

/**
 * LLM intake (Gemini). Reads any request, including ones the rules have never
 * seen, and maps it to the closest archetype plus extra subsystems. The
 * deterministic engine still does every number, price and check.
 */
function intakePrompt(text: string): string {
  const types = ROBOT_BLUEPRINTS.map((b) => `${b.value} (${b.label})`);
  return `You are the intake step of a quoting agent used by electronics shops in Jordan.
A shop owner (typing a customer's request) or a student/hobbyist/parent typed a request, often in Jordanian Arabic. The agent builds ANY electronics project: robots, and also sensing, alarm, IoT, smart-home, access-control, health, farming and measurement projects. Decide:
- in_scope: be generous. True for anything that could be built with electronics, a microcontroller, motors or sensors, however unusual (an e-bike conversion, a CNC, a smart mirror, a toy, a farm sensor). False only when the request is not something to build at all (buy a laptop, a recipe, a football question).
- refuse: true only if the device is meant to hurt people or is illegal (signal jammer, stun gun, explosive trigger, card skimmer, hidden spying device). Then the agent declines.
- robot_type: a robot archetype from the list when the project moves (drives, walks, flies, swims, has an arm); "smart_device" for every project that does not move around (alarms, sensors, meters, locks, smart home, weather stations, IoT); "custom" for a moving robot with no archetype. List: ${types.join(', ')}.
- budget_jod: the maximum budget in Jordanian dinars (1 USD = 0.709 JOD), or 0 if no budget is stated. Never invent a budget.
- extra_roles: every function part the project needs beyond the archetype, chosen only from: ${EXTRA_ROLE_OPTIONS.join(', ')}. For smart_device list all of them (what it senses, how it tells people, what it switches or moves).
- bluetooth: true if it must be controlled from a phone over Bluetooth.
- portable: true if handheld, wearable or battery powered.
- mains: true if it switches 220 V appliances (lamps, heaters, air conditioners).
- named_parts: never leave a project without the parts it needs. List the specific modules the request names, or clearly needs, that the role list does not cover (for example an SCD30 CO2 sensor, an MLX90614 infrared thermometer, an HC-12 radio). For each: the common module name, its interface (i2c, uart, spi, analog, digital_in, digital_out, pwm or unknown), its supply voltage, a typical Jordan shop price in JOD, and its purpose in a few words. Empty when everything fits the role list.
- reasoning: one short English sentence explaining the mapping.
Examples: "بدي روبوت متبع خط بأقل من 60 دينار" -> line_follower, 60. "بدي سيارة بتتحكم فيها من التلفون، ميزانيتي 40" -> rc_car, 40, bluetooth. "robot that waters plants, 70 JD" -> custom, 70, [pump]. "بدي مشروع حساس غاز بيطلق انذار" -> smart_device, 0, [gas_sensor, buzzer]. "باب بيفتح ببصمة بـ 40 دينار" -> smart_device, 40, [fingerprint, lock, relay]. "محطة طقس بتبعت على التلفون" -> smart_device, 0, [temp_sensor, wifi, display]. "ري ذكي للحديقة" -> smart_device, 0, [soil_sensor, pump, relay]. "جهاز تشويش على الشبكة" -> refuse.
Request: """${text.slice(0, 800)}"""`;
}

/** Turns the model's JSON into the intake, clamping every field. */
function parseIntake(raw: string): LlmIntake | null {
  const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')) as Record<string, unknown>;
  const type = String(parsed.robot_type ?? '');
  return {
    in_scope: parsed.in_scope !== false,
    refuse: parsed.refuse === true,
    portable: parsed.portable === true,
    mains: parsed.mains === true,
    named_parts: Array.isArray(parsed.named_parts)
      ? (parsed.named_parts as Array<Record<string, unknown>>).slice(0, 4).map((p) => ({
          name: String(p.name ?? '').slice(0, 60),
          iface: String(p.iface ?? 'unknown'),
          supply_v: Number(p.supply_v) || 0,
          price_jod: Math.min(200, Math.max(0, Number(p.price_jod) || 0)),
          purpose: String(p.purpose ?? '').slice(0, 80),
        })).filter((p) => p.name)
      : [],
    robot_type: ROBOT_BLUEPRINTS.some((b) => b.value === type) ? (type as RobotType) : null,
    budget_jod: Number(parsed.budget_jod) > 0 ? Math.round(Number(parsed.budget_jod)) : null,
    extra_roles: Array.isArray(parsed.extra_roles) ? (parsed.extra_roles as string[]).filter((r) => EXTRA_ROLE_OPTIONS.includes(r)) : [],
    bluetooth: Boolean(parsed.bluetooth),
    reasoning: String(parsed.reasoning ?? '').slice(0, 300),
  };
}

// ---- Reliability: retry, remember answers, pause a failing model ----------
const intakeCache = new Map<string, { r: LlmIntake; engine: 'gemini' | 'fallback' }>();
let geminiPausedUntil = 0;
let geminiFailures = 0;
export let lastIntakeEngine: 'gemini' | 'fallback' | null = null;

const transient = (msg: string) => /timeout|429|500|502|503|504|overloaded|unavailable|ECONNRESET|fetch failed|network|deadline|RESOURCE_EXHAUSTED/i.test(msg);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function geminiOnce(text: string, key: string): Promise<LlmIntake | null> {
  const { Type } = await import('@google/genai');
  const prompt = intakePrompt(text);
  const response = await Promise.race([
    withGemini<{ text?: string }>(key, (ai, model) => ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        temperature: 0,
        // Intake is a classification task: minimal thinking, lower cost and latency.
        ...modelConfig(model),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            in_scope: { type: Type.BOOLEAN },
            refuse: { type: Type.BOOLEAN },
            portable: { type: Type.BOOLEAN },
            mains: { type: Type.BOOLEAN },
            named_parts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  iface: { type: Type.STRING, enum: ['i2c', 'uart', 'spi', 'analog', 'digital_in', 'digital_out', 'pwm', 'unknown'] },
                  supply_v: { type: Type.NUMBER },
                  price_jod: { type: Type.NUMBER },
                  purpose: { type: Type.STRING },
                },
                required: ['name', 'iface', 'supply_v', 'price_jod', 'purpose'],
              },
            },
            robot_type: { type: Type.STRING, enum: ROBOT_BLUEPRINTS.map((b) => b.value) },
            budget_jod: { type: Type.NUMBER },
            extra_roles: { type: Type.ARRAY, items: { type: Type.STRING, enum: EXTRA_ROLE_OPTIONS } },
            bluetooth: { type: Type.BOOLEAN },
            reasoning: { type: Type.STRING },
          },
          required: ['in_scope', 'refuse', 'robot_type', 'budget_jod', 'extra_roles', 'bluetooth', 'portable', 'mains', 'reasoning'],
        },
      },
    })),
    new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 12000)),
  ]);
  if (!response || !('text' in response) || !response.text) return null;
  return parseIntake(response.text);
}

/**
 * Second model for when Gemini is down or rate-limited: any OpenAI-compatible
 * chat API (Groq by default; set LLM_FALLBACK_URL / LLM_FALLBACK_MODEL for
 * another), asked for the same JSON. Needs LLM_FALLBACK_KEY.
 */
async function fallbackOnce(text: string): Promise<LlmIntake | null> {
  const key = process.env.LLM_FALLBACK_KEY;
  if (!key || key.trim().length < 10) return null;
  const url = process.env.LLM_FALLBACK_URL || 'https://api.groq.com/openai/v1/chat/completions';
  const model = process.env.LLM_FALLBACK_MODEL || 'llama-3.3-70b-versatile';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Answer with one JSON object only, with exactly these keys: in_scope (boolean), refuse (boolean), robot_type (string), budget_jod (number), extra_roles (array of strings), bluetooth (boolean), portable (boolean), mains (boolean), named_parts (array of {name, iface, supply_v, price_jod, purpose}), reasoning (string).' },
          { role: 'user', content: intakePrompt(text) },
        ],
      }),
    });
    if (!res.ok) throw new Error(`fallback ${res.status}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    return content ? parseIntake(content) : null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * LLM intake. Reads any request, including ones the rules have never seen,
 * and maps it to the closest archetype plus extra subsystems. The
 * deterministic engine still does every number, price and check.
 *
 * Reliability: the same request is answered from memory; Gemini gets a
 * second try after a short wait on a temporary error (timeout, 429, 5xx);
 * after three failures in a row it is paused for a minute; meanwhile the
 * fallback model answers, and when no model answers the rules carry on alone.
 */
async function geminiUnderstand(text: string): Promise<LlmIntake | null> {
  const cacheKey = text.trim().toLowerCase();
  const hit = intakeCache.get(cacheKey);
  if (hit) {
    lastIntakeEngine = hit.engine;
    return hit.r;
  }
  const remember = (r: LlmIntake | null, engine: 'gemini' | 'fallback') => {
    if (r) {
      lastIntakeEngine = engine;
      if (intakeCache.size > 300) intakeCache.delete(intakeCache.keys().next().value!);
      intakeCache.set(cacheKey, { r, engine });
    }
    return r;
  };
  const key = geminiKey();
  if (key && Date.now() >= geminiPausedUntil) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const r = await geminiOnce(text, key);
        geminiFailures = 0;
        if (r) return remember(r, 'gemini');
        break;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        lastLlmError = msg.slice(0, 300);
        if (attempt === 0 && transient(msg)) {
          await sleep(700 + Math.random() * 500);
          continue;
        }
        break;
      }
    }
    geminiFailures += 1;
    if (geminiFailures >= 3) {
      geminiPausedUntil = Date.now() + 60_000;
      geminiFailures = 0;
    }
  }
  try {
    return remember(await fallbackOnce(text), 'fallback');
  } catch (err) {
    lastLlmError = `${lastLlmError ?? ''} | ${(err instanceof Error ? err.message : String(err)).slice(0, 200)}`;
    return null;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function catalogPart(model: string): CatalogPart | undefined {
  for (const list of Object.values(PART_CATALOG)) {
    const found = list.find((p) => p.model === model);
    if (found) return found;
  }
  return undefined;
}

function itemFromCatalog(part: CatalogPart, role: string, quantity: number): QuoteItem {
  return {
    id: crypto.randomUUID(),
    role,
    category: part.category,
    catalog_key: part.key,
    name: part.name,
    model: part.model,
    manufacturer: part.manufacturer,
    quantity,
    purchase_quantity: quantity,
    owned: false,
    tier: part.tier,
    specs: part.specs,
    notes: part.notes,
    unit_jod: part.priceJod,
    line_jod: round(part.priceJod * quantity, 2),
    offer: null,
    offers: [],
    price_source: 'estimate',
    // Only features built into another part are virtual; customer-owned parts stay on the list.
    ...(part.priceJod === 0 && part.manufacturer !== 'Already owned' && part.model !== 'OWNED' ? { virtual: true, purchase_quantity: 0 } : {}),
  };
}

function recomputeTotals(run: AgentRun) {
  for (const item of run.items) {
    item.line_jod = round(item.unit_jod * item.purchase_quantity, 2);
  }
  const parts = round(run.items.reduce((s, i) => s + i.line_jod, 0), 2);
  run.totals = {
    parts_jod: parts,
    budget_jod: run.budget_jod ?? 0,
    headroom_jod: round((run.budget_jod ?? 0) - parts, 2),
    live_priced: run.items.filter((i) => i.price_source === 'live').length,
    estimated: run.items.filter((i) => i.price_source === 'estimate' && !i.virtual).length,
    owned: run.items.filter((i) => i.owned).length,
  };
}

async function priceItem(item: QuoteItem, stores: StoreName[]) {
  if (item.virtual) {
    item.unit_jod = 0;
    item.offer = null;
    item.offers = [];
    return { live: 0, errors: [] as string[] };
  }
  if (item.owned || item.purchase_quantity === 0) {
    item.unit_jod = 0;
    item.price_source = 'owned';
    item.offer = null;
    item.offers = [];
    return { live: 0, errors: [] as string[] };
  }
  const part = catalogPart(item.model);
  if (part && part.priceJod === 0) {
    // Built into another part (Wi-Fi on the ESP32): nothing to buy.
    item.unit_jod = 0;
    item.price_source = 'estimate';
    item.offer = null;
    item.offers = [];
    return { live: 0, errors: [] as string[] };
  }
  const result = await searchPart(
    { name: item.name, model: item.model, manufacturer: item.manufacturer, priceJod: part?.priceJod ?? item.unit_jod },
    stores,
  );
  item.offers = result.offers.slice().sort((a, b) => Number(a.price_jod) - Number(b.price_jod));
  item.offer = pickOffer(result.offers);
  if (item.unverified) {
    const sheet = result.offers.map((o) => o.note?.match(/Datasheet: (\S+)/)?.[1]).find(Boolean);
    if (sheet) item.datasheet = sheet;
  }
  item.unit_jod = item.offer ? Number(item.offer.price_jod) : part?.priceJod ?? item.unit_jod;
  item.price_source = item.offer && !item.offer.is_estimate ? 'live' : 'estimate';
  return { live: result.live_hits, errors: result.errors };
}

async function mapLimit<T, R>(list: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (next < list.length) {
      const idx = next++;
      out[idx] = await fn(list[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

function alternativesFor(robotType: RobotType, items: QuoteItem[]) {
  const alts: AgentRun['alternatives'] = {};
  for (const item of items) {
    const list = PART_CATALOG[item.role] ?? [];
    alts[item.role] = list
      .filter((p) => p.model !== item.model)
      .slice(0, 6)
      .map((p) => ({ model: p.model, name: p.name, tier: p.tier, catalog_price_jod: p.priceJod }));
  }
  void robotType;
  return alts;
}

/** When the quote is over budget, find the smallest move to a global store that closes the gap. */
function suggestBudgetEscape(run: AgentRun) {
  const check = run.checks.find((c) => c.id === 'budget');
  if (!check || check.status !== 'fail' || !run.budget_jod) return;
  const over = round(run.totals.parts_jod - run.budget_jod, 2);
  const options = run.items
    .filter((i) => !i.owned && i.offer)
    .map((i) => {
      const cheapest = i.offers.slice().sort((a, b) => Number(a.price_jod) - Number(b.price_jod))[0];
      const saves = round((i.unit_jod - Number(cheapest?.price_jod ?? i.unit_jod)) * i.purchase_quantity, 2);
      return { item: i, offer: cheapest, saves };
    })
    .filter((o) => o.offer && o.saves > 0)
    .sort((a, b) => a.saves - b.saves);
  const enough = options.find((o) => o.saves >= over) ?? options.at(-1);
  if (!enough) return;
  check.detail_en += ` Over by ${over.toFixed(2)} JD. Option: buy ${enough.item.name} from ${enough.offer.label} (saves ${enough.saves.toFixed(2)} JD, imported: expect 2–4 weeks).`;
  check.detail_ar += ` الزيادة ${over.toFixed(2)} دينار. خيار: اشتري ${enough.item.name} من ${enough.offer.label} (بيوفر ${enough.saves.toFixed(2)} دينار، استيراد: 2–4 أسابيع تقريباً).`;
  check.fix = { action: 'use_store', role: enough.item.role, store: enough.offer.store, saves_jod: enough.saves, auto: false };
}

function summarize(run: AgentRun) {
  suggestBudgetEscape(run);
  const fails = run.checks.filter((c) => c.status === 'fail');
  const warns = run.checks.filter((c) => c.status === 'warn');
  const over = run.totals.parts_jod > (run.budget_jod ?? 0);
  const partCount = run.items.filter((i) => !i.virtual).length;
  run.summary_ar = `${run.robot_type === 'smart_device' && run.robot_label ? run.robot_label : robotLabel(run.robot_type, 'ar')}: ${partCount} قطعة بمجموع ${run.totals.parts_jod.toFixed(2)} دينار من ميزانية ${run.budget_jod} دينار${run.understanding?.budget_assumed ? ' (ميزانية مفترضة لأنك ما حددت، بتقدر تغيّرها)' : ''}${over ? ' — أعلى من الميزانية' : ''}. ${run.totals.live_priced ? `${run.totals.live_priced} أسعار مباشرة من المتاجر و${run.totals.estimated} تقديرية.` : 'الأسعار تقديرية على مستوى المتاجر المحلية، مع رابط لكل قطعة.'} الفحوصات: ${run.checks.length - fails.length - warns.length} ناجحة، ${warns.length} تنبيه، ${fails.length} فشل. ${run.mode === 'maker' ? 'راجع القائمة واعتمدها قبل ما تنزّل الملفات.' : 'بانتظار موافقة صاحب المحل قبل أي تصدير.'}`;
  run.summary_en = `${run.robot_type === 'smart_device' ? run.robot_name : run.robot_label}: ${partCount} parts, ${run.totals.parts_jod.toFixed(2)} JD of a ${run.budget_jod} JD budget${run.understanding?.budget_assumed ? ' (assumed, since none was given; you can change it)' : ''}${over ? ' (over budget)' : ''}. ${run.totals.live_priced ? `${run.totals.live_priced} live prices, ${run.totals.estimated} estimates.` : 'Prices are local-store estimates, with a link for each part.'} Checks: ${run.checks.length - fails.length - warns.length} pass, ${warns.length} warnings, ${fails.length} failures. ${run.mode === 'maker' ? 'Review the list and approve it before downloading the files.' : "Waiting for the owner's approval before any export."}`;
}

// ---------------------------------------------------------------------------
// Check → fix loop
// ---------------------------------------------------------------------------

const FIX_PRIORITY = ['battery', 'regulator', 'controller', 'drive_motor', 'motor_driver'];

async function checkAndFix(run: AgentRun) {
  for (let round_ = 0; round_ < 8; round_ += 1) {
    const started = Date.now();
    recomputeTotals(run);
    run.checks = runChecks(run.items, run.budget_jod ?? 0, run.totals.parts_jod, run.features ?? []);
    // Fix one thing at a time, power first: a new battery can make a driver or
    // regulator failure disappear, so re-check before changing anything else.
    const prio = (c: Check) => {
      const i = FIX_PRIORITY.indexOf(c.fix?.role ?? '');
      return i === -1 ? FIX_PRIORITY.length : i;
    };
    const applicable = (c: Check) => {
      const target = run.items.find((i) => i.role === c.fix?.role);
      if (!target) return false;
      return !(c.fix?.action === 'swap' && c.fix.to_model === target.model);
    };
    const autoFixes = run.checks
      .filter((c) => c.fix?.auto && c.status !== 'pass' && applicable(c))
      .sort((x, y) => Number(y.status === 'fail') - Number(x.status === 'fail') || prio(x) - prio(y))
      .slice(0, 1);
    const fails = run.checks.filter((c) => c.status === 'fail');
    step(run, {
      step: 'check',
      title_en: round_ === 0 ? 'Compatibility checks' : `Re-check after fixes (round ${round_ + 1})`,
      title_ar: round_ === 0 ? 'فحص التوافق' : `إعادة الفحص بعد التعديل (جولة ${round_ + 1})`,
      decided_en: fails.length ? `${fails.length} failing check(s); ${autoFixes.length} can be fixed automatically.` : 'All hard checks pass.',
      decided_ar: fails.length ? `${fails.length} فحص فاشل، و${autoFixes.length} بقدر أصلحهم تلقائياً.` : 'كل الفحوصات الأساسية ناجحة.',
      based_on: 'Voltage ranges, running/stall current, logic levels, pin count, regulator dropout, budget',
      tool: 'Compatibility engine',
      output: run.checks.map((c) => `${c.status.toUpperCase()} ${c.id}`).join(', '),
    }, started);
    if (!autoFixes.length) break;

    let applied = 0;
    for (const check of autoFixes) {
      const fix = check.fix!;
      const fixStarted = Date.now();
      const target = run.items.find((i) => i.role === fix.role);
      if (!target) continue;
      if (fix.action === 'remove') {
        run.items = run.items.filter((i) => i !== target);
        run.removed.push(target);
        applied += 1;
        step(run, {
          step: 'fix',
          title_en: `Removed ${target.name}`,
          title_ar: `شلت ${target.name}`,
          decided_en: check.detail_en,
          decided_ar: check.detail_ar,
          based_on: check.title_en,
          tool: null,
          output: `-${target.line_jod.toFixed(2)} JD`,
        }, fixStarted);
      } else if (fix.action === 'quantity' && fix.quantity) {
        target.quantity = fix.quantity;
        target.purchase_quantity = target.owned ? 0 : fix.quantity;
        applied += 1;
        step(run, {
          step: 'fix',
          title_en: `${target.name} × ${fix.quantity}`,
          title_ar: `${target.name} × ${fix.quantity}`,
          decided_en: check.detail_en,
          decided_ar: check.detail_ar,
          based_on: check.title_en,
          tool: null,
          output: `quantity → ${fix.quantity}`,
        }, fixStarted);
      } else if (fix.action === 'swap' && fix.to_model && fix.to_model !== target.model) {
        const part = catalogPart(fix.to_model);
        if (!part) continue;
        const replacement = itemFromCatalog(part, target.role, target.quantity);
        replacement.added_by_agent = `Swapped in for ${target.name}: ${check.title_en}`;
        replacement.locked = true;
        const searched = await priceItem(replacement, run.stores);
        run.items = run.items.map((i) => (i === target ? replacement : i));
        run.removed.push(target);
        applied += 1;
        step(run, {
          step: 'fix',
          title_en: `Swapped ${target.name} → ${part.name}`,
          title_ar: `بدّلت ${target.name} ← ${part.name}`,
          decided_en: check.detail_en,
          decided_ar: check.detail_ar,
          based_on: check.title_en,
          tool: 'Store & spec search',
          output: `${replacement.unit_jod.toFixed(2)} JD (${replacement.price_source}${searched.live ? `, ${searched.live} live store(s)` : ''})`,
        }, fixStarted);
      }
    }
    if (!applied) break;
  }
  recomputeTotals(run);
  run.checks = runChecks(run.items, run.budget_jod ?? 0, run.totals.parts_jod, run.features ?? []);
}

/**
 * An assumed budget is our guess, not the customer's limit: when the right
 * parts still cost more after every safe downgrade, raise it to fit them
 * instead of failing the budget check.
 */
function raiseAssumedBudget(run: AgentRun) {
  recomputeTotals(run);
  if (run.understanding?.budget_assumed && run.totals.parts_jod > (run.budget_jod ?? 0)) {
    run.budget_jod = Math.ceil((run.totals.parts_jod * 1.1) / 5) * 5;
    run.understanding.budget_jod = run.budget_jod;
    const note = run.understanding.assumptions_ar.findIndex((x) => x.startsWith('ما ذكرت ميزانية'));
    if (note >= 0) {
      run.understanding.assumptions_ar[note] = `ما ذكرت ميزانية، فحسبتها من القطع المناسبة: ${run.budget_jod} دينار. عدّلها من العرض إذا بدك.`;
      run.understanding.assumptions_en[note] = `No budget was given, so I set it from the right parts: ${run.budget_jod} JD. Change it on the quote if you like.`;
    }
  }
}

async function fitBudget(run: AgentRun, robotType: RobotType) {
  await fitBudgetInner(run, robotType);
  raiseAssumedBudget(run);
}

async function fitBudgetInner(run: AgentRun, robotType: RobotType) {
  recomputeTotals(run);
  const budget = run.budget_jod ?? 0;
  if (run.totals.parts_jod <= budget) return;
  const started = Date.now();
  const startTotal = run.totals.parts_jod;
  const order = upgradeOrderFor(robotType);
  const criticality = (role: string) => {
    const idx = order.indexOf(role);
    return idx === -1 ? 100 : idx;
  };
  const swaps: string[] = [];
  for (let guard = 0; guard < 10 && run.totals.parts_jod > budget; guard += 1) {
    const candidates = run.items
      .filter((i) => !i.owned && i.purchase_quantity > 0 && !i.locked)
      .sort((a, b) => criticality(b.role) - criticality(a.role) || b.line_jod - a.line_jod);
    let swapped = false;
    for (const item of candidates) {
      const current = catalogPart(item.model);
      if (!current) continue;
      const cheaper = catalogForRole(robotType, item.role)
        .filter((p) => p.priceJod < current.priceJod)
        .sort((a, b) => b.priceJod - a.priceJod)[0];
      if (!cheaper) continue;
      const replacement = itemFromCatalog(cheaper, item.role, item.quantity);
      replacement.purchase_quantity = item.purchase_quantity;
      await priceItem(replacement, run.stores);
      if (replacement.unit_jod >= item.unit_jod) continue;
      // Never trade a compatibility failure for money.
      const hardFails = (list: QuoteItem[]) => {
        const total = list.reduce((s, i) => s + i.unit_jod * i.purchase_quantity, 0);
        return runChecks(list, budget, total, run.features ?? []).filter((c) => c.status === 'fail' && c.id !== 'budget').length;
      };
      const trial = run.items.map((i) => (i === item ? replacement : i));
      if (hardFails(trial) > hardFails(run.items)) continue;
      replacement.added_by_agent = `Downgraded from ${item.name} to fit the ${budget} JD budget`;
      run.items = run.items.map((i) => (i === item ? replacement : i));
      run.removed.push(item);
      swaps.push(`${item.name} → ${cheaper.name}`);
      recomputeTotals(run);
      swapped = true;
      break;
    }
    if (!swapped) break;
  }
  // The breadboard kit is a convenience: drop it before going over budget.
  const kit = run.items.find((i) => i.role === 'wiring_kit' && !i.locked);
  if (run.totals.parts_jod > budget && kit) {
    run.items = run.items.filter((i) => i !== kit);
    run.removed.push(kit);
    swaps.push(`${kit.name} → removed (wire directly or use one you have)`);
    recomputeTotals(run);
  }
  const still = run.totals.parts_jod > budget;
  step(run, {
    step: 'fix',
    title_en: 'Fit the budget with real prices',
    title_ar: 'ضبط القائمة على الميزانية بالأسعار الفعلية',
    decided_en: `${swaps.length ? `Downgraded ${swaps.join('; ')}.` : 'No cheaper compatible part was available.'} ${startTotal.toFixed(2)} → ${run.totals.parts_jod.toFixed(2)} JD.${still ? ' Still over budget: flagged for the owner instead of hiding it.' : ''}`,
    decided_ar: `${swaps.length ? `نزّلت: ${swaps.join('؛ ')}.` : 'ما في قطعة أرخص متوافقة.'} ${startTotal.toFixed(2)} ← ${run.totals.parts_jod.toFixed(2)} دينار.${still ? ' لسا أعلى من الميزانية: وضّحتها بدل ما أخبيها.' : ''}`,
    based_on: 'Least critical role first (drive, controller and power keep their capability)',
    tool: 'Store & spec search',
    output: `${run.totals.parts_jod.toFixed(2)} / ${budget} JD`,
  }, started);
}

function designOutputs(run: AgentRun) {
  const started = Date.now();
  run.wiring = buildWiring(run.items);
  run.wiring_guide = run.wiring ? wiringGuide(run.wiring) : null;
  run.code = run.robot_type ? generateCode(run.robot_name, run.robot_type, run.items, run.wiring, run.features ?? []) : null;
  if (run.code && run.wiring) {
    run.code.toolchain = buildToolchain(run.wiring.family, run.code.libraries, run.code.filename.replace(/\.[^.]+$/, ''), run.items.find((i) => i.role === 'controller')?.model);
  }
  if (run.robot_type) {
    const design = designMechanical(run.robot_type, run.items, run.robot_name);
    designs.set(run.id, design);
    // Draw the quote's preview picture in the background so it is ready when
    // the page asks for it.
    setTimeout(() => {
      try {
        renderAssemblyPng(design, { width: 1200, height: 800 });
      } catch {
        /* drawn on request instead */
      }
    }, 0);
    run.mechanical = {
      family: design.family,
      plate: design.plate,
      ground_clearance_mm: design.ground_clearance_mm,
      printed: design.printed.map((p) => ({ name: p.name, name_ar: p.name_ar, volume_cm3: Math.round(p.volume_cm3 * 10) / 10 })),
      print: design.print,
      notes_en: design.notes_en,
      notes_ar: design.notes_ar,
      checks: design.checks,
      analysis: design.analysis,
      laser: (() => {
        if (!design.flat.length) return null;
        const sheet = layoutSheet(design.flat);
        return { sheet_w: sheet.width, sheet_h: sheet.height, fits_bed: sheet.fits_bed, pieces: sheet.pieces.length, parts: design.flat.map((p) => ({ name: p.name, name_ar: p.name_ar, quantity: p.quantity })) };
      })(),
    };
  }
  step(run, {
    step: 'check',
    title_en: 'Wiring, starter code and chassis',
    title_ar: 'التوصيل والكود والهيكل',
    decided_en: run.wiring
      ? `Allocated ${Object.keys(run.wiring.pin_map).length} controller pins on ${run.wiring.controller_label}; code uses the same pin map.`
      : 'No controller in the design, so no wiring was generated.',
    decided_ar: run.wiring
      ? `وزّعت ${Object.keys(run.wiring.pin_map).length} طرف على ${run.wiring.controller_label}، والكود بيستخدم نفس التوزيع.`
      : 'ما في كنترولر بالتصميم، فما طلع مخطط توصيل.',
    based_on: 'Selected parts, pin pools per controller, logic levels',
    tool: 'Design engine',
    output: `${run.code ? `${run.code.filename} (${run.code.content.split('\n').length} lines), ` : ''}${run.wiring?.connections.length ?? 0} connections${run.mechanical ? `, chassis ${run.mechanical.plate.length_mm}×${run.mechanical.plate.width_mm} mm (${run.mechanical.print.weight_g} g PLA)` : ''}${run.mechanical?.laser ? `, laser-cut kit ${run.mechanical.laser.pieces} pieces on ${run.mechanical.laser.sheet_w}×${run.mechanical.laser.sheet_h} mm` : ''}${run.mechanical ? `, design checks ${run.mechanical.checks.filter((c) => c.status === 'ok').length}/${run.mechanical.checks.filter((c) => c.status !== 'info').length} pass` : ''}`,
  }, started);

  // Build guide, adapted to whoever will assemble the robot.
  const gStarted = Date.now();
  run.build_guide = buildGuide(
    run.robot_type,
    run.mechanical?.family ?? null,
    run.items,
    run.profile,
    Boolean(run.mechanical?.printed.length),
    run.mechanical?.print.hours ?? 0,
    run.features ?? [],
  );
  const g = run.build_guide;
  const who = run.profile;
  const profileText = [
    who.experience ? `experience: ${who.experience}` : null,
    who.solder === null ? null : `soldering iron: ${who.solder ? 'yes' : 'no'}`,
    who.age ? `age: ${who.age}` : null,
  ].filter(Boolean).join(', ');
  step(run, {
    step: 'plan',
    title_en: 'Build guide for the builder',
    title_ar: 'دليل التجميع على قد الباني',
    decided_en: `${g.difficulty_en}, about ${g.hours} h, ${g.steps.length} assembly steps, ${g.solder_parts.length} parts need soldering.${g.adapted.length ? ` ${g.adapted.map((a) => a.en).join(' ')}` : ''}`,
    decided_ar: `الصعوبة ${g.difficulty_ar}، حوالي ${g.hours} ساعة، ${g.steps.length} خطوات تجميع، و${g.solder_parts.length} قطع بدها لحام.${g.adapted.length ? ` ${g.adapted.map((a) => a.ar).join(' ')}` : ''}`,
    based_on: `Selected parts${profileText ? `; builder profile (${profileText})` : '; no builder profile given'}`,
    tool: 'Build-guide planner',
    output: `${g.shopping.length} store groups, ${g.tools.length} tools, ${g.safety.length} safety notes`,
  }, gStarted);
}

export function updateShop(id: string, patch: Partial<ShopInfo>): AgentRun | null {
  const run = runs.get(id);
  if (!run) return null;
  if (run.status === 'approved' || run.status === 'rejected') return run;
  run.shop = cleanShop(patch, run.shop);
  run.updated_at = new Date().toISOString();
  saveRun(run);
  return run;
}

export function updateProfile(id: string, patch: Partial<BuilderProfile>): AgentRun | null {
  const run = runs.get(id);
  if (!run) return null;
  run.profile = mergeProfile(run.profile, patch);
  if (run.items.length && run.status === 'awaiting_approval') designOutputs(run);
  saveRun(run);
  return run;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface StartOptions {
  message: string;
  onStep?: (s: TraceStep) => void;
  budget_jod?: number | null;
  robot_type?: RobotType | null;
  stores?: StoreName[];
  owned_parts?: OwnedPart[];
  mode?: Mode;
  profile?: Partial<BuilderProfile> | null;
  shop?: Partial<ShopInfo> | null;
}

function emptyRun(message: string, stores: StoreName[]): AgentRun {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
    status: 'needs_input',
    engine: geminiKey() || process.env.LLM_FALLBACK_KEY ? 'gemini+rules' : 'rules',
    messages: [{ from: 'owner', text: message, at: now }],
    request: message,
    understanding: understandRequest(message),
    question_ar: null,
    question_en: null,
    robot_type: null,
    robot_label: null,
    robot_name: 'Robot',
    budget_jod: null,
    budget_tier: null,
    stores,
    subsystems: [],
    items: [],
    features: [],
    removed: [],
    alternatives: {},
    checks: [],
    totals: { parts_jod: 0, budget_jod: 0, headroom_jod: 0, live_priced: 0, estimated: 0, owned: 0 },
    wiring: null,
    wiring_guide: null,
    code: null,
    mechanical: null,
    trace: [],
    summary_ar: '',
    summary_en: '',
    approval: null,
    mode: 'shop',
    profile: { ...EMPTY_PROFILE },
    shop: null,
    build_guide: null,
  };
}

// ---------------------------------------------------------------------------
// Electronics projects (smart_device): parts come from the functions asked for.
// ---------------------------------------------------------------------------

/** A short name for an electronics project, from what it does. */
export function deviceName(roles: string[]): { en: string; ar: string } {
  const has = (...r: string[]) => r.some((x) => roles.includes(x));
  if (has('solar_panel') && has('servo', 'stepper')) return { en: 'Solar Tracker', ar: 'لوح شمسي بيلحق الشمس' };
  if (has('solar_panel')) return { en: 'Solar Power Monitor', ar: 'محطة طاقة شمسية صغيرة' };
  if (has('fingerprint', 'rfid', 'keypad') && has('lock', 'servo')) return { en: 'Smart Door Lock', ar: 'قفل باب ذكي' };
  if (has('rfid')) return { en: 'RFID Attendance System', ar: 'نظام حضور بالبطاقات' };
  if (has('fingerprint')) return { en: 'Fingerprint Scanner', ar: 'جهاز بصمة' };
  if (has('soil_sensor') || (has('pump') && has('relay'))) return { en: 'Smart Irrigation', ar: 'نظام ري ذكي' };
  if (has('flame_sensor')) return { en: 'Fire Alarm', ar: 'إنذار حريق' };
  if (has('MQ-135') || has('dust_sensor')) return { en: 'Air Quality Monitor', ar: 'جهاز قياس جودة الهوا' };
  if (has('MQ-3')) return { en: 'Breathalyzer', ar: 'جهاز فحص الكحول' };
  if (has('MQ-7')) return { en: 'Carbon Monoxide Alarm', ar: 'إنذار أول أكسيد الكربون' };
  if (has('gas_sensor')) return { en: 'Gas Leak Alarm', ar: 'إنذار تسرب غاز' };
  if (has('heart_sensor')) return { en: 'Heart Rate Monitor', ar: 'جهاز قياس النبض' };
  if (has('load_cell')) return { en: 'Digital Scale', ar: 'ميزان رقمي' };
  if (has('gps')) return { en: 'GPS Tracker', ar: 'جهاز تتبع GPS' };
  if (has('temp_sensor') && has('wifi', 'display', 'sd_card')) return { en: 'Weather Station', ar: 'محطة طقس' };
  if (has('temp_sensor')) return { en: 'Temperature Monitor', ar: 'جهاز قياس الحرارة' };
  if (has('motion_sensor')) return { en: 'Motion Alarm', ar: 'إنذار حركة' };
  if (has('water_sensor', 'flow_sensor')) return { en: 'Water Monitor', ar: 'جهاز مراقبة المي' };
  if (has('ph_sensor', 'tds_sensor')) return { en: 'Water Quality Monitor', ar: 'جهاز جودة المي' };
  if (has('distance_sensor') && has('buzzer')) return { en: 'Parking Sensor', ar: 'حساس ركن' };
  if (has('distance_sensor') && has('display')) return { en: 'Visitor Counter', ar: 'عداد زوار' };
  if (has('relay') && has('wifi')) return { en: 'Smart Home Controller', ar: 'تحكم بالبيت الذكي' };
  if (has('current_sensor')) return { en: 'Power Meter', ar: 'عداد كهربا' };
  if (has('led')) return { en: 'Smart Lighting', ar: 'إضاءة ذكية' };
  return { en: 'Electronics Project', ar: 'مشروع إلكتروني' };
}

export type WirelessFeature = 'wifi' | 'bluetooth';

/**
 * Wireless features the request needs. "From my phone" on a device means a
 * phone page over Wi-Fi (works on any phone, no app); Bluetooth only when the
 * request says Bluetooth. A phone-driven robot uses Bluetooth (the RC apps).
 */
function wirelessNeeds(u: Understanding, device: boolean): WirelessFeature[] {
  const f = new Set<WirelessFeature>();
  if (u.extras.wifi || u.extra_roles.includes('wifi')) f.add('wifi');
  if (u.extras.bluetooth_named) f.add('bluetooth');
  else if (u.extras.bluetooth) f.add(device ? 'wifi' : 'bluetooth');
  if (!device && u.robot_type === 'rc_car') f.add('bluetooth');
  return [...f];
}

/** Cheapest familiar board that has every feature built in. */
function controllerFor(features: WirelessFeature[], twoUarts: boolean): { model: string; reason: string } {
  const order = ['UNO-R3', 'NANO-R3', 'ESP32-DEVKIT', 'PICO-W'];
  for (const model of order) {
    const spec = CONTROLLERS[model];
    if (!spec || !features.every((f) => spec.builtin.includes(f))) continue;
    if (twoUarts && spec.family === 'avr') continue;
    const names = features.map((f) => (f === 'wifi' ? 'Wi-Fi' : 'Bluetooth'));
    const reason = names.length
      ? `${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'} built into the ${spec.label}, so no extra module is needed`
      : 'Two serial modules need two hardware UARTs';
    return { model, reason: twoUarts && names.length ? `${reason}; it also has the two hardware UARTs the serial modules need` : reason };
  }
  return { model: 'ESP32-DEVKIT', reason: 'Wi-Fi and Bluetooth are built in' };
}

/**
 * Removes an HC-05 (or similar) the board makes redundant, or adds one when
 * the board cannot do Bluetooth (an owned Arduino, a tight budget). A part the
 * customer named stays.
 */
function dropRedundantRadio(run: AgentRun, u: Understanding) {
  const ctrl = run.items.find((i) => i.role === 'controller');
  const builtin = ctrl ? (CONTROLLERS[ctrl.model]?.builtin ?? (ctrl.owned ? [] : [])) : [];
  const radioIdx = run.items.findIndex((i) => i.model === 'HC-05' || i.model === 'HC-06');
  const named = radioIdx >= 0 && u.named_models.includes(run.items[radioIdx].model);
  if (radioIdx >= 0 && builtin.includes('bluetooth') && !named) {
    run.items.splice(radioIdx, 1);
    return;
  }
  if (run.features.includes('bluetooth') && !builtin.includes('bluetooth') && radioIdx < 0) {
    const hc05 = catalogPart('HC-05');
    if (!hc05) return;
    const extra = itemFromCatalog(hc05, 'telemetry', 1);
    extra.added_by_agent = `${ctrl?.owned ? 'Your board' : ctrl?.name ?? 'The board'} has no Bluetooth, so this module adds it`;
    run.items.push(extra);
  }
}

/** Controller for a phone-driven robot: a board with Bluetooth built in costs less than a board plus an HC-05. */
function shapeRobotRadio(run: AgentRun, u: Understanding) {
  if (!run.features.length) return;
  const ctrl = run.items.find((i) => i.role === 'controller');
  if (!ctrl || ctrl.owned) {
    dropRedundantRadio(run, u);
    return;
  }
  const spec = CONTROLLERS[ctrl.model];
  if (spec && run.features.every((f) => spec.builtin.includes(f))) {
    dropRedundantRadio(run, u);
    return;
  }
  // Microcontroller boards are swapped; a Pi or Jetson plan keeps its board.
  if (spec && spec.family === 'linux') {
    dropRedundantRadio(run, u);
    return;
  }
  const pick = controllerFor(run.features, false);
  const radio = run.items.find((i) => i.model === 'HC-05' || i.model === 'HC-06');
  const now = ctrl.unit_jod + (radio ? radio.unit_jod : catalogPart('HC-05')?.priceJod ?? 0);
  const next = catalogPart(pick.model)?.priceJod ?? Infinity;
  const spent = run.items.reduce((sum, i) => sum + i.unit_jod * i.purchase_quantity, 0);
  if (next <= now || next - now <= (run.budget_jod ?? 0) - spent) setPart(run, 'controller', pick.model, pick.reason);
  dropRedundantRadio(run, u);
}

/** A typical budget (JOD) for a project of this kind, used when none was given. */
function typicalBudget(type: RobotType, functions: number): number {
  const base: Partial<Record<RobotType, number>> = {
    smart_device: 20, line_follower: 55, obstacle_avoider: 45, rc_car: 40, sumo_robot: 75, maze_solver: 70, fire_fighter: 60,
    robot_arm: 80, custom: 60, drone: 170, balancing_bot: 110, hexapod: 160, quadruped: 200,
  };
  const b = (base[type] ?? 120) + (type === 'smart_device' ? functions * 6 : functions * 4);
  return Math.ceil(b / 5) * 5;
}

/** Every function part the project needs, plus the parts those parts depend on. */
function deviceRolesFor(u: Understanding): Array<{ role: string; quantity: number }> {
  const roles = new Set(u.extra_roles.filter((r) => r !== 'telemetry' && r !== 'wifi' && PART_CATALOG[r]?.length));
  if (roles.has('lock')) roles.add('relay');
  if (roles.has('drive_motor')) roles.add('motor_driver');
  if (u.mains && !roles.has('relay')) roles.add('relay');
  // A hazard sensor with no way to tell anyone is useless: add an alarm.
  const phone = u.extras.wifi || u.extras.bluetooth || u.extra_roles.includes('wifi');
  if ([...roles].some((r) => ALARM_SENSORS.includes(r)) && ![...roles].some((r) => OUTPUT_ROLES.includes(r)) && !phone) {
    roles.add('buzzer');
    u.assumptions_ar.push('ما حددت كيف بدك ينبّه، فأضفت جرس إنذار (بازر).');
    u.assumptions_en.push('No alert was named, so I added an alarm buzzer.');
  }
  // A reading nobody can see is useless: show it on a screen.
  if ([...roles].some((r) => MEASURE_SENSORS.includes(r)) && ![...roles].some((r) => OUTPUT_ROLES.includes(r) && r !== 'relay') && !phone && !roles.has('sd_card')) {
    roles.add('display');
    u.assumptions_ar.push('ما حددت وين بدك تشوف القراءة، فأضفت شاشة صغيرة.');
    u.assumptions_en.push('No place to read the value was named, so I added a small screen.');
  }
  return [...roles].map((role) => ({ role, quantity: 1 }));
}

function setPart(run: AgentRun, role: string, model: string, reason: string) {
  const part = catalogPart(model);
  if (!part) return;
  const idx = run.items.findIndex((i) => i.role === role);
  const qty = idx >= 0 ? run.items[idx].quantity : 1;
  if (idx >= 0 && run.items[idx].model === model) return;
  const item = itemFromCatalog(part, role, qty);
  item.added_by_agent = reason;
  if (idx >= 0) {
    if (run.items[idx].owned) return;
    run.items[idx] = item;
  } else run.items.push(item);
}

/** Controller, power and specific modules for an electronics project. */
function shapeDevice(run: AgentRun, u: Understanding) {
  const has = (role: string) => run.items.some((i) => i.role === role);
  // Better defaults where the cheapest part is a false economy.
  const soil = run.items.find((i) => i.role === 'soil_sensor');
  if (soil && soil.model === 'SOIL-RES' && !u.preferred_models.includes('SOIL-RES')) setPart(run, 'soil_sensor', 'SOIL-CAP', 'Capacitive probe does not corrode like the resistive one');
  // GSM: the 4G module runs from 5 V and works where 2G is switched off; the
  // SIM800L stays only when the budget is tight (with its own-supply warning).
  const gsm = run.items.find((i) => i.role === 'gsm');
  const spent = run.items.reduce((sum, i) => sum + i.unit_jod * i.purchase_quantity, 0);
  if (gsm && gsm.model === 'SIM800L' && (run.budget_jod ?? 0) - spent >= 16) setPart(run, 'gsm', 'A7670', '4G module: 5 V supply and works on current networks');
  const temp = run.items.find((i) => i.role === 'temp_sensor');
  if (temp && temp.model === 'DS18B20' && !u.preferred_models.includes('DS18B20') && !u.named_models.includes('DS18B20')) setPart(run, 'temp_sensor', 'DHT11', 'Room temperature and humidity (the DS18B20 is a probe for liquids)');
  // Modules the wording points to (alcohol → MQ-3, tank → float switch…).
  for (const model of u.preferred_models) {
    const part = catalogPart(model);
    if (part && has(part.role)) setPart(run, part.role, model, 'Matches what the request describes');
  }
  // Controller: ESP32 when it talks to a phone or the internet, else the Arduino Uno beginners know.
  // Two serial modules (GPS + GSM, fingerprint + MP3…) need a board with two hardware UARTs.
  const serialModules = run.items.filter((i) => PERIPHERALS[i.model]?.iface === 'uart').length;
  const ctrlItem = run.items.find((i) => i.role === 'controller');
  if (ctrlItem?.owned) {
    // Their own board: keep it, and add a module only for what it lacks.
  } else if (run.features.length || serialModules >= 2) {
    const pick = controllerFor(run.features, serialModules >= 2);
    setPart(run, 'controller', pick.model, pick.reason);
  } else if (!has('camera')) setPart(run, 'controller', 'UNO-R3', 'Easiest board to wire and program for this project');
  // A small panel makes well under 1 A: the INA219 measures it precisely, an ACS712-20A would not.
  if (has('solar_panel') && run.items.some((i) => i.role === 'current_sensor' && i.model !== 'INA219')) setPart(run, 'current_sensor', 'INA219', 'Measures the panel\'s voltage and current to the milliamp');
  // Panel size from the request ("20W", "20 واط"); a big panel needs a strong servo, a small one a micro servo.
  const watts = Number(/(\d+)\s*(?:w\b|واط|وات|watt)/i.exec(run.request)?.[1] ?? 0);
  if (has('solar_panel') && watts >= 10) {
    setPart(run, 'solar_panel', 'SOLAR-20W', `A ${watts} W panel was asked for`);
    if (has('servo')) setPart(run, 'servo', 'MG996R', 'A 20 W panel weighs about 1.5 kg: needs a high-torque servo (and a balanced mount)');
    for (const it of run.items) if (it.role === 'solar_panel' || (it.role === 'servo' && it.model === 'MG996R')) it.locked = true;
  } else if (has('solar_panel') && run.items.some((i) => i.role === 'servo' && i.model === 'MG996R')) setPart(run, 'servo', 'MG90S', 'Light enough panel: a metal-gear micro servo turns it');
  // A DC motor on a 5 V adapter: a low-voltage driver loses less than an L298N.
  if (has('drive_motor') && run.items.some((i) => i.role === 'motor_driver' && i.model === 'L298N')) setPart(run, 'motor_driver', 'TB6612FNG', 'Runs the motor from 5 V with little voltage loss');
  // A separate radio module is only needed when the board cannot do it.
  dropRedundantRadio(run, u);
  // Power: 12 V loads need a 12 V adapter and a 5 V buck; handheld projects get a rechargeable pack.
  const needs12 = has('lock') || run.items.some((i) => ['NEMA17-A4988', 'PUMP-12V'].includes(i.model));
  if (needs12) {
    setPart(run, 'power_supply', 'ADAPTER-12V-2A', 'The 12 V load needs a 12 V supply');
    if (!has('regulator')) setPart(run, 'regulator', 'LM2596-5V', 'Steps 12 V down to 5 V for the board');
  } else if (has('solar_panel') && !has('relay') && !has('pump')) {
    setPart(run, 'power_supply', 'LIION-1S-KIT', 'Solar project: the panel charges an 18650 that runs the board day and night');
  } else if (u.portable) {
    setPart(run, 'power_supply', 'LIION-1S-KIT', 'Handheld project: rechargeable battery');
  } else {
    setPart(run, 'power_supply', 'ADAPTER-5V-2A', 'Plugged-in project: 5 V adapter');
  }
}

// ---------------------------------------------------------------------------
// Parts the request names: catalog models are honoured, anything else joins
// the quote as an unverified part with a guessed spec.
// ---------------------------------------------------------------------------
const squashName = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * Interface and supply of common modules outside the verified catalog, from
 * their datasheets. Used when the LLM is not available; the part still shows
 * as unverified because module versions differ between sellers.
 */
const KNOWN_OUTSIDE: Record<string, { iface: string; supply_v: number; price: number; purpose: string }> = {
  EBIKEHUBKIT: { iface: 'pwm', supply_v: 5, price: 160, purpose: '36 V 250 W hub-motor conversion kit with its own motor controller; the board reads the throttle and drives the display' },
  EBIKEBATTERY: { iface: 'unknown', supply_v: 0, price: 130, purpose: '36 V 10 Ah e-bike battery pack with BMS and charger' },
  HB100DOPPLERRADAR: { iface: 'digital_in', supply_v: 5, price: 9, purpose: 'Doppler radar: output frequency rises with the speed of what passes (needs its amplifier board)' },
  GSRSENSOR: { iface: 'analog', supply_v: 5, price: 7, purpose: 'skin response (sweat) sensor with finger straps' },
  WINDTURBINEDCGENERATOR: { iface: 'analog', supply_v: 5, price: 12, purpose: 'small DC motor turbine; measure its voltage through a divider' },
  COINACCEPTOR: { iface: 'digital_in', supply_v: 12, price: 14, purpose: 'coin acceptor, one pulse per coin' },
  METALDETECTORMODULE: { iface: 'digital_in', supply_v: 5, price: 6, purpose: 'inductive metal detector board with search coil' },
  TIREPRESSURESENSOR: { iface: 'analog', supply_v: 5, price: 12, purpose: '0–100 psi pressure transducer with a valve adapter' },
  GEIGERCOUNTERKIT: { iface: 'digital_in', supply_v: 5, price: 45, purpose: 'Geiger counter kit with GM tube, one pulse per particle' },
  FUELLEVELSENDER: { iface: 'analog', supply_v: 5, price: 10, purpose: 'float-arm fuel level sender (variable resistor)' },
  EMGMUSCLESENSOR: { iface: 'analog', supply_v: 5, price: 22, purpose: 'muscle (EMG) sensor with skin electrodes; reads muscle effort' },
  ANEMOMETER: { iface: 'digital_in', supply_v: 5, price: 18, purpose: 'wind speed, one pulse per turn' },
  FLEXSENSOR: { iface: 'analog', supply_v: 5, price: 6, purpose: 'bend sensor, with a 10 kΩ divider resistor' },
  REEDSWITCH: { iface: 'digital_in', supply_v: 5, price: 1, purpose: 'door open/closed switch with magnet' },
  HALLSENSOR: { iface: 'digital_in', supply_v: 5, price: 1, purpose: 'hall-effect sensor, counts turns with a magnet' },
  BARCODESCANNER: { iface: 'uart', supply_v: 5, price: 25, purpose: 'barcode / QR scanner module' },
  VOICERECOGNITION: { iface: 'uart', supply_v: 5, price: 15, purpose: 'offline voice command module' },
  LASERMODULE: { iface: 'digital_out', supply_v: 5, price: 1, purpose: 'laser pointer module (pair with a light sensor)' },
  SCD30: { iface: 'i2c', supply_v: 5, price: 45, purpose: 'CO2 sensor' },
  SCD40: { iface: 'i2c', supply_v: 3.3, price: 30, purpose: 'CO2 sensor' },
  SCD41: { iface: 'i2c', supply_v: 3.3, price: 35, purpose: 'CO2 sensor' },
  MHZ19B: { iface: 'uart', supply_v: 5, price: 18, purpose: 'CO2 sensor' },
  MLX90614: { iface: 'i2c', supply_v: 3.3, price: 9, purpose: 'infrared thermometer' },
  HC12: { iface: 'uart', supply_v: 5, price: 6, purpose: '433 MHz radio' },
  SIM7600: { iface: 'uart', supply_v: 5, price: 45, purpose: '4G modem' },
  A9G: { iface: 'uart', supply_v: 5, price: 15, purpose: 'GSM + GPS module' },
  PN532: { iface: 'i2c', supply_v: 5, price: 8, purpose: 'NFC reader' },
  ADS1115: { iface: 'i2c', supply_v: 5, price: 4, purpose: '16-bit ADC' },
  PCF8574: { iface: 'i2c', supply_v: 5, price: 2, purpose: 'I/O expander' },
  VEML6075: { iface: 'i2c', supply_v: 3.3, price: 6, purpose: 'UV sensor' },
  VL53L1X: { iface: 'i2c', supply_v: 3.3, price: 12, purpose: 'laser distance sensor' },
  APDS9960: { iface: 'i2c', supply_v: 3.3, price: 5, purpose: 'gesture and colour sensor' },
  AMG8833: { iface: 'i2c', supply_v: 3.3, price: 35, purpose: 'thermal camera' },
  SHT31: { iface: 'i2c', supply_v: 3.3, price: 6, purpose: 'temperature and humidity' },
  AHT20: { iface: 'i2c', supply_v: 3.3, price: 2.5, purpose: 'temperature and humidity' },
  CCS811: { iface: 'i2c', supply_v: 3.3, price: 8, purpose: 'air quality (eCO2, TVOC)' },
  PMS5003: { iface: 'uart', supply_v: 5, price: 18, purpose: 'PM2.5 dust sensor' },
  SDS011: { iface: 'uart', supply_v: 5, price: 20, purpose: 'PM2.5 dust sensor' },
  MAX6675: { iface: 'spi', supply_v: 5, price: 4, purpose: 'thermocouple amplifier' },
  MAX31855: { iface: 'spi', supply_v: 3.3, price: 8, purpose: 'thermocouple amplifier' },
  ADXL345: { iface: 'i2c', supply_v: 3.3, price: 3, purpose: 'accelerometer' },
  HMC5883L: { iface: 'i2c', supply_v: 3.3, price: 3, purpose: 'compass' },
  TCS34725: { iface: 'i2c', supply_v: 3.3, price: 5, purpose: 'colour sensor' },
  HC12A: { iface: 'uart', supply_v: 5, price: 6, purpose: '433 MHz radio' },
  ZMPT101B: { iface: 'analog', supply_v: 5, price: 4, purpose: 'AC voltage sensor' },
  SCT013: { iface: 'analog', supply_v: 3.3, price: 9, purpose: 'clamp current sensor' },
  PZEM004T: { iface: 'uart', supply_v: 5, price: 12, purpose: 'AC energy meter' },
  TB6600: { iface: 'digital_out', supply_v: 5, price: 12, purpose: 'stepper driver' },
  DRV8825: { iface: 'digital_out', supply_v: 5, price: 3, purpose: 'stepper driver' },
  ULN2003: { iface: 'digital_out', supply_v: 5, price: 1.5, purpose: 'driver board' },
  MPU9250: { iface: 'i2c', supply_v: 3.3, price: 12, purpose: 'IMU' },
  BMP280: { iface: 'i2c', supply_v: 3.3, price: 2.5, purpose: 'pressure sensor' },
  BMP180: { iface: 'i2c', supply_v: 5, price: 2.5, purpose: 'pressure sensor' },
  HC08: { iface: 'uart', supply_v: 5, price: 6, purpose: 'Bluetooth LE module' },
  ESP01: { iface: 'uart', supply_v: 3.3, price: 3, purpose: 'Wi-Fi module' },
};

function addNamedParts(run: AgentRun, u: Understanding, llmParts: LlmIntake['named_parts']) {
  for (const model of u.named_models) {
    const part = catalogPart(model);
    if (part) setPart(run, part.role, model, 'Named in the request');
  }
  const wanted = new Map<string, { name: string; iface: string; supply_v: number | null; price: number | null; purpose: string; source: string }>();
  for (const tok of u.unknown_parts) {
    const k = squashName(tok);
    const known = KNOWN_OUTSIDE[k] ?? Object.entries(KNOWN_OUTSIDE).find(([key]) => k.startsWith(key))?.[1];
    wanted.set(k, known ? { name: tok, iface: known.iface, supply_v: known.supply_v, price: known.price, purpose: known.purpose, source: 'typical datasheet values' } : { name: tok, iface: 'unknown', supply_v: null, price: null, purpose: '', source: 'named in the request' });
  }
  for (const p of llmParts) {
    const key = squashName(p.name);
    if (!key || [...catalogModels()].some((m) => squashName(m) === key)) continue;
    const match = [...wanted.keys()].find((k) => key.includes(k) || k.includes(key));
    const prev = match ? wanted.get(match)! : null;
    if (prev && prev.source === 'typical datasheet values') continue; // the datasheet table is the better guess
    const entry = { name: prev ? prev.name : p.name, iface: p.iface, supply_v: p.supply_v || null, price: p.price_jod || null, purpose: p.purpose, source: 'Gemini estimate' };
    wanted.delete(match ?? key);
    wanted.set(match ?? key, entry);
  }
  for (const [key, p] of [...wanted.entries()].slice(0, 4)) {
    if (run.items.some((i) => squashName(i.model) === key)) continue;
    const spec = guessSpec(p.iface, p.supply_v);
    const item: QuoteItem = {
      id: crypto.randomUUID(),
      role: 'custom_part',
      category: 'other',
      catalog_key: `custom-${key}`,
      name: p.purpose ? `${p.name} (${p.purpose})` : `${p.name} module`,
      model: p.name.toUpperCase(),
      manufacturer: 'Not in the verified catalog',
      quantity: 1,
      purchase_quantity: 1,
      owned: false,
      tier: 'balanced',
      specs: { interface: spec ? spec.iface : 'unknown', supply: spec ? `${spec.supply_v[0]}–${spec.supply_v[1]} V` : 'unknown' },
      notes: 'Specs not verified: check the datasheet before wiring.',
      unit_jod: p.price ?? 6,
      line_jod: p.price ?? 6,
      offer: null,
      offers: [],
      price_source: 'estimate',
      added_by_agent: 'Named in the request; not in the verified catalog',
      unverified: true,
      spec_guess: spec,
      spec_source: spec ? p.source : 'unknown',
      locked: true,
    };
    run.items.push(item);
  }
}

function catalogModels(): Set<string> {
  const out = new Set<string>();
  for (const list of Object.values(PART_CATALOG)) for (const p of list) out.add(p.model);
  return out;
}

async function execute(run: AgentRun, overrides: { budget_jod?: number | null; robot_type?: RobotType | null; owned_parts?: OwnedPart[] }) {
  run.trace = [];
  run.items = [];
  run.removed = [];

  // 1. Understand the goal.
  let started = Date.now();
  const rules = understandRequest(run.request);
  let u = { ...rules, extras: { ...rules.extras }, extra_roles: [...rules.extra_roles] };
  const llm = await geminiUnderstand(run.request);
  let usedLlm = false;
  let llmParts: LlmIntake['named_parts'] = [];
  // Which model actually answered (the fallback when Gemini was down; nothing: rules only).
  run.engine = llm ? (lastIntakeEngine === 'fallback' ? 'fallback+rules' : 'gemini+rules') : 'rules';
  if (llm) {
    usedLlm = true;
    // Numbers the rules read from explicit currency/cues win; the LLM fills gaps
    // and decides the archetype when the rules had no specific match.
    // A specific robot match from the rules wins; a device match from the rules
    // wins over a generic robot guess; otherwise the LLM decides.
    const rulesSpecific = rules.robot_type && rules.robot_type !== 'custom';
    u.robot_type = rulesSpecific ? rules.robot_type : llm.robot_type ?? rules.robot_type;
    u.budget_jod = rules.budget_jod ?? llm.budget_jod;
    u.extra_roles = [...new Set([...rules.extra_roles, ...llm.extra_roles])];
    u.extras.bluetooth = rules.extras.bluetooth || llm.bluetooth;
    u.refused = rules.refused || llm.refuse;
    u.portable = rules.portable || llm.portable;
    u.mains = rules.mains || llm.mains;
    u.out_of_scope = rules.out_of_scope || !llm.in_scope || u.refused;
    llmParts = llm.named_parts;
    if (llm.reasoning) {
      u.assumptions_en = [...u.assumptions_en, `LLM: ${llm.reasoning}`];
    }
  }
  if (overrides.robot_type) u.robot_type = overrides.robot_type;
  if (overrides.budget_jod && overrides.budget_jod > 0) u.budget_jod = Math.round(overrides.budget_jod);
  u.missing = u.out_of_scope ? [] : [...(u.robot_type ? [] : ['robot_type' as const]), ...(u.budget_jod ? [] : ['budget' as const])];
  run.understanding = u;

  const typeLabel = u.robot_type ? robotBlueprint(u.robot_type).label : null;
  step(run, {
    step: 'understand',
    title_en: 'Understand the request',
    title_ar: 'فهم الطلب',
    decided_en: u.robot_type
      ? `${u.robot_type === 'smart_device' ? `Project: electronics project with ${[...u.extra_roles.map((r) => r.replace(/_/g, ' ')), ...u.unknown_parts].join(', ')}` : `Robot type: ${typeLabel}`}${u.robot_type !== 'smart_device' && u.unknown_parts.length ? ` plus ${u.unknown_parts.join(', ')}` : ''}. Budget: ${u.budget_jod ? `${u.budget_jod} JD` : 'not given'}.${u.extras.bluetooth ? ' Needs phone/Bluetooth control.' : ''}${u.owned_hints.length ? ` Customer already owns: ${u.owned_hints.join(', ')}.` : ''}`
      : u.out_of_scope ? (u.refused ? 'Harmful or illegal device: declined.' : 'Not an electronics project.') : 'What the project should do is not clear yet.',
    decided_ar: u.robot_type
      ? `${u.robot_type === 'smart_device' ? `المشروع: مشروع إلكتروني فيه ${[...u.extra_roles.map((r) => roleLabel(r, 'ar')), ...u.unknown_parts].join('، ')}` : `نوع الروبوت: ${robotLabel(u.robot_type, 'ar')}`}${u.robot_type !== 'smart_device' && u.unknown_parts.length ? ` ومعه ${u.unknown_parts.join('، ')}` : ''}. الميزانية: ${u.budget_jod ? `${u.budget_jod} دينار` : 'مش محددة'}.${u.extras.bluetooth ? ' بدو تحكم من التلفون/بلوتوث.' : ''}${u.owned_hints.length ? ` الزبون عنده: ${u.owned_hints.map((r) => roleLabel(r, 'ar')).join('، ')}.` : ''}`
      : u.out_of_scope ? (u.refused ? 'جهاز مؤذي أو ممنوع: رفضته.' : 'الطلب مش مشروع إلكتروني.') : 'لسا مش واضح شو لازم يعمل المشروع.',
    based_on: `Keywords: ${u.matched_keywords.join(', ') || 'none'}; language: ${u.language}${u.assumptions_en.length ? `; ${u.assumptions_en.join(' ')}` : ''}`,
    tool: usedLlm ? `LLM ${LLM_MODEL} (intake) + Jordanian-Arabic rules` : 'Jordanian-Arabic rules (LLM not configured)',
    output: JSON.stringify({ robot_type: u.robot_type, budget_jod: u.budget_jod, extra_roles: u.extra_roles, extras: u.extras }),
  }, started);
  const last = run.trace[run.trace.length - 1];
  if (u.assumptions_ar.length && u.robot_type) last.decided_ar += ` ${u.assumptions_ar.join(' ')}`;
  if (u.assumptions_en.length && u.robot_type) last.decided_en += ` ${u.assumptions_en.filter((a) => !a.startsWith('LLM:')).join(' ')}`;

  if (u.out_of_scope) {
    run.status = 'needs_input';
    run.question_ar = u.refused ? REFUSED_AR : NOT_ELECTRONICS_AR;
    run.question_en = u.refused ? REFUSED_EN : NOT_ELECTRONICS_EN;
    run.messages.push({ from: 'agent', text: run.question_ar, text_en: run.question_en, at: new Date().toISOString() });
    step(run, {
      step: 'approval',
      title_en: u.refused ? 'Declined' : 'Out of scope',
      title_ar: u.refused ? 'رفضت الطلب' : 'الطلب خارج نطاق الوكيل',
      decided_en: u.refused ? 'The device can hurt people or is illegal, so nothing was searched or priced.' : 'Not an electronics project, so nothing was searched or priced.',
      decided_ar: u.refused ? 'الجهاز ممكن يأذي أو ممنوع قانونياً، فما بحثت ولا سعّرت إشي.' : 'الطلب مش مشروع إلكتروني، فما بحثت ولا سعّرت إشي.',
      based_on: u.refused ? 'Safety rule: no devices meant to harm people or break the law' : 'Scope rule: robots and electronics projects',
      tool: usedLlm ? `LLM (${LLM_MODEL})` : null,
      output: run.question_en,
    }, Date.now());
    saveRun(run);
    return run;
  }

  // Never stop for a missing budget: assume a typical one for this kind of
  // project, say so, and let the owner change it on the quote.
  if (u.robot_type && !u.budget_jod && !overrides.budget_jod) {
    u.budget_jod = typicalBudget(u.robot_type, u.extra_roles.length + u.unknown_parts.length);
    u.budget_assumed = true;
    u.missing = u.missing.filter((m) => m !== 'budget');
    u.assumptions_ar.push(`ما ذكرت ميزانية، فافترضت ${u.budget_jod} دينار (السعر المعتاد لهيك مشروع). عدّلها من العرض إذا بدك.`);
    u.assumptions_en.push(`No budget was given, so I assumed ${u.budget_jod} JD (typical for this kind of project). Change it on the quote if you like.`);
    const lastStep = run.trace[run.trace.length - 1];
    lastStep.decided_ar += ` ${u.assumptions_ar[u.assumptions_ar.length - 1]}`;
    lastStep.decided_en += ` ${u.assumptions_en[u.assumptions_en.length - 1]}`;
  }

  if (u.missing.length) {
    const q = understandRequest(run.request);
    run.question_ar = u.missing.length === 2 ? q.question_ar ?? rules.question_ar : u.missing[0] === 'budget'
      ? 'قديش الميزانية القصوى بالدينار؟ ما رح أبحث عن قطع قبل ما أعرف الميزانية.'
      : 'شو لازم يعمل المشروع بالضبط؟ احكيلي شو بيحس فيه وشو بيعمل (مثلاً: بيحس بالغاز وبيطلق إنذار).';
    run.question_en = u.missing.length === 2 ? q.question_en ?? rules.question_en : u.missing[0] === 'budget'
      ? 'What is the maximum budget in JOD? I will not search for parts until I know it.'
      : 'What exactly should the project do? Tell me what it senses and what it does (for example: senses gas and sounds an alarm).';
    run.status = 'needs_input';
    run.messages.push({ from: 'agent', text: run.question_ar ?? '', text_en: run.question_en ?? '', at: new Date().toISOString() });
    step(run, {
      step: 'approval',
      title_en: 'Ask the owner before searching',
      title_ar: `سؤال ${run.mode === 'maker' ? 'صاحب المشروع' : 'صاحب المحل'} قبل البحث`,
      decided_en: `Missing: ${u.missing.join(' and ')}. Stopped and asked instead of guessing.`,
      decided_ar: `ناقص: ${u.missing.map((m) => (m === 'budget' ? 'الميزانية' : 'شو بيعمل المشروع')).join(' و')}. وقفت وسألت بدل ما أخمّن.`,
      based_on: 'Rule: never search or quote without knowing what to build and a budget ceiling',
      tool: null,
      output: run.question_ar ?? '',
    }, Date.now());
    run.question_ar = run.question_ar ?? null;
    saveRun(run);
    return run;
  }

  run.question_ar = null;
  run.question_en = null;
  const robotType = u.robot_type as RobotType;
  const budget = u.budget_jod as number;
  run.robot_type = robotType;
  run.robot_label = typeLabel;
  run.robot_name = robotBlueprint(robotType).label;
  run.budget_jod = budget;
  const tier = budgetTierForJod(budget);
  run.budget_tier = tier;

  // 2. Plan subsystems and the budget split.
  started = Date.now();
  const owned: OwnedPart[] = [
    ...(overrides.owned_parts ?? []),
    ...u.owned_hints.map((role) => ({
      id: `owned-${role}`,
      label: role === 'controller' ? 'Arduino (customer-owned)' : `Customer-owned ${role.replace('_', ' ')}`,
      category: role,
      roles: [role],
      quantity: role === 'drive_motor' ? 2 : 1,
      estimated_value_jod: 0,
    })),
  ];
  // Budget against local price levels: a shop quote should be buildable from
  // stock in Jordan, with cheaper imports shown as alternatives.
  const localStores = run.stores.filter((st) => LIVE_STORES.includes(st));
  const device = robotType === 'smart_device';
  run.features = wirelessNeeds(u, device);
  const deviceRoles = device ? deviceRolesFor(u) : [];
  if (device) {
    u.extra_roles = deviceRoles.map((r) => r.role);
  }
  const planned = planParts(robotType, budget, tier, owned, localStores.length ? localStores : run.stores, 0, deviceRoles);
  const blueprint = robotBlueprint(robotType);
  run.subsystems = planned.items.map((i) => ({ role: i.role, quantity: i.quantity, budget_share_jod: round(i.part.priceJod * i.purchaseQuantity, 2) }));
  run.items = planned.items.map((i) => {
    const item = itemFromCatalog(i.part, i.role, i.quantity);
    item.purchase_quantity = i.purchaseQuantity;
    item.owned = i.purchaseQuantity === 0;
    if (item.owned) {
      item.name = i.ownedPart?.label ?? item.name;
      item.model = i.role === 'controller' ? 'OWNED' : i.role === 'battery' ? 'OWNED_BATTERY' : 'OWNED';
      item.price_source = 'owned';
      item.unit_jod = 0;
    }
    return item;
  });
  if (device) shapeDevice(run, u);
  else {
    shapeRobotRadio(run, u);
    // Indoors the plain HC-SR04 is the better eye: it sees from 2 cm, while the
    // waterproof JSN-SR04T is blind below about 25 cm. Keep the waterproof one
    // only for outdoor, wet or underwater work.
    const wet = /مي|ماء|مطر|برا|بره|حديقه|حديقة|زراع|outdoor|water|rain|garden|field|underwater/i.test(run.request);
    if (!wet && run.items.some((i) => i.model === 'JSN-SR04T')) setPart(run, 'distance_sensor', 'HC-SR04', 'Indoors: sees from 2 cm (the waterproof JSN-SR04T is blind below about 25 cm)');
  }
  // Subsystems the request implies beyond the archetype (pump, pen servo, camera…).
  for (const role of device ? [] : u.extra_roles) {
    if (run.items.some((i) => i.role === role)) continue;
    const pool = PART_CATALOG[role] ?? [];
    const part = pool.slice().sort((a, b) => a.priceJod - b.priceJod)[0];
    if (!part) continue;
    const extra = itemFromCatalog(part, role, 1);
    extra.added_by_agent = `Request implies ${role.replace('_', ' ')}`;
    run.items.push(extra);
  }
  addNamedParts(run, u, llmParts);
  // A named part that already does a function replaces the catalog part the
  // agent picked for it (an SHT31 measures temperature and humidity, so no DHT11).
  const COVERS: Array<[RegExp, string]> = [
    [/^(SHT\d|AHT\d|HTU\d|SI70\d|BME\d|HDC\d|DS18B20|LM35|TMP\d)/, 'temp_sensor'],
    [/^(VL53|VL6180|TFMINI|TF-?LUNA|JSN|A02YY|HCSR04|HC-SR04)/, 'distance_sensor'],
    [/^(SSD1306|SH1106|ST7735|ST7789|ILI9341|LCD|OLED)/, 'display'],
    [/^(MAX3010|MAX3010\d|MAX30100)/, 'heart_sensor'],
    [/^(NEO-?\d|BN-?\d|ATGM)/, 'gps'],
  ];
  for (const item of [...run.items]) {
    if (!item.unverified) continue;
    const role = COVERS.find(([re]) => re.test(item.model.toUpperCase().replace(/\s/g, '')))?.[1];
    if (!role) continue;
    const idx = run.items.findIndex((i) => i.role === role && !i.unverified && !u.named_models.includes(i.model));
    if (idx >= 0) {
      const [gone] = run.items.splice(idx, 1);
      item.added_by_agent = `${item.added_by_agent ?? 'Named in the request'}; replaces ${gone.name}`;
    }
  }
  if (device) {
    const tags = [...run.items.map((i) => i.role), ...run.items.map((i) => i.model), ...run.features];
    run.robot_name = deviceName(tags).en;
    run.robot_label = deviceName(tags).ar;
  }
  const belowFloor = budget < blueprint.minBudgetJod;
  step(run, {
    step: 'plan',
    title_en: 'Plan subsystems and split the budget',
    title_ar: 'تخطيط الأنظمة وتوزيع الميزانية',
    decided_en: `${budgetTierMeta(tier).label} tier. Subsystems: ${run.items.map((i) => `${i.role}×${i.quantity}`).join(', ')}.${belowFloor ? ` Budget is below the ${blueprint.minBudgetJod} JD recommended floor for this robot, so I will flag the gap instead of silently overshooting.` : ''}`,
    decided_ar: `فئة ${({ starter: 'المبتدئين', maker: 'الهواة', advanced: 'المتقدمة', competition: 'المسابقات' } as Record<string, string>)[tier] ?? tier}. الأنظمة: ${run.items.map((i) => `${roleLabel(i.role, 'ar')}×${i.quantity}`).join('، ')}.${belowFloor ? ` الميزانية أقل من الحد الأدنى المقترح (${blueprint.minBudgetJod} دينار) لهالنوع، فرح أوضح الفرق بدل ما أتجاوزها بصمت.` : ''}`,
    based_on: `Robot type ${robotType}, budget ${budget} JD, role weights (drive and controller first)`,
    tool: null,
    output: `${run.items.length} slots, catalog estimate ${planned.purchasedJod.toFixed(2)} JD`,
  }, started);

  // 3. Search & compare (Tool 1).
  started = Date.now();
  const results = await mapLimit(run.items, 4, (item) => priceItem(item, run.stores));
  recomputeTotals(run);
  const liveStores = results.reduce((s, r) => s + r.live, 0);
  const errors = [...new Set(results.flatMap((r) => r.errors))].slice(0, 4);
  step(run, {
    step: 'search',
    title_en: 'Search & compare prices',
    title_ar: 'البحث ومقارنة الأسعار',
    decided_en: `Priced ${run.items.filter((i) => !i.owned).length} parts: ${run.totals.live_priced} with a live distributor price (Mouser / DigiKey / Farnell), ${run.totals.estimated} at the market estimate. A live in-stock price is quoted when it is within 30 % of the market estimate; the others stay as options on each part.`,
    decided_ar: `سعّرت ${run.items.filter((i) => !i.owned).length} قطعة: ${run.totals.live_priced} بسعر مباشر من موزّع (Mouser / DigiKey / Farnell) و${run.totals.estimated} بسعر السوق التقديري. بعتمد السعر المباشر المتوفر إذا كان ضمن 30% من سعر السوق، والباقي بيضلوا خيارات على كل قطعة.`,
    based_on: 'Price, stock, spec fit within the budget',
    tool: 'Price search (Mouser, DigiKey and Farnell APIs live; market estimate; AliExpress, Alibaba, Amazon links)',
    output: `${liveStores} live store answers${errors.length ? `; issues: ${errors.join(' | ')}` : ''}. Total ${run.totals.parts_jod.toFixed(2)} JD`,
  }, started);

  // 3b. Fit the budget with real prices: downgrade the least critical parts first.
  await fitBudget(run, robotType);

  // 4. Check & design, swapping parts that fail.
  await checkAndFix(run);
  if (run.totals.parts_jod > (run.budget_jod ?? budget)) {
    // Compatibility fixes can cost money; re-fit without undoing them.
    await fitBudget(run, robotType);
    recomputeTotals(run);
    run.checks = runChecks(run.items, run.budget_jod ?? budget, run.totals.parts_jod, run.features ?? []);
  }
  // Still over after every safe downgrade: say plainly that this is the
  // cheapest build that works, and what would fit the budget instead.
  const over = run.checks.find((c) => c.id === 'budget' && c.status === 'fail');
  if (over) {
    const smaller: Partial<Record<RobotType, [string, string]>> = {
      hexapod: ['a 4-legged walker with 8 servos, or a wheeled robot', 'روبوت بأربع أرجل و8 سيرفوهات، أو روبوت بعجلات'],
      quadruped: ['a 4-legged walker with 8 servos (2 per leg), or a wheeled robot', 'روبوت بأربع أرجل و8 سيرفوهات (2 لكل رجل)، أو روبوت بعجلات'],
      humanoid: ['a robot arm or a wheeled robot', 'ذراع روبوت أو روبوت بعجلات'],
      drone: ['a wheeled robot or a smaller 3-inch drone', 'روبوت بعجلات أو درون أصغر 3 إنش'],
    };
    const alt = smaller[robotType];
    over.detail_en += ` This is already the cheapest build that works safely (no part can be swapped for a cheaper one without failing a check).${alt ? ` Within ${run.budget_jod} JD: ${alt[0]}.` : ''}`;
    over.detail_ar += ` هاي أرخص نسخة بتشتغل بأمان (ولا قطعة بتنفع تتبدل بأرخص منها بدون ما يفشل فحص).${alt ? ` بحدود ${run.budget_jod} دينار بنفع: ${alt[1]}.` : ''}`;
  }
  designOutputs(run);
  run.alternatives = alternativesFor(robotType, run.items);
  summarize(run);

  // 5. Stop for approval.
  run.status = 'awaiting_approval';
  step(run, {
    step: 'approval',
    title_en: 'Waiting for the owner',
    title_ar: `بانتظار موافقة ${run.mode === 'maker' ? 'صاحب المشروع' : 'صاحب المحل'}`,
    decided_en: `Nothing is final and no file is exported until ${run.mode === 'maker' ? 'the builder' : 'the owner'} approves, edits or rejects.`,
    decided_ar: `ما في إشي نهائي ولا ملف بيتصدّر قبل ما ${run.mode === 'maker' ? 'صاحب المشروع' : 'صاحب المحل'} يوافق أو يعدّل أو يرفض.`,
    based_on: 'Human approval point',
    tool: null,
    output: run.summary_en,
  }, Date.now());
  run.messages.push({ from: 'agent', text: run.summary_ar, text_en: run.summary_en, at: new Date().toISOString() });
  saveRun(run);
  return run;
}

export async function startRun(options: StartOptions): Promise<AgentRun> {
  const stores = options.stores?.length ? options.stores : DEFAULT_AGENT_STORES;
  const run = emptyRun(options.message, stores);
  run.mode = options.mode === 'maker' ? 'maker' : 'shop';
  run.profile = mergeProfile(profileFromText(options.message), options.profile);
  run.shop = cleanShop(options.shop, null);
  if (options.onStep) listeners.set(run.id, options.onStep);
  try {
    return await execute(run, { budget_jod: options.budget_jod, robot_type: options.robot_type, owned_parts: options.owned_parts });
  } finally {
    listeners.delete(run.id);
  }
}

/** The owner answers the agent's clarifying question; the agent re-plans. */
export async function answerRun(id: string, message: string, budget_jod?: number | null, onStep?: (s: TraceStep) => void): Promise<AgentRun | null> {
  const run = runs.get(id);
  const newBudget = run?.status === 'awaiting_approval' && /^\s*[\d٠-٩]+(\.\d+)?\s*$/.test(message);
  if (!run || (run.status !== 'needs_input' && !newBudget)) return run ?? null;
  if (onStep) listeners.set(run.id, onStep);
  run.messages.push({ from: 'owner', text: message, at: new Date().toISOString() });
  // A bare number answers the budget question.
  const bare = message.trim().replace(/[٠-٩]/g, (dgt) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(dgt)));
  const asBudget = /^\d+(\.\d+)?$/.test(bare) ? Number(bare) : null;
  run.request = `${run.request}\n${asBudget ? `ميزانيتي ${asBudget} دينار` : message}`;
  try {
    return await execute(run, { budget_jod: budget_jod ?? asBudget ?? undefined });
  } finally {
    listeners.delete(run.id);
  }
}

export interface ItemEdit {
  id: string;
  quantity?: number;
  remove?: boolean;
  swap_to_model?: string;
  use_store?: StoreName;
}

/** Owner edits on the approval screen. Re-prices swaps and re-runs the checks. */
export async function editRun(id: string, edits: ItemEdit[]): Promise<AgentRun | null> {
  const run = runs.get(id);
  if (!run || run.status !== 'awaiting_approval') return run ?? null;
  const started = Date.now();
  const log: string[] = [];
  for (const edit of edits) {
    const item = run.items.find((i) => i.id === edit.id);
    if (!item) continue;
    if (edit.remove) {
      run.items = run.items.filter((i) => i !== item);
      run.removed.push(item);
      log.push(`removed ${item.name}`);
      continue;
    }
    if (edit.swap_to_model && edit.swap_to_model !== item.model) {
      const part = catalogPart(edit.swap_to_model);
      if (part) {
        const replacement = itemFromCatalog(part, item.role, edit.quantity ?? item.quantity);
        await priceItem(replacement, run.stores);
        run.items = run.items.map((i) => (i === item ? replacement : i));
        run.removed.push(item);
        log.push(`${item.name} → ${part.name}`);
        continue;
      }
    }
    if (edit.use_store) {
      const offer = item.offers.find((of) => of.store === edit.use_store);
      if (offer) {
        item.offer = offer;
        item.unit_jod = Number(offer.price_jod);
        item.price_source = offer.is_estimate ? 'estimate' : 'live';
        log.push(`${item.name} from ${offer.label}`);
      }
    }
    if (edit.quantity !== undefined && edit.quantity >= 0 && edit.quantity <= 50) {
      item.quantity = Math.round(edit.quantity);
      item.purchase_quantity = item.owned ? 0 : item.quantity;
      log.push(`${item.name} × ${item.quantity}`);
    }
  }
  recomputeTotals(run);
  run.checks = runChecks(run.items, run.budget_jod ?? 0, run.totals.parts_jod, run.features ?? []);
  designOutputs(run);
  run.alternatives = alternativesFor(run.robot_type as RobotType, run.items);
  summarize(run);
  step(run, {
    step: 'edit',
    title_en: 'Owner edited the list',
    title_ar: `${run.mode === 'maker' ? 'صاحب المشروع' : 'صاحب المحل'} عدّل القائمة`,
    decided_en: `${log.join('; ') || 'no change'}. Re-ran every check; nothing is auto-swapped after an owner edit.`,
    decided_ar: `${log.join('؛ ') || 'بدون تغيير'}. أعدت كل الفحوصات؛ ما بغيّر إشي تلقائياً بعد تعديل ${run.mode === 'maker' ? 'صاحب المشروع' : 'صاحب المحل'}.`,
    based_on: 'Owner edit on the approval screen',
    tool: 'Compatibility engine',
    output: `Total ${run.totals.parts_jod.toFixed(2)} JD`,
  }, started);
  saveRun(run);
  return run;
}

export function decideRun(id: string, decision: 'approved' | 'rejected', note = ''): AgentRun | null {
  const run = runs.get(id);
  if (!run || run.status !== 'awaiting_approval') return run ?? null;
  run.status = decision;
  run.approval = { decision, at: new Date().toISOString(), note: note.slice(0, 500) };
  step(run, {
    step: 'approval',
    title_en: decision === 'approved' ? 'Owner approved' : 'Owner rejected',
    title_ar: `${run.mode === 'maker' ? 'صاحب المشروع' : 'صاحب المحل'} ${decision === 'approved' ? 'وافق' : 'رفض'}`,
    decided_en: decision === 'approved' ? 'Export unlocked. Prices remain estimates until confirmed with the store.' : 'Quote closed. No files exported.',
    decided_ar: decision === 'approved' ? 'انفتح التصدير. الأسعار بتضل تقديرية لحد ما تتأكد مع المتجر.' : 'انسكّر العرض. ما انصدّر أي ملف.',
    based_on: note || 'Owner decision',
    tool: null,
    output: decision,
  }, Date.now());
  saveRun(run);
  return run;
}

export function recordVerification(run: AgentRun, ok: boolean, lines: string[]) {
  step(run, {
    step: 'export',
    title_en: ok ? 'Quote package built and verified' : 'Quote package verification found problems',
    title_ar: ok ? 'تجهيز حزمة العرض والتأكد منها' : 'التحقق من حزمة العرض لقى مشاكل',
    decided_en: ok ? `Re-opened every file: ${lines.length} checks passed.` : `Some checks failed: ${lines.filter((l) => l.startsWith('✗')).join('; ')}`,
    decided_ar: ok ? `فتحت كل ملف من جديد وتأكدت منه: ${lines.length} فحوصات ناجحة (عدد القطع والمجموع، ملف الطباعة، أطراف الكود، المخطط، التقرير).` : `في فحوصات فشلت: ${lines.filter((l) => l.startsWith('✗')).join('؛ ')}`,
    based_on: 'Quote & design exporter output, re-read from the ZIP',
    tool: 'Quote & design exporter',
    output: lines.join(' | '),
  }, Date.now());
  saveRun(run);
}

export function recordExport(run: AgentRun, file: string) {
  step(run, {
    step: 'export',
    title_en: `Exported ${file}`,
    title_ar: `تصدير ${file}`,
    decided_en: 'Quote & design exporter ran after approval.',
    decided_ar: 'أداة تصدير العرض والتصميم اشتغلت بعد الموافقة.',
    based_on: `Approved at ${run.approval?.at}`,
    tool: 'Quote & design exporter',
    output: file,
  }, Date.now());
  saveRun(run);
}
