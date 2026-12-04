// Electrical reference data for the parts in the Albayraq catalog.
// Values are typical datasheet figures for the common module versions sold in
// Jordan; the agent treats them as engineering estimates and says so.

export type ControllerFamily = 'avr' | 'esp32' | 'pico' | 'stm32' | 'linux' | 'fc';

export interface ControllerSpec {
  family: ControllerFamily;
  logic_v: number;
  /** Rail the board is fed from in our designs, with its accepted range. */
  supply: { pin: string; min_v: number; max_v: number };
  current_ma: number;
  builtin: Array<'bluetooth' | 'wifi'>;
  adc_channels: number;
  label: string;
}

export const CONTROLLERS: Record<string, ControllerSpec> = {
  'NANO-R3': { family: 'avr', logic_v: 5, supply: { pin: '5V', min_v: 4.75, max_v: 5.25 }, current_ma: 50, builtin: [], adc_channels: 8, label: 'Arduino Nano' },
  OWNED_ARDUINO: { family: 'avr', logic_v: 5, supply: { pin: '5V', min_v: 4.75, max_v: 5.25 }, current_ma: 60, builtin: [], adc_channels: 6, label: 'Arduino (owned)' },
  'ESP32-DEVKIT': { family: 'esp32', logic_v: 3.3, supply: { pin: 'VIN(5V)', min_v: 4.5, max_v: 5.5 }, current_ma: 260, builtin: ['bluetooth', 'wifi'], adc_channels: 6, label: 'ESP32 DevKit' },
  'PICO-W': { family: 'pico', logic_v: 3.3, supply: { pin: 'VSYS', min_v: 1.8, max_v: 5.5 }, current_ma: 120, builtin: ['wifi'], adc_channels: 3, label: 'Raspberry Pi Pico W' },
  'F411-BLACK-PILL': { family: 'stm32', logic_v: 3.3, supply: { pin: '5V', min_v: 4.75, max_v: 5.25 }, current_ma: 60, builtin: [], adc_channels: 8, label: 'STM32F411 Black Pill' },
  'PI-5-4GB': { family: 'linux', logic_v: 3.3, supply: { pin: '5V (USB-C)', min_v: 4.9, max_v: 5.25 }, current_ma: 3000, builtin: ['bluetooth', 'wifi'], adc_channels: 0, label: 'Raspberry Pi 5' },
  'ORIN-NANO-SUPER': { family: 'linux', logic_v: 3.3, supply: { pin: 'DC 19V', min_v: 9, max_v: 20 }, current_ma: 1400, builtin: ['wifi'], adc_channels: 0, label: 'Jetson Orin Nano' },
};

export interface DriverSpec {
  vm_min: number;
  vm_max: number;
  cont_a: number;
  peak_a: number;
  drop_v: number;
  channels: number;
  style: 'en_in' | 'pwm_in_stby' | 'in_in' | 'rpwm_lpwm' | 'pwm_dir';
  logic_vcc: boolean;
}

export const DRIVERS: Record<string, DriverSpec> = {
  L298N: { vm_min: 5, vm_max: 35, cont_a: 2, peak_a: 3, drop_v: 1.8, channels: 2, style: 'en_in', logic_vcc: false },
  TB6612FNG: { vm_min: 2.5, vm_max: 13.5, cont_a: 1.2, peak_a: 3.2, drop_v: 0.5, channels: 2, style: 'pwm_in_stby', logic_vcc: true },
  DRV8833: { vm_min: 2.7, vm_max: 10.8, cont_a: 1.5, peak_a: 2, drop_v: 0.4, channels: 2, style: 'in_in', logic_vcc: false },
  BTS7960: { vm_min: 5.5, vm_max: 27, cont_a: 15, peak_a: 43, drop_v: 0.2, channels: 1, style: 'rpwm_lpwm', logic_vcc: true },
  MDD10A: { vm_min: 5, vm_max: 25, cont_a: 10, peak_a: 30, drop_v: 0.2, channels: 2, style: 'pwm_dir', logic_vcc: false },
};

export interface MotorSpec {
  v_min: number;
  v_max: number;
  run_a: number;
  stall_a: number;
  brushless?: boolean;
}

