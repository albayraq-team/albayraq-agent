import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CircleCheck, ClipboardList, Clock, Code2, Copy, Link2, Search, ShieldCheck, Sparkles, Store, User, Wrench } from 'lucide-react';
import { useLang } from '@/src/lib/i18n';
import { agentApi, type RunSummary } from '@/src/lib/agentApi';
import { robotLabel } from '@/src/lib/labels';
import { customerLink, setMode, setShopSettings, useMode, useShopLink, useShopSettings, type Experience, type Mode } from '@/src/lib/mode';
import { cn } from '@/src/lib/utils';
import { FlyingBird } from '@/src/components/brand/FlyingBird';

const STATS = [
  { n: '6', ar: 'متاجر بيقارن بينها', en: 'stores compared' },
  { n: '10', ar: 'فحوصات توافق', en: 'compatibility checks' },
  { n: '9', ar: 'ملفات جاهزة', en: 'ready files' },
];

function SectionLabel({ n, text }: { n: string; text: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-tech text-xs text-signal">{n}</span>
      <span className="h-px w-8 bg-signal/40" />
      <h2 className="text-sm font-semibold text-muted">{text}</h2>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-white/10" />
    </div>
  );
}

const EXAMPLES: Record<Mode, Array<{ img: string; ar: string; tag_ar: string; tag_en: string }>> = {
  shop: [
    { img: '/examples/line-follower.webp', ar: 'زبون بده روبوت متبع خط بأقل من 60 دينار', tag_ar: 'متبع خط', tag_en: 'Line follower' },
    { img: '/examples/phone-car.webp', ar: 'زبون بده سيارة بتتحكم فيها من التلفون، ميزانيته 40', tag_ar: 'سيارة بلوتوث', tag_en: 'Phone RC car' },
    { img: '/examples/obstacle.webp', ar: 'طالب بده روبوت بيتجنب العوائق لمشروع تخرج ب 45 دينار', tag_ar: 'تجنب عوائق', tag_en: 'Obstacle avoider' },
    { img: '/examples/robot-arm.webp', ar: 'مدرسة بدها ذراع روبوت صغير يمسك اغراض، معهم ميه دينار', tag_ar: 'ذراع روبوت', tag_en: 'Robot arm' },
    { img: '/examples/gas-alarm.webp', ar: 'زبون بده جهاز حساس غاز بيطلق انذار ويعرض القراءة على شاشة، ميزانيته 30 دينار', tag_ar: 'إنذار غاز', tag_en: 'Gas alarm' },
    { img: '/examples/solar-tracker.webp', ar: 'مشروع طاقة شمسية: لوح بيلحق الشمس لحاله', tag_ar: 'متتبع شمسي', tag_en: 'Sun tracker' },
  ],
  maker: [
    { img: '/examples/phone-car.webp', ar: 'هدية لابني عمره 10 سنين، سيارة بيتحكم فيها من التلفون ب 40 دينار', tag_ar: 'هدية لولد', tag_en: 'Gift for a kid' },
    { img: '/examples/line-follower.webp', ar: 'أول مرة بعمل روبوت، بدي متبع خط بأقل من 60 دينار', tag_ar: 'أول روبوت', tag_en: 'First robot' },
    { img: '/examples/obstacle.webp', ar: 'مشروع تخرج: روبوت بيتجنب العوائق ب 45 دينار', tag_ar: 'مشروع تخرج', tag_en: 'Graduation project' },
    { img: '/examples/robot-arm.webp', ar: 'بدي ذراع روبوت يمسك اغراض للمسابقة، معي ميه دينار', tag_ar: 'مسابقة', tag_en: 'Competition' },
    { img: '/examples/gas-alarm.webp', ar: 'بدي جهاز للبيت بيزمر اذا صار تسريب غاز، معي 30 دينار', tag_ar: 'للبيت', tag_en: 'For home' },
    { img: '/examples/solar-tracker.webp', ar: 'مشروع مدرسة عن الطاقة الشمسية، لوح بيلحق الشمس', tag_ar: 'مشروع مدرسة', tag_en: 'School project' },
  ],
};

