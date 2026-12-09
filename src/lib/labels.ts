// Arabic / English names for robot types, part roles and stores.
// Shared by the agent (Arabic messages) and the web interface.

import type { RobotType } from '../types.ts';

export const ROBOT_LABELS: Record<RobotType, { ar: string; en: string }> = {
  line_follower: { ar: 'روبوت متتبع خط', en: 'Line follower' },
  obstacle_avoider: { ar: 'روبوت متجنب العوائق', en: 'Obstacle avoider' },
  rc_car: { ar: 'سيارة تحكم من التلفون', en: 'Phone-controlled car' },
  rover: { ar: 'روفر استكشاف', en: 'Rover' },
  robot_arm: { ar: 'ذراع روبوتية', en: 'Robotic arm' },
  balancing_bot: { ar: 'روبوت متوازن', en: 'Balancing robot' },
  drone: { ar: 'درون', en: 'Drone' },
  sumo_robot: { ar: 'روبوت سومو', en: 'Sumo robot' },
  robot_fight: { ar: 'روبوت قتال', en: 'Combat robot' },
  maze_solver: { ar: 'روبوت حل المتاهة', en: 'Maze solver' },
  soccer_bot: { ar: 'روبوت كرة قدم', en: 'Soccer robot' },
  hexapod: { ar: 'روبوت سداسي الأرجل', en: 'Hexapod' },
  quadruped: { ar: 'روبوت رباعي الأرجل', en: 'Quadruped' },
  underwater_rov: { ar: 'روبوت تحت الماء', en: 'Underwater ROV' },
  camera_tracker: { ar: 'روبوت تتبع بالكاميرا', en: 'Camera tracker' },
  delivery_robot: { ar: 'روبوت توصيل', en: 'Delivery robot' },
  fire_fighter: { ar: 'روبوت إطفاء', en: 'Fire-fighting robot' },
  solar_bot: { ar: 'روبوت بالطاقة الشمسية', en: 'Solar robot' },
  humanoid: { ar: 'روبوت بشري', en: 'Humanoid' },
  smart_device: { ar: 'مشروع إلكتروني', en: 'Electronics project' },
  custom: { ar: 'روبوت مخصص', en: 'Custom robot' },
};

