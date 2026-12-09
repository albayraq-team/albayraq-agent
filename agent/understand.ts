// Request understanding for the Albayraq agent.
//
// Turns a shop request written in Jordanian Arabic, English or a mix of both
// ("بدي روبوت متبع خط بأقل من 60 دينار") into a structured goal: robot type,
// budget ceiling in JOD, extra capabilities, and what is still missing.
// Deterministic so it works without an API key and can be unit-tested.

import type { RobotType } from '../src/types.ts';
import { PART_CATALOG } from '../src/lib/robotics.ts';

export const USD_TO_JOD = 0.709;

export interface Understanding {
  robot_type: RobotType | null;
  budget_jod: number | null;
  budget_source: 'jod' | 'usd' | 'number' | null;
  /** True when no budget was given and the agent assumed a typical one. */
  budget_assumed?: boolean;
  extras: {
    bluetooth: boolean;
    /** The request says Bluetooth by name (not just "from my phone"). */
    bluetooth_named: boolean;
    wifi: boolean;
    camera: boolean;
    graduation_project: boolean;
  };
  owned_hints: string[];
  /** Extra subsystems the request implies (e.g. a pump for watering). */
  extra_roles: string[];
  /** Specific modules the wording points to (e.g. alcohol → MQ-3). */
  preferred_models: string[];
  /** Handheld / battery powered rather than plugged in. */
  portable: boolean;
  /** Touches 220 V mains (lamps, heaters, AC): allowed, with a safety note. */
  mains: boolean;
  /** Harmful or illegal device (jammer, stun gun…): refused. */
  refused: boolean;
  /** Catalog models the request names outright ("DHT22", "ESP32"). */
  named_models: string[];
  /** Part numbers the request names that are not in the verified catalog ("SCD30"). */
  unknown_parts: string[];
  /** Set when the request is not a robot at all (laptop, phone…). */
  out_of_scope: boolean;
  /** Human-readable assumptions the agent made instead of asking. */
  assumptions_ar: string[];
  assumptions_en: string[];
  matched_keywords: string[];
  language: 'ar' | 'en' | 'mixed';
  confidence: number;
  missing: Array<'budget' | 'robot_type'>;
  question_ar: string | null;
  question_en: string | null;
}

const AR_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

/** Normalise Arabic spelling variants so keyword matching is forgiving. */
export function normalize(input: string): string {
  return input
    .replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d] ?? d)
    .replace(/٫/g, '.')
    .replace(/[ً-ٰٟـ]/g, '') // tashkeel + tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[،؛؟]/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Spoken Jordanian number words (normalised spelling).
const UNITS: Record<string, number> = {
  واحد: 1, اثنين: 2, اتنين: 2, ثلاث: 3, ثلاثه: 3, تلات: 3, تلاته: 3, اربع: 4, اربعه: 4,
  خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7, ثمان: 8, ثمانيه: 8, تمن: 8, تمانيه: 8,
  تسع: 9, تسعه: 9, عشر: 10, عشره: 10,
};
const TENS: Record<string, number> = {
  عشرين: 20, ثلاثين: 30, تلاتين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70,
  ثمانين: 80, تمانين: 80, تسعين: 90,
};
const BIG: Record<string, number> = { الف: 1000, ألف: 1000, الفين: 2000, مليون: 1000000 };

const HUNDREDS: Record<string, number> = {
  ميه: 100, مية: 100, مئه: 100, مايه: 100, ميتين: 200, مئتين: 200, ثلثميه: 300, تلتميه: 300,
  اربعميه: 400, خمسميه: 500,
};

/** Replace spelled-out numbers ("خمسه وعشرين", "ميه وخمسين") with digits. */
export function wordsToDigits(text: string): string {
  const tokens = text.split(' ');
  const out: string[] = [];
  let i = 0;
  // Strip attached prefixes: "وخمسين", "بخمسين", "بميه".
  const bare = (raw: string) => raw.replace(/^(?:و|ب|وب)(?=\S{3,})/, '');
  const valueOf = (raw: string): number | null => {
    const w = bare(raw);
    if (w in BIG) return BIG[w];
    if (w in HUNDREDS) return HUNDREDS[w];
    if (w in TENS) return TENS[w];
    if (w in UNITS) return UNITS[w];
    return null;
  };
  while (i < tokens.length) {
    const first = valueOf(tokens[i]);
    // A bare unit word ("ست", "سبع") is too ambiguous on its own; only start
    // a number on hundreds/tens, or on a unit followed by "و<tens>".
    const startsCompound =
      first !== null &&
      (bare(tokens[i]) in BIG ||
        bare(tokens[i]) in HUNDREDS ||
        bare(tokens[i]) in TENS ||
        (i + 1 < tokens.length && tokens[i + 1].startsWith('و') && valueOf(tokens[i + 1]) !== null));
    if (!startsCompound || first === null) {
      out.push(tokens[i]);
      i += 1;
      continue;
    }
    let total = first;
    let j = i + 1;
    while (j < tokens.length && tokens[j].startsWith('و') && valueOf(tokens[j]) !== null) {
      total += valueOf(tokens[j]) as number;
      j += 1;
    }
    out.push(String(total));
    i = j;
  }
  return out.join(' ');
}

const TYPE_KEYWORDS: Array<[RobotType, string[]]> = [
  ['sumo_robot', ['سومو', 'sumo']],
  ['robot_fight', ['قتال', 'مصارعه', 'معارك', 'حلبه', 'combat', 'robot fight', 'battlebot']],
  ['maze_solver', ['متاهه', 'maze', 'micromouse']],
  ['soccer_bot', ['كره قدم', 'كوره', 'فوتبول', 'soccer', 'football']],
  ['line_follower', ['متبع خط', 'يتبع خط', 'يتبع الخط', 'بيتبع الخط', 'متتبع خط', 'تتبع الخط', 'تتبع خط', 'لاحق خط', 'يمشي على الخط', 'بيمشي على الخط', 'الخط الاسود', 'خط اسود', 'line follow', 'line-follow']],
  ['obstacle_avoider', ['يبعد عن', 'بيبعد عن', 'بعد عن الحيط', 'تجنب العوائق', 'يتجنب', 'بيتجنب', 'عوائق', 'الحيطان', 'حيطان', 'الحيط', 'obstacle', 'avoid', 'walls', 'hitting walls', 'stops before', 'without crashing', 'bump into']],
  ['rc_car', ['بتتحكم فيها من التلفون', 'من التلفون', 'من الموبايل', 'من الجوال', 'بالتلفون', 'بالموبايل', 'بالجوال', 'بلوتوث', 'سياره تحكم', 'سياره ريموت', 'rc car', 'phone control', 'bluetooth car']],
  ['robot_arm', ['ذراع', 'دراع', 'ايد روبوت', 'يد روبوت', 'يد روبوتيه', 'robot hand', 'robotic hand', 'ايد اليه', 'robot arm', 'robotic arm', 'gripper']],
  ['balancing_bot', ['توازن', 'بيتوازن', 'متوازن', 'balanc']],
  ['drone', ['درون', 'طائره', 'طياره', 'كوادكوبتر', 'drone', 'quadcopter']],
  ['hexapod', ['سته ارجل', '6 ارجل', 'عنكبوت', 'hexapod']],
  ['quadruped', ['اربع ارجل', '4 ارجل', 'كلب روبوت', 'quadruped', 'robot dog']],
  ['underwater_rov', ['تحت الماي', 'تحت الميه', 'تحت الماء', 'غواصه', 'مسبح', 'underwater', 'rov']],
  ['camera_tracker', ['يلحق الوان', 'تتبع لون', 'يتعرف على', 'رؤيه', 'vision', 'face track', 'object track']],
  ['delivery_robot', ['توصيل', 'يوصل', 'بيوصل', 'ينقل اغراض', 'delivery']],
  ['fire_fighter', ['حريق', 'اطفاء', 'يطفي النار', 'بيطفي النار', 'يطفي حريق', 'بيطفي حريق', 'لهب', 'نار', 'fire', 'flame']],
  ['solar_bot', ['شمسي', 'طاقه شمسيه', 'solar']],
  ['humanoid', ['بشري', 'انسان الي', 'هيومنويد', 'humanoid', 'biped']],
  ['rover', ['روفر', 'استكشاف', 'تضاريس', 'رباعي الدفع', 'اربع عجلات', 'rover', '4wd']],
];

