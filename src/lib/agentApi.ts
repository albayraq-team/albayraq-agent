// Client for the Albayraq quoting agent API (/api/v1/agent/*).

import { ApiError } from '@/src/lib/api';
import type { StoreName, StoreOffer } from '@/src/types';

export type RunStatus = 'needs_input' | 'awaiting_approval' | 'approved' | 'rejected';
export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface AgentItem {
  id: string;
  role: string;
  name: string;
  model: string;
  quantity: number;
  purchase_quantity: number;
  owned: boolean;
  tier: string;
  unit_jod: number;
  line_jod: number;
  offer: StoreOffer | null;
  offers: StoreOffer[];
  price_source: 'live' | 'estimate' | 'owned';
  added_by_agent?: string;
  unverified?: boolean;
  virtual?: boolean;
  spec_source?: string;
  datasheet?: string | null;
  notes: string;
}

export interface AgentCheck {
  id: string;
  category: string;
  status: CheckStatus;
  refs: string[];
  title_en: string;
  title_ar: string;
  detail_en: string;
  detail_ar: string;
  fix?: { action: string; role: string; to_model?: string; store?: StoreName; saves_jod?: number; auto: boolean };
}

export interface AgentStep {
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

export interface BuildGuideView {
  difficulty: 1 | 2 | 3;
  difficulty_ar: string;
  difficulty_en: string;
  hours: number;
  tools: Array<{ ar: string; en: string }>;
  solder_parts: string[];
  steps: Array<{ title_ar: string; title_en: string; detail_ar: string; detail_en: string; solder?: boolean }>;
  safety: Array<{ ar: string; en: string }>;
  shopping: Array<{ store: string; label: string; items: Array<{ name: string; model: string; qty: number; line_jod: number; url: string | null }>; total_jod: number }>;
  adapted: Array<{ ar: string; en: string }>;
}

export interface StartExtras {
  mode: 'shop' | 'maker';
  profile?: { experience?: string | null; solder?: boolean | null; age?: number | null } | null;
  shop?: Record<string, string | number> | null;
}

export interface AgentRunView {
  id: string;
  status: RunStatus;
  engine: string;
  request: string;
  messages: Array<{ from: 'owner' | 'agent'; text: string; text_en?: string; at: string }>;
  question_ar: string | null;
  question_en: string | null;
  robot_type: string | null;
  robot_label: string | null;
  robot_name: string;
  budget_jod: number | null;
  understanding?: { budget_assumed?: boolean };
  suggested_budget_jod?: number | null;
  items: AgentItem[];
  /** Wireless features the project uses; they come with the controller. */
  features?: Array<'wifi' | 'bluetooth'>;
  removed: AgentItem[];
  alternatives: Record<string, Array<{ model: string; name: string; tier: string; catalog_price_jod: number }>>;
  checks: AgentCheck[];
  totals: { parts_jod: number; budget_jod: number; headroom_jod: number; live_priced: number; estimated: number; owned: number };
  wiring: { controller_label: string; logic_v: number; connections: Array<{ from_ref: string; from_pin: string; to_ref: string; to_pin: string; net: string; kind: string; note?: string }>; pin_map: Record<string, string>; notes: string[]; notes_ar: string[] } | null;
  wiring_guide: {
    wires: Array<{ id: number; color: string; color_name_en: string; color_name_ar: string; from_ref: string; from_pin: string; to_ref: string; to_pin: string; net: string; kind: string; note?: string }>;
    steps: Array<{ title_ar: string; title_en: string; wires: number[]; tip_ar: string; tip_en: string }>;
  } | null;
  mechanical: {
    family: string;
    plate: { length_mm: number; width_mm: number; thickness_mm: number };
    ground_clearance_mm: number;
    printed: Array<{ name: string; name_ar: string; volume_cm3: number }>;
    print: { volume_cm3: number; weight_g: number; cost_jod: number; hours: number; material: string; infill_percent: number };
    notes_en: string[];
    notes_ar: string[];
    laser?: { sheet_w: number; sheet_h: number; fits_bed: boolean; pieces: number; parts: Array<{ name: string; name_ar: string; quantity: number }> } | null;
    checks?: Array<{ id: string; status: 'ok' | 'warn' | 'info'; label_en: string; label_ar: string; value_en: string; value_ar: string }>;
    analysis?: { mass_g: number; drive_share: number | null; max_slope_deg: number | null; top_speed_mps: number | null; push_kgf: number | null; footprint_mm: [number, number] } | null;
  } | null;
  code: {
    filename: string;
    content: string;
    libraries: string[];
    upload_steps: string[];
    toolchain?: {
      board: { name: string; board_manager_url: string | null; core_install: string | null; fqbn: string | null; steps_en: string[]; steps_ar: string[] };
      libraries: Array<{ name: string; builtin: boolean; manager_name: string | null; url: string; pio: string | null; install: string | null; note_en: string; note_ar: string }>;
      platformio_ini: string | null;
      arduino_cli: string[];
    };
  } | null;
  trace: AgentStep[];
  summary_ar: string;
  summary_en: string;
  mode?: 'shop' | 'maker';
  profile?: { experience: 'beginner' | 'some' | 'pro' | null; solder: boolean | null; age: number | null };
  shop?: { shop_name: string; shop_phone: string; customer_name: string; labor_jod: number; margin_pct: number; valid_days: number } | null;
  build_guide?: BuildGuideView | null;
  approval: { decision: 'approved' | 'rejected'; at: string; note: string } | null;
  exports_unlocked: boolean;
  exports: Array<{ kind: string; url: string }>;
}

export interface ItemEdit {
  id: string;
  quantity?: number;
  remove?: boolean;
  swap_to_model?: string;
  use_store?: StoreName;
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...init });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // keep default
    }
    throw new ApiError(detail, res.status);
  }
  return (await res.json()) as T;
}