export const ROLE_LABELS: Record<string, { ar: string; en: string }> = {
  controller: { ar: 'المتحكم', en: 'Controller' },
  motor_driver: { ar: 'درايفر المواتير', en: 'Motor driver' },
  drive_motor: { ar: 'المواتير', en: 'Drive motors' },
  line_sensor: { ar: 'حساس الخط', en: 'Line sensor' },
  distance_sensor: { ar: 'حساس المسافة', en: 'Distance sensor' },
  wall_sensor: { ar: 'حساسات الجدران', en: 'Wall sensors' },
  flame_sensor: { ar: 'حساس اللهب', en: 'Flame sensor' },
  imu: { ar: 'حساس الحركة (IMU)', en: 'IMU' },
  camera: { ar: 'الكاميرا', en: 'Camera' },
  lidar: { ar: 'ليدار', en: 'LiDAR' },
  encoders: { ar: 'الإنكودر', en: 'Encoders' },
  battery: { ar: 'البطارية', en: 'Battery' },
  regulator: { ar: 'منظم الجهد', en: 'Regulator' },
  chassis: { ar: 'الهيكل', en: 'Chassis' },
  frame_kit: { ar: 'الفريم', en: 'Frame kit' },
  servo: { ar: 'السيرفو', en: 'Servo' },
  servo_driver: { ar: 'متحكم السيرفو', en: 'Servo driver' },
  gripper: { ar: 'الماسكة', en: 'Gripper' },
  telemetry: { ar: 'البلوتوث / الاتصال', en: 'Bluetooth / link' },
  radio: { ar: 'جهاز اللاسلكي', en: 'Radio' },
  flight_controller: { ar: 'متحكم الطيران', en: 'Flight controller' },
  esc: { ar: 'متحكم السرعة (ESC)', en: 'ESC' },
  flight_esc: { ar: 'متحكم السرعة (ESC)', en: 'ESC' },
  props: { ar: 'المراوح', en: 'Propellers' },
  weapon: { ar: 'السلاح / الواجهة', en: 'Weapon / blade' },
  weapon_esc: { ar: 'ESC السلاح', en: 'Weapon ESC' },
  armor: { ar: 'الدرع', en: 'Armor' },
  thruster: { ar: 'الدافع', en: 'Thruster' },
  solar_panel: { ar: 'اللوح الشمسي', en: 'Solar panel' },
  cargo: { ar: 'صندوق الحمولة', en: 'Cargo bay' },
  pump: { ar: 'المضخة', en: 'Pump' },
  kicker: { ar: 'الراكل', en: 'Kicker' },
  dribbler: { ar: 'الدريبلر', en: 'Dribbler' },
  gas_sensor: { ar: 'حساس الغاز', en: 'Gas sensor' },
  dust_sensor: { ar: 'حساس الغبار', en: 'Dust sensor' },
  temp_sensor: { ar: 'حساس الحرارة', en: 'Temperature sensor' },
  uv_sensor: { ar: 'حساس الأشعة فوق البنفسجية', en: 'UV sensor' },
  light_sensor: { ar: 'حساس الضوء', en: 'Light sensor' },
  motion_sensor: { ar: 'حساس الحركة', en: 'Motion sensor' },
  touch_sensor: { ar: 'زر اللمس', en: 'Touch sensor' },
  vibration_sensor: { ar: 'حساس الاهتزاز', en: 'Vibration sensor' },
  sound_sensor: { ar: 'حساس الصوت', en: 'Sound sensor' },
  color_sensor: { ar: 'حساس الألوان', en: 'Colour sensor' },
  soil_sensor: { ar: 'حساس رطوبة التربة', en: 'Soil moisture sensor' },
  water_sensor: { ar: 'حساس المي', en: 'Water sensor' },
  flow_sensor: { ar: 'حساس تدفق المي', en: 'Flow sensor' },
  ph_sensor: { ar: 'حساس الحموضة (pH)', en: 'pH sensor' },
  tds_sensor: { ar: 'حساس جودة المي (TDS)', en: 'TDS sensor' },
  heart_sensor: { ar: 'حساس النبض', en: 'Heart-rate sensor' },
  load_cell: { ar: 'حساس الوزن', en: 'Load cell' },
  current_sensor: { ar: 'حساس التيار', en: 'Current sensor' },
  fingerprint: { ar: 'حساس البصمة', en: 'Fingerprint sensor' },
  rfid: { ar: 'قارئ البطاقات RFID', en: 'RFID reader' },
  keypad: { ar: 'لوحة الأرقام', en: 'Keypad' },
  button: { ar: 'الأزرار', en: 'Buttons' },
  joystick: { ar: 'عصا التحكم', en: 'Joystick' },
  ir_remote: { ar: 'الريموت', en: 'IR remote' },
  rotary_encoder: { ar: 'مقبض الإعدادات', en: 'Rotary knob' },
  display: { ar: 'الشاشة', en: 'Display' },
  buzzer: { ar: 'الجرس (بازر)', en: 'Buzzer' },
  audio: { ar: 'مشغّل الصوت والسماعة', en: 'Audio player' },
  led: { ar: 'الإضاءة', en: 'Lights' },
  relay: { ar: 'الريليه', en: 'Relay' },
  lock: { ar: 'القفل الكهربائي', en: 'Electric lock' },
  stepper: { ar: 'موتور الخطوة', en: 'Stepper motor' },
  fan: { ar: 'المروحة', en: 'Fan' },
  vibration: { ar: 'موتور الاهتزاز', en: 'Vibration motor' },
  gps: { ar: 'GPS', en: 'GPS' },
  gsm: { ar: 'شريحة الاتصال (SMS)', en: 'GSM / SMS' },
  rtc: { ar: 'الساعة', en: 'Real-time clock' },
  sd_card: { ar: 'بطاقة الذاكرة', en: 'SD card' },
  wifi: { ar: 'الواي فاي', en: 'Wi-Fi' },
  power_supply: { ar: 'مصدر الكهربا', en: 'Power supply' },
  wiring_kit: { ar: 'بريدبورد وأسلاك', en: 'Breadboard & wires' },
  custom_part: { ar: 'قطعة من خارج الكتالوج', en: 'Part outside the catalog' },
};

export function roleLabel(role: string, lang: 'ar' | 'en'): string {
  return ROLE_LABELS[role]?.[lang] ?? role.replace(/_/g, ' ');
}

export function robotLabel(type: string | null | undefined, lang: 'ar' | 'en'): string {
  if (!type) return '';
  return ROBOT_LABELS[type as RobotType]?.[lang] ?? type.replace(/_/g, ' ');
}

