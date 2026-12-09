// Compatibility engine: checks that the parts the agent picked actually work
// together (voltage, current, logic level, pins, platform) and proposes fixes.
// It also allocates controller pins and produces the wiring connection list
// that the schematic exporter and the starter-code generator both use, so the
// code always matches the wiring.

import type { StoreOffer } from '../src/types.ts';
import {
  BATTERIES,
  CONTROLLERS,
  DRONE_ESCS,
  DRONE_FRAMES,
  DRONE_MOTORS,
  DRONE_PROPS,
  FRAME_FOR_CLASS,
  cellsOf,
  DRIVERS,
  MOTORS,
  PERIPHERALS,
  POWER_SUPPLIES,
  I2C_ADDR,
  REGULATORS,
  SERVOS,
  pinPools,
  type ControllerFamily,
  type ControllerSpec,
} from './specs.ts';

export interface QuoteItem {
  id: string;
  role: string;
  category: string;
  catalog_key: string;
  name: string;
  model: string;
  manufacturer: string;
  quantity: number;
  purchase_quantity: number;
  owned: boolean;
  tier: string;
  specs: Record<string, string | number>;
  notes: string;
  unit_jod: number;
  line_jod: number;
  offer: StoreOffer | null;
  offers: StoreOffer[];
  price_source: 'live' | 'estimate' | 'owned';
  added_by_agent?: string;
  /** Set when a compatibility fix chose this part; budget fitting leaves it alone. */
  locked?: boolean;
  /** Not bought: a feature built into another part (Wi-Fi on the ESP32). Hidden from lists and totals. */
  virtual?: boolean;
  /** A part outside the verified catalog: its electrical spec is a guess. */
  unverified?: boolean;
  /** Guessed electrical spec for an unverified part (null: unknown, wire per datasheet). */
  spec_guess?: import('./specs.ts').PeripheralSpec | null;
  /** Where the guess came from, for the owner. */
  spec_source?: string;
  datasheet?: string | null;
}

export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface CheckFix {
  action: 'swap' | 'quantity' | 'remove' | 'note' | 'use_store';
  store?: string;
  saves_jod?: number;
  role: string;
  to_model?: string;
  quantity?: number;
  /** Applied by the agent without asking (safe, cost-saving or required). */
  auto: boolean;
}

export interface Check {
  id: string;
  category: 'voltage' | 'current' | 'logic' | 'pins' | 'power' | 'platform' | 'mechanical' | 'budget';
  status: CheckStatus;
  refs: string[];
  title_en: string;
  title_ar: string;
  detail_en: string;
  detail_ar: string;
  fix?: CheckFix;
}

export interface Connection {
  from_ref: string;
  from_pin: string;
  to_ref: string;
  to_pin: string;
  net: string;
  kind: 'power' | 'ground' | 'signal' | 'motor' | 'bus';
  note?: string;
}

export interface WiringNode {
  ref: string;
  role: string;
  label: string;
  model: string;
}

export interface Wiring {
  family: ControllerFamily;
  controller_label: string;
  logic_v: number;
  nodes: WiringNode[];
  connections: Connection[];
  pin_map: Record<string, string>;
  notes: string[];
  notes_ar: string[];
  max_motor_pwm_percent: number;
}

const fmt = (n: number, digits = 1) => Number(n.toFixed(digits)).toString();

/** Make an unverified part's guessed spec visible to the checks and the wiring. */
export function registerGuessedSpecs(items: QuoteItem[]) {
  for (const i of items) if (i.unverified && i.spec_guess && !PERIPHERALS[i.model]) PERIPHERALS[i.model] = i.spec_guess;
}

export function controllerSpecFor(items: QuoteItem[]): ControllerSpec | null {
  const ctrl = items.find((i) => i.role === 'controller' || i.role === 'flight_controller');
  if (!ctrl) return null;
  if (ctrl.owned) return CONTROLLERS.OWNED_ARDUINO;
  return CONTROLLERS[ctrl.model] ?? null;
}

function batteryFor(items: QuoteItem[]) {
  const b = items.find((i) => i.role === 'battery');
  if (!b) return null;
  return { item: b, spec: b.owned ? BATTERIES.OWNED_BATTERY : BATTERIES[b.model] ?? null };
}

function droneChecks(items: QuoteItem[]): Check[] {
  const checks: Check[] = [];
  const get = (role: string) => items.find((i) => i.role === role);
  const motor = get('drive_motor');
  const esc = get('esc') ?? get('flight_esc');
  const frame = get('frame_kit');
  const props = get('props');
  const battery = get('battery');
  const imu = get('imu');
  const radio = get('radio');
  const m = motor ? DRONE_MOTORS[motor.model] : undefined;
  const cells = battery ? cellsOf(battery.model) : null;
  const pass = (id: string, title_en: string, title_ar: string, detail_en: string, detail_ar: string, refs: string[]): Check => ({
    id, category: 'platform', status: 'pass', refs, title_en, title_ar, detail_en, detail_ar,
  });

  if (motor && m && frame) {
    const f = DRONE_FRAMES[frame.model];
    if (f && f.cls !== m.cls) {
      checks.push({
        id: 'drone-frame-motor', category: 'platform', status: 'fail', refs: ['frame_kit', 'drive_motor'],
        title_en: 'Frame size does not match the motors',
        title_ar: 'حجم الفريم مش مناسب للمواتير',
        detail_en: `${motor.name} is a ${m.cls} motor; ${frame.name} is a ${f.cls} frame.`,
        detail_ar: `${motor.name} ماتور فئة ${m.cls} و${frame.name} فريم فئة ${f.cls}.`,
        fix: { action: 'swap', role: 'frame_kit', to_model: FRAME_FOR_CLASS[m.cls], auto: true },
      });
    } else if (f) {
      checks.push(pass('drone-frame-motor', 'Frame matches the motors', 'الفريم مناسب للمواتير', `${frame.name} ↔ ${motor.name}.`, `${frame.name} ↔ ${motor.name}.`, ['frame_kit', 'drive_motor']));
    }
  }
  if (frame && props) {
    const f = DRONE_FRAMES[frame.model];
    const size = DRONE_PROPS[props.model];
    if (f && size && size > f.max_prop_in) {
      const fit = Object.entries(DRONE_PROPS).filter(([, s]) => s <= f.max_prop_in).sort((a, b) => b[1] - a[1])[0];
      checks.push({
        id: 'drone-props', category: 'platform', status: 'fail', refs: ['props', 'frame_kit'],
        title_en: `${size}-inch props do not fit this frame`,
        title_ar: `مراوح ${size} إنش ما بتركب على هالفريم`,
        detail_en: `${frame.name} takes props up to ${f.max_prop_in} in.`,
        detail_ar: `${frame.name} بياخد مراوح لحد ${f.max_prop_in} إنش.`,
        fix: fit ? { action: 'swap', role: 'props', to_model: fit[0], auto: true } : undefined,
      });
    } else if (f && size) {
      checks.push(pass('drone-props', 'Props fit the frame', 'المراوح بتركب على الفريم', `${size} in ≤ ${f.max_prop_in} in.`, `${size} إنش ≤ ${f.max_prop_in} إنش.`, ['props']));
    }
  }
  if (esc && cells) {
    const s = DRONE_ESCS[esc.model];
    if (s && (cells < s.cells[0] || cells > s.cells[1])) {
      const fit = Object.entries(DRONE_ESCS).filter(([k, v]) => k.includes('4IN1') && cells >= v.cells[0] && cells <= v.cells[1]).sort((a, b) => a[1].per_channel_a - b[1].per_channel_a)[0];
      checks.push({
        id: 'drone-esc-cells', category: 'voltage', status: 'fail', refs: ['esc', 'battery'],
        title_en: `ESC is rated ${s.cells[0]}–${s.cells[1]}S, battery is ${cells}S`,
        title_ar: `الـ ESC مصنّف ${s.cells[0]}–${s.cells[1]}S والبطارية ${cells}S`,
        detail_en: `${esc.name} would be damaged by the ${battery?.name}.`,
        detail_ar: `${esc.name} رح يتضرر من ${battery?.name}.`,
        fix: fit ? { action: 'swap', role: esc.role, to_model: fit[0], auto: true } : undefined,
      });
    } else if (s) {
      checks.push({ ...pass('drone-esc-cells', 'ESC voltage matches the battery', 'فولتية الـ ESC متوافقة مع البطارية', `${s.cells[0]}–${s.cells[1]}S ⊇ ${cells}S.`, `${s.cells[0]}–${s.cells[1]}S ⊇ ${cells}S.`, ['esc', 'battery']), category: 'voltage' });
    }
    if (s && m && m.max_a > s.per_channel_a) {
      const fit = Object.entries(DRONE_ESCS).filter(([k, v]) => k.includes('4IN1') && v.per_channel_a >= m.max_a && cells >= v.cells[0] && cells <= v.cells[1]).sort((a, b) => a[1].per_channel_a - b[1].per_channel_a)[0];
      checks.push({
        id: 'drone-esc-current', category: 'current', status: 'fail', refs: ['esc', 'drive_motor'],
        title_en: 'ESC current too low for the motors',
        title_ar: 'تيار الـ ESC أقل من حاجة المواتير',
        detail_en: `${motor?.name} pulls up to ~${m.max_a} A; ${esc.name} gives ${s.per_channel_a} A per channel.`,
        detail_ar: `${motor?.name} بيسحب لحد ${m.max_a} أمبير تقريباً، و${esc.name} بيعطي ${s.per_channel_a} أمبير لكل قناة.`,
        fix: fit ? { action: 'swap', role: esc.role, to_model: fit[0], auto: true } : undefined,
      });
    } else if (s && m) {
      checks.push({ ...pass('drone-esc-current', 'ESC current covers the motors', 'تيار الـ ESC بيكفي المواتير', `${m.max_a} A ≤ ${s.per_channel_a} A per channel.`, `${m.max_a} أمبير ≤ ${s.per_channel_a} أمبير لكل قناة.`, ['esc']), category: 'current' });
    }
  }
  if (motor && m && cells && (cells < m.cells[0] || cells > m.cells[1])) {
    checks.push({
      id: 'drone-motor-cells', category: 'voltage', status: 'warn', refs: ['drive_motor', 'battery'],
      title_en: `Motors are made for ${m.cells[0]}–${m.cells[1]}S`,
      title_ar: `المواتير مصممة لـ ${m.cells[0]}–${m.cells[1]}S`,
      detail_en: `A ${cells}S pack will ${cells < m.cells[0] ? 'lack thrust' : 'overheat the motors'}.`,
      detail_ar: `بطارية ${cells}S ${cells < m.cells[0] ? 'رح تعطي دفع ضعيف' : 'رح تسخّن المواتير'}.`,
    });
  }
  if (imu) {
    checks.push({
      id: 'drone-imu', category: 'platform', status: 'warn', refs: ['imu', 'flight_controller'],
      title_en: 'The flight controller already has a gyro',
      title_ar: 'وحدة التحكم بالطيران فيها جايرو جاهز',
      detail_en: `Removing ${imu.name} saves ${imu.line_jod.toFixed(2)} JD.`,
      detail_ar: `شيلنا ${imu.name} ووفرنا ${imu.line_jod.toFixed(2)} دينار.`,
      fix: { action: 'remove', role: 'imu', auto: true },
    });
  }
  if (radio && radio.model === 'NRF24L01') {
    checks.push({
      id: 'drone-radio', category: 'platform', status: 'fail', refs: ['radio', 'flight_controller'],
      title_en: 'nRF24 is not a flight-controller receiver',
      title_ar: 'nRF24 مش مستقبل لوحدة التحكم بالطيران',
      detail_en: 'Betaflight needs a serial RC receiver such as ExpressLRS (CRSF).',
      detail_ar: 'Betaflight بدو مستقبل تحكم تسلسلي زي ExpressLRS (CRSF).',
      fix: { action: 'swap', role: 'radio', to_model: 'ELRS-2.4', auto: true },
    });
  }
  return checks;
}

