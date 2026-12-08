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
  features: string[] = [],
): BuildGuide {
  const drone = roleIs(items, 'flight_controller', 'props');
  const arm = family === 'arm';
  const linux = items.some((i) => i.role === 'controller' && /PI-|ORIN|JETSON/i.test(i.model));
  const solderParts = items.filter(needsSolder).map((i) => i.name);

  // Difficulty: drones and Linux robots are hard; arms medium; simple 2WD easy.
  let difficulty: 1 | 2 | 3 = drone || linux ? 3 : arm || items.length > 10 || robotType === 'sumo' ? 2 : 1;
  if (solderParts.length > 3 && difficulty === 1) difficulty = 2;
  const beginner = profile.experience === 'beginner';
  const baseHours = robotType === 'smart_device' ? 2 : drone ? 8 : linux ? 10 : arm ? 5 : 3;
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
  const device = robotType === 'smart_device';
  if (device) {
    // Electronics project: breadboard first, then calibrate, then the big loads, then the box.
    difficulty = items.some((i) => ['gsm', 'fingerprint', 'gps', 'sd_card'].includes(i.role)) || items.length > 8 ? 2 : 1;
    add('طابق القطع مع القائمة', 'Check the parts against the list',
      'افرد كل القطع وطابقها مع القائمة، وتأكد من اسم كل موديول المكتوب عليه (مثلاً MQ-2 أو BME280).',
      'Lay out every part, tick it off the list and check the name printed on each module (for example MQ-2 or BME280).');
    if (solderParts.length) {
      add('اللحام أولاً', 'Do the soldering first',
        profile.solder === false ? `هاي القطع غالباً بدها لحام: ${solderParts.join('، ')}. اطلب من المحل يلحمها وقت الشراء.` : `الحم أطراف هاي القطع: ${solderParts.join('، ')}.`,
        profile.solder === false ? `These parts usually need soldering: ${solderParts.join(', ')}. Ask the shop to solder them when you buy.` : `Solder the headers on: ${solderParts.join(', ')}.`, true);
    }
    add('ركّبه على البريدبورد', 'Build it on the breadboard',
      'اتبع خطوات التوصيل المرقّمة بتبويب التوصيل وركّب كل إشي على البريدبورد أول، والكهربا من كيبل USB بس. لا توصل أي حمل كبير (قفل، مضخة، ريليه 220) هلأ.',
      'Follow the numbered steps in the wiring tab and build everything on the breadboard first, powered from USB only. Leave big loads (lock, pump, 220 V relay side) disconnected for now.');
    add('ارفع الكود وشوف القراءات', 'Upload the code and watch the readings',
      'نزّل المكتبات من تبويب الكود وارفع الملف، وافتح Serial Monitor على 115200. لازم تشوف قراءة كل حساس بتتغير لما تقرّب إيدك أو تغيّر الظرف.',
      'Install the libraries from the code tab, upload, and open the Serial Monitor at 115200. Each sensor reading should change when you move your hand or change the conditions.');
    const cal: string[] = [];
    const calEn: string[] = [];
    if (roleIs(items, 'gas_sensor')) { cal.push('حساس الغاز بدو 2–3 دقايق يسخن، وبعدين اضبط GAS_LIMIT فوق قراءة الهوا النظيف'); calEn.push('let the gas sensor warm up 2–3 minutes, then set GAS_LIMIT above the clean-air reading'); }
    if (roleIs(items, 'soil_sensor')) { cal.push('قيس حساس التربة بالهوا وبكاسة مي واكتب القيم بـ SOIL_DRY و SOIL_WET'); calEn.push('read the soil probe in air and in a glass of water and set SOIL_DRY and SOIL_WET'); }
    if (roleIs(items, 'load_cell')) { cal.push('حط وزن معروف واضبط SCALE_FACTOR لحد ما الرقم يطابق'); calEn.push('put a known weight on and adjust SCALE_FACTOR until it reads right'); }
    if (roleIs(items, 'fingerprint')) { cal.push('سجّل البصمات بمثال enroll من مكتبة Adafruit Fingerprint'); calEn.push('enrol fingers with the enroll example of the Adafruit Fingerprint library'); }
    if (roleIs(items, 'rfid')) { cal.push('مرّر كل بطاقة، انسخ رقمها من الشاشة وحطه بـ ALLOWED_CARDS'); calEn.push('tap each card, copy its UID from the Serial Monitor into ALLOWED_CARDS'); }
    if (roleIs(items, 'keypad')) { cal.push('غيّر PIN_CODE لرقمك السري'); calEn.push('change PIN_CODE to your own code'); }
    if (features.includes('bluetooth') && robotType === 'smart_device') { cal.push('اعمل اقتران بين التلفون واللوحة بالبلوتوث، وافتح أي تطبيق Bluetooth Terminal لتشوف القراءات'); calEn.push('pair your phone with the board over Bluetooth and open any Bluetooth terminal app to see the readings'); }
    if (features.includes('wifi')) { cal.push('اكتب اسم الواي فاي وكلمة السر بأول الملف، وافتح العنوان اللي بيطلع على التلفون'); calEn.push('put your Wi-Fi name and password at the top of the file and open the address it prints on your phone'); }
    if (roleIs(items, 'gsm')) { cal.push('حط رقم التلفون بـ ALERT_PHONE وتأكد إنه الشريحة فيها رصيد'); calEn.push('set ALERT_PHONE and make sure the SIM has credit'); }
    if (cal.length) add('المعايرة والإعداد', 'Calibrate and set up', `${cal.join('؛ ')}.`, `${calEn.join('; ')}.`);
    if (roleIs(items, 'relay', 'lock', 'pump', 'fan', 'stepper')) {
      add('وصّل الأحمال الكبيرة', 'Connect the big loads',
        'افصل الكهربا، وصّل القفل أو المضخة أو المروحة على الريليه ومصدرها، وجرّب. أي جهاز على كهربا 220 لازم يوصّله كهربائي جوّا علبة مسكّرة.',
        'Power off, connect the lock, pump or fan to the relay and its supply, then test. Anything on 220 V must be wired by an electrician inside a closed box.');
    }
    add(hasPrintedParts ? 'اطبع العلبة وركّب المشروع جوّاها' : 'ثبّت المشروع', hasPrintedParts ? 'Print the box and move the project into it' : 'Install it',
      hasPrintedParts ? 'اطبع ملف STL (العلبة والغطا) من تبويب التصميم. ثبّت اللوحات على الأعمدة بأرضية العلبة، والشاشة والحساسات ورا فتحاتها بالغطا ببراغي M2 أو غراء حراري، ومرّق الأسلاك الخارجية من الفتحات اللي ورا. سكّر الغطا بأربع براغي M3، وحط العلبة بمكانها (حساس الغاز قريب من مصدر الغاز، وحساس الحركة باتجاه المدخل).' : 'ثبّت اللوحات بعلبة أو على الحيط، والحساسات باتجاه اللي بتقيسه.',
      hasPrintedParts ? 'Print the STL (box and lid) from the design tab. Screw the boards onto the floor standoffs, fix the screen and sensors behind their lid openings with M2 screws or hot glue, and run outside wires through the holes at the back. Close the lid with four M3 screws and place the box where it works (gas sensor near the gas source, motion sensor facing the entrance).' : 'Fix the boards in a box or on a wall, sensors facing what they measure.');
  }

  if (!device) {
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

  }

  const safety: BilingualLine[] = [];
  if (isLipoAny(items)) {
    safety.push({ ar: 'بطارية الليثيوم (LiPo): اشحنها بشاحن موازن وتحت نظرك، ولا تستعملها إذا انتفخت.', en: 'LiPo battery: charge it on a balance charger and never unattended; stop using it if it puffs up.' });
  }
  if (!device || items.some((i) => i.role === 'battery')) safety.push({ ar: 'حط مفتاح تشغيل أو فيوز على سلك البطارية الموجب، وافصل البطارية وقت التوصيل.', en: 'Put a switch or fuse on the battery positive lead and unplug the battery while wiring.' });
  if (device) {
    safety.push({ ar: 'افصل الكهربا (USB والمحوّل) قبل ما تغيّر أي سلك.', en: 'Unplug USB and the adapter before changing any wire.' });
    if (roleIs(items, 'relay')) safety.push({ ar: 'جهة الـ 220 فولت بالريليه خطيرة: لازم كهربائي مختص وعلبة مسكّرة، وما تلمسها والفيش موصول.', en: 'The 220 V side of the relay is dangerous: an electrician and a closed box, and never touch it while plugged in.' });
    if (roleIs(items, 'gas_sensor')) safety.push({ ar: 'حساس الغاز بيسخن وهو شغال، وهاد مشروع تعليمي مش بديل عن كاشف غاز معتمد.', en: 'The gas sensor gets hot, and this is a learning project, not a replacement for a certified gas detector.' });
    if (roleIs(items, 'heart_sensor')) safety.push({ ar: 'قراءات النبض والأكسجين تعليمية بس، مش جهاز طبي.', en: 'Pulse and oxygen readings are for learning only, not a medical device.' });
    if (roleIs(items, 'pump', 'water_sensor', 'soil_sensor')) safety.push({ ar: 'خلي الإلكترونيات بعيدة عن المي، والمضخة والأسلاك بعلبة ما بتدخلها مي.', en: 'Keep electronics away from water; put the pump wiring in a box water cannot get into.' });
    if (roleIs(items, 'lock')) safety.push({ ar: 'خلي مفتاح عادي أو طريقة فتح يدوية للباب لو انقطعت الكهربا.', en: 'Keep a normal key or manual release in case the power goes out.' });
  }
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
  if (difficulty === 3 && beginner && !device) adapted.push({ ar: 'تنبيه: هالروبوت صعب لأول تجربة، الأفضل تبلش بمتبع خط أو سيارة بلوتوث.', en: 'Heads-up: this robot is hard for a first build; a line follower or Bluetooth car is a gentler start.' });

  const groups = new Map<string, ShoppingGroup>();
  for (const it of items) {
    if (it.owned || it.virtual) continue;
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