/** One-line plain-language explanation of each part role, for people new to robotics. */
export const ROLE_HELP: Record<string, { ar: string; en: string }> = {
  controller: { ar: 'عقل الروبوت: لوحة صغيرة بتشغّل الكود وبتقرأ الحساسات وبتعطي أوامر للمواتير.', en: "The robot's brain: a small board that runs the code, reads sensors and commands the motors." },
  motor_driver: { ar: 'وسيط بين الكنترولر والمواتير: الكنترولر ضعيف ما بيقدر يشغل موتور مباشرة، فهاي القطعة بتمرر تيار البطارية للموتور.', en: 'Sits between the controller and motors: the controller cannot power a motor directly, so this passes battery current to it.' },
  drive_motor: { ar: 'المواتير اللي بتحرك العجلات. معها علبة تروس بتعطيها قوة.', en: 'The motors that turn the wheels, with a gearbox for torque.' },
  line_sensor: { ar: 'حساسات تحت الروبوت بتفرّق بين الأسود والأبيض عشان يمشي على الخط.', en: 'Sensors under the robot that tell black from white so it can follow a line.' },
  distance_sensor: { ar: 'بيقيس المسافة لقدّام (زي الخفاش) عشان الروبوت يشوف العوائق.', en: 'Measures distance ahead (like a bat) so the robot can see obstacles.' },
  wall_sensor: { ar: 'حساسات على الجوانب بتعرف وين الحيطان، مهمة لروبوت المتاهة.', en: 'Side sensors that detect walls, key for a maze robot.' },
  flame_sensor: { ar: 'بيكشف ضوء اللهب الأحمر/تحت الأحمر عشان يلاقي النار.', en: 'Detects the infrared light of a flame to find fire.' },
  imu: { ar: 'بيحس بالميلان والدوران، مهم للتوازن والطيران.', en: 'Senses tilt and rotation, needed for balancing and flying.' },
  camera: { ar: 'كاميرا للبث أو للتعرف على الأشياء.', en: 'A camera for streaming video or recognising objects.' },
  lidar: { ar: 'ليزر بيلف وبيرسم خريطة للمكان حوالين الروبوت.', en: 'A spinning laser that maps the space around the robot.' },
  encoders: { ar: 'بتعدّ لفات العجلة عشان الروبوت يعرف قديش مشي.', en: 'Count wheel turns so the robot knows how far it went.' },
  battery: { ar: 'مصدر الطاقة. الفولتية لازم تناسب المواتير والدرايفر.', en: 'The power source; its voltage must suit the motors and driver.' },
  regulator: { ar: 'بينزّل فولتية البطارية لـ 5 فولت ثابتة للكنترولر والحساسات.', en: 'Steps the battery down to a steady 5 V for the controller and sensors.' },
  chassis: { ar: 'جسم الروبوت اللي بتتركب عليه كل القطع.', en: 'The body that everything mounts on.' },
  frame_kit: { ar: 'الهيكل الأساسي للروبوت.', en: 'The main frame of the robot.' },
  servo: { ar: 'موتور صغير بيلف لزاوية محددة بدقة، للذراع والملقط.', en: 'A small motor that turns to an exact angle, for arms and grippers.' },
  servo_driver: { ar: 'لوحة بتشغّل سيرفوهات كثير مع بعض وبتريّح الكنترولر.', en: 'A board that drives many servos at once and offloads the controller.' },
  gripper: { ar: 'الملقط اللي بيمسك الأشياء.', en: 'The claw that picks things up.' },
  telemetry: { ar: 'اتصال لاسلكي (بلوتوث أو راديو) عشان تتحكم من التلفون أو ريموت.', en: 'Wireless link (Bluetooth or radio) for phone or remote control.' },
  radio: { ar: 'مستقبل الريموت اللاسلكي.', en: 'The receiver for the wireless remote.' },
  flight_controller: { ar: 'عقل الدرون: بيوازنه بالهوا مئات المرات بالثانية.', en: "The drone's brain: keeps it stable hundreds of times a second." },
  esc: { ar: 'متحكم سرعة لكل موتور درون.', en: 'Speed controller for each drone motor.' },
  flight_esc: { ar: 'متحكم سرعة لكل موتور درون.', en: 'Speed controller for each drone motor.' },
  props: { ar: 'المراوح. انتبه، حادة وبتلف بسرعة كبيرة.', en: 'Propellers: sharp and very fast, handle with care.' },
  pump: { ar: 'مضخة مي صغيرة.', en: 'A small water pump.' },
  weapon: { ar: 'سلاح الروبوت القتالي (دوّار أو قلّاب).', en: 'The combat robot weapon (spinner or flipper).' },
  armor: { ar: 'دروع لحماية الروبوت.', en: 'Armour to protect the robot.' },
};