const COPY = {
  ar: {
    who: 'مين بيستخدم البيرق؟',
    modes: {
      shop: { title: 'صاحب محل', desc: 'بجهّز عرض سعر لزبون' },
      maker: { title: 'بدي أبني مشروعي', desc: 'طالب، هاوي، أهل، مدرسة' },
    },
    badge: { shop: 'وكيل ذكي لمحلات الروبوتات والإلكترونيات', maker: 'مساعدك لبناء أول مشروع إلك' },
    title: { shop: 'عرض سعر كامل لأي روبوت أو مشروع إلكتروني، بدقائق', maker: 'احكيلي شو بدك، وأنا بجهزلك كل إشي' },
    lead: {
      shop: 'اكتب طلب الزبون زي ما حكاه. البيرق بيختار القطع على قد الميزانية، بيقارن الأسعار، بيفحص إنها بتشتغل مع بعض، وبيجهز التوصيل والكود والهيكل. وإنت بتوافق قبل أي إشي نهائي.',
      maker: 'اكتب شو الروبوت اللي ببالك وقديش ميزانيتك. البيرق بيختارلك القطع ووين تشتريها، وبيشرحلك كل قطعة شو بتعمل، وبيعطيك دليل تجميع خطوة بخطوة والكود جاهز.',
    },
    placeholder: { shop: 'مثلاً: زبون بده روبوت متبع خط بأقل من 60 دينار', maker: 'مثلاً: بدي سيارة بتحكم فيها من التلفون، ميزانيتي 40' },
    go: { shop: 'جهّز العرض', maker: 'صمّم روبوتي' },
    experience: 'خبرتك:',
    exp: { beginner: 'أول مرة', some: 'عندي خبرة', pro: 'محترف' } as Record<Experience, string>,
    solder: 'عندك كاوية لحام؟',
    yes: 'آه',
    no: 'لا',
    examples: 'جرّب مثال بكبسة وحدة',
    recent: { shop: 'آخر العروض', maker: 'آخر مشاريعك' },
    steps: {
      shop: [
        { title: 'اكتب الطلب', desc: 'بالعامية أو بالإنجليزي، مع الميزانية بالدينار.' },
        { title: 'الوكيل بيشتغل', desc: 'بيختار القطع، بيقارن المتاجر، وبيفحص الفولتية والتيار والأطراف.' },
        { title: 'راجع ووافق', desc: 'بتضيف أجرة التركيب وهامشك، وبعد الموافقة بتطبع العرض للزبون.' },
      ],
      maker: [
        { title: 'احكي فكرتك', desc: 'بكلامك العادي، وإذا أول مرة إلك احكيلنا.' },
        { title: 'الوكيل بيختار وبيشرح', desc: 'كل قطعة مع شرح بسيط شو بتعمل، ووين تشتريها وبقديش.' },
        { title: 'ابني خطوة بخطوة', desc: 'دليل تجميع، مخطط توصيل مرقّم، كود جاهز، وملف طباعة للهيكل.' },
      ],
    },
    note: 'ما في أي طلب شراء أو دفع. الأسعار تقديرية لحد ما تتأكد مع المتجر.',
    status: { awaiting_approval: 'بانتظار الموافقة', approved: 'موافق عليه', rejected: 'مرفوض', needs_input: 'بحاجة جواب' } as Record<string, string>,
    fromShop: (n: string) => `أهلاً! ${n} بيساعدك تصمم روبوتك. لما تخلص بتقدر تبعتله القائمة مباشرة.`,
    shopPanel: {
      title: 'خلّي زبائنك يصمموا روبوتهم لحالهم',
      desc: 'حط اسم محلك ورقم الواتساب، وبتطلعلك رابط إلك تحطه على صفحتك أو موقعك. الزبون بيصمم روبوته، وبيبعتلك القائمة على واتساب جاهزة.',
      name: 'اسم المحل',
      phone: 'واتساب (مع رمز الدولة، مثلاً 9627…)',
      labor: 'أجرة التركيب الافتراضية (دينار)',
      margin: 'هامش الربح الافتراضي %',
      link: 'رابط لزبائنك',
      embed: 'كود تضمين على موقعك',
      copy: 'نسخ',
      copied: 'انسخ ✓',
    },
  },
  en: {
    who: 'Who is using Albayraq?',
    modes: {
      shop: { title: 'Shop owner', desc: 'Quoting a customer' },
      maker: { title: 'I want to build one', desc: 'Student, hobbyist, parent, school' },
    },
    badge: { shop: 'An AI agent for robotics shops', maker: 'Your helper for building your own robot' },
    title: { shop: 'A complete quote for any robot or electronics project, in minutes', maker: 'Tell me what you want, I prepare everything' },
    lead: {
      shop: "Type the customer's request as they said it. Albayraq picks parts within the budget, compares prices, checks they work together, and prepares wiring, code and a printable chassis. You approve before anything is final.",
      maker: 'Describe the robot you have in mind and your budget. Albayraq picks the parts and where to buy them, explains what each one does, and gives you a step-by-step build guide with ready code.',
    },
    placeholder: { shop: 'e.g. a customer wants a line-following robot under 60 JD', maker: 'e.g. a car I can drive from my phone, budget 40' },
    go: { shop: 'Prepare the quote', maker: 'Design my robot' },
    experience: 'Experience:',
    exp: { beginner: 'First time', some: 'Some', pro: 'Pro' } as Record<Experience, string>,
    solder: 'Soldering iron?',
    yes: 'Yes',
    no: 'No',
    examples: 'Try an example in one click',
    recent: { shop: 'Recent quotes', maker: 'Your recent projects' },
    steps: {
      shop: [
        { title: 'Type the request', desc: 'In Jordanian Arabic or English, with the budget in JOD.' },
        { title: 'The agent works', desc: 'Picks parts, compares stores, checks voltage, current and pins.' },
        { title: 'Review and approve', desc: 'Add labour and your margin; after approval, print the quote for the customer.' },
      ],
      maker: [
        { title: 'Describe your idea', desc: 'In plain words, and tell us if it is your first build.' },
        { title: 'The agent picks and explains', desc: 'Every part with a plain explanation, where to buy it and for how much.' },
        { title: 'Build step by step', desc: 'Build guide, numbered wiring, ready code and a printable chassis.' },
      ],
    },
    note: 'No orders or payments are made. Prices are estimates until confirmed with the store.',
    status: { awaiting_approval: 'Awaiting approval', approved: 'Approved', rejected: 'Rejected', needs_input: 'Needs an answer' } as Record<string, string>,
    fromShop: (n: string) => `Welcome! ${n} is helping you design your robot. When you finish you can send them the list directly.`,
    shopPanel: {
      title: 'Let your customers design their own robot',
      desc: 'Add your shop name and WhatsApp number to get a link for your page or website. Customers design their robot and send you the list on WhatsApp.',
      name: 'Shop name',
      phone: 'WhatsApp (with country code, e.g. 9627…)',
      labor: 'Default assembly fee (JD)',
      margin: 'Default margin %',
      link: 'Link for your customers',
      embed: 'Embed code for your website',
      copy: 'Copy',
      copied: 'Copied ✓',
    },
  },
};