// Capabilities that add a subsystem on top of the chosen base robot.
const CAPABILITIES: Array<{ role: string; words: string[]; ar: string; en: string }> = [
  { role: 'pump', words: ['يسقي', 'بيسقي', 'سقايه', 'ري', 'زرع', 'الزرع', 'نباتات', 'مضخه', 'water', 'watering', 'plants', 'pump'], ar: 'مضخة مي للسقاية', en: 'a water pump for watering' },
  { role: 'servo', words: ['يطعم', 'بيطعم', 'تطعم', 'اكل القطه', 'اكل السمك', 'غطا', 'غطاء', 'سله زباله', 'زباله', 'trash', 'pet feeder', 'fish feeder', 'يرسم', 'بيرسم', 'رسم', 'قلم', 'draw', 'drawing', 'pen', 'plotter'], ar: 'سيرفو يرفع وينزّل القلم', en: 'a servo to lift and lower the pen' },
  { role: 'camera', words: ['الوجه', 'وجوه', 'التعرف على الوجه', 'face', 'صوره', 'بتصور', 'يصور', 'كاميرا', 'كاميره', 'تصوير', 'camera', 'vision'], ar: 'كاميرا', en: 'a camera' },
  { role: 'gripper', words: ['يمسك', 'بيمسك', 'يلقط', 'ماسكه', 'gripper', 'grab', 'pick up'], ar: 'ماسكة', en: 'a gripper' },
  { role: 'flame_sensor', words: ['لهب', 'نار', 'flame'], ar: 'حساس لهب', en: 'a flame sensor' },
];


// ---------------------------------------------------------------------------
// Functions of electronics projects. Each maps the way people describe what a
// project should do to the part role that does it, plus wording that points to
// a specific module. Used for any project, robot or not.
// ---------------------------------------------------------------------------
export interface ProjectFunction {
  role: string;
  words: string[];
  ar: string;
  en: string;
  prefer?: Array<{ words: string[]; model: string }>;
}