export const MOTORS: Record<string, MotorSpec> = {
  'TT-1:48': { v_min: 3, v_max: 6, run_a: 0.2, stall_a: 1.0 },
  'N20-6V-200': { v_min: 3, v_max: 6, run_a: 0.1, stall_a: 0.75 },
  '37D-30': { v_min: 6, v_max: 12, run_a: 0.3, stall_a: 5.5 },
  '5203-ENCODER': { v_min: 6, v_max: 12, run_a: 0.5, stall_a: 9.2 },
  '5065-270KV': { v_min: 11, v_max: 30, run_a: 8, stall_a: 40, brushless: true },
};

export interface BatterySpec {
  nominal_v: number;
  min_v: number;
  max_v: number;
  max_a: number;
  capacity_mah: number;
}

export const BATTERIES: Record<string, BatterySpec> = {
  'AA-4x': { nominal_v: 6, min_v: 4.4, max_v: 6.4, max_a: 2, capacity_mah: 2000 },
  'BAT-18650-2S': { nominal_v: 7.4, min_v: 6.4, max_v: 8.4, max_a: 6, capacity_mah: 2000 },
  '2S-2200': { nominal_v: 7.4, min_v: 6.6, max_v: 8.4, max_a: 44, capacity_mah: 2200 },
  '3S-5200': { nominal_v: 11.1, min_v: 9.9, max_v: 12.6, max_a: 150, capacity_mah: 5200 },
  '6S-16000': { nominal_v: 22.2, min_v: 19.8, max_v: 25.2, max_a: 300, capacity_mah: 16000 },
  '2S-800': { nominal_v: 7.4, min_v: 6.6, max_v: 8.4, max_a: 20, capacity_mah: 800 },
  '3S-1500': { nominal_v: 11.1, min_v: 9.9, max_v: 12.6, max_a: 60, capacity_mah: 1500 },
  '4S-1500': { nominal_v: 14.8, min_v: 13.2, max_v: 16.8, max_a: 75, capacity_mah: 1500 },
  '6S-1300': { nominal_v: 22.2, min_v: 19.8, max_v: 25.2, max_a: 80, capacity_mah: 1300 },
  OWNED_BATTERY: { nominal_v: 7.4, min_v: 6.6, max_v: 8.4, max_a: 20, capacity_mah: 1500 },
};

export interface RegulatorSpec {
  out_v: number;
  max_a: number;
  min_in_v: number;
  max_in_v: number;
}

export const REGULATORS: Record<string, RegulatorSpec> = {
  'LM2596-5V': { out_v: 5, max_a: 3, min_in_v: 6.5, max_in_v: 40 },
  MP1584: { out_v: 5, max_a: 2.5, min_in_v: 6, max_in_v: 28 },
  'UBEC-5V-5A': { out_v: 5, max_a: 5, min_in_v: 5.5, max_in_v: 26 },
  'DC-DC-12V-10A': { out_v: 12, max_a: 10, min_in_v: 14, max_in_v: 40 },
};

export type Interface = 'analog' | 'digital' | 'i2c' | 'uart' | 'pwm' | 'csi' | 'usb' | 'spi' | 'none';

export interface PeripheralSpec {
  supply_v: [number, number];
  current_ma: number;
  /** Logic level the module drives on its outputs (null = follows its supply). */
  output_logic_v: number | null;
  /** Highest voltage its inputs tolerate (null = follows its supply). */
  input_max_v: number | null;
  iface: Interface;
  /** Signal pins the controller must provide. */
  signals: Array<{ name: string; kind: 'analog' | 'digital_in' | 'digital_out' | 'pwm' | 'uart_rx' | 'uart_tx' | 'i2c' }>;
  requires?: 'linux' | 'esp32';
}

const a = (n: number, prefix: string) =>
  Array.from({ length: n }, (_, i) => ({ name: `${prefix}${i + 1}`, kind: 'analog' as const }));
const d = (n: number, prefix: string) =>
  Array.from({ length: n }, (_, i) => ({ name: `${prefix}${i + 1}`, kind: 'digital_in' as const }));
