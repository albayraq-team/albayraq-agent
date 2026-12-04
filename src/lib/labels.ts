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