/** Run every compatibility check over the current parts list. */
export function runChecks(items: QuoteItem[], budgetJod: number, totalJod: number, features: string[] = []): Check[] {
  registerGuessedSpecs(items);
  const checks: Check[] = [];
  if (items.some((i) => i.role === 'flight_controller')) {
    checks.push(...droneChecks(items));
    checks.push({
      id: 'budget',
      category: 'budget',
      status: totalJod > budgetJod ? 'fail' : totalJod > budgetJod * 0.95 ? 'warn' : 'pass',
      refs: [],
      title_en: totalJod > budgetJod ? 'Over budget' : 'Within budget',
      title_ar: totalJod > budgetJod ? 'التكلفة أعلى من الميزانية' : 'ضمن الميزانية',
      detail_en: `Total ${totalJod.toFixed(2)} JD vs budget ${budgetJod.toFixed(2)} JD.`,
      detail_ar: `المجموع ${totalJod.toFixed(2)} دينار مقابل ميزانية ${budgetJod.toFixed(2)} دينار.`,
    });
    return checks;
  }
  const byRole = (role: string) => items.filter((i) => i.role === role);
  // Walker and humanoid frame kits have pockets for standard-size servos and
  // legs that need real torque: micro servos neither fit nor lift the robot.
  {
    const frame = items.find((i) => /^FRAME-(QUADRUPED|HEXAPOD|HUMANOID)$/.test(i.model));
    const micro = items.filter((i) => i.role === 'servo' && ['SG90', 'MG90S'].includes(i.model));
    if (frame && micro.length) {
      checks.push({
        id: 'servo-size',
        category: 'mechanical',
        status: 'fail',
        refs: ['servo', 'frame_kit'],
        title_en: 'Micro servos are too small for this frame',
        title_ar: 'السيرفوهات الصغيرة ما بتناسب هالهيكل',
        detail_en: `${frame.name} has pockets for standard servos, and each leg joint needs about 10 kg·cm; ${micro[0].model} gives about 2 kg·cm.`,
        detail_ar: `${frame.name} مصمم لسيرفوهات بالحجم العادي، وكل مفصل رجل بدو حوالي 10 كغم·سم، والـ${micro[0].model} بعطي حوالي 2 بس.`,
        fix: { action: 'swap', role: 'servo', to_model: 'MG996R', auto: true },
      });
    }
  }
  const ctrl = controllerSpecFor(items);
  const battery = batteryFor(items);
  const driverItem = byRole('motor_driver')[0];
  const driver = driverItem ? DRIVERS[driverItem.model] : undefined;
  const motorItem = byRole('drive_motor')[0];
  const motor = motorItem ? MOTORS[motorItem.model] : undefined;
  const regItem = byRole('regulator')[0];
  const reg = regItem ? REGULATORS[regItem.model] : undefined;

  // 1. Motor driver supply range vs battery voltage.
  if (driver && battery?.spec) {
    const v = battery.spec;
    if (v.max_v > driver.vm_max || v.min_v < driver.vm_min) {
      const fit = Object.entries(DRIVERS)
        .filter(([, s]) => s.vm_min <= v.min_v && s.vm_max >= v.max_v && s.channels === 2)
        .sort((a, b) => a[1].cont_a - b[1].cont_a)[0];
      checks.push({
        id: 'driver-voltage',
        category: 'voltage',
        status: 'fail',
        refs: ['motor_driver', 'battery'],
        title_en: 'Motor driver cannot take the battery voltage',
        title_ar: 'درايفر المواتير ما بتحمل فولتية البطارية',
        detail_en: `${driverItem.name} accepts ${driver.vm_min}–${driver.vm_max} V; the ${battery.item.name} swings ${v.min_v}–${v.max_v} V.`,
        detail_ar: `${driverItem.name} بشتغل على ${driver.vm_min}–${driver.vm_max} فولت، والبطارية ${battery.item.name} بتتراوح بين ${v.min_v} و${v.max_v} فولت.`,
        fix: fit ? { action: 'swap', role: 'motor_driver', to_model: fit[0], auto: true } : undefined,
      });
    } else {
      checks.push({
        id: 'driver-voltage',
        category: 'voltage',
        status: 'pass',
        refs: ['motor_driver', 'battery'],
        title_en: 'Driver supply range covers the battery',
        title_ar: 'نطاق فولتية الدرايفر بغطي البطارية',
        detail_en: `${driverItem.name} ${driver.vm_min}–${driver.vm_max} V ⊇ battery ${v.min_v}–${v.max_v} V.`,
        detail_ar: `${driverItem.name} (${driver.vm_min}–${driver.vm_max} فولت) بيغطي البطارية (${v.min_v}–${v.max_v} فولت).`,
      });
    }
  }

  // 2. Driver channels and current vs drive motors.
  if (driver && motor && motorItem && driverItem) {
    const motorsPerDriver = Math.ceil(motorItem.quantity / Math.max(1, driverItem.quantity));
    const channelsNeeded = motorItem.quantity <= 2 ? motorItem.quantity : 2; // 4WD: pair each side
    const perChannelMotors = motorItem.quantity > 2 ? motorItem.quantity / 2 : 1;
    if (motor.brushless) {
      checks.push({
        id: 'driver-brushless',
        category: 'platform',
        status: 'fail',
        refs: ['drive_motor', 'motor_driver'],
        title_en: 'Brushless motors need ESCs, not an H-bridge',
        title_ar: 'المواتير البراشلس بدها ESC مش درايفر H-bridge',
        detail_en: `${motorItem.name} cannot be driven by ${driverItem.name}.`,
        detail_ar: `${motorItem.name} ما بينفع يتشغل على ${driverItem.name}.`,
        fix: { action: 'swap', role: 'drive_motor', to_model: '37D-30', auto: true },
      });
    } else {
      if (driver.channels * driverItem.quantity < channelsNeeded) {
        const needed = Math.ceil(channelsNeeded / driver.channels);
        checks.push({
          id: 'driver-channels',
          category: 'current',
          status: 'fail',
          refs: ['motor_driver'],
          title_en: 'Not enough driver channels',
          title_ar: 'عدد قنوات الدرايفر مش كافي',
          detail_en: `${driverItem.name} drives ${driver.channels} motor channel(s) per board; ${channelsNeeded} are needed.`,
          detail_ar: `${driverItem.name} بشغّل ${driver.channels} قناة لكل لوحة، والمطلوب ${channelsNeeded}.`,
          fix: { action: 'quantity', role: 'motor_driver', quantity: needed, auto: true },
        });
      }
      const stallPerChannel = motor.stall_a * perChannelMotors;
      const runPerChannel = motor.run_a * perChannelMotors;
      if (runPerChannel > driver.cont_a || stallPerChannel > driver.peak_a * 1.5) {
        const bv = battery?.spec;
        const fit = Object.entries(DRIVERS)
          .filter(([, s]) => s.cont_a >= runPerChannel && s.peak_a * 1.5 >= stallPerChannel && s.channels === 2)
          .filter(([, s]) => !bv || (s.vm_min <= bv.min_v && s.vm_max >= bv.max_v))
          .sort((a, b) => a[1].cont_a - b[1].cont_a)[0];
        // No driver handles both the current and this pack: step the pack down.
        const packFix = !fit && bv && bv.max_v > 13 ? { action: 'swap' as const, role: 'battery', to_model: '3S-5200', auto: true } : undefined;
        checks.push({
          id: 'driver-current',
          category: 'current',
          status: 'fail',
          refs: ['motor_driver', 'drive_motor'],
          title_en: 'Driver current too low for the motors',
          title_ar: 'تيار الدرايفر أقل من حاجة المواتير',
          detail_en: `Each channel sees ~${fmt(runPerChannel)} A running / ${fmt(stallPerChannel)} A stall; ${driverItem.name} is rated ${driver.cont_a} A continuous, ${driver.peak_a} A peak.`,
          detail_ar: `كل قناة بتسحب تقريباً ${fmt(runPerChannel)} أمبير بالتشغيل و${fmt(stallPerChannel)} أمبير عند التوقف، و${driverItem.name} مصنّف ${driver.cont_a} أمبير مستمر و${driver.peak_a} أمبير ذروة.`,
          fix: fit ? { action: 'swap', role: 'motor_driver', to_model: fit[0], auto: true } : packFix,
        });
      } else {
        checks.push({
          id: 'driver-current',
          category: 'current',
          status: stallPerChannel > driver.peak_a ? 'warn' : 'pass',
          refs: ['motor_driver', 'drive_motor'],
          title_en: 'Driver current covers the motors',
          title_ar: 'تيار الدرايفر بيكفي المواتير',
          detail_en: `~${fmt(runPerChannel)} A running per channel vs ${driver.cont_a} A rating${stallPerChannel > driver.peak_a ? `; stall (${fmt(stallPerChannel)} A) exceeds the ${driver.peak_a} A peak, so avoid stalling the wheels` : ''}.`,
          detail_ar: `حوالي ${fmt(runPerChannel)} أمبير لكل قناة مقابل ${driver.cont_a} أمبير${stallPerChannel > driver.peak_a ? `، وتيار التوقف (${fmt(stallPerChannel)} أمبير) أعلى من الذروة ${driver.peak_a} أمبير فلا توقف العجلات بالقوة` : ''}.`,
        });
      }
    }
  }

  // 3. Motor voltage vs what actually reaches it.
  if (motor && !motor.brushless && battery?.spec && motorItem) {
    const atMotor = battery.spec.max_v - (driver?.drop_v ?? 0);
    const lowAtMotor = battery.spec.nominal_v - (driver?.drop_v ?? 0);
    if (atMotor > motor.v_max * 1.05) {
      const pct = Math.floor((motor.v_max / atMotor) * 100);
      checks.push({
        id: 'motor-overvoltage',
        category: 'voltage',
        status: 'warn',
        refs: ['drive_motor', 'battery'],
        title_en: `Limit motor PWM to ${pct}%`,
        title_ar: `حدّد سرعة المواتير (PWM) على ${pct}%`,
        detail_en: `${motorItem.name} is rated ${motor.v_max} V but can see ${fmt(atMotor)} V. The starter code caps PWM at ${pct}% so the average stays within rating.`,
        detail_ar: `${motorItem.name} مصمم لـ ${motor.v_max} فولت بس ممكن يوصله ${fmt(atMotor)} فولت. الكود المبدئي بحدد الـ PWM على ${pct}% عشان يضل ضمن التصنيف.`,
      });
    } else if (lowAtMotor < motor.v_min + (motor.v_max - motor.v_min) * 0.5) {
      checks.push({
        id: 'motor-undervoltage',
        category: 'voltage',
        status: 'warn',
        refs: ['drive_motor', 'battery', 'motor_driver'],
        title_en: 'Motors will run slow',
        title_ar: 'المواتير رح تكون بطيئة',
        detail_en: `Only ~${fmt(lowAtMotor)} V reaches ${motorItem.name} (rated up to ${motor.v_max} V)${driver && driver.drop_v > 1 ? ` because ${driverItem?.name} drops ~${driver.drop_v} V` : ''}.`,
        detail_ar: `بيوصل تقريباً ${fmt(lowAtMotor)} فولت بس لـ ${motorItem.name} (مصمم لحد ${motor.v_max} فولت)${driver && driver.drop_v > 1 ? ` لأنه ${driverItem?.name} بياكل حوالي ${driver.drop_v} فولت` : ''}.`,
        fix: driver && driver.drop_v > 1 ? { action: 'swap', role: 'motor_driver', to_model: 'TB6612FNG', auto: false } : undefined,
      });
    } else {
      checks.push({
        id: 'motor-voltage',
        category: 'voltage',
        status: 'pass',
        refs: ['drive_motor', 'battery'],
        title_en: 'Motor voltage within rating',
        title_ar: 'فولتية المواتير ضمن التصنيف',
        detail_en: `~${fmt(lowAtMotor)} V at ${motorItem.name} (${motor.v_min}–${motor.v_max} V).`,
        detail_ar: `حوالي ${fmt(lowAtMotor)} فولت على ${motorItem.name} (${motor.v_min}–${motor.v_max} فولت).`,
      });
    }
  }

  // 4. Regulator input headroom (dropout) and 5 V load.
  if (reg && regItem && battery?.spec) {
    if (battery.spec.min_v < reg.min_in_v) {
      // Cheapest pack that keeps the regulator in range and suits the driver.
      const better = ['BAT-18650-2S', '2S-2200', '3S-5200'].find((model) => {
        const b = BATTERIES[model];
        return b.min_v >= reg.min_in_v && (!driver || (b.min_v >= driver.vm_min && b.max_v <= driver.vm_max));
      });
      checks.push({
        id: 'regulator-dropout',
        category: 'power',
        status: 'fail',
        refs: ['regulator', 'battery'],
        title_en: `${regItem.name} needs at least ${reg.min_in_v} V in`,
        title_ar: `${regItem.name} بدو ${reg.min_in_v} فولت على الأقل بالمدخل`,
        detail_en: `The ${battery.item.name} drops to ${battery.spec.min_v} V, so the ${reg.out_v} V rail would sag and reset the controller.`,
        detail_ar: `البطارية ${battery.item.name} بتنزل لـ ${battery.spec.min_v} فولت، فخط الـ ${reg.out_v} فولت رح يهبط والكنترولر يعمل ريستارت.`,
        fix: better ? { action: 'swap', role: 'battery', to_model: better, auto: true } : undefined,
      });
    }
    if (reg.out_v !== 5) {
      checks.push({
        id: 'regulator-output',
        category: 'power',
        status: 'warn',
        refs: ['regulator'],
        title_en: `Regulator outputs ${reg.out_v} V, not 5 V`,
        title_ar: `المنظم بطلّع ${reg.out_v} فولت مش 5`,
        detail_en: 'Logic and sensors need a separate 5 V buck.',
        detail_ar: 'الكنترولر والحساسات بدهم منظم 5 فولت منفصل.',
        fix: { action: 'swap', role: 'regulator', to_model: 'LM2596-5V', auto: true },
      });
    }
    const servoItems = byRole('servo');
    const servoStall = servoItems.reduce((sum, s) => sum + (SERVOS[s.model]?.stall_a ?? 0.7) * s.quantity, 0);
    const periph = items.reduce((sum, i) => sum + ((PERIPHERALS[i.model]?.current_ma ?? 0) * i.quantity) / 1000, 0);
    const ctrlA = ctrl && ctrl.supply.pin !== 'DC 19V' ? ctrl.current_ma / 1000 : 0;
    const load = ctrlA + periph + servoStall * 0.4; // servos rarely all stall at the same moment
    if (load > reg.max_a) {
      checks.push({
        id: 'regulator-load',
        category: 'power',
        status: 'fail',
        refs: ['regulator', ...(servoItems.length ? ['servo'] : [])],
        title_en: '5 V rail is overloaded',
        title_ar: 'خط الـ 5 فولت محمّل زيادة',
        detail_en: `Estimated peak ${fmt(load)} A vs ${regItem.name} ${reg.max_a} A.`,
        detail_ar: `الذروة المتوقعة ${fmt(load)} أمبير مقابل ${reg.max_a} أمبير لـ ${regItem.name}.`,
        fix: { action: 'swap', role: 'regulator', to_model: load > 5 ? 'BEC-20A' : 'UBEC-5V-5A', auto: true },
      });
    } else {
      checks.push({
        id: 'regulator-load',
        category: 'power',
        status: load > reg.max_a * 0.8 ? 'warn' : 'pass',
        refs: ['regulator'],
        title_en: '5 V rail has headroom',
        title_ar: 'خط الـ 5 فولت فيه هامش كافي',
        detail_en: `Estimated peak ${fmt(load)} A of ${reg.max_a} A.`,
        detail_ar: `الذروة المتوقعة ${fmt(load)} أمبير من ${reg.max_a} أمبير.`,
      });
    }
  }

  // 5. Battery current capability.
  if (battery?.spec && motor && motorItem) {
    const peak = motor.stall_a * motorItem.quantity * 0.6 + 0.5;
    if (peak > battery.spec.max_a) {
      checks.push({
        id: 'battery-current',
        category: 'power',
        status: 'warn',
        refs: ['battery'],
        title_en: 'Battery may sag under load',
        title_ar: 'البطارية ممكن تهبط تحت الحمل',
        detail_en: `Peak draw ~${fmt(peak)} A vs ~${battery.spec.max_a} A for ${battery.item.name}. Use NiMH cells, not alkaline.`,
        detail_ar: `السحب الأقصى حوالي ${fmt(peak)} أمبير مقابل ${battery.spec.max_a} أمبير لـ ${battery.item.name}. استخدم بطاريات NiMH مش قلوية.`,
      });
    }
  }

  // 6. Logic levels between the controller and each peripheral.
  if (ctrl) {
    for (const item of items) {
      const p = PERIPHERALS[item.model];
      if (!p) continue;
      if (p.requires === 'linux' && ctrl.family !== 'linux') {
        checks.push({
          id: `platform-${item.role}`,
          category: 'platform',
          status: 'fail',
          refs: [item.role, 'controller'],
          title_en: `${item.name} needs a Linux board`,
          title_ar: `${item.name} بدها لوحة لينكس (Raspberry Pi)`,
          detail_en: `${ctrl.label} has no ${p.iface.toUpperCase()} camera interface.`,
          detail_ar: `${ctrl.label} ما فيها منفذ ${p.iface.toUpperCase()} للكاميرا.`,
          fix: { action: 'swap', role: item.role, to_model: 'ESP32-CAM', auto: true },
        });
        continue;
      }
      if (p.requires === 'esp32' && ctrl.family !== 'esp32') {
        checks.push({
          id: `platform-${item.role}`,
          category: 'platform',
          status: 'fail',
          refs: [item.role, 'controller'],
          title_en: 'ESP-NOW only works on ESP32 boards',
          title_ar: 'ESP-NOW بيشتغل بس على ESP32',
          detail_en: `${ctrl.label} cannot use ESP-NOW.`,
          detail_ar: `${ctrl.label} ما بتدعم ESP-NOW.`,
          fix: { action: 'swap', role: item.role, to_model: 'HC-05', auto: true },
        });
        continue;
      }
      if (p.supply_v[1] < 5 && p.iface === 'spi') {
        checks.push({
          id: `supply-${item.role}`,
          category: 'voltage',
          status: 'warn',
          refs: [item.role],
          title_en: `${item.name} must be powered from 3.3 V`,
          title_ar: `${item.name} لازم ينغذّى من 3.3 فولت`,
          detail_en: 'Feeding it 5 V destroys the module; the wiring uses the 3.3 V pin and a 10 µF capacitor.',
          detail_ar: 'لو انوصل على 5 فولت بيحترق؛ التوصيل بيستخدم مخرج 3.3 فولت مع مكثف 10 ميكروفاراد.',
        });
      }
      if (p.output_logic_v && p.output_logic_v > ctrl.logic_v + 0.3) {
        checks.push({
          id: `logic-${item.role}`,
          category: 'logic',
          status: 'warn',
          refs: [item.role, 'controller'],
          title_en: `${item.name} outputs ${p.output_logic_v} V into ${ctrl.logic_v} V pins`,
          title_ar: `${item.name} بطلّع ${p.output_logic_v} فولت على أطراف ${ctrl.logic_v} فولت`,
          detail_en: 'Add a 1 kΩ / 2 kΩ divider on each output line (included in the wiring notes).',
          detail_ar: 'حط مقسّم جهد 1 كيلو / 2 كيلو أوم على كل خط خارج من الموديول (مذكور بملاحظات التوصيل).',
        });
      } else if (p.input_max_v && p.input_max_v < ctrl.logic_v - 0.3) {
        checks.push({
          id: `logic-${item.role}`,
          category: 'logic',
          status: 'warn',
          refs: [item.role, 'controller'],
          title_en: `${item.name} inputs are ${p.input_max_v} V only`,
          title_ar: `مداخل ${item.name} بتتحمل ${p.input_max_v} فولت بس`,
          detail_en: `Put a 1 kΩ / 2 kΩ divider on the ${ctrl.label} TX → module RX line.`,
          detail_ar: `حط مقسّم 1 كيلو / 2 كيلو أوم على الخط من TX تبع ${ctrl.label} لـ RX تبع الموديول.`,
        });
      } else {
        checks.push({
          id: `logic-${item.role}`,
          category: 'logic',
          status: 'pass',
          refs: [item.role, 'controller'],
          title_en: `${item.name} logic level matches`,
          title_ar: `مستوى إشارة ${item.name} متوافق`,
          detail_en: `${p.iface.toUpperCase()} at ${ctrl.logic_v} V logic.`,
          detail_ar: `${p.iface.toUpperCase()} على منطق ${ctrl.logic_v} فولت.`,
        });
      }
    }

    // Built-in radio makes an external Bluetooth module redundant.
    const bt = items.find((i) => i.model === 'HC-05' && !i.owned);
    if (bt && ctrl.builtin.includes('bluetooth') && ctrl.family === 'esp32') {
      checks.push({
        id: 'redundant-bluetooth',
        category: 'platform',
        status: 'warn',
        refs: ['telemetry', 'controller'],
        title_en: 'ESP32 already has Bluetooth',
        title_ar: 'الـ ESP32 فيه بلوتوث جاهز',
        detail_en: `Removing ${bt.name} saves ${bt.line_jod.toFixed(2)} JD; the code uses the built-in Bluetooth Serial.`,
        detail_ar: `شيلنا ${bt.name} ووفرنا ${bt.line_jod.toFixed(2)} دينار؛ الكود بيستخدم البلوتوث المدمج.`,
        fix: { action: 'remove', role: 'telemetry', auto: true },
      });
    }

    // Pin and ADC budget.
    const need = signalDemand(items, ctrl);
    const pools = pinPools(ctrl.family);
    const available = pools.pwm.length + pools.digital.length + pools.analog.length;
    if (need.analog > 0 && ctrl.adc_channels === 0) {
      checks.push({
        id: 'pins-adc',
        category: 'pins',
        status: 'warn',
        refs: ['controller'],
        title_en: `${ctrl.label} has no analog inputs`,
        title_ar: `${ctrl.label} ما فيها مداخل أنالوج`,
        detail_en: `Read the ${need.analog} analog channel(s) through the modules' digital outputs, or add an ADS1115 ADC.`,
        detail_ar: `اقرأ القنوات الأنالوج (${need.analog}) من المخارج الرقمية للموديولات، أو أضف محوّل ADS1115.`,
      });
    } else if (need.analog > pools.analog.length) {
      checks.push({
        id: 'pins-adc',
        category: 'pins',
        status: 'warn',
        refs: ['controller'],
        title_en: `Only ${pools.analog.length} analog inputs free for ${need.analog} channels`,
        title_ar: `في ${pools.analog.length} مداخل أنالوج بس لـ ${need.analog} قنوات`,
        detail_en: 'Extra channels are wired to digital pins using the modules\' D0 outputs (on/off instead of analog).',
        detail_ar: 'القنوات الزيادة انوصلت على أطراف رقمية من مخرج D0 (تشغيل/إطفاء بدل قيمة أنالوج).',
      });
    }
    const totalNeed = need.analog + need.digital + need.pwm;
    checks.push({
      id: 'pins-count',
      category: 'pins',
      status: totalNeed > available ? 'fail' : 'pass',
      refs: ['controller'],
      title_en: totalNeed > available ? 'Not enough controller pins' : 'Enough controller pins',
      title_ar: totalNeed > available ? 'أطراف الكنترولر مش كافية' : 'أطراف الكنترولر كافية',
      detail_en: `${totalNeed} signal pins needed, ${available} usable on ${ctrl.label}.`,
      detail_ar: `محتاجين ${totalNeed} طرف إشارة، والمتاح ${available} على ${ctrl.label}.`,
      fix: totalNeed > available ? { action: 'swap', role: 'controller', to_model: 'ESP32-DEVKIT', auto: true } : undefined,
    });
  }

  // 6b. Servo driver must match the servo type.
  const servoDrv = byRole('servo_driver')[0];
  const servoItem = byRole('servo')[0];
  if (servoDrv && servoItem) {
    const busDriver = servoDrv.model === 'ST3215-BUS';
    const busServo = servoItem.model === 'ST3215';
    if (busDriver !== busServo) {
      checks.push({
        id: 'servo-driver-type',
        category: 'platform',
        status: 'fail',
        refs: ['servo_driver', 'servo'],
        title_en: busDriver ? 'Bus controller cannot drive PWM servos' : 'Bus servos need the bus controller',
        title_ar: busDriver ? 'متحكم الـ Bus ما بشغّل سيرفوهات PWM' : 'سيرفوهات الـ Bus بدها متحكم Bus',
        detail_en: `${servoDrv.name} and ${servoItem.name} use different signalling.`,
        detail_ar: `${servoDrv.name} و${servoItem.name} بيستخدموا إشارات مختلفة.`,
        fix: { action: 'swap', role: 'servo_driver', to_model: busServo ? 'ST3215-BUS' : 'PCA9685', auto: true },
      });
    } else {
      checks.push({
        id: 'servo-driver-type',
        category: 'platform',
        status: 'pass',
        refs: ['servo_driver', 'servo'],
        title_en: 'Servo driver matches the servos',
        title_ar: 'متحكم السيرفو متوافق مع السيرفوهات',
        detail_en: `${servoDrv.name} → ${servoItem.quantity} × ${servoItem.name}.`,
        detail_ar: `${servoDrv.name} ← ${servoItem.quantity} × ${servoItem.name}.`,
      });
    }
  }

  // 6c. Plugged-in projects: is the 5 V source big enough, and do 12 V loads have 12 V?
  if (!regItem && !battery && ctrl) {
    const psuItem = items.find((i) => i.role === 'power_supply' && POWER_SUPPLIES[i.model]);
    const psu = psuItem ? POWER_SUPPLIES[psuItem.model] : null;
    const capacity = psu && psu.out_v <= 5.5 ? psu.max_a : 0.5; // a laptop USB port gives about 0.5 A
    const load = ctrl.current_ma / 1000 + items.reduce((sum, i) => sum + (((PERIPHERALS[i.model]?.current_ma ?? 0) + (SERVOS[i.model] ? SERVOS[i.model].stall_a * 400 : 0)) * Math.max(1, i.quantity)) / 1000, 0);
    const src_en = psu && psu.out_v <= 5.5 ? psuItem!.name : 'USB from a computer';
    const src_ar = psu && psu.out_v <= 5.5 ? psuItem!.name : 'USB من الكمبيوتر';
    checks.push({
      id: 'supply-load',
      category: 'power',
      status: load > capacity ? 'fail' : load > capacity * 0.8 ? 'warn' : 'pass',
      refs: ['power_supply'],
      title_en: load > capacity ? '5 V supply is too small' : '5 V supply has headroom',
      title_ar: load > capacity ? 'مصدر الـ 5 فولت صغير على الحمل' : 'مصدر الـ 5 فولت كافي',
      detail_en: `Estimated peak ${fmt(load)} A from ${src_en} (${capacity} A).`,
      detail_ar: `الذروة المتوقعة ${fmt(load)} أمبير من ${src_ar} (${capacity} أمبير).`,
      fix: load > capacity ? { action: 'swap', role: 'power_supply', to_model: 'ADAPTER-5V-2A', auto: true } : undefined,
    });
  }
  const lockItem = byRole('lock')[0];
  if (lockItem) {
    const has12 = items.some((i) => (i.role === 'power_supply' && (POWER_SUPPLIES[i.model]?.out_v ?? 0) >= 11) || (i.role === 'battery' && (BATTERIES[i.model]?.nominal_v ?? 0) >= 11));
    const hasRelay = items.some((i) => i.role === 'relay');
    checks.push({
      id: 'lock-power',
      category: 'power',
      status: has12 && hasRelay ? 'pass' : 'fail',
      refs: ['lock', 'relay', 'power_supply'],
      title_en: has12 && hasRelay ? 'Lock has 12 V through a relay' : 'Lock needs 12 V and a relay',
      title_ar: has12 && hasRelay ? 'القفل إله 12 فولت عن طريق ريليه' : 'القفل بدو 12 فولت وريليه',
      detail_en: `${lockItem.name} draws about 0.6 A at 12 V; the board can only switch it through a relay.`,
      detail_ar: `${lockItem.name} بيسحب حوالي 0.6 أمبير على 12 فولت، والكنترولر ما بيشغّله إلا عن طريق ريليه.`,
      fix: !has12 ? { action: 'swap', role: 'power_supply', to_model: 'ADAPTER-12V-2A', auto: true } : undefined,
    });
  }
  for (const item of items) {
    const p = PERIPHERALS[item.model];
    if (p && p.supply_v[1] < 4.5 && p.supply_v[0] > 3.35) {
      checks.push({
        id: `supply-${item.role}`,
        category: 'voltage',
        status: 'warn',
        refs: [item.role],
        title_en: `${item.name} needs its own ${p.supply_v[0]}–${p.supply_v[1]} V supply`,
        title_ar: `${item.name} بدو مصدر خاص ${p.supply_v[0]}–${p.supply_v[1]} فولت`,
        detail_en: 'Not 5 V and not 3.3 V: use a Li-ion cell or a buck set to 4.0 V that can give 2 A peaks.',
        detail_ar: 'لا 5 فولت ولا 3.3: استخدم خلية ليثيوم أو منظم مضبوط على 4.0 فولت بيعطي 2 أمبير.',
      });
    }
  }
  // Wireless features come with the controller, so the board must have them
  // (or, for Bluetooth, a module such as the HC-05 must be on the list).
  if (ctrl) {
    const hasBtModule = items.some((i) => i.model === 'HC-05' || i.model === 'HC-06' || i.model === 'HC-08');
    const missing = features.filter((f) => !ctrl.builtin.includes(f as 'wifi' | 'bluetooth') && !(f === 'bluetooth' && hasBtModule));
    if (missing.length) {
      const names = missing.map((f) => (f === 'wifi' ? 'Wi-Fi' : 'Bluetooth'));
      const namesAr = missing.map((f) => (f === 'wifi' ? 'واي فاي' : 'بلوتوث'));
      checks.push({
        id: 'wireless-controller',
        category: 'platform',
        status: 'fail',
        refs: ['controller'],
        title_en: `${ctrl.label} has no ${names.join(' or ')}`,
        title_ar: `${ctrl.label} ما فيها ${namesAr.join(' ولا ')}`,
        detail_en: `The project needs ${names.join(' and ')}. An ESP32 has both built in.`,
        detail_ar: `المشروع بدو ${namesAr.join(' و')}. لوحة ESP32 فيها الاثنين جاهزين.`,
        fix: { action: 'swap', role: 'controller', to_model: 'ESP32-DEVKIT', auto: true },
      });
    }
  }

  // 6c-bis. Two modules on one I²C address cannot both be read.
  const onBus: Array<{ item: QuoteItem; addr: number }> = [];
  for (const item of items) {
    const a = I2C_ADDR[item.model];
    if (!a) continue;
    for (let q = 0; q < Math.max(1, item.quantity); q += 1) for (const addr of a.addr) onBus.push({ item, addr });
  }
  const clashes = new Map<number, QuoteItem[]>();
  for (const { item, addr } of onBus) clashes.set(addr, [...(clashes.get(addr) ?? []), item]);
  for (const [addr, list] of clashes) {
    if (list.length < 2) continue;
    const hex = `0x${addr.toString(16).toUpperCase()}`;
    const names = [...new Set(list.map((i) => i.name))];
    const mover = list.find((i) => !I2C_ADDR[i.model].move_en.startsWith('fixed')) ?? list[0];
    checks.push({
      id: `i2c-${hex}`,
      category: 'pins',
      status: 'warn',
      refs: [...new Set(list.map((i) => i.role))],
      title_en: `Two parts on I²C address ${hex}`,
      title_ar: `قطعتين على نفس عنوان I²C ‏${hex}`,
      detail_en: `${names.join(' and ')}${names.length === 1 ? ' ×2' : ''} share ${hex}. ${mover.name}: ${I2C_ADDR[mover.model].move_en}, and use the new address in the code.`,
      detail_ar: `${names.join(' و')}${names.length === 1 ? ' ×2' : ''} على نفس العنوان ${hex}. ${mover.name}: ${I2C_ADDR[mover.model].move_ar}، واستعمل العنوان الجديد بالكود.`,
    });
  }

  // 6d. Parts outside the verified catalog.
  for (const item of items.filter((i) => i.unverified)) {
    const g = item.spec_guess;
    checks.push({
      id: `unverified-${item.model}`,
      category: 'platform',
      status: 'warn',
      refs: [item.role],
      title_en: `${item.name}: specs not verified`,
      title_ar: `${item.name}: المواصفات مش مؤكدة`,
      detail_en: g
        ? `Not in the verified catalog. Wired as ${g.iface.toUpperCase()} on ${g.supply_v[1] < 5 ? '3.3' : '5'} V (${item.spec_source ?? 'guess'}). Check the pin names and supply voltage against the datasheet before powering it.${item.datasheet ? ` Datasheet: ${item.datasheet}` : ''}`
        : `Not in the verified catalog and its interface is unknown, so it is not wired automatically. Wire it from its datasheet.${item.datasheet ? ` Datasheet: ${item.datasheet}` : ''}`,
      detail_ar: g
        ? `مش موجودة بالكتالوج الموثّق. انوصلت كـ ${g.iface.toUpperCase()} على ${g.supply_v[1] < 5 ? '3.3' : '5'} فولت (${item.spec_source === 'Gemini estimate' ? 'تقدير الذكاء الاصطناعي' : 'تقدير'}). قبل ما تشغلها، طابق أسماء الأطراف والجهد مع الداتاشيت.`
        : 'مش موجودة بالكتالوج الموثّق ونوع اتصالها مش معروف، فما انوصلت تلقائياً. وصّلها حسب الداتاشيت تبعها.',
    });
  }

  // 7. Budget.
  checks.push({
    id: 'budget',
    category: 'budget',
    status: totalJod > budgetJod ? 'fail' : totalJod > budgetJod * 0.95 ? 'warn' : 'pass',
    refs: [],
    title_en: totalJod > budgetJod ? 'Over budget' : 'Within budget',
    title_ar: totalJod > budgetJod ? 'التكلفة أعلى من الميزانية' : 'ضمن الميزانية',
    detail_en: `Total ${totalJod.toFixed(2)} JD vs budget ${budgetJod.toFixed(2)} JD.`,
    detail_ar: `المجموع ${totalJod.toFixed(2)} دينار مقابل ميزانية ${budgetJod.toFixed(2)} دينار.`,
  });

  return checks;
}

