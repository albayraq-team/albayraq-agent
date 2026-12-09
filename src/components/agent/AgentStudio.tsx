import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  BatteryFull,
  Bluetooth,
  Bot,
  Camera,
  CircuitBoard,
  Cog,
  Droplets,
  Fan,
  Flame,
  Gauge,
  Hand,
  Package,
  Printer,
  Radar,
  ScanLine,
  Zap,
  HardHat,
  CircleHelp,
  MessageCircle,
  ShieldAlert,
  ShoppingCart,
  Timer,
  Wrench,
  Store,
  Box,
  Brain,
  CircleCheck,
  CircleX,
  ClipboardCheck,
  Cpu,
  Download,
  Clock3,
  ExternalLink,
  FileText,
  ListChecks,
  Loader2,
  Lock,
  MessageSquare,
  Pencil,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Waypoints,
} from 'lucide-react';
import { Viewer3D, type ViewerPart } from '@/src/components/agent/Viewer3D';
import { agentApi, type AgentCheck, type AgentRunView, type AgentStep, type ItemEdit } from '@/src/lib/agentApi';
import { useLang } from '@/src/lib/i18n';
import { ROLE_HELP, agentNote, robotLabel, roleLabel } from '@/src/lib/labels';
import { storeSearchLinks } from '@/src/lib/planner';
import { FlyingBird } from '@/src/components/brand/FlyingBird';
import { useMode, useShopLink, useShopSettings, type Mode } from '@/src/lib/mode';
import { cn } from '@/src/lib/utils';
import type { StoreName } from '@/src/types';

const T = {
  ar: {
    placeholder: 'اكتب طلب الزبون، مثلاً: بدي روبوت متبع خط بأقل من 60 دينار',
    run: 'جهّز العرض',
    working: 'الوكيل شغّال…',
    examples: 'أمثلة:',
    question: 'الوكيل محتاج جواب قبل ما يبحث',
    answer: 'جاوب',
    jd: 'دينار',
    tabs: { quote: 'العرض', checks: 'الفحوصات', wiring: 'التوصيل', code: 'الكود', design: 'التصميم 3D', steps: 'خطوات الوكيل' },
    total: 'المجموع',
    budget: 'الميزانية',
    left: 'المتبقي',
    over: 'زيادة عن الميزانية',
    prices: 'الأسعار',
    live: 'مباشر',
    estimate: 'تقديري',
    owned: 'عند الزبون',
    part: 'القطعة',
    qty: 'الكمية',
    store: 'المتجر',
    price: 'السعر',
    edit: 'تعديل القائمة',
    doneEdit: 'خلّص التعديل',
    keep: 'نفس القطعة',
    swapTo: 'بدّل إلى',
    apply: 'طبّق التعديلات وأعد الفحص',
    discard: 'تراجع',
    note: 'ملاحظة على العرض (اختياري)',
    approve: 'موافقة على العرض',
    reject: 'رفض',
    waiting: 'بانتظار موافقتك',
    approved: 'تمت الموافقة',
    rejected: 'مرفوض',
    exportsLocked: 'الملفات بتنفتح بعد الموافقة.',
    downloads: 'تنزيل الملفات',
    kinds: {
      'package-zip': 'كل الملفات (ZIP)',
      'quote-csv': 'قائمة القطع والروابط (CSV)',
      'report-html': 'تقرير التكلفة للطباعة',
      'wiring-svg': 'مخطط التوصيل (SVG)',
      'wiring-picture': 'صورة التوصيل بالقطع (SVG)',
      'wiring-csv': 'جدول التوصيل (CSV)',
      code: 'ملف الكود',
      'chassis-stl': 'ملف طباعة الهيكل أو العلبة (STL)',
      'chassis-dxf': 'ملف قص ليزر (DXF)',
      'chassis-scad': 'ملف تصميم قابل للتعديل (OpenSCAD)',
      'robot-render': 'صورة الروبوت أو المشروع',
    } as Record<string, string>,
    agentAdded: 'الوكيل',
    removedByAgent: 'شالها الوكيل:',
    applyOption: 'طبّق هالخيار',
    pinMap: 'توزيع الأطراف',
    signal: 'الإشارة',
    pin: 'الطرف',
    wiringNotes: 'ملاحظات التوصيل',
    libraries: 'المكتبات',
    upload: 'طريقة الرفع',
    copy: 'نسخ',
    copied: 'انسخ',
    render: 'الصورة',
    whole: '3D تفاعلي',
    printedOnly: 'القطع المطبوعة بس',
    loading3d: 'تحميل التصميم…',
    reset: 'إعادة',
    hint3d: 'اسحب للتدوير، والعجلة للتكبير',
    plate: 'الصفيحة',
    weight: 'الوزن',
    printTime: 'وقت الطباعة',
    printCost: 'تكلفة الطباعة',
    hours: 'ساعة',
    grams: 'غرام',
    mm: 'ملم',
    printedParts: 'القطع اللي بتنطبع',
    stlLocked: 'ملف STL بينزل بعد الموافقة على العرض.',
    tool: 'الأداة',
    basedOn: 'بناءً على',
    output: 'النتيجة',
    engine: 'المحرك',
    rules: 'قواعد الوكيل',
    progress: ['فهم الطلب', 'تخطيط القطع والميزانية', 'البحث بالمتاجر', 'فحص التوافق', 'التوصيل والكود والهيكل'],
    error: 'صار خطأ',
  },
  en: {
    placeholder: "Type the customer's request, e.g. a line-following robot under 60 JD",
    run: 'Prepare the quote',
    working: 'Agent is working…',
    examples: 'Examples:',
    question: 'The agent needs an answer before it searches',
    answer: 'Answer',
    jd: 'JD',
    tabs: { quote: 'Quote', checks: 'Checks', wiring: 'Wiring', code: 'Code', design: '3D design', steps: 'Agent steps' },
    total: 'Total',
    budget: 'Budget',
    left: 'Left',
    over: 'Over budget',
    prices: 'Prices',
    live: 'live',
    estimate: 'estimate',
    owned: 'customer-owned',
    part: 'Part',
    qty: 'Qty',
    store: 'Store',
    price: 'Price',
    edit: 'Edit list',
    doneEdit: 'Done editing',
    keep: 'Keep part',
    swapTo: 'Swap to',
    apply: 'Apply edits & re-check',
    discard: 'Discard',
    note: 'Note for the quote (optional)',
    approve: 'Approve quote',
    reject: 'Reject',
    waiting: 'Waiting for your approval',
    approved: 'Approved',
    rejected: 'Rejected',
    exportsLocked: 'Files unlock after approval.',
    downloads: 'Downloads',
    kinds: {
      'package-zip': 'Everything (ZIP)',
      'quote-csv': 'Parts list with links (CSV)',
      'report-html': 'Printable cost report',
      'wiring-svg': 'Wiring schematic (SVG)',
      'wiring-picture': 'Wiring picture with parts (SVG)',
      'wiring-csv': 'Wiring table (CSV)',
      code: 'Code file',
      'chassis-stl': 'Chassis or box print file (STL)',
      'chassis-dxf': 'Laser-cut file (DXF)',
      'chassis-scad': 'Editable design (OpenSCAD)',
      'robot-render': 'Robot or project picture',
    } as Record<string, string>,
    agentAdded: 'Agent',
    removedByAgent: 'Removed by the agent:',
    applyOption: 'Apply this option',
    pinMap: 'Pin map',
    signal: 'Signal',
    pin: 'Pin',
    wiringNotes: 'Wiring notes',
    libraries: 'Libraries',
    upload: 'How to upload',
    copy: 'Copy',
    copied: 'Copy',
    render: 'Picture',
    whole: 'Interactive 3D',
    printedOnly: 'Printed parts only',
    loading3d: 'Loading design…',
    reset: 'Reset',
    hint3d: 'Drag to rotate, scroll to zoom',
    plate: 'Deck',
    weight: 'Weight',
    printTime: 'Print time',
    printCost: 'Print cost',
    hours: 'h',
    grams: 'g',
    mm: 'mm',
    printedParts: 'Printed parts',
    stlLocked: 'The STL file downloads after the quote is approved.',
    tool: 'Tool',
    basedOn: 'Based on',
    output: 'Returned',
    engine: 'Engine',
    rules: 'agent rules',
    progress: ['Understanding the request', 'Planning parts and budget', 'Searching the stores', 'Checking compatibility', 'Wiring, code and chassis'],
    error: 'Something went wrong',
  },
};

// Wording for people building the robot themselves.
const MAKER: Record<'ar' | 'en', Partial<(typeof T)['ar']>> = {
  ar: {
    placeholder: 'احكيلي شو المشروع اللي ببالك (روبوت، إنذار، بيت ذكي…) وقديش ميزانيتك',
    run: 'صمّم مشروعي',
    note: 'ملاحظة لنفسك (اختياري)',
    approve: 'اعتمد القائمة',
    reject: 'مش مناسبة',
    waiting: 'راجع القائمة واعتمدها',
    owned: 'عندك',
  },
  en: {
    placeholder: 'Describe your project (a robot, an alarm, smart home…) and your budget',
    run: 'Design my project',
    note: 'A note for yourself (optional)',
    approve: 'Approve the list',
    reject: 'Not right',
    waiting: 'Review and approve the list',
    owned: 'you own it',
  },
};

const EXAMPLES = [
  'بدي روبوت متبع خط بأقل من 60 دينار',
  'بدي سيارة بتتحكم فيها من التلفون، ميزانيتي 40',
  'روبوت بيبعد عن الحيطان لمشروع تخرج',
  'بدنا روبوت سومو للمسابقة بحدود ١٢٠ دينار',
  'بدي مشروع حساس غاز بيطلق انذار، ميزانيتي 25 دينار',
  'باب بيفتح ببصمة بـ 45 دينار',
  'محطة طقس بتبعت القراءات على التلفون بحدود 35 دينار',
];

type TabKey = 'quote' | 'build' | 'checks' | 'wiring' | 'code' | 'design' | 'steps';