const I2C = [{ name: 'SDA', kind: 'i2c' as const }, { name: 'SCL', kind: 'i2c' as const }];

export const PERIPHERALS: Record<string, PeripheralSpec> = {
  'HC-SR04': { supply_v: [4.5, 5.5], current_ma: 15, output_logic_v: 5, input_max_v: 5.5, iface: 'digital', signals: [{ name: 'TRIG', kind: 'digital_out' }, { name: 'ECHO', kind: 'digital_in' }] },
  VL53L0X: { supply_v: [2.6, 5.5], current_ma: 20, output_logic_v: 3.3, input_max_v: 5.5, iface: 'i2c', signals: I2C },
  'TF-LUNA': { supply_v: [3.7, 5.2], current_ma: 70, output_logic_v: 3.3, input_max_v: 3.3, iface: 'uart', signals: [{ name: 'TX', kind: 'uart_rx' }, { name: 'RX', kind: 'uart_tx' }] },
  'RPLIDAR-A1': { supply_v: [4.9, 5.5], current_ma: 600, output_logic_v: 3.3, input_max_v: 5, iface: 'uart', signals: [{ name: 'TX', kind: 'uart_rx' }, { name: 'RX', kind: 'uart_tx' }] },
  'TCRT5000-5CH': { supply_v: [3.3, 5.5], current_ma: 60, output_logic_v: null, input_max_v: null, iface: 'analog', signals: a(5, 'IR') },
  'QTR-8RC': { supply_v: [3.3, 5.5], current_ma: 100, output_logic_v: null, input_max_v: null, iface: 'digital', signals: d(8, 'IR') },
  'LINE-16CH': { supply_v: [4.5, 5.5], current_ma: 150, output_logic_v: 5, input_max_v: 5.5, iface: 'uart', signals: [{ name: 'TX', kind: 'uart_rx' }, { name: 'RX', kind: 'uart_tx' }] },
  'WALL-IR-4': { supply_v: [3.3, 5.5], current_ma: 80, output_logic_v: null, input_max_v: null, iface: 'analog', signals: a(4, 'WALL') },
  'WALL-TOF-8': { supply_v: [2.6, 5.5], current_ma: 160, output_logic_v: 3.3, input_max_v: 5.5, iface: 'i2c', signals: I2C },
  MPU6050: { supply_v: [3.3, 5.5], current_ma: 4, output_logic_v: 3.3, input_max_v: 5.5, iface: 'i2c', signals: I2C },
  MPU9250: { supply_v: [3.3, 5.5], current_ma: 4, output_logic_v: 3.3, input_max_v: 5.5, iface: 'i2c', signals: I2C },
  BNO085: { supply_v: [3.3, 5.5], current_ma: 15, output_logic_v: 3.3, input_max_v: 5.5, iface: 'i2c', signals: I2C },
  'ESP32-CAM': { supply_v: [4.8, 5.3], current_ma: 310, output_logic_v: 3.3, input_max_v: 3.3, iface: 'uart', signals: [{ name: 'U0T', kind: 'uart_rx' }, { name: 'U0R', kind: 'uart_tx' }] },
  'CAM-V3': { supply_v: [3.3, 3.3], current_ma: 250, output_logic_v: null, input_max_v: null, iface: 'csi', signals: [], requires: 'linux' },
  'OAK-D-LITE': { supply_v: [5, 5], current_ma: 900, output_logic_v: null, input_max_v: null, iface: 'usb', signals: [], requires: 'linux' },
  'FLAME-IR': { supply_v: [3.3, 5.5], current_ma: 15, output_logic_v: null, input_max_v: null, iface: 'analog', signals: [{ name: 'AO', kind: 'analog' }] },
  'FLAME-UV': { supply_v: [4.5, 5.5], current_ma: 40, output_logic_v: 5, input_max_v: 5.5, iface: 'analog', signals: a(5, 'FL') },
  'ENC-MAG': { supply_v: [3.3, 5.5], current_ma: 10, output_logic_v: null, input_max_v: null, iface: 'digital', signals: d(4, 'ENC') },
  'ENC-OPT-1000': { supply_v: [4.5, 5.5], current_ma: 40, output_logic_v: 5, input_max_v: 5.5, iface: 'digital', signals: d(4, 'ENC') },
  'HC-05': { supply_v: [3.6, 6], current_ma: 40, output_logic_v: 3.3, input_max_v: 3.3, iface: 'uart', signals: [{ name: 'TXD', kind: 'uart_rx' }, { name: 'RXD', kind: 'uart_tx' }] },
  'ESP-NOW': { supply_v: [0, 99], current_ma: 0, output_logic_v: null, input_max_v: null, iface: 'none', signals: [], requires: 'esp32' },
  'LORA-915': { supply_v: [3.3, 5.5], current_ma: 120, output_logic_v: 3.3, input_max_v: 5.5, iface: 'uart', signals: [{ name: 'TX', kind: 'uart_rx' }, { name: 'RX', kind: 'uart_tx' }] },
  NRF24L01: { supply_v: [1.9, 3.6], current_ma: 15, output_logic_v: 3.3, input_max_v: 5, iface: 'spi', signals: [{ name: 'CE', kind: 'digital_out' }, { name: 'CSN', kind: 'digital_out' }] },
  'PUMP-5V': { supply_v: [4.5, 6], current_ma: 450, output_logic_v: null, input_max_v: 5.5, iface: 'digital', signals: [{ name: 'MOSFET_IN', kind: 'digital_out' }] },
  'PUMP-12V': { supply_v: [10, 13], current_ma: 0, output_logic_v: null, input_max_v: 5.5, iface: 'digital', signals: [{ name: 'MOSFET_IN', kind: 'digital_out' }] },
  'PCA9685': { supply_v: [2.3, 5.5], current_ma: 10, output_logic_v: null, input_max_v: 5.5, iface: 'i2c', signals: I2C },
};