function signalDemand(items: QuoteItem[], ctrl: ControllerSpec) {
  let analog = 0;
  let digital = 0;
  let pwm = 0;
  for (const item of items) {
    if (item.role === 'controller') continue;
    const p = PERIPHERALS[item.model];
    if (p) {
      if (item.model === 'HC-05' && ctrl.family === 'esp32') continue;
      for (const s of p.signals) {
        if (s.kind === 'analog') analog += 1;
        else if (s.kind === 'i2c' || s.kind.startsWith('uart')) continue;
        else digital += 1;
      }
    }
    const drv = DRIVERS[item.model];
    if (drv) {
      const perBoard = { en_in: 6, pwm_in_stby: 7, in_in: 4, rpwm_lpwm: 2, pwm_dir: 4 }[drv.style];
      pwm += perBoard * item.quantity;
    }
    if (SERVOS[item.model] && !items.some((i) => i.model === 'PCA9685')) pwm += item.quantity;
  }
  return { analog, digital, pwm };
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

class PinAllocator {
  private used = new Set<string>();
  private pools: ReturnType<typeof pinPools>;
  constructor(pools: ReturnType<typeof pinPools>) {
    this.pools = pools;
  }
  reserve(pin: string) {
    this.used.add(pin);
  }
  private take(list: string[]): string | null {
    const pin = list.find((p) => !this.used.has(p));
    if (pin) this.used.add(pin);
    return pin ?? null;
  }
  pwm() {
    return this.take(this.pools.pwm) ?? this.take(this.pools.digital);
  }
  digital() {
    return this.take(this.pools.digital) ?? this.take(this.pools.pwm);
  }
  analog() {
    return this.take(this.pools.analog);
  }
}

function buildDroneWiring(items: QuoteItem[]): Wiring {
  const get = (role: string) => items.find((i) => i.role === role);
  const fc = get('flight_controller')!;
  const esc = get('esc') ?? get('flight_esc');
  const motor = get('drive_motor');
  const battery = get('battery');
  const radio = get('radio');
  const nodes: WiringNode[] = [{ ref: 'FC1', role: 'flight_controller', label: fc.name, model: fc.model }];
  const conns: Connection[] = [];
  if (battery) nodes.push({ ref: 'BT1', role: 'battery', label: battery.name, model: battery.model });
  if (esc) nodes.push({ ref: 'ESC1', role: 'esc', label: esc.name, model: esc.model });
  if (battery && esc) {
    conns.push({ from_ref: 'BT1', from_pin: '+', to_ref: 'ESC1', to_pin: 'BAT+', net: 'VBAT', kind: 'power', note: 'XT30/XT60 lead with a 35 V low-ESR capacitor at the pads' });
    conns.push({ from_ref: 'BT1', from_pin: '−', to_ref: 'ESC1', to_pin: 'BAT−', net: 'GND', kind: 'ground' });
  }
  if (esc) {
    conns.push({ from_ref: 'ESC1', from_pin: 'VBAT', to_ref: 'FC1', to_pin: 'VBAT', net: 'VBAT_SENSE', kind: 'power', note: '8-pin ESC harness' });
    conns.push({ from_ref: 'ESC1', from_pin: 'GND', to_ref: 'FC1', to_pin: 'GND', net: 'GND', kind: 'ground' });
    conns.push({ from_ref: 'ESC1', from_pin: 'CURR', to_ref: 'FC1', to_pin: 'CURR', net: 'CURRENT', kind: 'signal' });
    for (let m = 1; m <= 4; m += 1) {
      conns.push({ from_ref: 'FC1', from_pin: `M${m}`, to_ref: 'ESC1', to_pin: `S${m}`, net: `MOTOR${m}_DSHOT`, kind: 'signal' });
      if (motor) {
        nodes.push({ ref: `M${m}`, role: 'drive_motor', label: `${motor.name} #${m}`, model: motor.model });
        conns.push({ from_ref: 'ESC1', from_pin: `M${m} A/B/C`, to_ref: `M${m}`, to_pin: 'A/B/C', net: `MOTOR${m}_PHASES`, kind: 'motor', note: 'Swap any two phase wires to reverse a motor, or reverse it in Betaflight' });
      }
    }
  }
  if (radio) {
    nodes.push({ ref: 'RX1', role: 'radio', label: radio.name, model: radio.model });
    conns.push({ from_ref: 'FC1', from_pin: '5V', to_ref: 'RX1', to_pin: '5V', net: '5V', kind: 'power' });
    conns.push({ from_ref: 'RX1', from_pin: 'GND', to_ref: 'FC1', to_pin: 'GND', net: 'GND', kind: 'ground' });
    conns.push({ from_ref: 'RX1', from_pin: 'TX', to_ref: 'FC1', to_pin: 'RX2', net: 'CRSF_TX', kind: 'signal' });
    conns.push({ from_ref: 'FC1', from_pin: 'TX2', to_ref: 'RX1', to_pin: 'RX', net: 'CRSF_RX', kind: 'signal' });
  }
  return {
    family: 'fc',
    controller_label: fc.name,
    logic_v: 3.3,
    nodes,
    connections: conns,
    pin_map: { MOTOR_PROTOCOL: 'DSHOT600', RC_UART: 'UART2', RC_PROTOCOL: 'CRSF', M1: 'M1', M2: 'M2', M3: 'M3', M4: 'M4' },
    notes: [
      'Props OFF for every bench test; use a smoke stopper on the first power-up.',
      'Check motor order and direction in Betaflight → Motors before fitting props.',
    ],
    notes_ar: [
      'شيل المراوح بكل تجربة على الطاولة، واستخدم smoke stopper أول مرة بتوصل الكهربا.',
      'تأكد من ترتيب المواتير واتجاهها من Betaflight ← Motors قبل ما تركب المراوح.',
    ],
    max_motor_pwm_percent: 100,
  };
}

export function buildWiring(items: QuoteItem[]): Wiring | null {
  registerGuessedSpecs(items);
  if (items.some((i) => i.role === 'flight_controller')) return buildDroneWiring(items);
  const ctrl = controllerSpecFor(items);
  const ctrlItem = items.find((i) => i.role === 'controller');
  if (!ctrl || !ctrlItem) return null;

  const pools = pinPools(ctrl.family);
  const alloc = new PinAllocator(pools);
  const nodes: WiringNode[] = [];
  const conns: Connection[] = [];
  const pinMap: Record<string, string> = {};
  const notes: string[] = [];
  const notesAr: string[] = [];
  const counters: Record<string, number> = {};
  const refFor = (prefix: string) => {
    counters[prefix] = (counters[prefix] ?? 0) + 1;
    return `${prefix}${counters[prefix]}`;
  };
  const addNode = (prefix: string, item: QuoteItem, suffix = '') => {
    const ref = refFor(prefix);
    nodes.push({ ref, role: item.role, label: `${item.name}${suffix}`, model: item.model });
    return ref;
  };

  const U1 = addNode('U', ctrlItem);
  const battery = batteryFor(items);
  const regItem = items.find((i) => i.role === 'regulator');
  const BT = battery ? addNode('BT', battery.item) : null;
  const VR = regItem ? addNode('VR', regItem) : null;
  const rail5 = VR ? `${VR}.OUT+` : `${U1}.5V`;

  if (BT) {
    conns.push({ from_ref: BT, from_pin: '+', to_ref: 'F1', to_pin: 'IN', net: 'VBAT_RAW', kind: 'power', note: 'Inline fuse (3–5 A) on the positive lead' });
    if (VR) {
      conns.push({ from_ref: 'F1', from_pin: 'OUT', to_ref: VR, to_pin: 'IN+', net: 'VBAT', kind: 'power' });
      conns.push({ from_ref: BT, from_pin: '−', to_ref: VR, to_pin: 'IN−', net: 'GND', kind: 'ground' });
    }
  }
  // Plugged-in projects: a mains adapter (or a USB power pack) instead of a battery.
  const psuItem = items.find((i) => i.role === 'power_supply' && POWER_SUPPLIES[i.model]);
  const psu = psuItem ? POWER_SUPPLIES[psuItem.model] : null;
  const PS = psuItem && !BT ? addNode('PS', psuItem) : null;
  if (PS && psu) {
    if (psu.out_v > 5.5 && VR) {
      conns.push({ from_ref: PS, from_pin: `+${psu.out_v}V`, to_ref: VR, to_pin: 'IN+', net: `V${psu.out_v}`, kind: 'power' });
      conns.push({ from_ref: PS, from_pin: 'GND', to_ref: VR, to_pin: 'IN−', net: 'GND', kind: 'ground' });
    } else if (psu.out_v <= 5.5) {
      conns.push({ from_ref: PS, from_pin: '5V (USB)', to_ref: U1, to_pin: 'USB', net: '5V', kind: 'power', note: 'USB cable from the adapter to the board' });
    }
  }
  // Solar panel: charges the battery through the kit's TP4056 charger.
  const panelItem = items.find((i) => i.role === 'solar_panel');
  if (panelItem) {
    const SP = addNode('SP', panelItem);
    const meter = items.some((i) => i.model === 'INA219');
    const into = PS && psuItem?.model === 'LIION-1S-KIT' ? PS : BT;
    if (into) {
      conns.push({ from_ref: SP, from_pin: '+', to_ref: into, to_pin: into === PS ? 'TP4056 IN+' : '+', net: 'VSOLAR', kind: 'power', note: `Through a 1N5819 diode (stops the battery draining into the panel at night)${meter ? '; put the INA219 VIN+ → VIN− in this lead to measure what the panel makes' : ''}` });
      conns.push({ from_ref: SP, from_pin: '−', to_ref: into, to_pin: into === PS ? 'TP4056 IN−' : '−', net: 'GND', kind: 'ground' });
    }
  }
  if (VR) {
    conns.push({ from_ref: VR, from_pin: 'OUT+', to_ref: U1, to_pin: ctrl.supply.pin, net: '5V', kind: 'power', note: 'Set the buck to 5.00 V before connecting the controller' });
    conns.push({ from_ref: VR, from_pin: 'OUT−', to_ref: U1, to_pin: 'GND', net: 'GND', kind: 'ground' });
  }

  // Bluetooth / UART modules first (fixed pins on some boards).
  const uartModules = items.filter((i) => PERIPHERALS[i.model]?.iface === 'uart');
  let uartUsed = false;
  let uart2Used = false;
  for (const item of uartModules) {
    if (item.model === 'HC-05' && ctrl.family === 'esp32') continue;
    if (uartUsed && pools.uart2 && !uart2Used) {
      // Second serial module on the board's second hardware UART.
      uart2Used = true;
      const ref = addNode('S', item);
      alloc.reserve(pools.uart2.rx);
      alloc.reserve(pools.uart2.tx);
      const p = PERIPHERALS[item.model];
      conns.push({ from_ref: ref, from_pin: p.signals[0].name, to_ref: U1, to_pin: pools.uart2.rx, net: `${ref}_TX`, kind: 'signal' });
      const needsDivider = p.input_max_v !== null && p.input_max_v < ctrl.logic_v - 0.3;
      conns.push({ from_ref: U1, from_pin: pools.uart2.tx, to_ref: ref, to_pin: p.signals[1].name, net: `${ref}_RX`, kind: 'signal', note: needsDivider ? '1 kΩ series + 2 kΩ to GND (5 V → 3.3 V divider)' : undefined });
      conns.push({ from_ref: VR ?? U1, from_pin: VR ? 'OUT+' : '5V', to_ref: ref, to_pin: 'VCC', net: '5V', kind: 'power' });
      conns.push({ from_ref: ref, from_pin: 'GND', to_ref: U1, to_pin: 'GND', net: 'GND', kind: 'ground' });
      pinMap.UART2_RX = pools.uart2.rx;
      pinMap.UART2_TX = pools.uart2.tx;
      continue;
    }
    if (!pools.uart || uartUsed) {
      notes.push(`${item.name}: connect to a second UART (only one is allocated automatically).`);
      notesAr.push(`${item.name}: وصّله على منفذ UART ثاني (بنوزّع واحد بس تلقائياً).`);
      continue;
    }
    uartUsed = true;
    const ref = addNode(item.model === 'HC-05' ? 'BTM' : 'S', item);
    alloc.reserve(pools.uart.rx);
    alloc.reserve(pools.uart.tx);
    const p = PERIPHERALS[item.model];
    conns.push({ from_ref: ref, from_pin: p.signals[0].name, to_ref: U1, to_pin: pools.uart.rx, net: `${ref}_TX`, kind: 'signal' });
    const needsDivider = p.input_max_v !== null && p.input_max_v < ctrl.logic_v - 0.3;
    conns.push({ from_ref: U1, from_pin: pools.uart.tx, to_ref: ref, to_pin: p.signals[1].name, net: `${ref}_RX`, kind: 'signal', note: needsDivider ? '1 kΩ series + 2 kΩ to GND (5 V → 3.3 V divider)' : undefined });
    conns.push({ from_ref: VR ?? U1, from_pin: VR ? 'OUT+' : '5V', to_ref: ref, to_pin: 'VCC', net: '5V', kind: 'power' });
    conns.push({ from_ref: ref, from_pin: 'GND', to_ref: U1, to_pin: 'GND', net: 'GND', kind: 'ground' });
    pinMap.UART_RX = pools.uart.rx;
    pinMap.UART_TX = pools.uart.tx;
    if (!pools.uart.hardware) pinMap.UART_SOFTWARE = 'yes';
  }

  let pcaRef: string | null = null;
  const spiBus: Array<{ item: QuoteItem; bus: { mosi: string; miso: string; sck: string } }> = [];
  // I2C bus (shared).
  const i2cModules = items.filter((i) => PERIPHERALS[i.model]?.iface === 'i2c');
  if (i2cModules.length && pools.i2c) {
    alloc.reserve(pools.i2c.sda);
    alloc.reserve(pools.i2c.scl);
    pinMap.I2C_SDA = pools.i2c.sda;
    pinMap.I2C_SCL = pools.i2c.scl;
    for (const item of i2cModules) {
      const ref = addNode(item.model === 'PCA9685' ? 'PWM' : 'S', item);
      if (item.model === 'PCA9685') pcaRef = ref;
      conns.push({ from_ref: U1, from_pin: pools.i2c.sda, to_ref: ref, to_pin: 'SDA', net: 'I2C_SDA', kind: 'bus' });
      conns.push({ from_ref: U1, from_pin: pools.i2c.scl, to_ref: ref, to_pin: 'SCL', net: 'I2C_SCL', kind: 'bus' });
      conns.push({ from_ref: VR ?? U1, from_pin: VR ? 'OUT+' : '5V', to_ref: ref, to_pin: 'VIN', net: '5V', kind: 'power' });
      conns.push({ from_ref: ref, from_pin: 'GND', to_ref: U1, to_pin: 'GND', net: 'GND', kind: 'ground' });
    }
  }

  // SPI bus (shared MOSI/MISO/SCK; each module gets its own chip-select below).
  const spiModules = items.filter((i) => PERIPHERALS[i.model]?.iface === 'spi');
  if (spiModules.length && pools.spi) {
    const bus = pools.spi;
    [bus.mosi, bus.miso, bus.sck].forEach((pin) => alloc.reserve(pin));
    Object.assign(pinMap, { SPI_MOSI: bus.mosi, SPI_MISO: bus.miso, SPI_SCK: bus.sck });
    spiModules.forEach((item) => spiBus.push({ item, bus }));
  }

  // Motor driver and motors.
  const driverItem = items.find((i) => i.role === 'motor_driver');
  const driver = driverItem ? DRIVERS[driverItem.model] : undefined;
  const motorItem = items.find((i) => i.role === 'drive_motor');
  let maxPwm = 100;
  if (driverItem && driver) {
    const boards = Math.max(1, driverItem.quantity);
    const motorsTotal = motorItem?.quantity ?? 2;
    const sides = ['A', 'B'];
    const driverRefs: string[] = [];
    for (let b = 0; b < boards; b += 1) driverRefs.push(addNode('DRV', driverItem, boards > 1 ? ` #${b + 1}` : ''));
    driverRefs.forEach((ref) => {
      // Motor power: the battery through its fuse, or (on a mains-powered
      // project) the adapter directly.
      if (BT) conns.push({ from_ref: 'F1', from_pin: 'OUT', to_ref: ref, to_pin: driver.style === 'en_in' ? '12V' : 'VM', net: 'VBAT', kind: 'power' });
      else if (PS && psu) {
        conns.push({ from_ref: PS, from_pin: psu.out_v >= 11 ? `+${psu.out_v}V` : '+5V', to_ref: ref, to_pin: driver.style === 'en_in' ? '12V' : 'VM', net: psu.out_v >= 11 ? `V${psu.out_v}` : '5V', kind: 'power', note: 'Motor power straight from the adapter, not through the board' });
        conns.push({ from_ref: ref, from_pin: 'GND', to_ref: PS, to_pin: 'GND', net: 'GND', kind: 'ground' });
      }
      conns.push({ from_ref: ref, from_pin: 'GND', to_ref: U1, to_pin: 'GND', net: 'GND', kind: 'ground', note: 'Common ground with the controller' });
      if (driver.logic_vcc) {
        conns.push({ from_ref: U1, from_pin: ctrl.logic_v === 5 ? '5V' : '3V3', to_ref: ref, to_pin: 'VCC', net: 'VLOGIC', kind: 'power' });
      }
    });

    // Channels: side A = left, side B = right.
    const channels = driver.channels === 1 ? driverRefs.map((ref, i) => ({ ref, side: i === 0 ? 'L' : 'R', ch: '' })) : [
      { ref: driverRefs[0], side: 'L', ch: 'A' },
      { ref: driverRefs[0], side: 'R', ch: 'B' },
    ];
    for (const { ref, side, ch } of channels) {
      const key = side === 'L' ? 'LEFT' : 'RIGHT';
      if (driver.style === 'en_in') {
        const en = alloc.pwm();
        const in1 = alloc.digital();
        const in2 = alloc.digital();
        const [p1, p2] = ch === 'A' ? ['IN1', 'IN2'] : ['IN3', 'IN4'];
        conns.push({ from_ref: U1, from_pin: en!, to_ref: ref, to_pin: `EN${ch}`, net: `${key}_PWM`, kind: 'signal', note: 'Remove the ENA/ENB jumper' });
        conns.push({ from_ref: U1, from_pin: in1!, to_ref: ref, to_pin: p1, net: `${key}_IN1`, kind: 'signal' });
        conns.push({ from_ref: U1, from_pin: in2!, to_ref: ref, to_pin: p2, net: `${key}_IN2`, kind: 'signal' });
        Object.assign(pinMap, { [`${key}_PWM`]: en!, [`${key}_IN1`]: in1!, [`${key}_IN2`]: in2! });
      } else if (driver.style === 'pwm_in_stby') {
        const pwm = alloc.pwm();
        const in1 = alloc.digital();
        const in2 = alloc.digital();
        conns.push({ from_ref: U1, from_pin: pwm!, to_ref: ref, to_pin: `PWM${ch}`, net: `${key}_PWM`, kind: 'signal' });
        conns.push({ from_ref: U1, from_pin: in1!, to_ref: ref, to_pin: `${ch}IN1`, net: `${key}_IN1`, kind: 'signal' });
        conns.push({ from_ref: U1, from_pin: in2!, to_ref: ref, to_pin: `${ch}IN2`, net: `${key}_IN2`, kind: 'signal' });
        Object.assign(pinMap, { [`${key}_PWM`]: pwm!, [`${key}_IN1`]: in1!, [`${key}_IN2`]: in2! });
      } else if (driver.style === 'in_in') {
        const in1 = alloc.pwm();
        const in2 = alloc.pwm();
        conns.push({ from_ref: U1, from_pin: in1!, to_ref: ref, to_pin: `${ch}IN1`, net: `${key}_IN1`, kind: 'signal' });
        conns.push({ from_ref: U1, from_pin: in2!, to_ref: ref, to_pin: `${ch}IN2`, net: `${key}_IN2`, kind: 'signal' });
        Object.assign(pinMap, { [`${key}_IN1`]: in1!, [`${key}_IN2`]: in2! });
      } else if (driver.style === 'rpwm_lpwm') {
        const r = alloc.pwm();
        const l = alloc.pwm();
        conns.push({ from_ref: U1, from_pin: r!, to_ref: ref, to_pin: 'RPWM', net: `${key}_RPWM`, kind: 'signal' });
        conns.push({ from_ref: U1, from_pin: l!, to_ref: ref, to_pin: 'LPWM', net: `${key}_LPWM`, kind: 'signal' });
        conns.push({ from_ref: U1, from_pin: ctrl.logic_v === 5 ? '5V' : '3V3', to_ref: ref, to_pin: 'R_EN+L_EN', net: 'VLOGIC', kind: 'power', note: 'Tie both enable pins high' });
        Object.assign(pinMap, { [`${key}_RPWM`]: r!, [`${key}_LPWM`]: l! });
      } else {
        const pwm = alloc.pwm();
        const dir = alloc.digital();
        conns.push({ from_ref: U1, from_pin: pwm!, to_ref: ref, to_pin: `PWM${ch || '1'}`, net: `${key}_PWM`, kind: 'signal' });
        conns.push({ from_ref: U1, from_pin: dir!, to_ref: ref, to_pin: `DIR${ch || '1'}`, net: `${key}_DIR`, kind: 'signal' });
        Object.assign(pinMap, { [`${key}_PWM`]: pwm!, [`${key}_DIR`]: dir! });
      }
    }
    if (driver.style === 'pwm_in_stby') {
      const stby = alloc.digital();
      conns.push({ from_ref: U1, from_pin: stby!, to_ref: driverRefs[0], to_pin: 'STBY', net: 'DRV_STBY', kind: 'signal', note: 'Drive HIGH to enable outputs' });
      pinMap.DRV_STBY = stby!;
    }

    if (motorItem) {
      const motorRefs: Array<{ ref: string; side: 'L' | 'R' }> = [];
      for (let m = 0; m < motorsTotal; m += 1) {
        const side = m % 2 === 0 ? 'L' : 'R';
        motorRefs.push({ ref: addNode('M', motorItem, side === 'L' ? ' (left)' : ' (right)'), side });
      }
      for (const { ref, side } of motorRefs) {
        const chan = channels.find((c) => c.side === side) ?? channels[0];
        const outs = driver.channels === 1 ? ['M+', 'M−'] : chan.ch === 'A' ? ['OUT1', 'OUT2'] : ['OUT3', 'OUT4'];
        const outPins = driver.style === 'in_in' || driver.style === 'pwm_in_stby' ? [`${chan.ch}OUT1`, `${chan.ch}OUT2`] : outs;
        conns.push({ from_ref: chan.ref, from_pin: outPins[0], to_ref: ref, to_pin: '+', net: `MOTOR_${side}_A`, kind: 'motor' });
        conns.push({ from_ref: chan.ref, from_pin: outPins[1], to_ref: ref, to_pin: '−', net: `MOTOR_${side}_B`, kind: 'motor', note: '100 nF capacitor across the motor terminals' });
      }
      const motor = MOTORS[motorItem.model];
      if (motor && battery?.spec) {
        const atMotor = battery.spec.max_v - driver.drop_v;
        if (atMotor > motor.v_max * 1.05) maxPwm = Math.floor((motor.v_max / atMotor) * 100);
      }
    }
  }

  // Remaining sensors with discrete signals.
  for (const item of items) {
    const p = PERIPHERALS[item.model];
    if (!p || p.iface === 'i2c' || p.iface === 'uart' || p.iface === 'none' || p.iface === 'csi' || p.iface === 'usb') continue;
    for (let q = 0; q < Math.max(1, item.quantity); q += 1) {
      const ref = addNode(p.signals.some((x) => x.kind === 'digital_out') && !p.signals.some((x) => x.kind !== 'digital_out') ? 'K' : 'S', item, item.quantity > 1 ? ` #${q + 1}` : '');
      // A module whose output follows its supply is fed from 3.3 V on a 3.3 V
      // board, so its signal can never exceed the pin rating.
      const on3v3 = p.supply_v[1] < 5 || (ctrl.logic_v < 4 && p.output_logic_v === null && p.supply_v[0] <= 3.3 && p.signals.some((x) => x.kind === 'analog' || x.kind === 'digital_in'));
      const powerFrom = on3v3 ? { ref: U1, pin: '3V3', net: '3V3' } : { ref: VR ?? U1, pin: VR ? 'OUT+' : '5V', net: '5V' };
      const passive = p.supply_v[0] === 0 && p.supply_v[1] === 99; // switches, keypads: no supply pin
      if (!passive) {
        const heavy = p.current_ma >= 500 && !VR && !BT;
        conns.push({ from_ref: powerFrom.ref, from_pin: powerFrom.pin, to_ref: ref, to_pin: 'VCC', net: powerFrom.net, kind: 'power', note: heavy ? 'High current: feed this from the 5 V adapter directly, not through the board' : undefined });
        conns.push({ from_ref: ref, from_pin: 'GND', to_ref: U1, to_pin: 'GND', net: 'GND', kind: 'ground' });
      }
      const onSpi = spiBus.find((b) => b.item === item);
      if (onSpi) {
        conns.push({ from_ref: U1, from_pin: onSpi.bus.mosi, to_ref: ref, to_pin: 'MOSI', net: 'SPI_MOSI', kind: 'bus' });
        conns.push({ from_ref: ref, from_pin: 'MISO', to_ref: U1, to_pin: onSpi.bus.miso, net: 'SPI_MISO', kind: 'bus' });
        conns.push({ from_ref: U1, from_pin: onSpi.bus.sck, to_ref: ref, to_pin: 'SCK', net: 'SPI_SCK', kind: 'bus' });
      }
      p.signals.forEach((s, idx) => {
        // Outside parts share one role, so they are named by their model instead.
        const base = item.unverified ? item.model.replace(/[^A-Za-z0-9]/g, '_').toUpperCase() : item.role.toUpperCase();
        const name = `${base}${item.quantity > 1 ? q + 1 : ''}_${s.name}`;
        let pin: string | null = null;
        let note: string | undefined;
        if (s.kind === 'analog') {
          pin = alloc.analog();
          if (!pin) {
            pin = alloc.digital();
            note = 'Use the module D0 (digital) output on this pin';
          }
        } else if (s.kind === 'pwm') pin = alloc.pwm();
        else pin = alloc.digital();
        if (!pin) {
          notes.push(`No free pin left for ${name}.`);
          notesAr.push(`ما ضل طرف فاضي لـ ${name}.`);
          return;
        }
        if ((s.kind === 'digital_in' || s.kind === 'analog') && p.output_logic_v && p.output_logic_v > ctrl.logic_v + 0.3) {
          note = s.kind === 'analog' ? '10 kΩ series + 20 kΩ to GND divider (0–5 V → 0–3.3 V); scale the reading in code' : '1 kΩ series + 2 kΩ to GND divider (5 V → 3.3 V)';
        }
        if ((s.kind === 'digital_out' || s.kind === 'pwm') && p.input_max_v && p.input_max_v < ctrl.logic_v - 0.3) {
          note = `1 kΩ series + 2 kΩ to GND divider (${ctrl.logic_v} V → ${p.input_max_v} V input)`;
        }
        if (item.model === 'DS18B20') note = '4.7 kΩ pull-up from DQ to VCC';
        if (['FLOAT-SWITCH', 'BUTTONS-4'].includes(item.model) || (item.model === 'KEYPAD-4X4' && s.kind === 'digital_in')) note = note ?? 'Use INPUT_PULLUP; the other side goes to GND';
        const toController = s.kind === 'analog' || s.kind === 'digital_in';
        conns.push(
          toController
            ? { from_ref: ref, from_pin: s.name, to_ref: U1, to_pin: pin, net: name, kind: 'signal', note }
            : { from_ref: U1, from_pin: pin, to_ref: ref, to_pin: s.name, net: name, kind: 'signal', note },
        );
        pinMap[name] = pin;
        void idx;
      });
    }
  }

  // Servos (direct PWM unless a PCA9685 is present).
  const servoItem = items.find((i) => i.role === 'servo');
  if (servoItem) {
    const viaPca = Boolean(pcaRef);
    for (let q = 0; q < servoItem.quantity; q += 1) {
      const ref = addNode('SV', servoItem, servoItem.quantity > 1 ? ` #${q + 1}` : '');
      conns.push({ from_ref: VR ?? U1, from_pin: VR ? 'OUT+' : '5V', to_ref: ref, to_pin: 'V+', net: '5V_SERVO', kind: 'power' });
      conns.push({ from_ref: ref, from_pin: 'GND', to_ref: U1, to_pin: 'GND', net: 'GND', kind: 'ground' });
      if (viaPca) {
        conns.push({ from_ref: pcaRef as string, from_pin: `CH${q}`, to_ref: ref, to_pin: 'SIG', net: `SERVO${q + 1}`, kind: 'signal' });
      } else {
        const pin = alloc.pwm();
        if (!pin) {
          notes.push(`No PWM pin left for servo ${q + 1}; add a PCA9685.`);
          notesAr.push(`ما ضل طرف PWM للسيرفو ${q + 1}؛ أضف PCA9685.`);
          continue;
        }
        conns.push({ from_ref: U1, from_pin: pin, to_ref: ref, to_pin: 'SIG', net: `SERVO${q + 1}`, kind: 'signal' });
        pinMap[`SERVO${q + 1}`] = pin;
      }
    }
  }

  // Loads switched by the relay: an electric lock on the 12 V adapter.
  const lockItem = items.find((i) => i.role === 'lock');
  const relayNode = nodes.find((n) => n.role === 'relay');
  if (lockItem && relayNode) {
    const LK = addNode('LK', lockItem);
    const src = PS && psu && psu.out_v >= 11 ? { ref: PS, pin: '+12V' } : BT ? { ref: 'F1', pin: 'OUT' } : null;
    if (src) {
      conns.push({ from_ref: src.ref, from_pin: src.pin, to_ref: relayNode.ref, to_pin: 'COM1', net: 'V12', kind: 'power' });
      conns.push({ from_ref: relayNode.ref, from_pin: 'NO1', to_ref: LK, to_pin: '+', net: 'LOCK_SW', kind: 'power', note: '1N4007 diode across the lock (stripe to +)' });
      conns.push({ from_ref: LK, from_pin: '−', to_ref: PS ?? BT ?? U1, to_pin: PS ? 'GND' : '−', net: 'GND', kind: 'ground' });
    } else {
      notes.push(`${lockItem.name}: needs a 12 V supply switched by the relay.`);
      notesAr.push(`${lockItem.name}: بدو مصدر 12 فولت بيتحكم فيه الريليه.`);
    }
  }

  const unwired = items.filter(
    (i) =>
      !['controller', 'battery', 'regulator', 'motor_driver', 'drive_motor', 'servo', 'chassis', 'frame_kit', 'power_supply', 'wiring_kit', 'lock'].includes(i.role) &&
      !PERIPHERALS[i.model] &&
      !i.owned,
  );
  for (const item of unwired) {
    notes.push(`${item.name}: mechanical or high-power part — mount and wire per its datasheet.`);
    notesAr.push(`${item.name}: قطعة ميكانيكية أو عالية القدرة، ركّبها ووصّلها حسب الداتاشيت تبعها.`);
  }
  if (ctrl.family === 'avr' && pinMap.UART_SOFTWARE) {
    const serialItem = uartModules.find((i) => nodes.some((n) => n.model === i.model));
    const nm = serialItem?.model === 'HC-05' ? 'Bluetooth' : serialItem?.name ?? 'The serial module';
    const nmAr = serialItem?.model === 'HC-05' ? 'البلوتوث' : serialItem?.name ?? 'الموديول';
    notes.push(`${nm} uses SoftwareSerial on D2/D3 so USB upload keeps working.`);
    notesAr.push(`${nmAr} على D2/D3 بـ SoftwareSerial عشان رفع الكود بالـ USB يضل شغّال.`);
  }
  if (BT || driverItem) {
    notes.push('Use 18–20 AWG silicone wire for battery and motor leads; jumper wires are for signals only.');
    notesAr.push('استخدم سلك سيليكون 18–20 AWG للبطارية والمواتير؛ أسلاك الجمبر للإشارات بس.');
  }
  if (items.some((i) => i.role === 'relay')) {
    notes.push('Relays: low-voltage loads only unless a qualified electrician does the mains side inside a closed box.');
    notesAr.push('الريليه: أحمال جهد منخفض بس، إلا إذا كهربائي مختص عمل جهة الـ 220 فولت جوّا علبة مسكّرة.');
  }

  return {
    family: ctrl.family,
    controller_label: ctrl.label,
    logic_v: ctrl.logic_v,
    nodes,
    connections: conns,
    pin_map: pinMap,
    notes,
    notes_ar: notesAr,
    max_motor_pwm_percent: maxPwm,
  };
}