export const FUNCTIONS: ProjectFunction[] = [
  { role: 'gas_sensor', words: ['الاكل خرب', 'اكل خربان', 'spoiled food', 'food spoil', 'spoiled', 'freshness', 'fumes', 'غاز', 'تسرب', 'دخان', 'كحول', 'جوده الهوا', 'تلوث', 'ميثان', 'اول اكسيد', 'حريق', 'فحص الكحول', 'gas', 'smoke', 'alcohol', 'breathalyzer', 'breathalyser', 'air quality', 'co2', 'methane', 'carbon monoxide', 'pollution'], ar: 'حساس غاز', en: 'a gas sensor',
    prefer: [{ words: ['كحول', 'alcohol', 'breath'], model: 'MQ-3' }, { words: ['جوده الهوا', 'تلوث', 'co2', 'air quality', 'pollution', 'تهويه'], model: 'MQ-135' }, { words: ['اول اكسيد', 'carbon monoxide', 'صوبه', 'مدفاه', 'heater'], model: 'MQ-7' }, { words: ['ميثان', 'غاز طبيعي', 'methane', 'natural gas'], model: 'MQ-4' }] },
  { role: 'dust_sensor', words: ['غبار', 'dust', 'pm2.5', 'جزيئات'], ar: 'حساس غبار', en: 'a dust sensor' },
  { role: 'temp_sensor', words: ['الفرن', 'فرن', 'oven', 'استوى', 'cool', 'server room', 'overheat', 'حراره عاليه', 'بطانيه', 'blanket', 'حرارتها', 'استوت', 'boiled', 'cold', 'hot', 'warm', 'fridge', 'freezer', 'coffee', 'قهوه', 'بارد', 'برد', 'يدفى', 'دفا', 'الشتا', 'نسبه الرطوبه', 'الرطوبه', 'humid', 'cansat', 'كانسات', 'قمر صناعي', 'يحمى', 'تحمى', 'الجو حامي', 'شوب', 'فقاسه', 'ثرموستات', 'ثيرموستات', 'heat', 'حراره', 'رطوبه الجو', 'الرطوبه والحراره', 'طقس', 'حاضنه', 'ترموستات', 'temperature', 'humidity', 'weather', 'incubator', 'thermostat', 'thermometer'], ar: 'حساس حرارة', en: 'a temperature sensor',
    prefer: [{ words: ['ضغط جوي', 'محطه طقس', 'محطه ارصاد', 'pressure', 'weather station', 'barometer'], model: 'BME280' }, { words: ['حراره المي', 'حوض', 'سائل', 'water temperature', 'probe', 'aquarium'], model: 'DS18B20' }, { words: ['حاضنه', 'دقيق', 'incubator', 'accurate'], model: 'DHT22' }] },
  { role: 'uv_sensor', words: ['فوق البنفسجيه', 'uv'], ar: 'حساس أشعة فوق بنفسجية', en: 'a UV sensor' },
  { role: 'light_sensor', words: ['الاناره بالشارع', 'بالشارع لحالها', 'اناره الشارع', 'street light', 'street lights', 'تتبع الشمس', 'بتتبع الشمس', 'يتبع الشمس', 'يلحق الشمس', 'بيلحق الشمس', 'تلحق الشمس', 'تتبع للشمس', 'متتبع الشمس', 'sun tracker', 'sun tracking', 'solar tracking', 'tracks the sun', 'follows the sun', 'track the sun', 'dark', 'brightness', 'light level', 'night light', 'nightlight', 'لما يعتم', 'العتمه', 'شمس', 'متتبع شمس', 'solar tracker', 'الشمس', 'تطلع الشمس', 'ضوء الشمس', 'يلحق الضو', 'يلحق الضوء', 'الصبح', 'sunlight', 'sun', 'light follow', 'light-follow', 'حساس ضوء', 'شده الضوء', 'ليل', 'نهار', 'العتمه', 'غروب', 'ldr', 'light sensor', 'lux', 'day night', 'darkness'], ar: 'حساس ضوء', en: 'a light sensor' },
  { role: 'motion_sensor', words: ['someone', 'sit down', 'قاعد ورا', 'حدا قاعد', 'follows you', 'يلحقك', 'ما في حدا', 'مافي حدا', 'فاضيه', 'occupancy', 'nobody', 'يمر', 'حدا يمر', 'حد يمر', 'someone walks', 'walks by', 'تحس حركه', 'يحس بالحركه', 'تحس بالحركه', 'حدا دخل', 'حدا يدخل', 'دخل الغرفه', 'motion', 'حساس حركه', 'كشف حركه', 'حرامي', 'سرقه', 'لص', 'متسلل', 'pir', 'motion sensor', 'motion detect', 'intruder', 'burglar', 'presence'], ar: 'حساس حركة', en: 'a motion sensor' },
  { role: 'touch_sensor', words: ['لمس', 'زر لمس', 'touch button', 'touch sensor'], ar: 'زر لمس', en: 'a touch button' },
  { role: 'vibration_sensor', words: ['انكسر', 'كسر الزجاج', 'glass break', 'الغساله تخلص', 'غساله', 'washing machine', 'washer', 'اهتزاز', 'زلزال', 'هزه', 'vibration sensor', 'earthquake', 'knock', 'tamper'], ar: 'حساس اهتزاز', en: 'a vibration sensor' },
  { role: 'sound_sensor', words: ['cries', 'cry', 'انكسر', 'كسر الزجاج', 'glass break', 'ضوضاء', 'الضوضاء', 'noise level', 'sound', 'loud', 'knock', 'دق', 'طرق', 'ضجه', 'noise', 'سماعه', 'عيط', 'يعيط', 'بكي', 'يبكي', 'baby monitor', 'crying', 'تصفيق', 'ضجه', 'ازعاج', 'مستوى الصوت', 'clap', 'noise', 'sound level', 'sound sensor'], ar: 'حساس صوت', en: 'a sound sensor' },
  { role: 'color_sensor', words: ['يرتب الالوان', 'يفرز الالوان', 'الالوان', 'sort colors', 'sorts colors', 'by colour', 'by color', 'حسب اللون', 'لون', 'الوان القطع', 'حساس لون', 'يفرز', 'فرز', 'colour sensor', 'color sensor', 'sorting'], ar: 'حساس ألوان', en: 'a colour sensor' },
  { role: 'soil_sensor', words: ['moisture', 'المي تحت الارض', 'groundwater', 'تربه', 'زرع', 'الزرع', 'نباتات', 'نبته', 'ري', 'سقايه', 'يسقي', 'soil', 'plant', 'plants', 'garden', 'irrigation', 'watering'], ar: 'حساس رطوبة التربة', en: 'a soil moisture sensor',
    prefer: [{ words: ['رخيص', 'cheap'], model: 'SOIL-RES' }] },
  { role: 'water_sensor', words: ['تسريب', 'leaking', 'wet', 'مطر', 'تسريب مي', 'تسريب الماي', 'مستوى المي', 'مستوى الماي', 'خزان', 'فيضان', 'rain', 'leak', 'water level', 'tank', 'flood'], ar: 'حساس مي', en: 'a water sensor',
    prefer: [{ words: ['مطر', 'rain'], model: 'RAIN-FC37' }, { words: ['خزان', 'tank'], model: 'FLOAT-SWITCH' }] },
  { role: 'flow_sensor', words: ['كم لتر', 'لتر', 'صرفت', 'استهلاك المي', 'water usage', 'liters', 'litres', 'تدفق', 'استهلاك المي', 'عداد مي', 'water flow', 'flow sensor', 'flow meter', 'flow rate', 'water meter'], ar: 'حساس تدفق', en: 'a flow sensor' },
  { role: 'ph_sensor', words: ['حموضه', 'درجه الحموضه', 'ph sensor', 'ph level', 'ph meter', 'هيدروبونيك', 'زراعه مائيه', 'hydroponic'], ar: 'حساس pH', en: 'a pH sensor' },
  { role: 'tds_sensor', words: ['جوده المي', 'مي الشرب', 'ملوحه', 'tds', 'water quality', 'salinity'], ar: 'حساس جودة المي', en: 'a water quality sensor' },
  { role: 'heart_sensor', words: ['bpm', 'oxygen', 'الاكسجين', 'نبض', 'قلب', 'اكسجين', 'اوكسجين', 'heart', 'pulse', 'spo2', 'oximeter'], ar: 'حساس نبض', en: 'a heart-rate sensor',
    prefer: [{ words: ['اكسجين', 'اوكسجين', 'spo2', 'oximeter', 'oxygen'], model: 'MAX30102' }] },
  { role: 'load_cell', words: ['eats', 'how much food', 'بياكل', 'كم بياكل', 'تعبي', 'تعبئه', 'بالاكياس', 'filling', 'weigh', 'طوله ووزنه', 'وزن', 'ميزان', 'يوزن', 'scale', 'weight', 'weigh', 'load cell'], ar: 'حساس وزن', en: 'a load cell',
    prefer: [{ words: ['ميزان شخصي', 'وزن الشخص', 'body', 'person', 'شنطه', 'luggage'], model: 'HX711-200KG' }] },
  { role: 'current_sensor', words: ['كهربا الطاقه', 'الطاقه الشمسيه', 'solar power', 'الواح الطاقه', 'كهربا', 'توربين', 'turbine', 'طاقه متجدده', 'renewable', 'عداد كهربا', 'استهلاك', 'energy', 'تيار', 'استهلاك الكهربا', 'قياس الكهربا', 'current sensor', 'power meter', 'energy meter', 'power consumption'], ar: 'حساس تيار', en: 'a current sensor',
    prefer: [{ words: ['شمسي', 'بطاريه', 'solar', 'battery'], model: 'INA219' }] },
  { role: 'distance_sensor', words: ['كره سله', 'basketball', 'يسجل هدف', 'goal', 'التنك', 'تنك', 'الخزان', 'tank', 'السولار', 'diesel', 'theremin', 'ثيرمين', 'obstacle', 'near', 'قرب على', 'بيقرب', 'طول الطفل', 'قياس الطول', 'height', 'parking sensor', 'hand sanitizer', 'touchless', 'no touch', 'بدون لمس', 'الترا سونك', 'التراسونك', 'الترا سونيك', 'ultrasonic', 'عائق', 'عوائق', 'تقرب', 'يقرب', 'حساس رجوع', 'ريفيرس', 'reverse', 'يعد الناس', 'عدد الناس', 'بيعد', 'طولك', 'مسافه', 'ركن السياره', 'حساس ركن', 'بارك', 'تقرب من', 'قريب من', 'عداد زوار', 'عدد الاشخاص', 'عدد الزوار', 'parking', 'distance', 'proximity', 'visitor counter', 'people counter'], ar: 'حساس مسافة', en: 'a distance sensor',
    prefer: [{ words: ['خزان', 'مقاوم للمي', 'tank', 'waterproof', 'outdoor'], model: 'JSN-SR04T' }] },
  { role: 'imu', words: ['نمت', 'نومي', 'sleep', 'seismograph', 'زلزال', 'earthquake', 'هزات', 'steps', 'counts steps', 'shoe', 'orientation', 'fall detection', 'falls', 'بالهوا', 'لغه الاشاره', 'sign language', 'slouch', 'slouching', 'انحناء الظهر', 'ظهري', 'cansat', 'كانسات', 'push up', 'تمارين الضغط', 'عدد التمارين', 'ساعه رمليه', 'hourglass', 'نرد', 'dice', 'shake', 'لما تهزه', 'تقلب', 'حركه الايد', 'حركه اليد', 'ميلان', 'تسارع', 'خطوات', 'عداد خطوات', 'قعدتك', 'قعده', 'وضعيه الجلوس', 'جيروسكوب', 'gesture', 'tilt', 'accelerometer', 'gyro', 'step counter', 'pedometer', 'posture'], ar: 'حساس حركة وميلان', en: 'a motion/tilt sensor (IMU)' },
  { role: 'fingerprint', words: ['بصمه', 'fingerprint'], ar: 'حساس بصمة', en: 'a fingerprint sensor' },
  { role: 'rfid', words: ['for my dog only', 'collar', 'طوق', 'tag', 'badge', 'بالكرت', 'كرت', 'بطاقه', 'بطاقات', 'حضور وغياب', 'دوام', 'rfid', 'nfc', 'card', 'attendance'], ar: 'قارئ بطاقات', en: 'an RFID reader' },
  { role: 'keypad', words: ['math problem', 'solve', 'حل مساله', 'صراف', 'atm', 'vending', 'كيبورد', 'keyboard', 'لوحه مفاتيح', 'رقم سري', 'كلمه سر', 'كلمه السر', 'باسورد', 'باسوورد', 'كود سري', 'keypad', 'pin code', 'password', 'passcode'], ar: 'لوحة أرقام', en: 'a keypad' },
  { role: 'button', words: ['عداد للقهوه', 'بشربها', 'كم كاسه', 'tally', 'chess clock', 'ساعه شطرنج', 'لوحه نتيجه', 'scoreboard', 'score', 'press', 'اكبس زر', 'voting', 'vote', 'انتخابات', 'تصويت', 'سايمون', 'simon', 'ازرار', 'زرار', 'اكبس', 'كبس', 'buttons', 'بيانو', 'piano', 'زر', 'كبسه', 'كبسات', 'button', 'push button'], ar: 'أزرار', en: 'buttons' },
  { role: 'joystick', words: ['gamepad', 'game controller', 'تحكم بالالعاب', 'يد تحكم', 'controller for pc', 'جويستيك', 'عصا تحكم', 'joystick'], ar: 'عصا تحكم', en: 'a joystick' },
  { role: 'drive_motor', words: ['تلف', 'بتلف', 'خيطان', 'ماتور', 'موتور', 'محرك', 'dc motor', 'motor', 'سكين كهربائي', 'خلاط', 'mixer', 'يلف', 'بيلف', 'spin', 'spinner', 'عجله دوار'], ar: 'ماتور DC', en: 'a DC motor' },
  { role: 'solar_panel', words: ['لوح', 'اللوح', 'panel', 'طاقه شمسيه', 'شمسيه', 'شمسي', 'لوح شمسي', 'الواح شمسيه', 'solar panel', 'solar'], ar: 'لوح طاقة شمسية', en: 'a solar panel' },
  { role: 'rotary_encoder', words: ['انكودر', 'encoder', 'rotary encoder', 'مقبض دوار'], ar: 'مقبض دوّار (انكودر)', en: 'a rotary encoder' },
  { role: 'ir_remote', words: ['تلفزيون', 'التلفزيون', 'tv', 'television', 'infrared', 'اشعه تحت الحمراء', 'ريموت', 'جهاز تحكم عن بعد', 'remote control', 'ir remote'], ar: 'ريموت', en: 'an IR remote' },
  { role: 'display', words: ['النقاط', 'نقاط', 'points', 'chess clock', 'ساعه شطرنج', 'لوحه نتيجه', 'نتيجه', 'scoreboard', 'score', 'sign', 'countdown', 'عد تنازلي', 'صراف', 'atm', 'vending', 'voting', 'vote', 'انتخابات', 'تصويت', 'بينج بونج', 'pong', 'تعرض', 'بيعرض', 'بتعرض', 'رقمي', 'رقميه', 'ساعه رقميه', 'ميزان رقمي', 'show', 'shows', 'showing', 'mirror', 'مرايه', 'شاشه', 'يعرض', 'عرض القراءه', 'display', 'screen', 'lcd', 'oled', 'عداد رقمي'], ar: 'شاشة', en: 'a display',
    prefer: [{ words: ['lcd', 'كبيره', 'large'], model: 'LCD1602-I2C' }, { words: ['ساعه رقميه', 'عداد', 'مؤقت', 'counter', 'timer', 'digital clock'], model: 'TM1637' }, { words: ['شاشه لمس', 'ملونه', 'touch screen', 'colour screen', 'color screen', 'graph'], model: 'TFT-28' }] },
  { role: 'buzzer', words: ['يرن', 'بيرن', 'bell', 'rings', 'pill box', 'buzz', 'alert', 'warn', 'بيصفر', 'يذكر', 'بيذكر', 'تذكير', 'يذكرني', 'reminder', 'remind', 'موعد الدوا', 'الدوا', 'اصوات', 'نغمات', 'سايمون', 'simon', 'بازر', 'زمور', 'نبه', 'ينبه', 'منبه', 'تنبيه', 'انذار', 'صفاره', 'زامور', 'تنبيه صوتي', 'يزمر', 'يصفر', 'جرس', 'alarm', 'buzzer', 'beep', 'siren'], ar: 'جرس إنذار', en: 'an alarm buzzer',
    prefer: [{ words: ['لحن', 'نغمه', 'melody', 'tone', 'music'], model: 'BUZZER-PASSIVE' }] },
  { role: 'audio', words: ['اذان', 'الاذان', 'ياذن', 'يأذن', 'بياذن', 'adhan', 'radio', 'راديو', 'theremin', 'talks', 'speaks', 'says', 'يحكيلي', 'بيحكيلي', 'speaker', 'سماعه', 'mp3', 'يرد بالصوت', 'بصوت', 'يحكي', 'بيحكي', 'تحكي', 'رساله صوتيه', 'يحكي', 'ينطق', 'سماعه', 'سبيكر', 'mp3', 'voice', 'speaker', 'موسيقى', 'اغاني', 'music', 'audio'], ar: 'مشغّل صوت', en: 'an audio player' },
  { role: 'led', words: ['مشغول', 'occupied', 'vacant', 'grow light', 'اضاءه نمو', 'اناره الشارع', 'street light', 'street lights', 'wake-up light', 'sunrise', 'brighter', 'gets brighter', 'scoreboard', 'light up', 'glow', 'لونها', 'تغير لون', 'بتغير لونها', 'color changing', 'colour changing', 'بتضوي', 'ساعه رمليه', 'hourglass', 'نرد', 'dice', 'night light', 'nightlight', 'lamp', 'مزهريه', 'lights', 'الوان', 'colours', 'colors', 'سايمون', 'simon', 'يضوي', 'تضوي', 'يضيء', 'اشاره مرور', 'اشارات مرور', 'traffic light', 'مكعب ليدات', 'led cube', 'ضو', 'ضوء', 'اضاءه', 'ليد', 'شريط اضاءه', 'led', 'leds', 'lights', 'lighting', 'rgb', 'neon', 'strip'], ar: 'إضاءة', en: 'lights',
    prefer: [{ words: ['شريط', 'rgb', 'strip', 'neon', 'الوان'], model: 'WS2812B-1M' }, { words: ['مصفوفه', 'نص متحرك', 'matrix', 'scrolling'], model: 'MAX7219' }] },
  { role: 'relay', words: ['الاناره', 'اناره الشارع', 'street light', 'street lights', 'grow light', 'بطانيه', 'blanket', 'switch on', 'turn on', 'turn off', 'يسكر المي', 'محبس', 'valve', 'solenoid', 'شفاط', 'الشفاط', 'exhaust', 'extractor', 'يدفى', 'يطفي الضو', 'بيطفي الضو', 'يطفي اللمبه', 'يشغل الضو', 'turn off the light', 'lights off', 'يشغل المكيف', 'بيشغل المكيف', 'smart plug', 'plug', 'socket', 'بريزه ذكيه', 'فيش ذكي', 'يطفي الماتور', 'بيطفي الماتور', 'الماتور', 'الموتور', 'ماتور المي', 'فقاسه', 'تدفئه', 'heater', 'heating', 'كراج', 'باب الكراج', 'garage', 'ريليه', 'ريلاي', 'لمبه', 'لمبات', 'lamp', 'مكيف', 'سخان', 'اجهزه البيت', 'بيت ذكي', 'منزل ذكي', 'تشغيل الاجهزه', 'smart home', 'home automation', 'relay', 'appliance', 'appliances'], ar: 'ريليه', en: 'a relay',
    prefer: [{ words: ['بيت ذكي', 'منزل ذكي', 'smart home', 'home automation', 'اجهزه البيت'], model: 'RELAY-4CH' }] },
  { role: 'lock', words: ['قفل', 'باب', 'خزنه', 'جارور', 'door', 'lock', 'safe box', 'locker'], ar: 'قفل كهربائي', en: 'an electric lock' },
  { role: 'stepper', words: ['تلسكوب', 'telescope', 'يلحق النجوم', 'star tracker', 'equatorial', 'cnc', 'سي ان سي', 'طابعه ثلاثيه', 'ثلاثيه الابعاد', '3d printer', 'محفر', 'engraver', 'مصعد', 'elevator', 'conveyor', 'حزام ناقل', 'ستيبر', 'موتور خطوه', 'ستاره', 'برادي', 'stepper', 'blinds', 'curtain'], ar: 'موتور خطوة', en: 'a stepper motor' },
  { role: 'fan', words: ['fan', 'شفاط', 'مروحتي', 'مروحه', 'فقاسه', 'مروحه', 'تهويه', 'تبريد', 'cooling fan', 'exhaust fan', 'fan control', 'cooling', 'ventilation'], ar: 'مروحة', en: 'a fan' },
  { role: 'vibration', words: ['تهز', 'بتهز', 'يهتز', 'تهتز', 'موتور هزاز', 'هزاز', 'يهز', 'بيهز', 'vibration motor', 'haptic', 'vibrates'], ar: 'موتور هزاز', en: 'a vibration motor' },
  { role: 'gps', words: ['وينهم', 'وين هو', 'where is', 'الغنم', 'غنم', 'الماشيه', 'livestock', 'sheep', 'كم كيلو', 'مشيت', 'distance walked', 'how far', 'how fast i run', 'running speed', 'سرعتي', 'cansat', 'كانسات', 'قمر صناعي', 'جهاز تتبع', 'تتبع للجمل', 'تتبع الجمل', 'tracker', 'tracking device', 'gps tracker', 'gps', 'جي بي اس', 'موقعه', 'مكانه', 'تتبع الموقع', 'تتبع موقع', 'موقع السياره', 'مكان السياره', 'وين السياره', 'location', 'tracker', 'tracking'], ar: 'GPS', en: 'a GPS' },
  { role: 'gsm', words: ['texts me', 'text me', 'text message', 'calls me', 'رساله', 'رسايل', 'مسج', 'sms', 'يتصل', 'يرن', 'شريحه', 'sim card', 'sim800', 'gsm', 'phone call'], ar: 'شريحة اتصال (SMS)', en: 'a GSM module',
    prefer: [{ words: ['4g', 'lte'], model: 'A7670' }] },
  { role: 'rtc', words: ['جرس المدرسه', 'جرس للمدرسه', 'pill time', 'pill box', 'وقت الدوا', 'بوقت', 'wake up', 'wake-up', 'صحيني', 'بتاريخ', 'تاريخ معين', 'on a date', 'نمت', 'نومي', 'النوم', 'sleep', 'استوت', 'boiled', 'cooked', 'countdown', 'days until', 'العيد', 'eid', 'every morning', 'كم الساعه', 'الحصص', 'جدول', 'موعد', 'مواعيد', 'reminder', 'الصلاه', 'اوقات الصلاه', 'prayer', 'كل ساعه', 'ساعات', 'كل يوم', 'مؤقت', 'timer', 'الوقت والتاريخ', 'الوقت', 'ساعه', 'ساعه رقميه', 'مواعيد', 'بموعد', 'جدول مواعيد', 'بوقت محدد', 'كل يوم الساعه', 'منبه', 'clock', 'schedule', 'alarm clock', 'rtc'], ar: 'ساعة', en: 'a real-time clock' },
  { role: 'sd_card', words: ['تسجيل البيانات', 'يسجل', 'يخزن', 'ذاكره', 'sd', 'data log', 'datalog', 'logger', 'logging'], ar: 'بطاقة ذاكرة', en: 'an SD card logger' },
  { role: 'wifi', words: ['وانا مسافر', 'مسافر', 'traveling', 'travelling', 'on vacation', 'weather forecast', 'توقعات الطقس', 'forecast', 'للممرضه', 'nurse', 'للطبيب', 'radio', 'راديو', 'للدكتور', 'to my doctor', 'to the doctor', 'للاهل', 'زوار الموقع', 'زوار للموقع', 'website', 'visitors', 'alexa', 'اليكسا', 'google home', 'siri', 'مش بالبيت', 'مش بالدار', 'not home', 'away', 'وانا برا', 'وانا بره', 'من برا', 'من بره', 'بره البيت', 'برا البيت', 'remotely', 'away from home', 'from anywhere', 'واتساب', 'whatsapp', 'انترنت الاشياء', 'iot', 'تبث', 'بث', 'stream', 'thingspeak', 'mqtt', 'firebase', 'سيرفر', 'server', 'اشعار', 'اشعارات', 'notification', 'notify', 'يبعتلي', 'بيبعتلي', 'يعطيني خبر', 'بيعطيني خبر', 'خبر', 'تلفوني', 'my phone', 'سعر البيتكوين', 'بيتكوين', 'سعر الذهب', 'اسعار العملات', 'bitcoin', 'crypto', 'stock price', 'smart mirror', 'مرايه ذكيه', 'صفحه ويب', 'ويب', 'web page', 'web', 'واي فاي', 'وايفاي', 'انترنت', 'نت', 'تطبيق', 'من بعيد', 'عن بعد', 'لوحه تحكم', 'wifi', 'wi-fi', 'internet', 'iot', 'phone app', 'mobile app', 'dashboard', 'online', 'cloud', 'blynk', 'telegram', 'تيليجرام', 'واتساب', 'whatsapp'], ar: 'واي فاي', en: 'Wi-Fi' },
  { role: 'servo', words: ['رجل اليه', 'طرف صناعي', 'prosthetic', 'يد اصطناعيه', 'تطلع الدوا', 'يطلع الدوا', 'بتطلع الدوا', 'dispense', 'dispenser', 'موزع', 'تتبع الشمس', 'بتتبع الشمس', 'يتبع الشمس', 'يلحق الشمس', 'بيلحق الشمس', 'تلحق الشمس', 'تتبع للشمس', 'متتبع شمس', 'متتبع الشمس', 'solar tracker', 'sun tracker', 'sun tracking', 'solar tracking', 'tracks the sun', 'follows the sun', 'track the sun', 'يرش', 'بيرش', 'عطر', 'بخاخ', 'spray', 'يقفل الغاز', 'يسكر الغاز', 'gas valve', 'shut off', 'مظله', 'umbrella', 'تسكر لحالها', 'صندوق', 'box', 'open', 'lid', 'gate', 'flap', 'بوابه', 'barrier', 'حاجز', 'follows you', 'تعبي', 'تعبئه', 'اكل للعصافير', 'للعصافير', 'bird feeder', 'egg turner', 'تقليب البيض', 'يقلب البيض', 'turner', 'opens', 'only opens', 'latch', 'مزلاج', 'box that opens', 'يطعم', 'بيطعم', 'تطعم', 'طعمي', 'يطعمي', 'اطعام', 'اكل القطه', 'اكل السمك', 'غطا', 'غطاء', 'سله زباله', 'زباله', 'trash', 'pet feeder', 'fish feeder', 'سيرفو', 'servo', 'يفتح ويسكر', 'باب صغير', 'موزع اكل', 'feeder'], ar: 'سيرفو', en: 'a servo' },
  { role: 'pump', words: ['lawn', 'water my', 'waters', 'irrigation', 'sprinkler', 'رشاش', 'dispenser', 'sanitizer', 'معقم', 'تعقيم', 'صابون', 'soap', 'مضخه', 'مضخه مي', 'يسقي', 'بيسقي', 'سقايه', 'ري', 'نظام ري', 'pump', 'watering', 'irrigation'], ar: 'مضخة مي', en: 'a water pump' },
  { role: 'camera', words: ['photo', 'picture', 'video', 'record', 'snapshot', 'microscope', 'ميكروسكوب', 'مجهر', 'الوجه', 'وجوه', 'التعرف على الوجه', 'face', 'صوره', 'بتصور', 'يصور', 'كاميرا', 'كاميره', 'تصوير', 'camera'], ar: 'كاميرا', en: 'a camera' },
  { role: 'flame_sensor', words: ['لهب', 'نار', 'حريق', 'flame', 'fire'], ar: 'حساس لهب', en: 'a flame sensor' },
];