const STATUS_TONE: Record<string, string> = {
  awaiting_approval: 'bg-amber-300/15 text-amber-200',
  approved: 'bg-emerald-400/15 text-emerald-200',
  rejected: 'bg-red-400/15 text-red-200',
  needs_input: 'bg-sky-400/15 text-sky-200',
};

function CopyField({ value, label, copy, copied }: { value: string; label: string; copy: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="space-y-1">
      <div className="text-xs text-faint">{label}</div>
      <div className="flex gap-2">
        <input readOnly dir="ltr" value={value} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-lg border border-white/12 bg-canvas px-3 py-2 text-xs text-muted" />
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(value).then(() => {
              setDone(true);
              window.setTimeout(() => setDone(false), 1500);
            }).catch(() => undefined);
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs text-ink hover:bg-white/[0.05] cursor-pointer"
        >
          <Copy className="size-3.5" />
          {done ? copied : copy}
        </button>
      </div>
    </div>
  );
}

export function Home({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { lang } = useLang();
  const c = COPY[lang];
  const ar = lang === 'ar';
  const mode = useMode();
  const shopLink = useShopLink();
  const settings = useShopSettings();
  const [text, setText] = useState('');
  const [exp, setExp] = useState<Experience | null>(null);
  const [solder, setSolder] = useState<boolean | null>(null);
  const [recent, setRecent] = useState<RunSummary[]>([]);
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const icons = mode === 'shop' ? [ClipboardList, Search, ShieldCheck] : [Sparkles, Search, Wrench];

  const go = (q: string) => {
    if (q.trim().length < 3) return;
    const params = new URLSearchParams({ q: q.trim(), mode });
    if (mode === 'maker' && exp) params.set('exp', exp);
    if (mode === 'maker' && solder !== null) params.set('solder', solder ? '1' : '0');
    onNavigate(`/agent?${params.toString()}`);
  };

  useEffect(() => {
    agentApi
      .list()
      .then((r) => setRecent(r.items.filter((x) => x.status !== 'needs_input')))
      .catch(() => undefined);
  }, []);
  const shownRecent = recent.filter((r) => (r.mode ?? 'shop') === mode).slice(0, 6);

  const chip = (active: boolean) =>
    cn('rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer', active ? 'border-signal bg-signal/15 text-signal' : 'border-white/12 text-muted hover:text-ink');

  return (
    <div className="space-y-12 py-2 sm:py-6">
      {shopLink ? (
        <div className="fade-up flex items-center gap-3 rounded-2xl border border-signal/25 bg-signal/[0.07] px-4 py-3 text-sm">
          <Store className="size-5 shrink-0 text-signal" />
          <span>{c.fromShop(shopLink.shop_name)}</span>
        </div>
      ) : null}

      <section key={mode} className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10">
        <div className="fade-up space-y-6">
          <div className="-mb-2 flex justify-center lg:hidden">
            <FlyingBird size={74} />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/[0.07] px-3 py-1 text-emerald-200">
              <span className="led" />
              {ar ? 'الوكيل جاهز' : 'Agent online'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-signal/25 bg-signal/[0.07] px-3 py-1 text-signal">
              <Sparkles className="size-3.5" />
              {c.badge[mode]}
            </span>
          </div>
          <h1 className="text-balance text-[2rem] font-extrabold leading-[1.3] sm:text-[2.6rem]">
            <span className="bg-gradient-to-l from-signal via-white to-signal bg-clip-text text-transparent">{c.title[mode]}</span>
          </h1>
          <p className="max-w-xl text-[15px] leading-relaxed text-muted">{c.lead[mode]}</p>

          {!shopLink ? (
            <div className="space-y-1.5">
              <div className="text-[11px] text-faint">{c.who}</div>
              <div className="inline-grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-black/20 p-1">
                {(['shop', 'maker'] as Mode[]).map((m) => {
                  const Icon = m === 'shop' ? Store : User;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={cn('flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-start transition-all cursor-pointer', mode === m ? 'bg-signal text-signal-ink shadow-lg shadow-signal/20' : 'text-muted hover:bg-white/[0.05] hover:text-ink')}
                    >
                      <Icon className="size-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold leading-tight">{c.modes[m].title}</span>
                        <span className={cn('block truncate text-[10px]', mode === m ? 'text-signal-ink/70' : 'text-faint')}>{c.modes[m].desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#12050b]/80 shadow-2xl shadow-black/40 transition-colors focus-within:border-signal/45">
            <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.03] px-4 py-2">
              <div className="flex gap-1.5" dir="ltr">
                <span className="size-2.5 rounded-full bg-[#ff6b6b]/70" />
                <span className="size-2.5 rounded-full bg-[#ffd43b]/70" />
                <span className="size-2.5 rounded-full bg-[#69db7c]/70" />
              </div>
              <span className="font-tech text-[11px] text-faint caret" dir="ltr">albayraq://agent/{mode}</span>
            </div>
            <div className="p-3">
              <textarea
                dir="auto"
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    go(text);
                  }
                }}
                placeholder={c.placeholder[mode]}
                className="w-full resize-none bg-transparent px-2 py-1 text-lg text-white placeholder:text-faint focus:outline-none"
              />
              <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
                {mode === 'maker' ? (
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-faint">{c.experience}</span>
                      {(['beginner', 'some', 'pro'] as Experience[]).map((e) => (
                        <button key={e} type="button" onClick={() => setExp(exp === e ? null : e)} className={chip(exp === e)}>
                          {c.exp[e]}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-faint">{c.solder}</span>
                      <button type="button" onClick={() => setSolder(solder === true ? null : true)} className={chip(solder === true)}>{c.yes}</button>
                      <button type="button" onClick={() => setSolder(solder === false ? null : false)} className={chip(solder === false)}>{c.no}</button>
                    </div>
                  </div>
                ) : (
                  <span className="text-[11px] text-faint">{ar ? 'اكبس Enter للإرسال' : 'Press Enter to send'}</span>
                )}
                <button
                  type="button"
                  disabled={text.trim().length < 3}
                  onClick={() => go(text)}
                  className="btn-glow ms-auto inline-flex items-center gap-2 rounded-xl bg-signal px-6 py-3 font-bold text-signal-ink disabled:opacity-40 cursor-pointer"
                >
                  {c.go[mode]}
                  <Arrow className="size-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="fade-up hud hidden aspect-[4/3.4] rounded-3xl lg:block" style={{ animationDelay: '120ms' }}>
          <div className="hud-scan" />
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 340" preserveAspectRatio="none" aria-hidden="true">
            <g fill="none" stroke="#FFCF94" strokeOpacity="0.28" strokeWidth="1.2">
              <path className="trace-draw" d="M0 250 H120 L150 220 H260 L290 250 H400" />
              <path className="trace-draw" d="M0 90 H70 L100 60 H220" style={{ animationDelay: '-0.5s' }} />
              <path className="trace-draw" d="M400 110 H320 L300 130 H240" style={{ animationDelay: '-1s' }} />
              <path className="trace-draw" d="M60 340 V300 L90 280 H180" style={{ animationDelay: '-0.3s' }} />
            </g>
            <g fill="#FFCF94" fillOpacity="0.55">
              <circle cx="120" cy="250" r="3" />
              <circle cx="290" cy="250" r="3" />
              <circle cx="220" cy="60" r="3" />
              <circle cx="240" cy="130" r="3" />
              <circle cx="180" cy="280" r="3" />
            </g>
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <FlyingBird size={150} />
          </div>
          <div className="absolute inset-x-5 bottom-5 grid grid-cols-3 gap-2" dir={ar ? 'rtl' : 'ltr'}>
            {STATS.map((st) => (
              <div key={st.en} className="rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 backdrop-blur">
                <div className="font-tech text-lg font-bold text-signal">{st.n}</div>
                <div className="text-[11px] text-muted">{ar ? st.ar : st.en}</div>
              </div>
            ))}
          </div>
          <div className="font-tech absolute top-5 end-6 text-[10px] text-faint" dir="ltr">SYS://BAYRAQ · v2</div>
        </div>
      </section>

      <section className="space-y-4">
        <SectionLabel n="01" text={c.examples} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {EXAMPLES[mode].map((ex, i) => (
            <button
              key={`${mode}-${ex.img}`}
              type="button"
              onClick={() => go(ex.ar)}
              className="glass-card card-lift fade-up group overflow-hidden rounded-2xl text-start cursor-pointer"
              style={{ animationDelay: `${120 + i * 80}ms` }}
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-[#3a1626] to-[#140509]">
                <img src={ex.img} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <span className="absolute top-2 start-2 rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] text-signal backdrop-blur">{ar ? ex.tag_ar : ex.tag_en}</span>
              </div>
              <div className="flex items-end justify-between gap-2 p-3">
                <p dir="rtl" className="text-xs leading-relaxed text-muted line-clamp-2 sm:text-sm">{ex.ar}</p>
                <Arrow className="size-4 shrink-0 text-signal opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
            </button>
          ))}
        </div>
      </section>

      <SectionLabel n="02" text={ar ? 'كيف بيشتغل' : 'How it works'} />
      <section className="-mt-8 grid gap-4 sm:grid-cols-3">
        {c.steps[mode].map((s, i) => {
          const Icon = icons[i];
          return (
            <div key={s.title} className="glass-card rounded-2xl p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-signal/12 text-signal">
                  <Icon className="size-5" />
                </span>
                <span className="font-tech text-3xl font-bold text-white/10">0{i + 1}</span>
              </div>
              <h3 className="mt-3 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{s.desc}</p>
            </div>
          );
        })}
      </section>

      {mode === 'shop' && !shopLink ? (
        <section className="glass-card grid gap-5 rounded-3xl p-5 sm:p-6 lg:grid-cols-2">
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Link2 className="size-5 text-signal" />
              {c.shopPanel.title}
            </h2>
            <p className="text-sm leading-relaxed text-muted">{c.shopPanel.desc}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ['shop_name', c.shopPanel.name, 'text'],
                  ['shop_phone', c.shopPanel.phone, 'tel'],
                  ['labor_jod', c.shopPanel.labor, 'number'],
                  ['margin_pct', c.shopPanel.margin, 'number'],
                ] as const
              ).map(([key, label, type]) => (
                <label key={key} className="space-y-1">
                  <span className="text-xs text-faint">{label}</span>
                  <input
                    type={type}
                    dir={type === 'text' ? 'auto' : 'ltr'}
                    min={0}
                    value={String(settings[key] || '')}
                    onChange={(e) => setShopSettings({ [key]: type === 'number' ? Number(e.target.value) || 0 : e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-canvas px-3 py-2 text-sm text-white focus:border-signal focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-3 self-end">
            <CopyField value={customerLink(settings)} label={c.shopPanel.link} copy={c.shopPanel.copy} copied={c.shopPanel.copied} />
            <CopyField
              value={`<iframe src="${customerLink(settings, true)}" style="width:100%;height:900px;border:0;border-radius:16px" title="Albayraq"></iframe>`}
              label={c.shopPanel.embed}
              copy={c.shopPanel.copy}
              copied={c.shopPanel.copied}
            />
            <a href={customerLink(settings)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-signal hover:underline">
              <Code2 className="size-3.5" />
              {ar ? 'جرّب الرابط كأنك زبون' : 'Try the link as a customer'}
            </a>
          </div>
        </section>
      ) : null}

      {shownRecent.length ? (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-muted">
            <Clock className="size-4" />
            {c.recent[mode]}
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {shownRecent.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onNavigate(`/agent?run=${r.id}`)}
                className="glass-card card-lift flex flex-col gap-1.5 rounded-xl p-4 text-start cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{r.robot_type === 'smart_device' && r.robot_label ? (lang === 'ar' ? r.robot_label : r.robot_name ?? r.robot_label) : r.robot_type ? robotLabel(r.robot_type, lang) : r.robot_label}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] ${STATUS_TONE[r.status] ?? 'bg-white/10'}`}>{c.status[r.status] ?? r.status}</span>
                </div>
                <p dir="auto" className="text-xs text-faint line-clamp-1">{r.customer_name ? `${r.customer_name} · ` : ''}{r.request}</p>
                <div className="text-sm tabular-nums text-signal" dir="ltr" style={{ textAlign: ar ? 'right' : 'left' }}>
                  {r.total_jod.toFixed(2)} JD{r.budget_jod ? <span className="text-faint"> / {r.budget_jod}</span> : null}
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <p className="flex items-center justify-center gap-2 text-center text-xs text-faint">
        <CircleCheck className="size-3.5 shrink-0" />
        {c.note}
      </p>
    </div>
  );
}