async function stream(url: string, body: unknown, onStep: (s: AgentStep) => void): Promise<AgentRunView> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok || !res.body) {
    let detail = `Request failed (${res.status})`;
    try {
      const j = (await res.json()) as { detail?: string };
      if (j.detail) detail = j.detail;
    } catch {
      // keep default
    }
    throw new ApiError(detail, res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let final: AgentRunView | null = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    let nl = buffer.indexOf('\n');
    while (nl >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) {
        const msg = JSON.parse(line) as { type: string; step?: AgentStep; run?: AgentRunView; detail?: string };
        if (msg.type === 'step' && msg.step) onStep(msg.step);
        else if (msg.type === 'done' && msg.run) final = msg.run;
        else if (msg.type === 'error') throw new ApiError(msg.detail ?? 'Agent error', 500);
      }
      nl = buffer.indexOf('\n');
    }
    if (done) break;
  }
  if (!final) throw new ApiError('The agent stopped before finishing.', 500);
  return final;
}

export interface RunSummary {
  id: string;
  created_at: string;
  status: RunStatus;
  request: string;
  robot_type: string | null;
  robot_label: string | null;
  robot_name?: string;
  budget_jod: number | null;
  total_jod: number;
  mode?: 'shop' | 'maker';
  customer_name?: string;
}

export const agentApi = {
  startStream(message: string, onStep: (s: AgentStep) => void, extras?: StartExtras): Promise<AgentRunView> {
    return stream('/api/v1/agent/runs?stream=1', { message, ...(extras ?? {}) }, onStep);
  },
  updateShop(id: string, patch: Record<string, string | number>): Promise<AgentRunView> {
    return call(`/api/v1/agent/runs/${id}/shop`, { method: 'PATCH', body: JSON.stringify(patch) });
  },
  updateProfile(id: string, patch: { experience?: string; solder?: boolean }): Promise<AgentRunView> {
    return call(`/api/v1/agent/runs/${id}/profile`, { method: 'PATCH', body: JSON.stringify(patch) });
  },
  answerStream(id: string, message: string, onStep: (s: AgentStep) => void): Promise<AgentRunView> {
    return stream(`/api/v1/agent/runs/${id}/answer?stream=1`, { message }, onStep);
  },
  list(): Promise<{ items: RunSummary[] }> {
    return call('/api/v1/agent/runs');
  },
  reportUrl(id: string): string {
    return `/api/v1/agent/runs/${id}/export/report-html?inline=1`;
  },
  start(message: string): Promise<AgentRunView> {
    return call('/api/v1/agent/runs', { method: 'POST', body: JSON.stringify({ message }) });
  },
  get(id: string): Promise<AgentRunView> {
    return call(`/api/v1/agent/runs/${id}`);
  },
  answer(id: string, message: string): Promise<AgentRunView> {
    return call(`/api/v1/agent/runs/${id}/answer`, { method: 'POST', body: JSON.stringify({ message }) });
  },
  edit(id: string, edits: ItemEdit[]): Promise<AgentRunView> {
    return call(`/api/v1/agent/runs/${id}/items`, { method: 'PATCH', body: JSON.stringify({ edits }) });
  },
  approve(id: string, note: string): Promise<AgentRunView> {
    return call(`/api/v1/agent/runs/${id}/approve`, { method: 'POST', body: JSON.stringify({ note }) });
  },
  assembly(id: string): Promise<{ parts: Array<{ name: string; role: string; color: string; printed: boolean; tris: number[] }> }> {
    return call(`/api/v1/agent/runs/${id}/assembly`);
  },
  laserPreviewUrl(id: string, version = 0): string {
    return `/api/v1/agent/runs/${id}/preview/laser-sheet?v=${version}`;
  },
  partThumbUrl(id: string, itemId: string, version = 0): string {
    return `/api/v1/agent/runs/${id}/parts/${encodeURIComponent(itemId)}/thumb.png?v=${version}`;
  },
  robotRenderUrl(id: string, version = 0, size: 'full' | 'preview' = 'full'): string {
    return `/api/v1/agent/runs/${id}/preview/robot-render?v=${version}${size === 'preview' ? '&size=preview' : ''}`;
  },
  wiringPreviewUrl(id: string, kind: 'wiring-svg' | 'wiring-picture' = 'wiring-svg'): string {
    return `/api/v1/agent/runs/${id}/preview/${kind}`;
  },
  reject(id: string, note: string): Promise<AgentRunView> {
    return call(`/api/v1/agent/runs/${id}/reject`, { method: 'POST', body: JSON.stringify({ note }) });
  },
};