/**
 * Arabic for the agent's notes on a part (the engine writes them in English).
 * Each rule matches one kind of note; unknown notes stay in English.
 */
const REASON_AR: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^Easiest board to wire and program for this project$/, () => 'أسهل لوحة توصيلاً وبرمجةً لهالمشروع'],
  [/^(Wi-Fi and Bluetooth|Wi-Fi|Bluetooth) (?:are|is) built into the (.+?), so no extra module is needed(; it also has the two hardware UARTs the serial modules need)?$/, (m) => `${m[1] === 'Wi-Fi' ? 'الواي فاي' : m[1] === 'Bluetooth' ? 'البلوتوث' : 'الواي فاي والبلوتوث'} مدمج بلوحة ${m[2]}، فما بدنا قطعة إضافية${m[3] ? '، وفيها منفذين UART للقطع التسلسلية' : ''}`],
  [/^Wi-Fi and Bluetooth are built in$/, () => 'الواي فاي والبلوتوث مدمجين باللوحة'],
  [/^Two serial modules need two hardware UARTs$/, () => 'قطعتين تسلسليتين بدهم منفذين UART'],
  [/^Plugged-in project: 5 V adapter$/, () => 'مشروع ثابت: أدابتر 5 فولت'],
  [/^Handheld project: rechargeable battery$/, () => 'مشروع محمول: بطارية بتنشحن'],
  [/^Solar project: the panel charges an 18650 that runs the board day and night$/, () => 'مشروع شمسي: اللوح بيشحن بطارية 18650 بتشغّل اللوحة ليل ونهار'],
  [/^The 12 V load needs a 12 V supply$/, () => 'الحمل 12 فولت فبدو مصدر 12 فولت'],
  [/^Steps 12 V down to 5 V for the board$/, () => 'بينزّل الـ12 فولت لـ5 فولت للوحة'],
  [/^Capacitive probe does not corrode like the resistive one$/, () => 'الحساس السعوي ما بيصدّي زي العادي'],
  [/^4G module: 5 V supply and works on current networks$/, () => 'موديول 4G: بيشتغل على 5 فولت وعلى الشبكات الحالية'],
  [/^Room temperature and humidity \(the DS18B20 is a probe for liquids\)$/, () => 'حرارة ورطوبة الغرفة (الـDS18B20 للسوائل)'],
  [/^Runs the motor from 5 V with little voltage loss$/, () => 'بيشغّل الماتور على 5 فولت بخسارة قليلة'],
  [/^Measures the panel's voltage and current to the milliamp$/, () => 'بيقيس فولت وتيار اللوح بدقة الملي أمبير'],
  [/^Light enough panel: a metal-gear micro servo turns it$/, () => 'اللوح خفيف، سيرفو صغير بتروس معدن بيلفّه'],
  [/^A (\d+) W panel was asked for$/, (m) => `طلبت لوح ${m[1]} واط`],
  [/^A 20 W panel weighs about 1\.5 kg/, () => 'لوح 20 واط وزنه حوالي كيلو ونص، بدو سيرفو قوي وقاعدة موزونة'],
  [/^Named in the request; not in the verified catalog$/, () => 'مذكورة بالطلب، ومش من الكتالوج المؤكد'],
  [/^Named in the request(.*)$/, (m) => `مذكورة بالطلب${m[1].replace(/; replaces (.+)$/, '، وبتحل محل $1')}`],
  [/^Request implies (.+)$/, (m) => `الطلب بدو ${m[1]}`],
  [/^Downgraded from (.+) to fit the (\d+(?:\.\d+)?) JD budget$/, (m) => `بدل ${m[1]} عشان يزبط على ميزانية ${m[2]} دينار`],
  [/^Swapped in for (.+?): (.+)$/, (m) => `بدل ${m[1]}: ${m[2]}`],
  [/^(Your board|.+) has no Bluetooth, so this module adds it$/, (m) => `${m[1] === 'Your board' ? 'لوحتك' : m[1]} ما فيها بلوتوث، فهاي القطعة بتضيفه`],
  [/^Indoors: sees from 2 cm/, () => 'للاستعمال الداخلي: بيشوف من 2 سم (الحساس المقاوم للمي ما بيشوف أقرب من 25 سم تقريباً)'],
  [/^Customer asked for phone control$/, () => 'الزبون طلب تحكم من التلفون'],
];
export function agentNote(text: string, lang: 'ar' | 'en'): string {
  if (lang === 'en') return text;
  for (const [re, fn] of REASON_AR) {
    const m = text.match(re);
    if (m) return fn(m);
  }
  return text;
}