const STEP_ICON: Record<AgentStep['step'], typeof Bot> = {
  understand: Brain,
  plan: ClipboardCheck,
  search: Search,
  check: ShieldCheck,
  fix: Wrench,
  approval: Lock,
  export: Download,
  edit: Pencil,
};

function StatusIcon({ status }: { status: AgentCheck['status'] }) {
  if (status === 'pass') return <CircleCheck className="size-4 shrink-0 text-emerald-300" />;
  if (status === 'warn') return <TriangleAlert className="size-4 shrink-0 text-amber-300" />;
  return <CircleX className="size-4 shrink-0 text-red-300" />;
}

const ROLE_ICON: Record<string, [typeof Bot, string]> = {
  controller: [Cpu, '#4dabf7'],
  flight_controller: [Cpu, '#4dabf7'],
  motor_driver: [CircuitBoard, '#ff8787'],
  drive_motor: [Cog, '#ffd43b'],
  servo: [Cog, '#74c0fc'],
  servo_driver: [CircuitBoard, '#74c0fc'],
  battery: [BatteryFull, '#69db7c'],
  regulator: [Zap, '#ffa94d'],
  line_sensor: [ScanLine, '#63e6be'],
  distance_sensor: [Radar, '#63e6be'],
  wall_sensor: [Radar, '#63e6be'],
  flame_sensor: [Flame, '#ff922b'],
  camera: [Camera, '#b197fc'],
  lidar: [Radar, '#b197fc'],
  imu: [Gauge, '#b197fc'],
  telemetry: [Bluetooth, '#748ffc'],
  radio: [Bluetooth, '#748ffc'],
  chassis: [Box, '#FFCF94'],
  frame_kit: [Box, '#FFCF94'],
  pump: [Droplets, '#4dabf7'],
  gripper: [Hand, '#e599f7'],
  esc: [Zap, '#ffa94d'],
  flight_esc: [Zap, '#ffa94d'],
  props: [Fan, '#ced4da'],
};

function RoleBadge({ role }: { role: string }) {
  const [Icon, color] = ROLE_ICON[role] ?? [Package, '#adb5bd'];
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `${color}1f`, color }}>
      <Icon className="size-5" />
    </span>
  );
}