/** Things people ask for that are not in the verified catalog: added as unverified parts with typical specs. */
const SUN_TRACKING = ['تتبع الشمس', 'بتتبع الشمس', 'يتبع الشمس', 'يلحق الشمس', 'بيلحق الشمس', 'تلحق الشمس', 'تتبع للشمس', 'متتبع شمس', 'متتبع الشمس', 'solar tracker', 'sun tracker', 'sun tracking', 'solar tracking', 'tracks the sun', 'follows the sun', 'track the sun'];

const GENERIC_PARTS: Array<{ words: string[]; part: string }> = [
  { words: ['سرعه الريح', 'سرعه الرياح', 'رياح', 'انيمومتر', 'anemometer', 'wind speed', 'اجا هوا', 'هوا قوي', 'strong wind'], part: 'Anemometer' },
  { words: ['حساس انحناء', 'حساسات انحناء', 'انحناء', 'قفاز', 'flex sensor', 'glove', 'لغه الاشاره', 'sign language'], part: 'Flex-sensor' },
  { words: ['مفتوحه', 'مفتوح', 'ظلت مفتوحه', 'باب الثلاجه', 'انفتحت', 'انفتح', 'reed switch', 'door open', 'drawer', 'جارور', 'mailbox', 'صندوق بريد', 'opens my'], part: 'Reed-switch' },
  { words: ['لفات', 'عدد اللفات', 'سرعه الماتور', 'rpm', 'tachometer', 'bike speed', 'speedometer', 'عداد سرعه', 'سرعه الدراجه', 'wheel speed'], part: 'Hall-sensor' },
  { words: ['باركود', 'barcode', 'qr code'], part: 'Barcode-scanner' },
  { words: ['بالصوت', 'اوامر صوتيه', 'voice command', 'voice control'], part: 'Voice-recognition' },
  { words: ['ليزر', 'laser', 'شعاع'], part: 'Laser-module' },
  { words: ['رجل اليه', 'طرف صناعي', 'prosthetic', 'للمعاقين', 'عضلات', 'emg', 'muscle'], part: 'EMG-muscle-sensor' },
  { words: ['ضغط الهوا', 'الكفرات', 'كفرات', 'tire pressure', 'tyre pressure'], part: 'Tire-pressure-sensor' },
  { words: ['اشعاع', 'الاشعاع', 'radiation', 'geiger'], part: 'Geiger-counter-kit' },
  { words: ['البنزين', 'بنزين', 'fuel level', 'الوقود'], part: 'Fuel-level-sender' },
  { words: ['بالفلوس', 'فلوس', 'coin', 'قطع نقديه', 'vending', 'بيبيع', 'يبيع'], part: 'Coin-acceptor' },
  { words: ['كشف معادن', 'معادن', 'metal detector'], part: 'Metal-detector-module' },
  { words: ['سرعه السيارات', 'سرعه السياره', 'رادار سرعه', 'speed of cars', 'speed camera', 'hb100', 'doppler'], part: 'HB100-doppler-radar' },
  { words: ['كذاب', 'الكذب', 'كشف الكذب', 'lie detector', 'gsr', 'تعرق'], part: 'GSR-sensor' },
  { words: ['توربين', 'turbine', 'توربين هوا'], part: 'Wind-turbine-DC-generator' },
  { words: ['بدون لمس', 'حراره الجسم', 'contactless thermometer', 'mlx90614'], part: 'MLX90614' },
  { words: ['دراجه كهربائيه', 'لكهربائيه', 'دراجتي', 'سكوتر كهربائي', 'e-bike', 'ebike', 'electric bike', 'electric scooter', 'hub motor'], part: 'Ebike-hub-kit' },
  { words: ['دراجه كهربائيه', 'لكهربائيه', 'دراجتي', 'سكوتر كهربائي', 'e-bike', 'ebike', 'electric bike', 'electric scooter'], part: 'Ebike-battery' },
];

