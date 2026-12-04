/**
 * Build guide for whoever assembles the robot: difficulty, time, tools,
 * assembly steps, safety notes and a shopping list grouped by store.
 * Adapts to the builder's profile (experience, soldering iron, age).
 */
import type { QuoteItem } from './engine.ts';
import { normalize } from './understand.ts';

export type Mode = 'shop' | 'maker';

export interface BuilderProfile {
  experience: 'beginner' | 'some' | 'pro' | null;
  solder: boolean | null;
  age: number | null;
}

export interface BilingualLine {
  ar: string;
  en: string;
}

export interface GuideStep {
  title_ar: string;
  title_en: string;
  detail_ar: string;
  detail_en: string;
  solder?: boolean;
}

export interface ShoppingGroup {
  store: string;
  label: string;
  items: Array<{ name: string; model: string; qty: number; line_jod: number; url: string | null }>;
  total_jod: number;
}

export interface BuildGuide {
  difficulty: 1 | 2 | 3;
  difficulty_ar: string;
  difficulty_en: string;
  hours: number;
  tools: BilingualLine[];
  solder_parts: string[];
  steps: GuideStep[];
  safety: BilingualLine[];
  shopping: ShoppingGroup[];
  adapted: BilingualLine[];
}

export const EMPTY_PROFILE: BuilderProfile = { experience: null, solder: null, age: null };