function useCountUp(value: number, ms = 700): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(a + (value - a) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

function BudgetBar({ total, budget, ar }: { total: number; budget: number; ar: boolean }) {
  const pct = budget > 0 ? (total / budget) * 100 : 0;
  const tone = pct > 100 ? '#ff6b6b' : pct > 92 ? '#ffd43b' : '#69db7c';
  return (
    <div>
      <div className="relative h-2.5 overflow-hidden rounded-full bg-white/[0.08]">
        <div className="absolute inset-y-0 start-0 rounded-full transition-all duration-700" style={{ width: `${Math.min(100, pct)}%`, background: `linear-gradient(90deg, ${tone}99, ${tone})` }} />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-faint">
        <span>{ar ? `${Math.round(pct)}% من الميزانية` : `${Math.round(pct)}% of budget`}</span>
        <span dir="ltr">{total.toFixed(2)} / {budget.toFixed(0)} JD</span>
      </div>
    </div>
  );
}

const EXPECTED_STEPS = 8;

function LiveSteps({ steps, ar, working }: { steps: AgentStep[]; ar: boolean; working: boolean }) {
  const pct = working ? Math.min(92, Math.round((steps.length / EXPECTED_STEPS) * 100)) : 100;
  const current = steps.at(-1);
  return (
    <div className="hud rounded-3xl p-5 sm:p-6">
      <div className="hud-scan" />
      <div className="relative flex flex-col items-center gap-3 pb-4 text-center">
        {working ? <FlyingBird size={88} /> : <FlyingBird size={88} scene={false} />}
        <div className="text-base font-bold">
          {working ? (ar ? 'البيرق طاير يدوّر على أحسن قطع…' : 'Albayraq is out finding the best parts…') : ar ? 'خلص الوكيل' : 'Agent finished'}
        </div>
        <div className="font-tech min-h-4 text-[11px] text-faint" dir="ltr">{current?.tool ?? 'booting agent…'}</div>
        <div className="w-full max-w-sm">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
            <div className="h-full rounded-full bg-gradient-to-l from-signal to-[#ff9ec4] transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="font-tech mt-1 flex justify-between text-[10px] text-faint" dir="ltr">
            <span>{String(steps.length).padStart(2, '0')} steps</span>
            <span>{pct}%</span>
          </div>
        </div>
      </div>
      <ol className="relative space-y-2">
        {steps.map((s, i) => {
          const Icon = STEP_ICON[s.step] ?? Bot;
          return (
            <li key={`${s.at}-${i}`} className="step-in flex gap-3 rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2.5">
              <span className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg', s.step === 'fix' ? 'bg-violet-400/15 text-violet-300' : 'bg-signal/12 text-signal')}>
                <Icon className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{ar ? s.title_ar : s.title_en}</span>
                  <span className="font-tech shrink-0 text-[10px] text-emerald-300">✓ {s.ms}ms</span>
                </div>
                <div className="text-xs leading-relaxed text-muted line-clamp-2">{ar ? s.decided_ar : s.decided_en}</div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function AgentStudio() {
  const { lang } = useLang();
  const ar = lang === 'ar';
  const homeMode = useMode();
  const shopSettings = useShopSettings();
  const shopLink = useShopLink();
  const [message, setMessage] = useState('');
  const [answer, setAnswer] = useState('');
  const [newBudget, setNewBudget] = useState('');
  const [run, setRun] = useState<AgentRunView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, ItemEdit>>({});
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const [tab, setTab] = useState<TabKey>('quote');
  const [assembly, setAssembly] = useState<ViewerPart[] | null>(null);
  const [printedOnly, setPrintedOnly] = useState(false);
  const [designView, setDesignView] = useState<'render' | 'whole' | 'printed' | 'laser'>('render');
  // Live streaming: steps as they arrive, revealed at a readable pace.
  const [liveSteps, setLiveSteps] = useState<AgentStep[]>([]);
  const [shown, setShown] = useState(0);
  const [pendingRun, setPendingRun] = useState<AgentRunView | null>(null);
  const started = useRef(false);
  const mode: Mode = run?.mode ?? homeMode;
  const t = { ...T[lang], ...(mode === 'maker' ? MAKER[lang] : {}) } as (typeof T)['ar'];

  // What the agent should know besides the text: who is asking and their profile.
  function startExtras() {
    const params = new URLSearchParams(window.location.search);
    const m: Mode = params.get('mode') === 'maker' || params.get('mode') === 'shop' ? (params.get('mode') as Mode) : homeMode;
    const exp = params.get('exp');
    const solder = params.get('solder');
    return {
      mode: m,
      profile: m === 'maker' ? { experience: exp, solder: solder === null ? null : solder === '1' } : null,
      shop:
        m === 'shop'
          ? { shop_name: shopSettings.shop_name, shop_phone: shopSettings.shop_phone, labor_jod: shopSettings.labor_jod, margin_pct: shopSettings.margin_pct, valid_days: shopSettings.valid_days }
          : shopLink
            ? { shop_name: shopLink.shop_name, shop_phone: shopLink.shop_phone }
            : null,
    };
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('run');
    const q = params.get('q');
    if (id) agentApi.get(id).then(setRun).catch(() => undefined);
    else if (q) {
      setMessage(q);
      startLive((onStep) => agentApi.startStream(q, onStep, startExtras()));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reveal streamed steps one by one (~0.35 s apart) so they can be read.
  useEffect(() => {
    if (shown >= liveSteps.length) return;
    const timer = window.setTimeout(() => setShown((n) => n + 1), shown === 0 ? 120 : 350);
    return () => window.clearTimeout(timer);
  }, [shown, liveSteps.length]);

  // Show the result once every streamed step has been revealed.
  useEffect(() => {
    if (pendingRun && shown >= liveSteps.length) {
      const timer = window.setTimeout(() => {
        remember(pendingRun);
        setPendingRun(null);
        setBusy(false);
      }, 450);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [pendingRun, shown, liveSteps.length]);

  useEffect(() => {
    setAssembly(null);
    if (run && run.mechanical && tab === 'design') {
      agentApi.assembly(run.id).then((a) => setAssembly(a.parts)).catch(() => setAssembly([]));
    }
  }, [run?.id, run?.trace.length, tab]);

  function remember(next: AgentRunView) {
    setRun(next);
    setEdits({});
    const url = new URL(window.location.href);
    url.searchParams.set('run', next.id);
    url.searchParams.delete('q');
    window.history.replaceState({}, '', url.toString());
  }

  async function startLive(fn: (onStep: (s: AgentStep) => void) => Promise<AgentRunView>) {
    setBusy(true);
    setError(null);
    setLiveSteps([]);
    setShown(0);
    setPendingRun(null);
    try {
      const final = await fn((s) => setLiveSteps((prev) => [...prev, s]));
      setPendingRun(final);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  async function act(fn: () => Promise<AgentRunView>) {
    setBusy(true);
    setError(null);
    try {
      remember(await fn());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const pending = Object.values(edits);
  const setEdit = (id: string, patch: Partial<ItemEdit>) => setEdits((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { id }), ...patch } }));
  const checks = useMemo(() => {
    const order = { fail: 0, warn: 1, pass: 2 };
    return (run?.checks ?? []).slice().sort((a, b) => order[a.status] - order[b.status]);
  }, [run]);
  const over = run ? run.totals.parts_jod > (run.budget_jod ?? 0) : false;
  const ready = Boolean(run && run.status !== 'needs_input' && run.items.length > 0);
  const fails = checks.filter((c) => c.status === 'fail').length;
  const warns = checks.filter((c) => c.status === 'warn').length;
  const passes = checks.length - fails - warns;
  const total = useCountUp(run?.totals.parts_jod ?? 0);
  const fixes = run?.trace.filter((s) => s.step === 'fix' && !/budget/i.test(s.title_en)).length ?? 0;
  const verification = run?.trace.filter((s) => s.step === 'export' && /verif/i.test(s.title_en)).at(-1);
  const streaming = busy && (liveSteps.length > 0 || pendingRun !== null || !run || run.status === 'needs_input');

  // Agent time for this quote: every step's duration up to the approval point.
  const quoteSeconds = run && run.status !== 'needs_input'
    ? Math.max(0.1, Math.round(run.trace.filter((st) => st.step !== 'export').reduce((sum, st) => sum + (st.ms ?? 0), 0) / 100) / 10)
    : null;
  const summaryLine = run
    ? ar
      ? `اختار ${run.items.filter((i) => !i.virtual).length} قطع، فحص ${checks.length} شروط${fixes ? `، وصلّح ${fixes} ${fixes === 1 ? 'مشكلة' : 'مشاكل'} لحاله` : ''}${run.totals.live_priced ? `، و${run.totals.live_priced} أسعار مباشرة` : ''}.`
      : `Picked ${run.items.filter((i) => !i.virtual).length} parts, ran ${checks.length} checks${fixes ? `, fixed ${fixes} problem${fixes === 1 ? '' : 's'} on its own` : ''}${run.totals.live_priced ? `, ${run.totals.live_priced} live prices` : ''}.`
    : '';

  // ---------------------------------------------------------------- input / streaming
  if (!run || (streaming && run.status !== 'needs_input')) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        {!busy ? (
          <div className="glass-card rounded-2xl p-3">
            <textarea
              dir="auto"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && message.trim().length >= 3) {
                  e.preventDefault();
                  startLive((onStep) => agentApi.startStream(message.trim(), onStep, startExtras()));
                }
              }}
              placeholder={t.placeholder}
              className="w-full resize-none bg-transparent px-2 py-1 text-lg text-white placeholder:text-faint focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-faint">{t.examples}</span>
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" dir="rtl" onClick={() => setMessage(ex)} className="rounded-full border border-white/12 px-3 py-1 text-muted hover:text-ink hover:border-signal/50 cursor-pointer">
                    {ex}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={message.trim().length < 3}
                onClick={() => startLive((onStep) => agentApi.startStream(message.trim(), onStep, startExtras()))}
                className="btn-glow inline-flex items-center gap-2 rounded-xl bg-signal px-5 py-2.5 font-semibold text-signal-ink disabled:opacity-40 cursor-pointer"
              >
                <Send className="size-4" />
                {t.run}
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-white/[0.04] px-4 py-3 text-ink" dir="auto">
            <span className="text-xs text-faint">{ar ? 'طلب الزبون' : 'Request'}: </span>
            {message}
          </div>
        )}
        {busy ? <LiveSteps steps={liveSteps.slice(0, shown)} ar={ar} working={shown < liveSteps.length || !pendingRun} /> : null}
        {error ? <ErrorBox text={`${t.error}: ${error}`} /> : null}
      </div>
    );
  }

  // ---------------------------------------------------------------- result
  return (
    <div className={cn('space-y-5', run.status === 'awaiting_approval' && ready ? 'pb-28' : '')}>
      {/* Conversation */}
      <div className="space-y-2">
        {run.messages.map((m, i) => (
          <div key={i} className={cn('fade-up flex gap-3 rounded-2xl px-4 py-3', m.from === 'owner' ? 'bg-white/[0.04]' : 'border border-signal/15 bg-signal/[0.06]')} style={{ animationDelay: `${i * 60}ms` }}>
            <div className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full', m.from === 'owner' ? 'bg-white/10' : 'bg-signal/15 text-signal')}>
              {m.from === 'owner' ? <MessageSquare className="size-3.5" /> : <Bot className="size-3.5" />}
            </div>
            <p dir="auto" className={cn('text-sm leading-relaxed whitespace-pre-line', m.from === 'owner' ? 'text-ink' : 'text-muted')}>
              {m.from === 'agent' && !ar && m.text_en ? m.text_en : m.text}
            </p>
          </div>
        ))}
      </div>

      {run.status === 'needs_input' ? (
        <div className="glass-card fade-up rounded-2xl border border-signal/40 p-5 space-y-3">
          <p className="text-sm font-semibold text-signal">{t.question}</p>
          <p dir="auto" className="text-ink">{ar ? run.question_ar : run.question_en}</p>
          {run.suggested_budget_jod ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => startLive((onStep) => agentApi.answerStream(run.id, String(run.suggested_budget_jod), onStep))}
              className="btn-glow inline-flex items-center gap-2 rounded-xl bg-signal px-4 py-2 text-sm font-semibold text-signal-ink disabled:opacity-40 cursor-pointer"
            >
              <Send className="size-4" />
              {ar ? `استخدم الميزانية المعتادة: ${run.suggested_budget_jod} دينار` : `Use the typical budget: ${run.suggested_budget_jod} JD`}
            </button>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {['30', '50', '80', '120', '200'].map((v) => (
              <button key={v} type="button" onClick={() => setAnswer(v)} className="rounded-full border border-white/12 px-3 py-1 text-xs text-muted hover:text-ink cursor-pointer">
                {v} {t.jd}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              dir="auto"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && answer.trim()) startLive((onStep) => agentApi.answerStream(run.id, answer.trim(), onStep));
              }}
              className="min-w-0 flex-1 rounded-xl border border-white/12 bg-canvas px-3 py-2 text-white focus:border-signal focus:outline-none"
            />
            <button type="button" disabled={busy || !answer.trim()} onClick={() => startLive((onStep) => agentApi.answerStream(run.id, answer.trim(), onStep))} className="btn-glow inline-flex items-center gap-2 rounded-xl bg-signal px-4 py-2 font-semibold text-signal-ink disabled:opacity-40 cursor-pointer">
              <Send className="size-4" />
              {t.answer}
            </button>
          </div>
          {busy ? <LiveSteps steps={liveSteps.slice(0, shown)} ar={ar} working={shown < liveSteps.length || !pendingRun} /> : null}
        </div>
      ) : null}

      {error ? <ErrorBox text={`${t.error}: ${error}`} /> : null}

      {ready ? (
        <>
          {/* Hero summary */}
          <div className="glass-card fade-up grid overflow-hidden rounded-3xl lg:grid-cols-[1.15fr_1fr]">
            <div className="relative min-h-[240px] bg-gradient-to-br from-[#3a1626] to-[#140509]">
              {run.mechanical ? (
                <LoadingImg src={agentApi.robotRenderUrl(run.id, run.trace.length, 'preview')} label={ar ? 'جاري رسم الصورة…' : 'Drawing the picture…'} className="h-full w-full object-contain" />
              ) : (
                <div className="grid h-full place-items-center text-faint"><Bot className="size-16" /></div>
              )}
              <span className="absolute top-3 start-3 rounded-full bg-black/40 px-3 py-1 text-[11px] text-muted backdrop-blur">{run.robot_type === 'smart_device' ? (ar ? 'شكل المشروع المتوقع' : 'Expected project') : ar ? 'شكل الروبوت المتوقع' : 'Expected robot'}</span>
            </div>
            <div className="space-y-4 p-5 sm:p-6">
              <div>
                <div className="text-xs text-faint">{mode === 'maker' ? (ar ? 'مشروعك' : 'Your project') : ar ? 'عرض سعر' : 'Quote'}{mode === 'shop' && run.shop?.customer_name ? ` · ${run.shop.customer_name}` : ''} · <span dir="ltr">#{run.id.slice(0, 6).toUpperCase()}</span></div>
                <h1 className="mt-1 text-2xl font-bold">{run.robot_type === 'smart_device' && run.robot_label ? (lang === 'ar' ? run.robot_label : run.robot_name) : robotLabel(run.robot_type, lang)}</h1>
                <StatusPill status={run.status} t={t} />
              </div>
              <p className="text-sm text-muted leading-relaxed">{summaryLine}</p>
              {quoteSeconds !== null ? (
                <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-emerald-300/25 bg-emerald-300/[0.07] px-3 py-1.5 text-xs">
                  <Clock3 className="size-3.5 text-emerald-300" />
                  <span className="text-emerald-200">{ar ? `العرض جهز خلال ${quoteSeconds} ثانية` : `Quote ready in ${quoteSeconds} s`}</span>
                  <span className="text-faint">{ar ? '· يدوياً: 45–60 دقيقة' : '· by hand: 45–60 min'}</span>
                </div>
              ) : null}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-white/[0.05] px-2 py-3">
                  <div className="text-[11px] text-faint">{t.total}</div>
                  <div className={cn('text-xl font-bold tabular-nums', over ? 'text-red-300' : 'text-emerald-200')} dir="ltr">{total.toFixed(2)}</div>
                  <div className="text-[10px] text-faint">{t.jd}</div>
                </div>
                <div className="rounded-xl bg-white/[0.05] px-2 py-3">
                  <div className="text-[11px] text-faint">{ar ? 'القطع' : 'Parts'}</div>
                  <div className="text-xl font-bold tabular-nums">{run.items.filter((i) => !i.virtual).length}</div>
                  <div className="text-[10px] text-faint">{run.totals.live_priced ? `${run.totals.live_priced} ${t.live}` : t.estimate}</div>
                </div>
                <button type="button" onClick={() => setTab('checks')} className="rounded-xl bg-white/[0.05] px-2 py-3 hover:bg-white/[0.08] cursor-pointer">
                  <div className="text-[11px] text-faint">{t.tabs.checks}</div>
                  <div className="text-xl font-bold tabular-nums"><span className="text-emerald-300">{passes}</span><span className="text-faint">/</span><span className="text-amber-300">{warns}</span><span className="text-faint">/</span><span className="text-red-300">{fails}</span></div>
                  <div className="text-[10px] text-faint">✓ ! ✗</div>
                </button>
              </div>
              <BudgetBar total={run.totals.parts_jod} budget={run.budget_jod ?? 0} ar={ar} />
              {run.status === 'awaiting_approval' ? (
                <form
                  className="mt-2 flex items-center gap-2 text-[11px] text-faint"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = Number(newBudget);
                    if (v > 0) startLive((onStep) => agentApi.answerStream(run.id, String(Math.round(v)), onStep));
                  }}
                >
                  <span>{run.understanding?.budget_assumed ? (ar ? 'ميزانية مفترضة، غيّرها:' : 'Assumed budget, change it:') : ar ? 'غيّر الميزانية:' : 'Change the budget:'}</span>
                  <input dir="ltr" inputMode="numeric" value={newBudget} onChange={(e) => setNewBudget(e.target.value.replace(/[^\d]/g, ''))} placeholder={String(run.budget_jod ?? '')} className="w-16 rounded border border-white/15 bg-black/20 px-2 py-0.5 text-ink" />
                  <span>JD</span>
                  <button type="submit" disabled={busy || !newBudget} className="rounded border border-white/15 px-2 py-0.5 text-muted hover:text-ink disabled:opacity-40 cursor-pointer">{ar ? 'أعد الحساب' : 'Re-quote'}</button>
                </form>
              ) : null}
              {mode === 'shop' && run.shop && (run.shop.labor_jod || run.shop.margin_pct) ? (
                <div className="flex items-center justify-between rounded-xl border border-signal/25 bg-signal/[0.06] px-4 py-2.5 text-sm">
                  <span className="text-muted">{ar ? 'السعر للزبون' : 'Customer price'}{run.shop.customer_name ? ` · ${run.shop.customer_name}` : ''}</span>
                  <b className="text-lg tabular-nums text-signal" dir="ltr">{customerTotal(run).toFixed(2)} JD</b>
                </div>
              ) : null}
              {run.build_guide ? (
                <button type="button" onClick={() => setTab('build')} className="flex w-full flex-wrap items-center gap-2 text-xs text-muted cursor-pointer">
                  <span className={cn('rounded-full px-2.5 py-1', ['', 'bg-emerald-400/15 text-emerald-200', 'bg-amber-300/15 text-amber-200', 'bg-red-400/15 text-red-200'][run.build_guide.difficulty])}>
                    {ar ? 'الصعوبة' : 'Difficulty'}: {ar ? run.build_guide.difficulty_ar : run.build_guide.difficulty_en}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1"><Timer className="size-3.5" />~{run.build_guide.hours} {ar ? 'ساعة تجميع' : 'h to build'}</span>
                  {run.build_guide.solder_parts.length ? <span className="rounded-full bg-white/[0.06] px-2.5 py-1">{run.build_guide.solder_parts.length} {ar ? 'قطع بدها لحام' : 'need soldering'}</span> : <span className="rounded-full bg-white/[0.06] px-2.5 py-1">{ar ? 'بدون لحام' : 'No soldering'}</span>}
                </button>
              ) : null}
            </div>
          </div>

          {/* Approved / rejected panels */}
          {run.status === 'approved' ? (
            <div className="glass-card pop-in rounded-3xl border border-emerald-400/30 p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-4">
                <span className="grid size-14 place-items-center rounded-full bg-emerald-400/15 text-emerald-300"><CircleCheck className="size-8" /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-lg font-bold">{mode === 'maker' ? (ar ? 'القائمة جاهزة، يلا نبني!' : "Your list is ready, let's build!") : ar ? 'تمت الموافقة على العرض' : 'Quote approved'}</div>
                  <div className="text-sm text-muted">{ar ? 'الوكيل جهّز كل الملفات وفتح كل ملف من جديد وتأكد منه.' : 'The agent built every file and re-opened each one to verify it.'}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {run.exports.filter((e) => e.kind === 'package-zip').map((e) => (
                    <a key={e.kind} href={e.url} className="btn-glow inline-flex items-center gap-2 rounded-xl bg-signal px-5 py-3 font-semibold text-signal-ink">
                      <Download className="size-5" />
                      {t.kinds['package-zip']}
                    </a>
                  ))}
                  <a href={agentApi.reportUrl(run.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm text-ink hover:bg-white/[0.05]">
                    <Printer className="size-4" />
                    {mode === 'maker' ? (ar ? 'اطبع القائمة والدليل' : 'Print list and guide') : ar ? 'اطبع العرض للزبون' : 'Print for the customer'}
                  </a>
                  {mode === 'maker' && run.shop?.shop_phone ? (
                    <a href={whatsappLink(run, ar)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-semibold text-[#0b2e17] hover:brightness-105">
                      <MessageCircle className="size-4" />
                      {ar ? `ابعث القائمة لـ ${run.shop.shop_name}` : `Send the list to ${run.shop.shop_name}`}
                    </a>
                  ) : null}
                  {mode === 'maker' ? <CopyButton text={shoppingText(run, ar)} label={ar ? 'انسخ قائمة الشراء' : 'Copy shopping list'} /> : null}
                </div>
              </div>
              {verification ? (
                <ul className="mt-4 grid gap-1.5 sm:grid-cols-2">
                  {verification.output.split(' | ').map((line) => (
                    <li key={line} className="flex items-start gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-xs text-muted" dir="ltr">
                      <span className={line.startsWith('✓') ? 'text-emerald-300' : 'text-red-300'}>{line.slice(0, 1)}</span>
                      <span className="min-w-0 break-words">{line.slice(2)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                {run.exports.filter((e) => e.kind !== 'package-zip').map((e) => (
                  <a key={e.kind} href={e.url} className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs text-muted hover:text-ink">
                    <Download className="size-3.5" />
                    {t.kinds[e.kind] ?? e.kind}
                  </a>
                ))}
              </div>
            </div>
          ) : null}
          {run.status === 'rejected' ? (
            <div className="glass-card fade-up flex items-center gap-3 rounded-2xl border border-red-400/30 p-5 text-sm">
              <Ban className="size-6 text-red-300" />
              {t.rejected}
            </div>
          ) : null}

          {/* Tabs */}
          <div className="sticky top-16 z-20 -mx-1 flex gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-canvas/85 p-1 backdrop-blur">
            {(
              [
                ['quote', FileText, mode === 'maker' ? (ar ? 'القطع' : 'Parts') : t.tabs.quote, null],
                ['build', Wrench, ar ? 'دليل التجميع' : 'Build guide', run.build_guide ? run.build_guide.difficulty_ar && (ar ? run.build_guide.difficulty_ar : run.build_guide.difficulty_en) : null],
                ['checks', ListChecks, t.tabs.checks, fails ? `${fails}✗` : warns ? `${warns}!` : '✓'],
                ['wiring', Waypoints, t.tabs.wiring, null],
                ['code', Cpu, t.tabs.code, null],
                ['design', Box, t.tabs.design, null],
                ['steps', Bot, t.tabs.steps, String(run.trace.length)],
              ] as Array<[TabKey, typeof Bot, string, string | null]>
            ).map(([key, Icon, label, badge]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm transition-colors cursor-pointer', tab === key ? 'bg-signal text-signal-ink font-semibold' : 'text-muted hover:bg-white/[0.05] hover:text-ink')}
              >
                <Icon className="size-4" />
                {label}
                {badge ? <span className={cn('rounded px-1.5 text-[11px]', tab === key ? 'bg-black/15' : 'bg-white/[0.08] text-faint')}>{badge}</span> : null}
              </button>
            ))}
          </div>

          <div key={tab} className="fade-up">
          {tab === 'quote' ? (
            <div className="space-y-3">
              {mode === 'shop' ? <CustomerPricing run={run} ar={ar} onSaved={setRun} /> : null}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-faint">
                <span>
                  {t.prices}: {run.totals.live_priced} {t.live} · {run.totals.estimated} {t.estimate}
                  {run.totals.owned ? ` · ${run.totals.owned} ${t.owned}` : ''}
                </span>
                {run.status === 'awaiting_approval' ? (
                  <button type="button" onClick={() => setEditing((v) => !v)} className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-muted hover:text-ink cursor-pointer">
                    <Pencil className="size-3.5" />
                    {editing ? t.doneEdit : t.edit}
                  </button>
                ) : null}
              </div>
              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/10 bg-surface">
                {run.items.filter((item) => !item.virtual).map((item) => {
                  const edit = edits[item.id];
                  const removed = edit?.remove;
                  return (
                    <div key={item.id} className={cn('flex flex-wrap items-center gap-3 px-4 py-3', removed && 'opacity-40')}>
                      <PartThumb src={run.mechanical ? agentApi.partThumbUrl(run.id, item.id, run.trace.length) : null} role={item.role} />
                      <div className="min-w-[160px] flex-1">
                        <div className="flex items-center gap-1 text-xs text-faint">
                          {roleLabel(item.role, lang)}
                          {ROLE_HELP[item.role] && mode === 'shop' ? (
                            <span title={ROLE_HELP[item.role][lang]} className="cursor-help text-faint/70 hover:text-signal"><CircleHelp className="size-3.5" /></span>
                          ) : null}
                        </div>
                        <div className="font-medium" dir="ltr" style={{ textAlign: ar ? 'right' : 'left' }}>{item.name}</div>
                        {!item.owned ? (
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-faint">
                            <span>{ar ? 'ابحث عنها:' : 'Find it:'}</span>
                            {storeSearchLinks(item.name, item.model).map((l) => (
                              <a key={l.store} href={l.url} target="_blank" rel="noreferrer" className="hover:text-signal underline decoration-white/20 underline-offset-2">{l.label}</a>
                            ))}
                          </div>
                        ) : null}
                        {mode === 'maker' && ROLE_HELP[item.role] ? <div className="mt-0.5 text-xs leading-relaxed text-muted">{ROLE_HELP[item.role][lang]}</div> : null}
                        {item.added_by_agent ? (() => {
                          const note = agentNote(item.added_by_agent, ar ? 'ar' : 'en');
                          const translated = !ar || note !== item.added_by_agent;
                          return <div className="mt-0.5 text-[11px] text-violet-300" dir={translated ? undefined : 'ltr'} style={{ textAlign: ar ? 'right' : 'left' }}>{t.agentAdded}: {note}</div>;
                        })() : null}
                        {item.role === 'controller' && run.features?.length ? (
                          <div className="mt-1 inline-flex flex-wrap items-center gap-1.5 rounded-md border border-emerald-300/30 bg-emerald-300/10 px-2 py-0.5 text-[11px] text-emerald-200">
                            <CircleCheck className="size-3" />
                            {ar
                              ? `فيها ${run.features.map((f) => (f === 'wifi' ? 'واي فاي' : 'بلوتوث')).join(' و')} مدمج، بدون قطعة إضافية`
                              : `${run.features.map((f) => (f === 'wifi' ? 'Wi-Fi' : 'Bluetooth')).join(' and ')} built in, no extra module`}
                          </div>
                        ) : null}
                        {item.unverified ? (
                          <div className="mt-1 inline-flex flex-wrap items-center gap-1.5 rounded-md border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[11px] text-amber-200">
                            <TriangleAlert className="size-3" />
                            {ar ? 'مواصفات غير مؤكدة: طابقها مع الداتاشيت قبل التوصيل' : 'Specs not verified: check the datasheet before wiring'}
                            {item.datasheet ? <a href={item.datasheet} target="_blank" rel="noreferrer" className="underline">{ar ? 'الداتاشيت' : 'datasheet'}</a> : null}
                          </div>
                        ) : null}
                      </div>
                      <div className="text-sm text-muted">× {editing && !item.owned ? (
                        <input type="number" min={0} max={50} value={edit?.quantity ?? item.purchase_quantity} onChange={(e) => setEdit(item.id, { quantity: Number(e.target.value) })} className="w-14 rounded border border-white/12 bg-canvas px-1.5 py-0.5" />
                      ) : item.purchase_quantity}</div>
                      <div className="w-[190px] text-sm">
                        {item.owned ? <span className="text-muted">{t.owned}</span> : editing ? (
                          <select value={edit?.use_store ?? item.offer?.store ?? ''} onChange={(e) => setEdit(item.id, { use_store: e.target.value as StoreName })} className="w-full rounded border border-white/12 bg-canvas px-2 py-1 text-xs">
                            {item.offers.map((o) => (
                              <option key={o.store} value={o.store}>{o.store === 'market' && ar ? 'سعر السوق' : o.label} · {Number(o.price_jod).toFixed(2)} · {o.is_estimate ? t.estimate : t.live}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            {item.offer?.store === 'market' && ar ? 'سعر السوق' : item.offer?.label}
                            <span className={cn('rounded px-1.5 text-[10px]', item.price_source === 'live' ? 'bg-emerald-400/15 text-emerald-200' : 'bg-white/[0.06] text-faint')}>{item.price_source === 'live' ? t.live : t.estimate}</span>
                            {item.offer?.product_url ? <a href={item.offer.product_url} target="_blank" rel="noreferrer" className="text-signal"><ExternalLink className="size-3.5" /></a> : null}
                          </span>
                        )}
                      </div>
                      <div className="w-20 text-end font-semibold tabular-nums" dir="ltr">{item.line_jod.toFixed(2)}</div>
                      {editing && !item.owned ? (
                        <div className="flex w-full items-center gap-2 sm:w-auto">
                          {(run.alternatives[item.role] ?? []).length ? (
                            <select value={edit?.swap_to_model ?? ''} onChange={(e) => setEdit(item.id, { swap_to_model: e.target.value || undefined })} className="rounded border border-white/12 bg-canvas px-2 py-1 text-xs">
                              <option value="">{t.keep}</option>
                              {run.alternatives[item.role].map((a) => <option key={a.model} value={a.model}>{t.swapTo} {a.name} (~{a.catalog_price_jod.toFixed(1)})</option>)}
                            </select>
                          ) : null}
                          <button type="button" aria-label="remove" onClick={() => setEdit(item.id, { remove: !removed })} className="text-faint hover:text-red-300 cursor-pointer"><Trash2 className="size-4" /></button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {pending.length ? (
                <div className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => act(() => agentApi.edit(run.id, pending))} className="inline-flex items-center gap-2 rounded-md bg-signal px-4 py-2 text-sm font-semibold text-signal-ink cursor-pointer">
                    {busy ? <Loader2 className="size-4 animate-spin" /> : <Pencil className="size-4" />}
                    {t.apply} ({pending.length})
                  </button>
                  <button type="button" onClick={() => setEdits({})} className="rounded-md px-3 py-2 text-sm text-muted cursor-pointer">{t.discard}</button>
                </div>
              ) : null}
              {run.removed.length ? <p className="text-xs text-faint">{t.removedByAgent} <span dir="ltr">{run.removed.map((r) => r.name).join(' · ')}</span></p> : null}
            </div>
          ) : null}

          {tab === 'build' && run.build_guide ? <BuildTab run={run} ar={ar} onSaved={setRun} /> : null}
          {tab === 'checks' ? (
            <ul className="space-y-2">
              {checks.map((c) => (
                <li key={c.id} className="flex gap-3 rounded-lg border border-white/[0.08] bg-surface px-4 py-3">
                  <StatusIcon status={c.status} />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium" dir="auto">{ar ? c.title_ar : c.title_en}</div>
                    <div className="text-sm text-muted leading-relaxed" dir="auto">{ar ? c.detail_ar : c.detail_en}</div>
                    {c.fix?.action === 'use_store' && run.status === 'awaiting_approval' ? (
                      <button type="button" disabled={busy} onClick={() => {
                        const item = run.items.find((i) => i.role === c.fix?.role);
                        if (item && c.fix?.store) act(() => agentApi.edit(run.id, [{ id: item.id, use_store: c.fix!.store }]));
                      }} className="mt-1 text-sm text-signal hover:underline cursor-pointer">{t.applyOption}</button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          {tab === 'wiring' && run.wiring ? <WiringTab run={run} ar={ar} t={t} /> : null}

          {tab === 'code' && run.code ? <CodeTab code={run.code} ar={ar} t={t} /> : null}

          {tab === 'design' && run.mechanical ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {([['render', t.render], ['whole', t.whole], ['printed', t.printedOnly], ...(run.mechanical.laser ? [['laser', ar ? 'قص ليزر' : 'Laser cut']] : [])] as Array<['render' | 'whole' | 'printed' | 'laser', string]>).map(([v, label]) => (
                  <button key={v} type="button" onClick={() => { setDesignView(v); setPrintedOnly(v === 'printed'); }} className={cn('rounded-md border px-3 py-1.5 text-sm cursor-pointer', designView === v ? 'border-signal bg-signal/10 text-signal' : 'border-white/15 text-muted')}>{label}</button>
                ))}
              </div>
              {designView === 'render' ? (
                <a href={agentApi.robotRenderUrl(run.id, run.trace.length)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-white/10">
                  <LoadingImg src={agentApi.robotRenderUrl(run.id, run.trace.length, 'preview')} label={ar ? 'جاري رسم الصورة…' : 'Drawing the picture…'} alt={t.render} className="w-full" />
                </a>
              ) : designView === 'laser' && run.mechanical.laser ? (
                <div className="space-y-3">
                  <a href={agentApi.laserPreviewUrl(run.id, run.trace.length)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-white/10 bg-[#f7f3ee]">
                    <img src={agentApi.laserPreviewUrl(run.id, run.trace.length)} alt={ar ? 'لوح القص بالليزر' : 'Laser-cut sheet'} className="w-full" />
                  </a>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {(
                      [
                        ['chassis-stl', ar ? 'طباعة ثلاثية الأبعاد' : '3-D print', ar ? 'اطبعه PLA مع الأعمدة والحوامل جاهزة.' : 'Print in PLA with standoffs and brackets built in.'],
                        ['chassis-dxf', ar ? 'قص ليزر' : 'Laser cut', ar ? `أكريليك أو خشب 3 ملم، لوح ${run.mechanical.laser.sheet_w}×${run.mechanical.laser.sheet_h} ملم. قص الثقوب أول. استخدم أعمدة نحاس M3.` : `3 mm acrylic or plywood, ${run.mechanical.laser.sheet_w}×${run.mechanical.laser.sheet_h} mm sheet. Cut holes first. Use M3 brass standoffs.`],
                        ['chassis-scad', ar ? 'عدّل بنفسك' : 'Edit it yourself', ar ? 'افتحه بـ OpenSCAD (مجاني)، غيّر السماكة أو مقاس الثقوب أو الطول، وطلّع STL جديد.' : 'Open in OpenSCAD (free), change thickness, hole size or length, export a new STL.'],
                      ] as Array<[string, string, string]>
                    ).map(([kind, title, body]) => {
                      const file = run.exports.find((e) => e.kind === kind);
                      return (
                        <div key={kind} className="rounded-xl border border-white/10 bg-surface p-3 text-sm">
                          <div className="mb-1 flex items-center justify-between gap-2 font-semibold">
                            {title}
                            {file ? (
                              <a href={file.url} className="inline-flex items-center gap-1 text-xs text-signal hover:underline"><Download className="size-3.5" />{kind.replace('chassis-', '').toUpperCase()}</a>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-normal text-faint"><Lock className="size-3" />{ar ? 'بعد الموافقة' : 'after approval'}</span>
                            )}
                          </div>
                          <p className="text-xs leading-relaxed text-muted">{body}</p>
                        </div>
                      );
                    })}
                  </div>
                  {!run.mechanical.laser.fits_bed ? <p className="text-xs text-amber-300">{ar ? 'اللوح أكبر من 600×400 ملم، فقسّم القطع على لوحين.' : 'The sheet is larger than 600×400 mm; split the pieces across two sheets.'}</p> : null}
                </div>
              ) : (
                <Viewer3D parts={assembly} printedOnly={printedOnly} labels={{ loading: t.loading3d, reset: t.reset, hint: t.hint3d }} />
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label={t.plate} value={`${run.mechanical.plate.length_mm}×${run.mechanical.plate.width_mm}`} unit={t.mm} />
                <Stat label={t.weight} value={String(run.mechanical.print.weight_g)} unit={t.grams} />
                <Stat label={t.printTime} value={String(run.mechanical.print.hours)} unit={t.hours} />
                <Stat label={t.printCost} value={run.mechanical.print.cost_jod.toFixed(2)} unit={t.jd} />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-surface p-4 text-sm">
                  <div className="mb-2 font-semibold">{t.printedParts}</div>
                  <ul className="space-y-1 text-muted">
                    {run.mechanical.printed.map((p) => <li key={p.name} className="flex justify-between gap-3"><span>{ar ? p.name_ar : p.name}</span><span className="tabular-nums" dir="ltr">{p.volume_cm3} cm³</span></li>)}
                  </ul>
                  {run.status !== 'approved' ? <p className="mt-3 flex items-center gap-1.5 text-xs text-faint"><Lock className="size-3.5" />{t.stlLocked}</p> : null}
                </div>
                <div className="rounded-xl border border-white/10 bg-surface p-4">
                  <ul className="list-disc space-y-1.5 ps-5 text-sm text-muted">
                    {(ar ? run.mechanical.notes_ar : run.mechanical.notes_en).map((n) => <li key={n}>{n}</li>)}
                  </ul>
                </div>
              </div>
              {run.mechanical.checks?.length ? (
                <div className="rounded-xl border border-white/10 bg-surface p-4 text-sm">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold"><Gauge className="size-4 text-signal" />{ar ? 'الفحص الهندسي للتصميم' : 'Engineering check'}</div>
                    <span className="text-xs text-faint">
                      {(() => {
                        const graded = run.mechanical.checks.filter((c) => c.status !== 'info');
                        const ok = graded.filter((c) => c.status === 'ok').length;
                        return ar ? `${ok} من ${graded.length} فحص ناجح` : `${ok} of ${graded.length} checks pass`;
                      })()}
                    </span>
                  </div>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {run.mechanical.checks.map((c) => (
                      <li key={c.id} className="flex items-start gap-2 rounded-lg border border-white/5 bg-white/[0.02] p-2.5">
                        {c.status === 'ok' ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-400" /> : c.status === 'warn' ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-300" /> : <Gauge className="mt-0.5 size-4 shrink-0 text-sky-300" />}
                        <div className="min-w-0">
                          <div className="font-medium text-ink">{ar ? c.label_ar : c.label_en}</div>
                          <div className="text-xs leading-relaxed text-muted">{ar ? c.value_ar : c.value_en}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === 'steps' ? (
            <div>
              <div className="mb-3 text-xs text-faint" dir="ltr" style={{ textAlign: ar ? 'right' : 'left' }}>{t.engine}: {run.engine === 'rules' ? t.rules : run.engine}</div>
              <ol className="relative space-y-4 border-s border-white/10 ps-6">
                {run.trace.map((s, i) => {
                  const Icon = STEP_ICON[s.step] ?? Bot;
                  return (
                    <li key={i} className="relative">
                      <span className="absolute -start-[35px] top-0 grid size-[22px] place-items-center rounded-full border border-white/15 bg-elevated"><Icon className="size-3 text-signal" /></span>
                      <div className="font-medium" dir="auto">{ar ? s.title_ar : s.title_en}</div>
                      <p className="mt-0.5 text-sm text-muted leading-relaxed" dir="auto">{ar ? s.decided_ar : s.decided_en}</p>
                      <details className="mt-1 text-xs text-faint">
                        <summary className="cursor-pointer select-none hover:text-muted">{s.tool ? `${t.tool}: ` : `${t.basedOn}: `}<span dir="ltr">{s.tool ?? s.based_on}</span> · {s.ms} ms</summary>
                        <div className="mt-1 space-y-1 break-words" dir="ltr" style={{ textAlign: ar ? 'right' : 'left' }}>
                          <div>{t.basedOn}: {s.based_on}</div>
                          <div>{t.output}: {s.output}</div>
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}
          </div>
        </>
      ) : null}

      {/* Sticky approval bar */}
      {ready && run.status === 'awaiting_approval' ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#1b0810]/90 backdrop-blur-lg">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-6">
            <div className="flex items-center gap-2">
              <Lock className="size-4 text-signal" />
              <div>
                <div className="text-xs text-faint">{t.waiting}</div>
                <div className={cn('text-lg font-bold tabular-nums', over ? 'text-red-300' : 'text-emerald-200')} dir="ltr">{run.totals.parts_jod.toFixed(2)} <span className="text-xs font-normal text-faint">/ {(run.budget_jod ?? 0).toFixed(0)} JD</span></div>
              </div>
            </div>
            <input dir="auto" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.note} className="hidden min-w-[160px] flex-1 rounded-xl border border-white/12 bg-canvas px-3 py-2 text-sm text-white placeholder:text-faint focus:border-signal focus:outline-none sm:block" />
            <div className="flex w-full gap-2 sm:ms-auto sm:w-auto">
              <button type="button" disabled={busy} onClick={() => act(() => agentApi.reject(run.id, note))} className="inline-flex justify-center items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-muted hover:text-ink cursor-pointer">
                <Ban className="size-4" />
                {t.reject}
              </button>
              <button type="button" disabled={busy || pending.length > 0} onClick={() => act(() => agentApi.approve(run.id, note))} className="btn-glow inline-flex flex-1 justify-center sm:flex-none items-center gap-2 rounded-xl bg-signal px-6 py-2.5 font-bold text-signal-ink disabled:opacity-40 cursor-pointer">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <CircleCheck className="size-5" />}
                {t.approve}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function customerTotal(run: AgentRunView): number {
  const parts = run.totals.parts_jod;
  const margin = Math.round(parts * ((run.shop?.margin_pct ?? 0) / 100) * 100) / 100;
  return Math.round((parts + margin + (run.shop?.labor_jod ?? 0)) * 100) / 100;
}

function shoppingText(run: AgentRunView, ar: boolean): string {
  const g = run.build_guide;
  const lines = [`${ar ? 'قائمة قطع' : 'Parts list'}: ${run.robot_type === 'smart_device' && run.robot_label ? (ar ? run.robot_label : run.robot_name) : robotLabel(run.robot_type, ar ? 'ar' : 'en')} (#${run.id.slice(0, 6).toUpperCase()})`, ''];
  if (g) {
    for (const sg of g.shopping) {
      lines.push(`— ${sg.label}`);
      for (const i of sg.items) lines.push(`${i.qty} × ${i.name} (${i.model}) — ${i.line_jod.toFixed(2)} JD`);
      lines.push('');
    }
  }
  lines.push(`${ar ? 'المجموع' : 'Total'}: ${run.totals.parts_jod.toFixed(2)} JD`);
  if (g?.solder_parts.length && run.profile?.solder === false) lines.push(ar ? `بدي تلحموا: ${g.solder_parts.join('، ')}` : `Please solder: ${g.solder_parts.join(', ')}`);
  return lines.join('\n');
}

function whatsappLink(run: AgentRunView, ar: boolean): string {
  const phone = (run.shop?.shop_phone ?? '').replace(/[^\d]/g, '');
  const isDevice = run.robot_type === 'smart_device';
  const hello = ar ? `مرحبا، صممت ${isDevice ? 'مشروع' : 'روبوت'} على البيرق وبدي هالقطع:` : `Hi, I designed a ${isDevice ? 'project' : 'robot'} on Albayraq and would like these parts:`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(`${hello}\n\n${shoppingText(run, ar)}`)}`;
}

function CustomerPricing({ run, ar, onSaved }: { run: AgentRunView; ar: boolean; onSaved: (r: AgentRunView) => void }) {
  const locked = run.status !== 'awaiting_approval';
  const [form, setForm] = useState({
    customer_name: run.shop?.customer_name ?? '',
    labor_jod: run.shop?.labor_jod ?? 0,
    margin_pct: run.shop?.margin_pct ?? 0,
    valid_days: run.shop?.valid_days ?? 7,
  });
  const [saved, setSaved] = useState(true);
  const save = () => {
    if (saved || locked) return;
    agentApi.updateShop(run.id, form).then((r) => {
      onSaved(r);
      setSaved(true);
    }).catch(() => undefined);
  };
  const parts = run.totals.parts_jod;
  const margin = Math.round(parts * (form.margin_pct / 100) * 100) / 100;
  const total = Math.round((parts + margin + form.labor_jod) * 100) / 100;
  const field = (key: keyof typeof form, label: string, type: 'text' | 'number', suffix?: string) => (
    <label className="min-w-0 space-y-1">
      <span className="text-[11px] text-faint">{label}</span>
      <div className="flex items-center gap-1 rounded-lg border border-white/12 bg-canvas px-2.5 focus-within:border-signal">
        <input
          type={type}
          min={0}
          disabled={locked}
          dir={type === 'text' ? 'auto' : 'ltr'}
          value={String(form[key])}
          onChange={(e) => {
            setForm((f) => ({ ...f, [key]: type === 'number' ? Number(e.target.value) || 0 : e.target.value }));
            setSaved(false);
          }}
          onBlur={save}
          className="w-full min-w-0 bg-transparent py-2 text-sm text-white focus:outline-none disabled:opacity-60"
        />
        {suffix ? <span className="text-xs text-faint">{suffix}</span> : null}
      </div>
    </label>
  );
  return (
    <div className="glass-card rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Store className="size-4 text-signal" />
          {ar ? 'تفاصيل العرض للزبون' : 'Customer quote details'}
        </div>
        <div className="text-sm">
          <span className="text-faint">{ar ? 'السعر للزبون' : 'Customer price'}: </span>
          <b className="tabular-nums text-signal" dir="ltr">{total.toFixed(2)} JD</b>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {field('customer_name', ar ? 'مرجع العرض (بدون أسماء أو أرقام)' : 'Quote reference (no names or numbers)', 'text')}
        {field('labor_jod', ar ? 'أجرة التركيب' : 'Assembly fee', 'number', 'JD')}
        {field('margin_pct', ar ? 'هامش الربح' : 'Margin', 'number', '%')}
        {field('valid_days', ar ? 'صلاحية العرض' : 'Valid for', 'number', ar ? 'يوم' : 'days')}
      </div>
      <p className="text-[11px] text-faint">{ar ? 'البيرق ما بيجمع بيانات شخصية: استعمل مرجع زي «طلب 14» بدل اسم الزبون أو رقمه.' : 'Albayraq collects no personal data: use a reference like "order 14" instead of the customer\'s name or number.'}</p>
      <p className="mt-2 text-[11px] text-faint">
        {ar ? `القطع ${parts.toFixed(2)} + هامش ${margin.toFixed(2)} + تركيب ${form.labor_jod.toFixed(2)}. بتطلع على العرض المطبوع وملف CSV.` : `Parts ${parts.toFixed(2)} + margin ${margin.toFixed(2)} + assembly ${form.labor_jod.toFixed(2)}. Shown on the printed quote and the CSV.`}
        {!saved ? (ar ? ' (بينحفظ لما تطلع من الخانة)' : ' (saves when you leave the field)') : ''}
      </p>
    </div>
  );
}

function BuildTab({ run, ar, onSaved }: { run: AgentRunView; ar: boolean; onSaved: (r: AgentRunView) => void }) {
  const g = run.build_guide!;
  const storageKey = `albayraq-build-${run.id}`;
  const [done, setDone] = useState<number[]>(() => {
    try {
      return JSON.parse(window.localStorage.getItem(storageKey) ?? '[]') as number[];
    } catch {
      return [];
    }
  });
  const [busy, setBusy] = useState(false);
  const toggle = (i: number) => {
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i];
    setDone(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };
  const profile = run.profile ?? { experience: null, solder: null, age: null };
  const setProfile = (patch: { experience?: string; solder?: boolean }) => {
    setBusy(true);
    agentApi.updateProfile(run.id, patch).then(onSaved).catch(() => undefined).finally(() => setBusy(false));
  };
  const pct = Math.round((done.length / g.steps.length) * 100);
  const chip = (active: boolean) => cn('rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer disabled:opacity-50', active ? 'border-signal bg-signal/15 text-signal' : 'border-white/12 text-muted hover:text-ink');
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold">{ar ? 'تقدّمك بالتجميع' : 'Your build progress'}</span>
            <span className="tabular-nums text-signal">{done.length}/{g.steps.length}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]">
            <div className="h-full rounded-full bg-gradient-to-l from-signal to-emerald-300 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          {pct === 100 ? <div className="pop-in mt-3 text-center text-sm font-semibold text-emerald-200">{run.robot_type === 'smart_device' ? (ar ? '🎉 مبروك! مشروعك جاهز' : '🎉 Congratulations, your project is built!') : ar ? '🎉 مبروك! روبوتك جاهز' : '🎉 Congratulations, your robot is built!'}</div> : null}
        </div>
        <ol className="space-y-2">
          {g.steps.map((st, i) => {
            const isDone = done.includes(i);
            return (
              <li key={i} className={cn('glass-card flex gap-3 rounded-2xl p-4 transition-opacity', isDone && 'opacity-60')}>
                <button
                  type="button"
                  onClick={() => toggle(i)}
                  aria-label={ar ? 'خلصت' : 'Done'}
                  className={cn('grid size-8 shrink-0 place-items-center rounded-full border text-sm font-bold transition-colors cursor-pointer', isDone ? 'border-emerald-300 bg-emerald-400/20 text-emerald-200' : 'border-white/20 text-muted hover:border-signal hover:text-signal')}
                >
                  {isDone ? '✓' : i + 1}
                </button>
                <div className="min-w-0">
                  <div className={cn('flex flex-wrap items-center gap-2 font-semibold', isDone && 'line-through')}>
                    {ar ? st.title_ar : st.title_en}
                    {st.solder ? <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-normal text-amber-200">{ar ? 'لحام' : 'soldering'}</span> : null}
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{ar ? st.detail_ar : st.detail_en}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="space-y-4">
        <div className="glass-card space-y-3 rounded-2xl p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <HardHat className="size-4 text-signal" />
            {ar ? 'على قدّك' : 'Tailored to you'}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-faint">{ar ? 'خبرتك:' : 'Experience:'}</span>
            {(['beginner', 'some', 'pro'] as const).map((e) => (
              <button key={e} type="button" disabled={busy || run.status !== 'awaiting_approval'} onClick={() => setProfile({ experience: e })} className={chip(profile.experience === e)}>
                {ar ? { beginner: 'أول مرة', some: 'عندي خبرة', pro: 'محترف' }[e] : { beginner: 'First time', some: 'Some', pro: 'Pro' }[e]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-faint">{ar ? 'كاوية لحام؟' : 'Soldering iron?'}</span>
            <button type="button" disabled={busy || run.status !== 'awaiting_approval'} onClick={() => setProfile({ solder: true })} className={chip(profile.solder === true)}>{ar ? 'آه' : 'Yes'}</button>
            <button type="button" disabled={busy || run.status !== 'awaiting_approval'} onClick={() => setProfile({ solder: false })} className={chip(profile.solder === false)}>{ar ? 'لا' : 'No'}</button>
            {busy ? <Loader2 className="size-3.5 animate-spin text-signal" /> : null}
          </div>
          {g.adapted.length ? (
            <ul className="space-y-1 text-xs leading-relaxed text-violet-200">
              {g.adapted.map((a, i) => <li key={i}>• {ar ? a.ar : a.en}</li>)}
            </ul>
          ) : null}
        </div>
        <div className="glass-card space-y-2 rounded-2xl p-4">
          <div className="flex items-center gap-2 text-sm font-semibold"><Wrench className="size-4 text-signal" />{ar ? 'الأدوات اللي بتلزمك' : 'Tools you need'}</div>
          <ul className="space-y-1.5 text-sm text-muted">
            {g.tools.map((tl, i) => <li key={i} className="flex gap-2"><span className="text-signal">•</span>{ar ? tl.ar : tl.en}</li>)}
          </ul>
        </div>
        <div className="glass-card space-y-2 rounded-2xl border-amber-300/20 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-200"><ShieldAlert className="size-4" />{ar ? 'أمان' : 'Safety'}</div>
          <ul className="space-y-1.5 text-sm text-muted">
            {g.safety.map((x, i) => <li key={i} className="flex gap-2"><span className="text-amber-300">!</span>{ar ? x.ar : x.en}</li>)}
          </ul>
        </div>
        <div className="glass-card space-y-3 rounded-2xl p-4">
          <div className="flex items-center gap-2 text-sm font-semibold"><ShoppingCart className="size-4 text-signal" />{ar ? 'وين تشتري' : 'Where to buy'}</div>
          {g.shopping.map((sg) => (
            <div key={sg.store} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">{sg.label}</span>
                <span className="tabular-nums text-signal" dir="ltr">{sg.total_jod.toFixed(2)} JD</span>
              </div>
              {sg.items.map((i) => (
                <div key={i.model} className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span className="min-w-0 truncate" dir="ltr">{i.qty} × {i.name}</span>
                  {i.url ? <a href={i.url} target="_blank" rel="noreferrer" className="shrink-0 text-signal"><ExternalLink className="size-3.5" /></a> : null}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text);
        setDone(true);
        window.setTimeout(() => setDone(false), 1200);
      }}
      className="shrink-0 rounded border border-white/15 px-2 py-0.5 text-[11px] text-muted hover:text-ink cursor-pointer"
    >
      {done ? '✓' : label}
    </button>
  );
}

function CodeTab({ code, ar, t }: { code: NonNullable<AgentRunView['code']>; ar: boolean; t: (typeof T)['ar'] }) {
  const tc = code.toolchain;
  return (
    <div className="space-y-4">
      {tc ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-surface p-4 text-sm space-y-2">
            <div className="font-semibold">{ar ? '1. جهّز اللوحة' : '1. Set up the board'}: <span dir="ltr">{tc.board.name}</span></div>
            <ol className="list-decimal space-y-1 ps-5 text-muted">{(ar ? tc.board.steps_ar : tc.board.steps_en).map((s) => <li key={s}>{s}</li>)}</ol>
            {tc.board.board_manager_url ? (
              <div className="flex items-center gap-2 rounded-md bg-black/30 px-2 py-1.5">
                <code dir="ltr" className="min-w-0 flex-1 truncate text-[11px] text-signal">{tc.board.board_manager_url}</code>
                <CopyButton text={tc.board.board_manager_url} label={t.copy} />
              </div>
            ) : null}
          </div>
          <div className="rounded-xl border border-white/10 bg-surface p-4 text-sm space-y-2">
            <div className="font-semibold">{ar ? '2. ركّب المكتبات' : '2. Install the libraries'}</div>
            {tc.libraries.length ? (
              <ul className="space-y-2">
                {tc.libraries.map((l) => (
                  <li key={l.name} className="rounded-md border border-white/[0.06] px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <a href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-signal hover:underline" dir="ltr">
                        {l.name}
                        <ExternalLink className="size-3" />
                      </a>
                      <span className={cn('rounded px-1.5 text-[10px]', l.builtin ? 'bg-emerald-400/15 text-emerald-200' : 'bg-amber-400/15 text-amber-200')}>
                        {l.builtin ? (ar ? 'موجودة جاهزة' : 'built in') : (ar ? 'بدها تركيب' : 'install')}
                      </span>
                    </div>
                    {l.note_ar || l.note_en ? <div className="mt-0.5 text-xs text-muted">{ar ? l.note_ar : l.note_en}</div> : null}
                    {!l.builtin && l.manager_name ? (
                      <div className="mt-1 text-xs text-faint">
                        {ar ? 'من Arduino IDE: Tools ← Manage Libraries ← ابحث عن' : 'Arduino IDE: Tools → Manage Libraries → search'} <span dir="ltr" className="font-mono text-ink">"{l.manager_name}"</span>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{ar ? 'ما في مكتبات إضافية، الكود بيشتغل على طول.' : 'No extra libraries; the code builds as is.'}</p>
            )}
          </div>
        </div>
      ) : null}
      {tc && tc.arduino_cli.length ? (
        <details className="rounded-xl border border-white/10 bg-surface p-4 text-sm">
          <summary className="cursor-pointer font-semibold">{ar ? 'أوامر جاهزة (arduino-cli) — اختياري' : 'Ready commands (arduino-cli) — optional'}</summary>
          <div className="mt-2 flex items-start gap-2">
            <pre dir="ltr" className="min-w-0 flex-1 overflow-auto rounded-md bg-black/40 p-3 text-[11.5px] text-muted">{tc.arduino_cli.join('\n')}</pre>
            <CopyButton text={tc.arduino_cli.join('\n')} label={t.copy} />
          </div>
          {tc.platformio_ini ? <p className="mt-2 text-xs text-faint">{ar ? 'ملف platformio.ini وملف LIBRARIES.md موجودين جوا ملف الـZIP بعد الموافقة.' : 'platformio.ini and LIBRARIES.md are included in the ZIP after approval.'}</p> : null}
        </details>
      ) : null}
      <div className="rounded-xl border border-white/10 bg-surface p-4 text-sm">
        <div className="mb-1 font-semibold">{ar ? '3. ارفع الكود' : '3. Upload'}</div>
        <ol className="list-decimal space-y-1 ps-5 text-muted" dir="ltr" style={{ textAlign: ar ? 'right' : 'left' }}>{code.upload_steps.map((s) => <li key={s}>{s}</li>)}</ol>
      </div>
      <div className="overflow-hidden rounded-xl border border-white/10">
        <div className="flex items-center justify-between bg-white/[0.04] px-4 py-2 text-xs text-faint">
          <span dir="ltr">{code.filename}</span>
          <CopyButton text={code.content} label={t.copy} />
        </div>
        <pre dir="ltr" className="max-h-[560px] overflow-auto bg-black/40 p-4 text-[12px] leading-relaxed text-muted">{code.content}</pre>
      </div>
    </div>
  );
}

function WiringTab({ run, ar, t }: { run: AgentRunView; ar: boolean; t: (typeof T)['ar'] }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [active, setActive] = useState<number[]>([]);
  const [step, setStep] = useState<number | null>(null);
  const [view, setView] = useState<'wiring-picture' | 'wiring-svg'>('wiring-picture');
  const [zoom, setZoom] = useState<number | null>(null);
  const guide = run.wiring_guide;
  useEffect(() => {
    let live = true;
    setSvg(null);
    fetch(agentApi.wiringPreviewUrl(run.id, view))
      .then((r) => r.text())
      .then((text) => live && setSvg(text.replace(/^<\?xml[^>]*>/, '')))
      .catch(() => live && setSvg(''));
    return () => {
      live = false;
    };
  }, [run.id, run.trace.length, view]);
  const byId = new Map((guide?.wires ?? []).map((w) => [w.id, w]));
  const highlight = active.length
    ? `.wiring-svg .wire{opacity:.1}${active.map((id) => `.wiring-svg .w-${id}`).join(',')}{opacity:1}`
    : '';
  const chip = (id: number) => {
    const w = byId.get(id);
    if (!w) return null;
    const light = w.color === '#fab005' || w.color === '#66d9e8';
    return (
      <button
        key={id}
        type="button"
        onMouseEnter={() => setActive([id])}
        onMouseLeave={() => setActive(step !== null && guide ? guide.steps[step].wires : [])}
        title={`${w.from_ref}.${w.from_pin} → ${w.to_ref}.${w.to_pin}`}
        className="inline-grid size-6 place-items-center rounded-full text-[10px] font-bold cursor-pointer ring-1 ring-white/30"
        style={{ background: w.color, color: light ? '#212529' : '#fff' }}
      >
        {id}
      </button>
    );
  };
  return (
    <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
      <div className="space-y-2 xl:max-h-[760px] xl:overflow-y-auto xl:pe-1">
        <div className="text-sm font-semibold">{ar ? 'ترتيب التوصيل خطوة بخطوة' : 'Wiring order, step by step'}</div>
        <p className="text-xs text-faint">{ar ? 'اضغط على خطوة عشان تضوّي أسلاكها بالمخطط، أو مرّر على رقم السلك.' : 'Click a step to highlight its wires, or hover a wire number.'}</p>
        {(guide?.steps ?? []).map((s, i) => (
          <div
            key={s.title_en}
            onClick={() => {
              const next = step === i ? null : i;
              setStep(next);
              setActive(next === null ? [] : s.wires);
            }}
            className={cn('cursor-pointer rounded-lg border px-3 py-2.5', step === i ? 'border-signal bg-signal/10' : 'border-white/10 bg-surface hover:border-white/25')}
          >
            <div className="flex items-center gap-2 font-medium">
              <span className="grid size-5 place-items-center rounded-full bg-white/10 text-[11px]">{i + 1}</span>
              {ar ? s.title_ar : s.title_en}
            </div>
            <p className="mt-1 text-xs text-muted leading-relaxed">{ar ? s.tip_ar : s.tip_en}</p>
            <div className="mt-2 flex flex-wrap gap-1">{s.wires.map(chip)}</div>
            {step === i ? (
              <ul className="mt-2 space-y-1 text-[11px] text-muted" dir="ltr">
                {s.wires.map((id) => {
                  const w = byId.get(id);
                  return w ? (
                    <li key={id} className="flex items-center gap-1.5">
                      <span className="inline-block size-2.5 rounded-full" style={{ background: w.color }} />
                      <span className="font-mono">{id}</span>
                      <span className="font-mono">{w.from_ref}.{w.from_pin} → {w.to_ref}.{w.to_pin}</span>
                      <span className="text-faint">({ar ? w.color_name_ar : w.color_name_en})</span>
                    </li>
                  ) : null;
                })}
              </ul>
            ) : null}
          </div>
        ))}
        <div className="rounded-lg border border-white/10 bg-surface p-3 text-xs text-muted">
          <div className="mb-1 font-semibold text-ink">{t.wiringNotes}</div>
          <ul className="list-disc space-y-1 ps-4">{(ar ? run.wiring!.notes_ar ?? run.wiring!.notes : run.wiring!.notes).map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      </div>
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-white/10 bg-black/20 p-1 text-xs">
            {(
              [
                ['wiring-picture', ar ? 'صور القطع' : 'Parts picture'],
                ['wiring-svg', ar ? 'مخطط هندسي' : 'Schematic'],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setView(k)} className={cn('rounded-lg px-3 py-1.5 cursor-pointer', view === k ? 'bg-signal font-semibold text-signal-ink' : 'text-muted hover:text-ink')}>
                {label}
              </button>
            ))}
          </div>
          <div className="inline-flex items-center gap-1 text-xs text-muted" dir="ltr">
            <button type="button" onClick={() => setZoom((z) => Math.max(0.4, +((z ?? 0.6) - 0.15).toFixed(2)))} className="grid size-7 place-items-center rounded-lg border border-white/12 hover:text-ink cursor-pointer">−</button>
            <button type="button" onClick={() => setZoom(null)} className={cn('rounded-lg border px-2 py-1 cursor-pointer', zoom === null ? 'border-signal text-signal' : 'border-white/12 hover:text-ink')}>{zoom === null ? (ar ? 'ملء العرض' : 'Fit') : `${Math.round(zoom * 100)}%`}</button>
            <button type="button" onClick={() => setZoom((z) => Math.min(2, +((z ?? 0.6) + 0.15).toFixed(2)))} className="grid size-7 place-items-center rounded-lg border border-white/12 hover:text-ink cursor-pointer">+</button>
          </div>
        </div>
        <div className="max-h-[780px] overflow-auto rounded-xl border border-white/10 bg-[#f7f3ee]">
          {highlight ? <style>{highlight}</style> : null}
          {svg === null ? (
            <div className="grid h-64 place-items-center text-sm text-[#495057]"><Loader2 className="size-4 animate-spin" /></div>
          ) : (
            <div
              className={cn('wiring-svg [&_svg]:h-auto', zoom === null ? '[&_svg]:w-full' : '[&_svg]:max-w-none')}
              style={zoom === null ? undefined : { zoom }}
              dir="ltr"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ErrorBox({ text }: { text: string }) {
  return <div className="rounded-md border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{text}</div>;
}

function Stat({ label, value, unit, tone }: { label: string; value: string; unit?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-lg bg-white/[0.04] px-3 py-2">
      <div className="text-[11px] text-faint">{label}</div>
      <div className={cn('text-lg font-bold tabular-nums', tone === 'bad' ? 'text-red-300' : tone === 'good' ? 'text-emerald-200' : 'text-ink')}>
        <span dir="ltr">{value}</span> <span className="text-xs font-normal text-faint">{unit}</span>
      </div>
    </div>
  );
}

function StatusPill({ status, t }: { status: AgentRunView['status']; t: (typeof T)['ar'] }) {
  const map = {
    awaiting_approval: { cls: 'border-signal/50 text-signal', label: t.waiting, Icon: Lock },
    approved: { cls: 'border-emerald-400/50 text-emerald-200', label: t.approved, Icon: CircleCheck },
    rejected: { cls: 'border-red-400/50 text-red-200', label: t.rejected, Icon: Ban },
    needs_input: { cls: 'border-white/20 text-muted', label: t.question, Icon: MessageSquare },
  }[status];
  return (
    <span className={cn('mt-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs', map.cls)}>
      <map.Icon className="size-3.5" />
      {map.label}
    </span>
  );
}

/** An image that shows a spinner until it has loaded (the server draws pictures on request). */
function LoadingImg({ src, label, alt = '', className }: { src: string; label: string; alt?: string; className?: string }) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => setLoaded(false), [src]);
  return (
    <div className="relative h-full w-full">
      {!loaded ? (
        <div className="absolute inset-0 grid min-h-[200px] place-items-center text-xs text-faint">
          <span className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" />{label}</span>
        </div>
      ) : null}
      <img src={src} alt={alt} onLoad={() => setLoaded(true)} className={cn(className, !loaded && 'opacity-0')} />
    </div>
  );
}

/** The part's own 3-D picture from the design, or its role icon when it is not drawn. */
function PartThumb({ src, role }: { src: string | null; role: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return <RoleBadge role={role} />;
  return (
    <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent">
      <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-contain" />
    </div>
  );
}