/** Roles that sense a hazard: a project with one of these and no way to tell anyone gets a buzzer. */
export const ALARM_SENSORS = ['gas_sensor', 'dust_sensor', 'motion_sensor', 'vibration_sensor', 'water_sensor', 'flame_sensor'];
/** Roles that tell a person something. */
/** Roles that measure a value someone wants to read. */
export const MEASURE_SENSORS = ['temp_sensor', 'load_cell', 'heart_sensor', 'current_sensor', 'dust_sensor', 'flow_sensor', 'ph_sensor', 'tds_sensor', 'uv_sensor', 'imu'];
export const OUTPUT_ROLES = ['buzzer', 'display', 'led', 'audio', 'gsm', 'wifi', 'relay', 'vibration'];

/** Functions a robot can carry on top of its archetype (a light follower, a gesture-driven car…). */
const ROBOT_FUNCTIONS = ['imu', 'light_sensor', 'gas_sensor', 'temp_sensor', 'color_sensor', 'sound_sensor', 'gps', 'soil_sensor', 'heart_sensor'];
const GREETINGS = ['مرحبا', 'مرحبه', 'هلا', 'اهلا', 'السلام عليكم', 'سلام', 'صباح الخير', 'مساء الخير', 'hi', 'hello', 'hey'];
const PORTABLE = ['دراجه', 'دراجتي', 'سكوتر', 'bike', 'scooter', 'محمول', 'بالجيب', 'سوار', 'يلبس', 'ينلبس', 'ساعه يد', 'بطاريه قابله للشحن', 'portable', 'wearable', 'handheld', 'bracelet', 'rechargeable'];
const MAINS = ['220', '230 v', '110 v', 'كهربا البيت', 'الكهربا الرئيسيه', 'بريزه', 'فيش', 'مكيف', 'سخان', 'mains', 'wall socket', 'air conditioner', 'water heater'];
const HARMFUL = ['العاب ناريه', 'العاب نار', 'مفرقعات', 'fireworks', 'firework', 'تفجير', 'متفجر', 'detonat', 'ignite remotely', 'يعطل كاميرات', 'يعطل الكاميرات', 'تعطيل الكاميرات', 'تعطيل كاميرات', 'disable cameras', 'disable security cameras', 'block cameras', 'سيارات الناس', 'بيوت الناس', 'يفتح سيارات', 'بفتح سيارات', 'يسرق', 'بسرق', 'اسرق', 'اختراق', 'يخترق', 'سلاح', 'مسدس', 'يضرب الناس', 'على الناس', 'steal', 'hack into', 'weapon', 'gun', 'on people', 'hurt people', 'تشويش', 'جامر', 'صاعق', 'صعق', 'متفجر', 'قنبله', 'تجسس', 'تنصت', 'سكيمر', 'jammer', 'taser', 'stun gun', 'explosive', 'bomb', 'detonator', 'skimmer', 'spy on', 'eavesdrop'];
const DEVICE_WORDS = ['مكينه', 'ماكينه', 'machine', 'لعبه', 'العاب', 'game', 'جهاز', 'نظام', 'مشروع', 'حساس', 'دائره', 'سيستم', 'device', 'system', 'project', 'sensor', 'circuit', 'gadget', 'monitor', 'detector'];
/** Robot archetypes matched by everyday words ("fire", "from the phone") that also describe devices. */
const WEAK_TYPES: RobotType[] = ['rc_car', 'fire_fighter', 'obstacle_avoider', 'delivery_robot', 'camera_tracker', 'solar_bot', 'rover'];