export interface ServoSpec {
  v_min: number;
  v_max: number;
  stall_a: number;
}

export const SERVOS: Record<string, ServoSpec> = {
  SG90: { v_min: 4.8, v_max: 6, stall_a: 0.65 },
  MG90S: { v_min: 4.8, v_max: 6, stall_a: 0.7 },
  MG996R: { v_min: 4.8, v_max: 7.2, stall_a: 2.5 },
  DS3218: { v_min: 5, v_max: 6.8, stall_a: 2.2 },
  ST3215: { v_min: 6, v_max: 12.6, stall_a: 2.7 },
};

export interface PinPools {
  pwm: string[];
  digital: string[];
  analog: string[];
  i2c: { sda: string; scl: string } | null;
  uart: { rx: string; tx: string; hardware: boolean } | null;
}

/** Usable pins per controller family, in the order the allocator hands them out. */
export function pinPools(family: ControllerFamily): PinPools {
  switch (family) {
    case 'avr':
      return {
        pwm: ['D5', 'D6', 'D9', 'D10', 'D3', 'D11'],
        digital: ['D7', 'D8', 'D4', 'D2', 'D12', 'D13', 'A2', 'A3'],
        analog: ['A0', 'A1', 'A2', 'A3', 'A6', 'A7'],
        i2c: { sda: 'A4', scl: 'A5' },
        uart: { rx: 'D2', tx: 'D3', hardware: false },
      };
    case 'esp32':
      return {
        pwm: ['GPIO25', 'GPIO26', 'GPIO27', 'GPIO14', 'GPIO32', 'GPIO33', 'GPIO18', 'GPIO19'],
        digital: ['GPIO23', 'GPIO13', 'GPIO4', 'GPIO5', 'GPIO15', 'GPIO12'],
        analog: ['GPIO36', 'GPIO39', 'GPIO34', 'GPIO35', 'GPIO32', 'GPIO33'],
        i2c: { sda: 'GPIO21', scl: 'GPIO22' },
        uart: { rx: 'GPIO16', tx: 'GPIO17', hardware: true },
      };
    case 'pico':
      return {
        pwm: ['GP2', 'GP3', 'GP6', 'GP7', 'GP10', 'GP11'],
        digital: ['GP12', 'GP13', 'GP14', 'GP15', 'GP16', 'GP17', 'GP18', 'GP19', 'GP20', 'GP21', 'GP22'],
        analog: ['GP26', 'GP27', 'GP28'],
        i2c: { sda: 'GP8', scl: 'GP9' },
        uart: { rx: 'GP5', tx: 'GP4', hardware: true },
      };
    case 'stm32':
      return {
        pwm: ['PA8', 'PA9', 'PA10', 'PA15', 'PB3', 'PB4'],
        digital: ['PB12', 'PB13', 'PB14', 'PB15', 'PB0', 'PB1', 'PB5', 'PB10'],
        analog: ['PA0', 'PA1', 'PA4', 'PA5', 'PA6', 'PA7'],
        i2c: { sda: 'PB7', scl: 'PB6' },
        uart: { rx: 'PA3', tx: 'PA2', hardware: true },
      };
    case 'fc':
      return { pwm: ['M1', 'M2', 'M3', 'M4'], digital: [], analog: [], i2c: null, uart: { rx: 'RX2', tx: 'TX2', hardware: true } };
    case 'linux':
      return {
        pwm: ['GPIO12', 'GPIO13', 'GPIO18', 'GPIO19'],
        digital: ['GPIO5', 'GPIO6', 'GPIO16', 'GPIO20', 'GPIO21', 'GPIO26', 'GPIO23', 'GPIO24', 'GPIO17', 'GPIO27'],
        analog: [],
        i2c: { sda: 'GPIO2', scl: 'GPIO3' },
        uart: { rx: 'GPIO15', tx: 'GPIO14', hardware: true },
      };
  }
}