/** Read hints about the builder from the request text ("أول مرة", "ما عندي كاوية", "ابني عمره 10"). */
export function profileFromText(text: string): BuilderProfile {
  const t = normalize(text);
  const p: BuilderProfile = { ...EMPTY_PROFILE };
  if (/(اول مره|مبتدي|ما بعرف|ما عندي خبره|بدون خبره|first time|beginner|never built)/.test(t)) p.experience = 'beginner';
  else if (/(عندي خبره|بعرف اركب|متمرس|محترف|experienced|advanced)/.test(t)) p.experience = /محترف|advanced/.test(t) ? 'pro' : 'some';
  if (/(ما عندي (كاويه|لحام|كاوي)|بدون لحام|بلا لحام|no solder|without solder|don'?t have a soldering)/.test(t)) p.solder = false;
  else if (/(عندي (كاويه|لحام|كاوي)|بقدر الحم|i can solder|have a soldering)/.test(t)) p.solder = true;
  const age = t.match(/(?:عمره|عمرها|عمري|سنه|سنين|aged?|years? old)\s*(\d{1,2})|(\d{1,2})\s*(?:سنه|سنين|سنوات|years? old|yo\b)/);
  const n = age ? Number(age[1] ?? age[2]) : NaN;
  if (n >= 5 && n <= 80) p.age = n;
  if (p.age && p.age < 13 && !p.experience) p.experience = 'beginner';
  return p;
}

export function mergeProfile(a: BuilderProfile, b: Partial<BuilderProfile> | null | undefined): BuilderProfile {
  return {
    experience: b?.experience ?? a.experience,
    solder: b?.solder ?? a.solder,
    age: b?.age ?? a.age,
  };
}

/** Parts that usually arrive needing a few solder joints (headers or motor leads). */
function needsSolder(item: QuoteItem): boolean {
  if (item.owned) return false;
  const m = item.model.toUpperCase();
  if (['flight_controller', 'esc', 'flight_esc'].includes(item.role)) return true;
  if (item.role === 'drive_motor') return !/^(5203|37D|5065)/.test(m) || /N20/.test(m);
  if (item.role === 'regulator') return /MP1584|LM2596/.test(m);
  if (item.role === 'controller') return /PICO|BLACK-PILL|F411/.test(m) && !/H$/.test(m);
  if (/MPU|BNO|VL53|NRF24|PCA9685|QTR/.test(m)) return true;
  if (item.role === 'pump') return true;
  return false;
}

function isLipo(item: QuoteItem): boolean {
  return item.role === 'battery' && !/18650|AA|NIMH/i.test(item.model);
}

const roleIs = (items: QuoteItem[], ...roles: string[]) => items.some((i) => roles.includes(i.role));

export function buildGuide(
  robotType: string | null,
  family: string | null,
  items: QuoteItem[],
  profile: BuilderProfile,
  hasPrintedParts: boolean,
  printHours: number,
): BuildGuide {
  const drone = roleIs(items, 'flight_controller', 'props');
  const arm = family === 'arm';
  const linux = items.some((i) => i.role === 'controller' && /PI-|ORIN|JETSON/i.test(i.model));
  const solderParts = items.filter(needsSolder).map((i) => i.name);

  // Difficulty: drones and Linux robots are hard; arms medium; simple 2WD easy.
  let difficulty: 1 | 2 | 3 = drone || linux ? 3 : arm || items.length > 10 || robotType === 'sumo' ? 2 : 1;
  if (solderParts.length > 3 && difficulty === 1) difficulty = 2;
  const beginner = profile.experience === 'beginner';
  const baseHours = drone ? 8 : linux ? 10 : arm ? 5 : 3;
  const hours = Math.round((baseHours + items.length * 0.25) * (beginner ? 1.6 : profile.experience === 'pro' ? 0.7 : 1) * 2) / 2;

  const tools: BilingualLine[] = [
    { ar: 'طقم مفكات صغيرة (عادي ومصلّب)', en: 'Small screwdriver set (flat and Phillips)' },
    { ar: 'ملتيميتر لقياس الفولتية قبل التشغيل', en: 'Multimeter to check voltages before power-on' },
    { ar: 'كيبل USB للكنترولر وكمبيوتر عليه Arduino IDE', en: 'USB cable for the controller and a computer with Arduino IDE' },
    { ar: 'أربطة بلاستيك وشريط لاصق مزدوج أو غراء حراري', en: 'Zip ties and double-sided tape or hot glue' },
  ];
  if (solderParts.length) tools.push({ ar: 'كاوية لحام وقصدير', en: 'Soldering iron and solder' });
  if (items.some((i) => i.role === 'battery')) tools.push({ ar: isLipoAny(items) ? 'شاحن ليثيوم بموازن (balance charger)' : 'شاحن مناسب للبطاريات', en: isLipoAny(items) ? 'LiPo balance charger' : 'A charger for the batteries' });
  if (hasPrintedParts) tools.push({ ar: `طابعة ثلاثية الأبعاد أو خدمة طباعة (حوالي ${printHours} ساعة طباعة)`, en: `A 3D printer or print service (about ${printHours} h of printing)` });

  const steps: GuideStep[] = [];
  const add = (title_ar: string, title_en: string, detail_ar: string, detail_en: string, solder = false) =>
    steps.push({ title_ar, title_en, detail_ar, detail_en, solder });

  add('طابق القطع مع القائمة', 'Check the parts against the list',
    'افرد كل القطع وطابقها مع القائمة. جرّب كل موتور ثانية وحدة على البطارية للتأكد إنه شغال.',
    'Lay out every part and tick it off the list. Touch each motor to the battery for a second to make sure it spins.');
  if (solderParts.length) {
    add('اللحام أولاً', 'Do the soldering first',
      profile.solder === false
        ? `هاي القطع غالباً بدها لحام: ${solderParts.join('، ')}. بما إنه ما عندك كاوية، اطلب من المحل يلحمها لك وقت الشراء (أغلب المحلات بتعملها بسعر بسيط).`
        : `الحم الأطراف والأسلاك لهاي القطع قبل التركيب: ${solderParts.join('، ')}. خلي كل وصلة لامعة ومخروطية.`,
      profile.solder === false
        ? `These parts usually need soldering: ${solderParts.join(', ')}. Since you have no soldering iron, ask the shop to solder them when you buy (most shops do it for a small fee).`
        : `Solder the headers and leads on these parts before assembly: ${solderParts.join(', ')}. Each joint should be shiny and cone-shaped.`,
      true);
  }
  add(hasPrintedParts ? 'اطبع وجهّز الهيكل' : 'جهّز الهيكل', hasPrintedParts ? 'Print and prepare the chassis' : 'Prepare the chassis',
    hasPrintedParts ? 'اطبع ملف STL (من تبويب التصميم) بمادة PLA، ونظّف الثقوب بمفك أو مثقب صغير.' : 'ركّب صفيحة الهيكل حسب تعليمات الطقم وشيل الورق الحامي عنها.',
    hasPrintedParts ? 'Print the STL (design tab) in PLA and clean the holes with a small drill or screwdriver.' : 'Assemble the chassis plate from the kit and peel off the protective film.');

  if (drone) {
    add('ركّب الإطار والمواتير', 'Build the frame and mount the motors',
      'ركّب أذرع الإطار وثبّت المواتير ببراغيها. لا تركّب المراوح هلأ.',
      'Assemble the frame arms and bolt the motors on. Do NOT fit the propellers yet.');
    add('الـESC ووحدة الطيران', 'ESC and flight controller',
      'ثبّت الـESC بالنص ووحدة الطيران فوقه على مطاطات امتصاص الاهتزاز، والسهم لقدّام.',
      'Stack the ESC and the flight controller on soft mounts in the centre, arrow pointing forward.');
  } else if (arm) {
    add('ثبّت القاعدة', 'Fix the base',
      'ثبّت قاعدة الذراع على سطح ثقيل أو صفيحة عريضة حتى ما تنقلب.',
      'Fix the arm base to a heavy board or wide plate so it does not tip over.');
    add('صفّر السيرفوهات قبل التركيب', 'Centre the servos before fitting horns',
      'ارفع كود السويب وخلي كل سيرفو على 90 درجة، وبعدين ركّب الذراع عليه بالوضع المستقيم.',
      'Upload the sketch so every servo sits at 90°, then fit each link straight on its horn.');
  } else {
    add('ركّب المواتير والعجلات', 'Mount the motors and wheels',
      'ثبّت المواتير بالحوامل على جانبي الهيكل، وركّب العجلات والعجلة الحرّة.',
      'Bolt the motors to the sides of the chassis, then fit the wheels and the caster.');
  }
  add('ثبّت الإلكترونيات', 'Mount the electronics',
    'ثبّت الكنترولر ودرايفر المواتير ومنظم الجهد على الصفيحة بأعمدة أو لاصق مزدوج، والبطارية بمكان سهل تطلعها منه.',
    'Fix the controller, motor driver and regulator to the deck with standoffs or tape; keep the battery easy to remove.');
  if (roleIs(items, 'line_sensor', 'distance_sensor', 'wall_sensor', 'flame_sensor', 'camera')) {
    add('ركّب الحساسات', 'Fit the sensors',
      'حساس الخط تحت مقدمة الروبوت على بعد 3–8 ملم من الأرض، وحساس المسافة بالمقدمة لقدّام.',
      'Line sensor under the nose, 3–8 mm above the floor; distance sensors at the front facing forward.');
  }
  add('وصّل الأسلاك بالترتيب', 'Wire it up in order',
    'اتبع خطوات التوصيل المرقّمة بتبويب التوصيل. وصّل البطارية آخر إشي، وقيس 5 فولت بالملتيميتر قبل ما توصلها للكنترولر.',
    'Follow the numbered steps in the wiring tab. Connect the battery last and measure 5 V with the multimeter before it reaches the controller.');
  add('ارفع الكود', 'Upload the code',
    'نزّل المكتبات من تبويب الكود وارفع الملف، والروبوت مرفوع عن الأرض.',
    'Install the libraries from the code tab and upload the sketch with the robot lifted off the floor.');
  add('أول تجربة', 'First test',
    drone
      ? 'بدون مراوح: تأكد من اتجاه دوران كل موتور ببرنامج Betaflight. بعدين ركّب المراوح وجرّب بمكان مفتوح.'
      : 'جرّب والعجلات بالهوا: إذا موتور بيلف بالعكس، بدّل سلكيه على الدرايفر.',
    drone
      ? 'Props off: check each motor direction in Betaflight. Then fit the props and fly somewhere open.'
      : 'Test with the wheels in the air: if a motor spins backwards, swap its two wires on the driver.');
  if (roleIs(items, 'line_sensor', 'distance_sensor', 'wall_sensor')) {
    add('المعايرة', 'Calibrate',
      'اضبط حساسية حساس الخط على الخط الأسود، أو مسافة التوقف لحساس المسافة، من الأرقام بأول الكود.',
      'Tune the line-sensor threshold on the black line, or the stopping distance, using the numbers at the top of the code.');
  }

  const safety: BilingualLine[] = [];
  if (isLipoAny(items)) {
    safety.push({ ar: 'بطارية الليثيوم (LiPo): اشحنها بشاحن موازن وتحت نظرك، ولا تستعملها إذا انتفخت.', en: 'LiPo battery: charge it on a balance charger and never unattended; stop using it if it puffs up.' });
  }
  safety.push({ ar: 'حط مفتاح تشغيل أو فيوز على سلك البطارية الموجب، وافصل البطارية وقت التوصيل.', en: 'Put a switch or fuse on the battery positive lead and unplug the battery while wiring.' });
  if (drone) safety.push({ ar: 'المراوح خطيرة: شيلها وقت أي تجربة على الطاولة.', en: 'Propellers are dangerous: remove them for any bench test.' });
  if (solderParts.length && profile.solder !== false) safety.push({ ar: 'اللحام بمكان فيه تهوية، ورجّع الكاوية على حاملها دايماً.', en: 'Solder in a ventilated space and always return the iron to its stand.' });
  if (profile.age !== null && profile.age < 14) {
    safety.push({ ar: `عمر الباني ${profile.age} سنة: لازم إشراف شخص كبير على اللحام والشحن.`, en: `Builder is ${profile.age}: an adult should supervise soldering and charging.` });
  }

  const adapted: BilingualLine[] = [];
  if (beginner) adapted.push({ ar: 'بما إنها أول تجربة، زدت الوقت المتوقع وخليت الخطوات مفصلة أكثر.', en: 'First build: the time estimate is longer and the steps are more detailed.' });
  if (profile.solder === false && solderParts.length) adapted.push({ ar: `ما عندك كاوية، فحددت ${solderParts.length} قطع بدها لحام عشان تطلب من المحل يلحمها.`, en: `No soldering iron: flagged ${solderParts.length} parts to have soldered at the shop.` });
  if (profile.solder === false && !solderParts.length) adapted.push({ ar: 'كل القطع المختارة بتتركب بدون لحام.', en: 'Every chosen part assembles without soldering.' });
  if (profile.age !== null && profile.age < 14) adapted.push({ ar: 'أضفت تنبيهات أمان لأنه الباني صغير بالعمر.', en: 'Added safety notes because the builder is young.' });
  if (difficulty === 3 && beginner) adapted.push({ ar: 'تنبيه: هالروبوت صعب لأول تجربة، الأفضل تبلش بمتبع خط أو سيارة بلوتوث.', en: 'Heads-up: this robot is hard for a first build; a line follower or Bluetooth car is a gentler start.' });

  const groups = new Map<string, ShoppingGroup>();
  for (const it of items) {
    if (it.owned) continue;
    const key = it.offer?.store ?? 'other';
    const g = groups.get(key) ?? { store: key, label: it.offer?.label ?? key, items: [], total_jod: 0 };
    g.items.push({ name: it.name, model: it.model, qty: it.purchase_quantity, line_jod: it.line_jod, url: it.offer?.product_url ?? null });
    g.total_jod = Math.round((g.total_jod + it.line_jod) * 100) / 100;
    groups.set(key, g);
  }

  const DIFF = { 1: ['سهل', 'Easy'], 2: ['متوسط', 'Medium'], 3: ['صعب', 'Hard'] } as const;
  return {
    difficulty,
    difficulty_ar: DIFF[difficulty][0],
    difficulty_en: DIFF[difficulty][1],
    hours,
    tools,
    solder_parts: solderParts,
    steps,
    safety,
    shopping: [...groups.values()].sort((a, b) => b.total_jod - a.total_jod),
    adapted,
  };
}

function isLipoAny(items: QuoteItem[]): boolean {
  return items.some((i) => !i.owned && isLipo(i));
}

export function guideMarkdown(robotName: string, g: BuildGuide): string {
  const lines = [
    `# دليل التجميع — ${robotName}`,
    '',
    `الصعوبة: ${g.difficulty_ar} (${g.difficulty_en}) · الوقت المتوقع: ${g.hours} ساعة`,
    '',
    '## الأدوات',
    ...g.tools.map((t) => `- ${t.ar} — ${t.en}`),
    '',
    '## الخطوات',
    ...g.steps.flatMap((s, i) => [`${i + 1}. **${s.title_ar}** — ${s.detail_ar}`, `   _${s.title_en}: ${s.detail_en}_`]),
    '',
    '## الأمان',
    ...g.safety.map((s) => `- ${s.ar} — ${s.en}`),
    '',
    '## قائمة الشراء حسب المتجر',
    ...g.shopping.flatMap((sg) => [`### ${sg.label} — ${sg.total_jod.toFixed(2)} JD`, ...sg.items.map((i) => `- ${i.qty} × ${i.name} (${i.model}) — ${i.line_jod.toFixed(2)} JD${i.url ? ` — ${i.url}` : ''}`), '']),
  ];
  return lines.join('\n') + '\n';
}