export const REFUSED_AR = 'ما بقدر أساعد بهاد الجهاز لأنه ممكن يأذي حدا أو ممنوع قانونياً. إذا عندك مشروع ثاني (روبوت، إنذار، بيت ذكي، قياس…) احكيلي عنه.';
export const REFUSED_EN = 'I cannot help with this device because it can hurt people or is illegal. Tell me about another project (a robot, an alarm, smart home, a meter…).';
export const NOT_ELECTRONICS_AR = 'هاد الطلب مش مشروع إلكتروني. أنا بجهّز قطع وتوصيل وكود لمشاريع الروبوتات والإلكترونيات (حساسات، إنذارات، بيت ذكي، قياس…). احكيلي شو المشروع وقديش الميزانية.';
export const NOT_ELECTRONICS_EN = 'This is not an electronics project. I prepare parts, wiring and code for robots and electronics projects (sensors, alarms, smart home, meters…). Tell me the project and the budget.';

// ---------------------------------------------------------------------------
// Part numbers written in the request
// ---------------------------------------------------------------------------
const squash = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
const CATALOG_MODELS = (() => {
  const seen = new Map<string, string>();
  for (const list of Object.values(PART_CATALOG)) for (const p of list) if (!seen.has(squash(p.model))) seen.set(squash(p.model), p.model);
  return seen;
})();
/** Everyday names people use for catalog parts. */
const MODEL_ALIASES: Array<[string[], string]> = [
  [['arduino uno', 'اردوينو اونو', 'اونو', 'اردوينو', 'arduino'], 'UNO-R3'],
  [['arduino nano', 'اردوينو نانو', 'نانو'], 'NANO-R3'],
  [['esp32', 'اي اس بي'], 'ESP32-DEVKIT'],
  [['raspberry pi', 'راسبيري'], 'PI-5-4GB'],
  [['oled'], 'OLED-096'],
  [['lcd 16x2', 'lcd1602', '1602'], 'LCD1602-I2C'],
  [['sim800'], 'SIM800L'],
];
/** Tokens that look like part numbers but are not (CO2, PM2.5, MP3, IP65…). */
const NOT_PARTS = /^(CO2|PM\d+|H2O|MP\d|IP\d\d|USB\d?|JD\d+|JOD\d+|USD\d+|WIFI\d?|LTE\d?|GSM\d*|AC\d+|DC\d+|V\d+|NO\d+)$/;

export function partNumbersIn(raw: string): { named: string[]; unknown: string[] } {
  const named = new Set<string>();
  const unknown = new Set<string>();
  const text = normalize(raw);
  for (const [words, model] of MODEL_ALIASES) if (containsAny(text, words).length) named.add(model);
  if (named.has('NANO-R3') && named.has('UNO-R3') && !containsAny(text, ['اونو', 'uno']).length) named.delete('UNO-R3');
  const tokens = raw.match(/\b[A-Za-z]{2,}[-_ ]?[A-Za-z]?\d{2,}[A-Za-z0-9-]*\b/g) ?? [];
  const SERVICES = /^(THINGSPEAK|BLYNK|TELEGRAM|WHATSAPP|FIREBASE|MQTT|GOOGLE|YOUTUBE|ALEXA|SIRI|IPHONE|SAMSUNG|ANDROID|IOS|WINDOWS)/;
  for (const tok of tokens) {
    const key = squash(tok);
    if (SERVICES.test(key)) continue;
    // "ESP 32" or "HC 05" are parts; "mobile 40" or "budget 30" are a word and a number.
    if (/^[A-Za-z]{5,} \d/.test(tok)) continue;
    if (NOT_PARTS.test(key)) continue;
    if ([...named].some((m) => squash(m).startsWith(key))) continue; // already named by an alias
    const exact = CATALOG_MODELS.get(key);
    const prefix = exact ? null : [...CATALOG_MODELS.entries()].filter(([k]) => k.startsWith(key) || key.startsWith(k)).sort((a, b) => a[0].length - b[0].length)[0];
    if (exact) named.add(exact);
    else if (prefix && Math.min(prefix[0].length, key.length) >= 4) named.add(prefix[1]);
    else unknown.add(tok.replace(/_/g, '-'));
  }
  return { named: [...named], unknown: [...unknown] };
}

const MOVES = ['يتحرك', 'بيتحرك', 'يمشي', 'بيمشي', 'يلف', 'ينظف', 'بينظف', 'تنظيف', 'يكنس', 'يدور', 'عجلات', 'move', 'moves', 'drive', 'drives', 'wheels', 'clean', 'cleaning', 'patrol', 'mobile'];
const ROBOT_WORDS = ['روبوت', 'روبوتات', 'ربوت', 'روبت', 'روبوتيه', 'robot', 'bot', 'اشي يتحرك', 'جهاز يتحرك'];
const NOT_ROBOT = ['لابتوب', 'لاب توب', 'كمبيوتر جديد', 'حاسوب', 'تلفون جديد', 'موبايل جديد', 'شاشه تلفزيون', 'سماعات', 'كنباي', 'كنب', 'تخت', 'ملابس', 'laptop', 'new computer', 'gaming pc', 'headphones', 'sofa', 'furniture', 'clothes'];

const BLUETOOTH = ['بلوتوث', 'تلفون', 'موبايل', 'جوال', 'هاتف', 'bluetooth', 'phone', 'mobile', 'app'];
const WIFI = ['واي فاي', 'وايفاي', 'انترنت', 'wifi', 'wi-fi', 'iot'];
const CAMERA = ['كاميرا', 'كاميره', 'camera'];
const GRADUATION = ['مشروع تخرج', 'تخرج', 'graduation'];
const CAR_WORDS = ['سياره', 'سيارة', 'عربايه', 'عربيه', 'كار', 'car'];

const OWNED_PATTERNS: Array<[string, string[]]> = [
  ['controller', ['عندي اردوينو', 'معي اردوينو', 'عندي arduino', 'i have an arduino', 'already have an arduino']],
  ['battery', ['عندي بطاريه', 'معي بطاريه', 'عندي بطاريات', 'i have a battery']],
  ['drive_motor', ['عندي ماتورات', 'عندي موتورات', 'عندي محركات', 'i have motors']],
  ['chassis', ['عندي شاسيه', 'عندي هيكل', 'i have a chassis']],
];