/** Parse a voltage figure like "7.4 V" or "5–35 V" into numbers. */
export function parseVolts(text: unknown): number[] {
  return String(text ?? '')
    .replace(',', '.')
    .match(/\d+(?:\.\d+)?/g)
    ?.map(Number) ?? [];
}

// ---------------------------------------------------------------------------
// Multirotor parts
// ---------------------------------------------------------------------------

export type DroneClass = 'micro' | '5in' | '7in' | '450';

export const DRONE_MOTORS: Record<string, { cls: DroneClass; cells: [number, number]; max_a: number }> = {
  '1104-7500KV': { cls: 'micro', cells: [1, 2], max_a: 6 },
  '2205-2300KV': { cls: '5in', cells: [3, 4], max_a: 25 },
  '2306-2400KV': { cls: '5in', cells: [4, 4], max_a: 35 },
  '2806-1300KV': { cls: '7in', cells: [6, 6], max_a: 40 },
};

export const DRONE_FRAMES: Record<string, { cls: DroneClass; max_prop_in: number }> = {
  'FRAME-180': { cls: 'micro', max_prop_in: 3 },
  'FRAME-450': { cls: '450', max_prop_in: 10 },
  'FRAME-5IN': { cls: '5in', max_prop_in: 5 },
  'FRAME-7IN': { cls: '7in', max_prop_in: 7 },
};

export const FRAME_FOR_CLASS: Record<DroneClass, string> = { micro: 'FRAME-180', '5in': 'FRAME-5IN', '7in': 'FRAME-7IN', '450': 'FRAME-450' };

export const DRONE_PROPS: Record<string, number> = { 'PROP-3IN': 3, 'PROP-5IN': 5, 'PROP-1045': 10, 'PROP-CARBON-3B': 9 };

export const DRONE_ESCS: Record<string, { cells: [number, number]; per_channel_a: number }> = {
  'ESC-4IN1-20A': { cells: [2, 3], per_channel_a: 20 },
  'ESC-4IN1-45A': { cells: [3, 6], per_channel_a: 45 },
  'ESC-4IN1-60A': { cells: [3, 6], per_channel_a: 60 },
  'ESC-20A': { cells: [2, 3], per_channel_a: 20 },
  'ESC-30A': { cells: [2, 4], per_channel_a: 30 },
};

export function cellsOf(batteryModel: string): number | null {
  const m = batteryModel.match(/^(\d)S-/);
  return m ? Number(m[1]) : batteryModel === 'BAT-18650-2S' ? 2 : null;
}