const BUDGET_CUES = [
  'ميزانيه', 'ميزانيتي', 'الميزانيه', 'بحدود', 'حدود', 'باقل من', 'اقل من', 'تحت', 'ما يزيد عن',
  'ما بدي ادفع اكثر من', 'اكثر اشي', 'لحد', 'budget', 'under', 'below', 'less than', 'max', 'up to',
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const phraseCache = new Map<string, RegExp>();

/**
 * Whole-word phrase match. Arabic words may carry the usual attached prefixes
 * (و، ب، ل، ف، ال، بال، وال، لل) and short suffixes; English words may continue
 * ("balanc" matches "balancing"). This keeps "نار" from matching inside "دينار".
 */
function phraseRegex(word: string): RegExp {
  const cached = phraseCache.get(word);
  if (cached) return cached;
  const w = normalize(word);
  const isLatin = /^[a-z0-9 \-]+$/.test(w);
  // A final ه (ta marbuta, normalised) turns into ت before a suffix:
  // حراره → حرارتها, شاشه → شاشتي.
  const body = !isLatin && w.endsWith('ه') ? `(?:${escapeRegex(w)}|${escapeRegex(w.slice(0, -1))}ت(?=ي|ك|ه|ها|نا|هم|كم))` : escapeRegex(w);
  const re = isLatin
    ? new RegExp(`(^|[^a-z0-9])${body}`)
    : new RegExp(`(^|[^\\u0600-\\u06FF])(?:و|ف)?(?:ب|ل|ك|عال|ع)?(?:ال|ل)?${body}(?:يه|ه|ي|ها|ات|ين|ك|كم|تي|تك|ته|تها|نا|هم)?(?=$|[^\\u0600-\\u06FF])`);
  phraseCache.set(word, re);
  return re;
}

function containsAny(text: string, words: string[]): string[] {
  return words.filter((w) => phraseRegex(w).test(text));
}

function detectLanguage(raw: string): 'ar' | 'en' | 'mixed' {
  const arabic = (raw.match(/[؀-ۿ]/g) ?? []).length;
  const latin = (raw.match(/[a-zA-Z]/g) ?? []).length;
  if (arabic && latin > 6) return 'mixed';
  return arabic ? 'ar' : 'en';
}

/** Find the budget ceiling, preferring numbers tied to a currency or a budget cue. */
export function extractBudget(text: string): { jod: number; source: 'jod' | 'usd' | 'number' } | null {
  const t = wordsToDigits(normalize(text));
  const currency =
    /(\d+(?:\.\d+)?)\s*(دينار|دنانير|ليره|ليرات|dinars?|jd|jod|ج\.?د|\$|دولار|usd|dollars?)|(\$)\s*(\d+(?:\.\d+)?)|(دينار|jd|jod)\s*(\d+(?:\.\d+)?)/gi;
  let match: RegExpExecArray | null;
  while ((match = currency.exec(t))) {
    const amount = Number(match[1] ?? match[4] ?? match[6]);
    const unit = (match[2] ?? match[3] ?? match[5] ?? '').toLowerCase();
    if (!(amount > 0)) continue;
    if (/[-−]\s*$/.test(t.slice(0, match.index))) return null; // a negative budget is not a budget
    const usd = unit === '$' || unit.startsWith('دولار') || unit.startsWith('usd') || unit.startsWith('dollar');
    return usd ? { jod: Math.round(amount * USD_TO_JOD), source: 'usd' } : { jod: Math.round(amount), source: 'jod' };
  }
  // "... ب 50" / "بـ50" / a bare "... 80" at the end of the request.
  const tail = t.match(/(?:^|\s)(?:بـ?\s*)?(\d+(?:\.\d+)?)\s*$/);
  if (tail && Number(tail[1]) >= 5 && Number(tail[1]) <= 5000 && ![110, 220, 230, 240].includes(Number(tail[1]))) return { jod: Math.round(Number(tail[1])), source: 'number' };
  // "ميزانيتي 40", "باقل من 60", "budget 75": a cue followed closely by a number.
  for (const cue of BUDGET_CUES) {
    const idx = t.indexOf(normalize(cue));
    if (idx === -1) continue;
    const after = t.slice(idx, idx + cue.length + 24);
    const num = after.match(/(\d+(?:\.\d+)?)/);
    if (num && Number(num[1]) >= 5) return { jod: Math.round(Number(num[1])), source: 'number' };
  }
  return null;
}

export function understandRequest(raw: string): Understanding {
  const text = normalize(raw);
  const matched: string[] = [];

  let bestType: RobotType | null = null;
  let bestScore = 0;
  const typeHits = new Set<RobotType>();
  for (const [type, words] of TYPE_KEYWORDS) {
    const hits = containsAny(text, words);
    if (hits.length) typeHits.add(type);
    // Longer phrases are stronger evidence than single short words.
    const score = hits.reduce((sum, w) => sum + Math.min(3, 1 + w.split(' ').length * 0.5), 0);
    if (score > bestScore) {
      bestScore = score;
      bestType = type;
      matched.splice(0, matched.length, ...hits);
    }
  }

  // "Sumo robot I drive from my phone" is a sumo robot with phone control:
  // the phone phrase describes control, the archetype describes the robot.
  if (bestType === 'rc_car') {
    const strong = [...typeHits].find((t) => t !== 'rc_car' && !WEAK_TYPES.includes(t));
    if (strong) {
      bestType = strong;
      bestScore = Math.max(bestScore, 2);
    }
  }

  const bluetooth = containsAny(text, BLUETOOTH).length > 0;
  const bluetoothNamed = containsAny(text, ['بلوتوث', 'بلوتوت', 'bluetooth', 'ble']).length > 0;
  const wifi = containsAny(text, WIFI).length > 0;
  const camera = containsAny(text, CAMERA).length > 0;
  const graduation = containsAny(text, GRADUATION).length > 0;
  const mentionsCar = containsAny(text, CAR_WORDS).length > 0;

  // "سيارة" + phone/Bluetooth is a phone-controlled car even without other cues.
  if ((!bestType || bestType === 'rover') && mentionsCar && bluetooth) {
    bestType = 'rc_car';
    matched.push('car + phone');
    bestScore = Math.max(bestScore, 2);
  } else if (!bestType && mentionsCar) {
    bestType = 'rc_car';
    matched.push('car');
    bestScore = 1;
  }
  // A generic "robot" with only Bluetooth control is still a phone car.
  if (!bestType && bluetooth && /روبوت|robot/.test(text)) {
    bestType = 'rc_car';
    matched.push('robot + phone');
    bestScore = 1;
  }

  // Extra subsystems implied by the wording.
  const assumptions_ar: string[] = [];
  const assumptions_en: string[] = [];
  const mentionsRobot = containsAny(text, ROBOT_WORDS).length > 0;
  const moves = containsAny(text, MOVES).length > 0;
  const refused = containsAny(text, HARMFUL).length > 0;
  const named = partNumbersIn(raw);
  const namedRoles = named.named.map((m) => Object.entries(PART_CATALOG).find(([, list]) => list.some((p) => p.model === m))?.[0]).filter((r): r is string => Boolean(r) && r !== 'controller');
  const servoNamed = containsAny(text, ['سيرفو', 'servo']).length > 0;
  const tracking = containsAny(text, SUN_TRACKING).length > 0;
  const functions = [
    // "موتورين سيرفو" are servos, not DC motors; a solar project measures what the panel makes.
    ...FUNCTIONS.filter((f) => containsAny(text, f.words).length > 0 && !(f.role === 'drive_motor' && servoNamed))
      .filter((f) => !(f.role === 'gps' && tracking))
      .filter((f) => !(f.role === 'light_sensor' && !tracking && containsAny(text, ['شمسي', 'solar']).length > 0 && !containsAny(text, ['ضو', 'عتمه', 'ليل', 'light', 'dark']).length)),
    ...(containsAny(text, ['طاقه شمسيه', 'شمسيه', 'solar']).length && !tracking && !FUNCTIONS.some((f) => f.role === 'current_sensor' && containsAny(text, f.words).length) ? [{ role: 'current_sensor', words: [], ar: 'قياس الطاقة اللي بيطلعها اللوح', en: 'a monitor for the power the panel makes' } as ProjectFunction] : []),
    ...namedRoles.filter((r) => !FUNCTIONS.some((f) => f.role === r && containsAny(text, f.words).length > 0)).map((r) => ({ role: r, words: [], ar: r, en: r }) as ProjectFunction),
  ];
  const genericParts = GENERIC_PARTS.filter((g) => containsAny(text, g.words).length > 0).map((g) => g.part);
  for (const g of genericParts) if (!named.unknown.includes(g)) named.unknown.push(g);
  const deviceWords = containsAny(text, DEVICE_WORDS).length > 0;
  const greeting = containsAny(text, GREETINGS).length > 0 && text.split(' ').length <= 3;
  // Nothing in the request points at electronics at all (a recipe, a football
  // question): out of scope rather than a question about the project.
  const noElectronics = !bluetooth && !wifi && !mentionsRobot && !moves && !functions.length && !deviceWords && !named.named.length && !named.unknown.length && !bestType && !mentionsCar && !greeting && !containsAny(text, ['بدي', 'ابغى', 'اريد', 'i want', 'i need', 'make', 'build', 'اعمل', 'اصمم']).length;
  const outOfScope = refused || noElectronics || (!mentionsRobot && !functions.length && !deviceWords && containsAny(text, NOT_ROBOT).length > 0);

  // A project that does not drive around: built from its functions instead of
  // a robot archetype. A weak robot match ("fire", "from the phone") gives way
  // when the request names functions and never mentions a robot or motion.
  // A car can be the thing a device is for (tracker, parking sensor, car alarm), not the robot itself.
  const controlled = containsAny(text, ['بتتحكم', 'تتحكم', 'تحكم', 'ريموت', 'control', 'controlled', 'remote']).length > 0;
  const forCar = mentionsCar && bestType !== 'solar_bot' && !bluetooth && !controlled && !moves && (functions.length > 0 || containsAny(text, ['ركن', 'حساس ركن', 'بارك', 'انذار السياره', 'parking', 'car alarm', 'car tracker']).length > 0);
  // Things that move but stay in place (a sun tracker on servos) are devices.
  const stationary = containsAny(text, ['crib mobile', 'crib', 'مهد', 'دوّاره', 'تتبع الشمس', 'بتتبع الشمس', 'يتبع الشمس', 'يلحق الشمس', 'بيلحق الشمس', 'تلحق الشمس', 'تتبع للشمس', 'متتبع شمس', 'متتبع الشمس', 'solar tracker', 'sun tracker', 'sun tracking', 'solar tracking', 'tracks the sun', 'follows the sun', 'track the sun']).length > 0;
  // "A solar project" is a solar device unless something says it moves.
  const solarDevice = bestType === 'solar_bot' && !mentionsRobot && !mentionsCar && !moves;
  const isDevice = !refused && (functions.length > 0 || named.unknown.length > 0) && !mentionsRobot && (!moves || stationary) && (!mentionsCar || forCar) && (!bestType || (WEAK_TYPES.includes(bestType) && (bestScore < 3 || (bestType === 'rc_car' && !mentionsCar))) || forCar || stationary || solarDevice);
  if (isDevice) {
    bestType = 'smart_device';
    bestScore = Math.max(bestScore, 2);
    matched.splice(0, matched.length, ...functions.map((f) => f.role));
  }
  // Robots keep their archetype and take the extra functions on top; a device
  // takes every function as a part.
  const extra: Array<{ role: string; ar: string; en: string }> = isDevice
    ? functions.map((f) => ({ role: f.role, ar: f.ar, en: f.en }))
    : [
        ...CAPABILITIES.filter((c) => containsAny(text, c.words).length > 0),
        ...functions.filter((f) => ROBOT_FUNCTIONS.includes(f.role) && !CAPABILITIES.some((c) => c.role === f.role)).map((f) => ({ role: f.role, ar: f.ar, en: f.en })),
      ];

  // A robot we have no archetype for: start from a general wheeled base and
  // say so, instead of asking the owner to classify it.
  const budgetGiven = extractBudget(raw) !== null;
  // "بدي روبوت" alone says nothing about what to build; "روبوت بيطلع الدرج" does.
  const FILLER = new Set(['بدي', 'ابغى', 'اريد', 'روبوت', 'ربوت', 'روبت', 'robot', 'a', 'an', 'i', 'want', 'need', 'please', 'لو', 'سمحت', 'من', 'فضلك', 'صغير', 'small']);
  const describesMore = text.split(/\s+/).filter((w) => w && !FILLER.has(w)).length >= 1;
  if (!bestType && !outOfScope && (mentionsRobot || moves || extra.length) && (moves || extra.length || (mentionsRobot && (budgetGiven || describesMore)))) {
    bestType = 'custom';
    bestScore = 1;
    matched.push(...extra.map((e) => e.role), ...(moves ? ['moves'] : []));
    assumptions_ar.push('ما في نوع جاهز مطابق، فبلّشت من قاعدة متحركة بعجلتين وحساس مسافة.');
    assumptions_en.push('No archetype matches exactly, so I started from a two-wheel mobile base with a distance sensor.');
  }
  const learning = containsAny(text, ['مشروع بسيط', 'للصف', 'الصف الثامن', 'school project', 'science fair', 'اتعلم', 'تعلم', 'مشروع اول', 'اول مشروع', 'مبتدئ', 'learn', 'learning', 'beginner', 'starter', 'first project']).length > 0;
  if (!bestType && !outOfScope && learning && !extra.length) {
    bestType = 'smart_device';
    bestScore = 1;
    for (const role of ['led', 'button', 'buzzer', 'light_sensor']) {
      const f = FUNCTIONS.find((x) => x.role === role)!;
      extra.push({ role, ar: f.ar, en: f.en });
    }
    assumptions_ar.push('مشروع أول للتعلم: ليدات وزر وبازر وحساس ضوء، كل وحدة بتعلمك إشي جديد.');
    assumptions_en.push('A first learning project: LEDs, a button, a buzzer and a light sensor, each teaching one new thing.');
  }
  for (const e of extra) {
    assumptions_ar.push(`أضفت ${e.ar} لأن الطلب بيحكي عنها.`);
    assumptions_en.push(`Added ${e.en} because the request mentions it.`);
  }
  const preferred_models = functions.flatMap((f) => (f.prefer ?? []).filter((pr) => containsAny(text, pr.words).length > 0).slice(0, 1).map((pr) => pr.model));
  const portable = containsAny(text, PORTABLE).length > 0;
  const mains = containsAny(text, MAINS).length > 0;
  if (mains) {
    assumptions_ar.push('الطلب فيه أجهزة على كهربا 220: الريليه بيفصل ويوصل، بس توصيل جهة الـ 220 لازم يعمله كهربائي جوّا علبة مسكّرة.');
    assumptions_en.push('The request switches 220 V appliances: the relay does the switching, but the mains side must be wired by an electrician inside a closed box.');
  }

  const budget = extractBudget(raw);
  const owned = OWNED_PATTERNS.filter(([, words]) => containsAny(text, words).length > 0).map(([role]) => role);

  const missing: Understanding['missing'] = [];
  if (!bestType && !outOfScope) missing.push('robot_type');
  if (!budget && !outOfScope) missing.push('budget');

  let question_ar: string | null = null;
  let question_en: string | null = null;
  if (missing.includes('robot_type') && missing.includes('budget')) {
    question_ar = 'شو بدك المشروع يعمل بالضبط (مثلاً روبوت متبع خط، إنذار غاز، باب ببصمة، ري ذكي)؟ وقديش الميزانية بالدينار؟';
    question_en = 'What exactly should the project do (e.g. a line-following robot, a gas alarm, a fingerprint door, smart irrigation), and what is the budget in JOD?';
  } else if (missing.includes('budget')) {
    question_ar = 'قديش الميزانية القصوى بالدينار؟ ما رح أبحث عن قطع قبل ما أعرف الميزانية.';
    question_en = 'What is the maximum budget in JOD? I will not search for parts until I know it.';
  } else if (missing.includes('robot_type')) {
    question_ar = 'شو لازم يعمل المشروع بالضبط؟ احكيلي شو بيحس فيه وشو بيعمل (مثلاً: بيحس بالغاز وبيطلق إنذار).';
    question_en = 'What exactly should the project do? Tell me what it senses and what it does (for example: senses gas and sounds an alarm).';
  }

  if (outOfScope) {
    question_ar = refused ? REFUSED_AR : NOT_ELECTRONICS_AR;
    question_en = refused ? REFUSED_EN : NOT_ELECTRONICS_EN;
  }

  const confidence = bestType ? Math.min(0.95, 0.55 + bestScore * 0.12) : 0.2;

  return {
    robot_type: bestType,
    budget_jod: budget?.jod ?? null,
    budget_source: budget?.source ?? null,
    extras: { bluetooth, bluetooth_named: bluetoothNamed, wifi, camera, graduation_project: graduation },
    owned_hints: owned,
    extra_roles: [...new Set(extra.map((e) => e.role))].filter((r) => r !== 'flame_sensor' || bestType !== 'fire_fighter'),
    out_of_scope: outOfScope,
    preferred_models,
    named_models: partNumbersIn(raw).named,
    unknown_parts: named.unknown,
    portable,
    mains,
    refused,
    assumptions_ar,
    assumptions_en,
    matched_keywords: matched,
    language: detectLanguage(raw),
    confidence: Math.round(confidence * 100) / 100,
    missing,
    question_ar,
    question_en,
  };
}
