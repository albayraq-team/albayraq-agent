// Starter-code generator. Produces one firmware file whose pin constants come
// straight from the agent's wiring, so the code and the schematic never drift.

import type { RobotType } from '../src/types.ts';
import { DRIVERS } from './specs.ts';
import type { QuoteItem, Wiring } from './engine.ts';
import { deviceCode } from './devicecode.ts';

export interface CodeFile {
  filename: string;
  language: 'cpp' | 'python';
  content: string;
  libraries: string[];
  upload_steps: string[];
  toolchain?: import('./libraries.ts').Toolchain;
}

function pinLiteral(pin: string, family: Wiring['family']): string {
  if (family === 'avr') return pin.startsWith('A') ? pin : pin.replace(/^D/, '');
  if (family === 'esp32') return pin.replace(/^GPIO/, '');
  if (family === 'pico') return pin.replace(/^GP/, '');
  if (family === 'linux') return pin.replace(/^GPIO/, '');
  return pin; // stm32duino accepts PA8-style names
}

function slug(name: string): string {
  return name.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'albayraq_robot';
}

function sensorPins(wiring: Wiring, prefix: string): string[] {
  return Object.entries(wiring.pin_map)
    .filter(([k]) => k.startsWith(prefix))
    .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
    .map(([, v]) => v);
}

function motorBlock(wiring: Wiring, driverModel: string | undefined): { decls: string; setup: string; fn: string } {
  const f = wiring.family;
  const P = (k: string) => (wiring.pin_map[k] ? pinLiteral(wiring.pin_map[k], f) : null);
  const style = driverModel ? DRIVERS[driverModel]?.style : undefined;
  const maxPwm = Math.round((255 * wiring.max_motor_pwm_percent) / 100);
  const head = `// Motor speed cap: ${wiring.max_motor_pwm_percent}% (keeps the motors within their voltage rating)\nconst int MAX_PWM = ${maxPwm};\n`;

  if (style === 'in_in') {
    return {
      decls: `${head}const int LEFT_IN1 = ${P('LEFT_IN1')};\nconst int LEFT_IN2 = ${P('LEFT_IN2')};\nconst int RIGHT_IN1 = ${P('RIGHT_IN1')};\nconst int RIGHT_IN2 = ${P('RIGHT_IN2')};\n`,
      setup: `  pinMode(LEFT_IN1, OUTPUT); pinMode(LEFT_IN2, OUTPUT);\n  pinMode(RIGHT_IN1, OUTPUT); pinMode(RIGHT_IN2, OUTPUT);\n`,
      fn: `void setSide(int in1, int in2, int speed) {\n  speed = constrain(speed, -MAX_PWM, MAX_PWM);\n  if (speed >= 0) { analogWrite(in1, speed); analogWrite(in2, 0); }\n  else { analogWrite(in1, 0); analogWrite(in2, -speed); }\n}\n\nvoid drive(int left, int right) {\n  setSide(LEFT_IN1, LEFT_IN2, left);\n  setSide(RIGHT_IN1, RIGHT_IN2, right);\n}\n`,
    };
  }
  if (style === 'rpwm_lpwm') {
    return {
      decls: `${head}const int LEFT_RPWM = ${P('LEFT_RPWM')};\nconst int LEFT_LPWM = ${P('LEFT_LPWM')};\nconst int RIGHT_RPWM = ${P('RIGHT_RPWM')};\nconst int RIGHT_LPWM = ${P('RIGHT_LPWM')};\n`,
      setup: `  pinMode(LEFT_RPWM, OUTPUT); pinMode(LEFT_LPWM, OUTPUT);\n  pinMode(RIGHT_RPWM, OUTPUT); pinMode(RIGHT_LPWM, OUTPUT);\n`,
      fn: `void setSide(int r, int l, int speed) {\n  speed = constrain(speed, -MAX_PWM, MAX_PWM);\n  analogWrite(r, speed > 0 ? speed : 0);\n  analogWrite(l, speed < 0 ? -speed : 0);\n}\n\nvoid drive(int left, int right) {\n  setSide(LEFT_RPWM, LEFT_LPWM, left);\n  setSide(RIGHT_RPWM, RIGHT_LPWM, right);\n}\n`,
    };
  }
  if (style === 'pwm_dir') {
    return {
      decls: `${head}const int LEFT_PWM = ${P('LEFT_PWM')};\nconst int LEFT_DIR = ${P('LEFT_DIR')};\nconst int RIGHT_PWM = ${P('RIGHT_PWM')};\nconst int RIGHT_DIR = ${P('RIGHT_DIR')};\n`,
      setup: `  pinMode(LEFT_PWM, OUTPUT); pinMode(LEFT_DIR, OUTPUT);\n  pinMode(RIGHT_PWM, OUTPUT); pinMode(RIGHT_DIR, OUTPUT);\n`,
      fn: `void setSide(int pwm, int dir, int speed) {\n  speed = constrain(speed, -MAX_PWM, MAX_PWM);\n  digitalWrite(dir, speed >= 0 ? HIGH : LOW);\n  analogWrite(pwm, abs(speed));\n}\n\nvoid drive(int left, int right) {\n  setSide(LEFT_PWM, LEFT_DIR, left);\n  setSide(RIGHT_PWM, RIGHT_DIR, right);\n}\n`,
    };
  }
  // en_in (L298N) and pwm_in_stby (TB6612FNG) share the PWM + IN1/IN2 pattern.
  const stby = P('DRV_STBY');
  return {
    decls: `${head}const int LEFT_PWM = ${P('LEFT_PWM')};\nconst int LEFT_IN1 = ${P('LEFT_IN1')};\nconst int LEFT_IN2 = ${P('LEFT_IN2')};\nconst int RIGHT_PWM = ${P('RIGHT_PWM')};\nconst int RIGHT_IN1 = ${P('RIGHT_IN1')};\nconst int RIGHT_IN2 = ${P('RIGHT_IN2')};\n${stby ? `const int DRV_STBY = ${stby};\n` : ''}`,
    setup: `  pinMode(LEFT_PWM, OUTPUT); pinMode(LEFT_IN1, OUTPUT); pinMode(LEFT_IN2, OUTPUT);\n  pinMode(RIGHT_PWM, OUTPUT); pinMode(RIGHT_IN1, OUTPUT); pinMode(RIGHT_IN2, OUTPUT);\n${stby ? '  pinMode(DRV_STBY, OUTPUT); digitalWrite(DRV_STBY, HIGH);\n' : ''}`,
    fn: `void setSide(int pwm, int in1, int in2, int speed) {\n  speed = constrain(speed, -MAX_PWM, MAX_PWM);\n  digitalWrite(in1, speed > 0 ? HIGH : LOW);\n  digitalWrite(in2, speed < 0 ? HIGH : LOW);\n  analogWrite(pwm, abs(speed));\n}\n\nvoid drive(int left, int right) {\n  setSide(LEFT_PWM, LEFT_IN1, LEFT_IN2, left);\n  setSide(RIGHT_PWM, RIGHT_IN1, RIGHT_IN2, right);\n}\n`,
  };
}

function distanceBlock(items: QuoteItem[], wiring: Wiring): { includes: string; decls: string; setup: string; fn: string; libs: string[] } {
  const f = wiring.family;
  const sensor = items.find((i) => i.role === 'distance_sensor');
  if (sensor?.model === 'HC-SR04' && wiring.pin_map.DISTANCE_SENSOR_TRIG) {
    return {
      includes: '',
      decls: `const int TRIG_PIN = ${pinLiteral(wiring.pin_map.DISTANCE_SENSOR_TRIG, f)};\nconst int ECHO_PIN = ${pinLiteral(wiring.pin_map.DISTANCE_SENSOR_ECHO, f)};\n`,
      setup: '  pinMode(TRIG_PIN, OUTPUT);\n  pinMode(ECHO_PIN, INPUT);\n',
      fn: `// HC-SR04 distance in cm; returns 400 when nothing is in range.\nfloat readDistanceCm() {\n  digitalWrite(TRIG_PIN, LOW);\n  delayMicroseconds(2);\n  digitalWrite(TRIG_PIN, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(TRIG_PIN, LOW);\n  unsigned long us = pulseIn(ECHO_PIN, HIGH, 25000UL);\n  return us == 0 ? 400.0 : us / 58.0;\n}\n`,
      libs: [],
    };
  }
  if (sensor && ['VL53L0X'].includes(sensor.model)) {
    return {
      includes: '#include <Wire.h>\n#include <Adafruit_VL53L0X.h>\n',
      decls: 'Adafruit_VL53L0X tof;\n',
      setup: '  Wire.begin();\n  if (!tof.begin()) Serial.println("VL53L0X not found - check SDA/SCL");\n',
      fn: `float readDistanceCm() {\n  VL53L0X_RangingMeasurementData_t m;\n  tof.rangingTest(&m, false);\n  return m.RangeStatus == 4 ? 400.0 : m.RangeMilliMeter / 10.0;\n}\n`,
      libs: ['Adafruit_VL53L0X', 'Wire (built in)'],
    };
  }
  return {
    includes: '',
    decls: '',
    setup: '',
    fn: `// TODO: read your ${sensor?.name ?? 'distance sensor'} here (see its datasheet).\nfloat readDistanceCm() { return 400.0; }\n`,
    libs: [],
  };
}

function linePins(wiring: Wiring, prefix: string): { decls: string; analog: boolean; count: number } {
  const pins = sensorPins(wiring, prefix);
  const analog = pins.every((p) => /^(A\d|GPIO3[2-9]|GP2[6-8]|PA[0-7])$/.test(p));
  return {
    decls: `const int SENSOR_COUNT = ${pins.length};\nconst int SENSOR_PINS[SENSOR_COUNT] = {${pins.map((p) => pinLiteral(p, wiring.family)).join(', ')}};\n`,
    analog,
    count: pins.length,
  };
}

function behaviour(type: RobotType, items: QuoteItem[], wiring: Wiring) {
  const dist = distanceBlock(items, wiring);
  const f = wiring.family;

  if (type === 'line_follower' || type === 'sumo_robot') {
    const line = linePins(wiring, 'LINE_SENSOR_');
    const qtr = items.some((i) => i.model === 'QTR-8RC');
    const read = qtr
      ? `// QTR-8RC needs RC timing, so it is read through the Pololu QTRSensors library.\nuint16_t qtrValues[SENSOR_COUNT];\nbool onLine(int i) { return qtrValues[i] > 600; }\nvoid readSensors() { qtr.read(qtrValues); }`
      : line.analog
        ? `void readSensors() {}\nbool onLine(int i) { return analogRead(SENSOR_PINS[i]) > LINE_THRESHOLD; }`
        : `void readSensors() {}\nbool onLine(int i) { return digitalRead(SENSOR_PINS[i]) == (LINE_ACTIVE_LOW ? LOW : HIGH); }`;
    const qtrDecl = qtr ? 'QTRSensors qtr;\n' : '';
    const qtrSetup = qtr
      ? '  qtr.setTypeRC();\n  { const uint8_t pins[] = {' + sensorPins(wiring, 'LINE_SENSOR_').map((p) => pinLiteral(p, f)).join(', ') + '}; qtr.setSensorPins(pins, SENSOR_COUNT); }\n'
      : line.analog
        ? ''
        : '  for (int i = 0; i < SENSOR_COUNT; i++) pinMode(SENSOR_PINS[i], INPUT);\n';
    const libs = qtr ? ['QTRSensors (Pololu)'] : [];
    if (type === 'sumo_robot') {
      return {
        includes: `${qtr ? '#include <QTRSensors.h>\n' : ''}${dist.includes}`,
        decls: `${line.decls}${qtrDecl}const int LINE_THRESHOLD = ${f === 'avr' ? 600 : 2500}; // calibrate on the ring edge\nconst bool LINE_ACTIVE_LOW = true;\n${dist.decls}const float ATTACK_CM = 45.0;\n`,
        setup: `${qtrSetup}${dist.setup}  delay(5000); // most sumo rules require a 5 s start delay\n`,
        fns: `${read}\n\n${dist.fn}`,
        loop: `  readSensors();\n  // Edge first: never leave the ring.\n  if (onLine(0) || onLine(SENSOR_COUNT - 1)) {\n    drive(-MAX_PWM, -MAX_PWM); delay(250);\n    drive(MAX_PWM, -MAX_PWM); delay(300);\n    return;\n  }\n  float d = readDistanceCm();\n  if (d < ATTACK_CM) drive(MAX_PWM, MAX_PWM);      // push\n  else drive(MAX_PWM / 2, -MAX_PWM / 2);           // search spin\n  delay(10);\n`,
        libs: [...libs, ...dist.libs],
      };
    }
    return {
      includes: qtr ? '#include <QTRSensors.h>\n' : '',
      decls: `${line.decls}${qtrDecl}const int LINE_THRESHOLD = ${f === 'avr' ? 600 : 2500}; // calibrate: print analogRead on black and white\nconst bool LINE_ACTIVE_LOW = true;            // most IR modules pull D0 LOW on black\nconst int BASE_SPEED = MAX_PWM * 6 / 10;\nconst float KP = 0.08, KD = 0.25;\nint lastError = 0;\n`,
      setup: qtrSetup,
      fns: `${read}\n\n// Weighted line position: 0 = centred, negative = line is to the left.\nint linePosition(bool &seen) {\n  long sum = 0; int hits = 0;\n  for (int i = 0; i < SENSOR_COUNT; i++) {\n    if (onLine(i)) { sum += (i * 1000L) - (SENSOR_COUNT - 1) * 500L; hits++; }\n  }\n  seen = hits > 0;\n  return hits ? sum / hits : lastError;\n}\n`,
      loop: `  readSensors();\n  bool seen;\n  int error = linePosition(seen);\n  if (!seen) {                       // track lost: spin toward the last side\n    drive(lastError < 0 ? -BASE_SPEED : BASE_SPEED, lastError < 0 ? BASE_SPEED : -BASE_SPEED);\n    return;\n  }\n  int correction = KP * error + KD * (error - lastError);\n  lastError = error;\n  drive(BASE_SPEED + correction, BASE_SPEED - correction);\n  delay(5);\n`,
      libs,
    };
  }

  if (type === 'rc_car') {
    const builtin = f === 'esp32';
    const avrSoft = f === 'avr';
    const rx = wiring.pin_map.UART_RX ? pinLiteral(wiring.pin_map.UART_RX, f) : '2';
    const tx = wiring.pin_map.UART_TX ? pinLiteral(wiring.pin_map.UART_TX, f) : '3';
    const port = builtin ? 'SerialBT' : avrSoft ? 'bt' : f === 'pico' ? 'Serial2' : 'Serial2';
    return {
      includes: builtin ? '#include <BluetoothSerial.h>\n' : avrSoft ? '#include <SoftwareSerial.h>\n' : '',
      decls: `${builtin ? 'BluetoothSerial SerialBT;\n' : avrSoft ? `SoftwareSerial bt(${rx}, ${tx}); // RX, TX (HC-05 TXD -> ${rx}, divider -> HC-05 RXD)\n` : ''}const unsigned long FAILSAFE_MS = 700;  // stop if the phone goes quiet\nunsigned long lastCommand = 0;\nint speedPwm = MAX_PWM * 7 / 10;\n`,
      setup: builtin
        ? '  SerialBT.begin("Albayraq-Car");      // pair from the phone, no PIN needed\n'
        : avrSoft
          ? '  bt.begin(9600);                     // HC-05 default baud\n'
          : f === 'pico'
            ? `  Serial2.setRX(${rx}); Serial2.setTX(${tx});\n  Serial2.begin(9600);\n`
            : '  Serial2.begin(9600);\n',
      fns: `// Commands match common "Bluetooth RC Car" phone apps:\n// F B L R = drive, S = stop, 0-9 = speed, q = full speed.\nvoid handle(char c) {\n  lastCommand = millis();\n  if (c >= '0' && c <= '9') { speedPwm = map(c - '0', 0, 9, MAX_PWM / 4, MAX_PWM); return; }\n  if (c == 'q') { speedPwm = MAX_PWM; return; }\n  switch (c) {\n    case 'F': drive(speedPwm, speedPwm); break;\n    case 'B': drive(-speedPwm, -speedPwm); break;\n    case 'L': drive(-speedPwm, speedPwm); break;\n    case 'R': drive(speedPwm, -speedPwm); break;\n    case 'G': drive(speedPwm / 3, speedPwm); break;   // forward-left\n    case 'I': drive(speedPwm, speedPwm / 3); break;   // forward-right\n    default: drive(0, 0);\n  }\n}\n`,
      loop: `  while (${port}.available()) handle((char)${port}.read());\n  if (millis() - lastCommand > FAILSAFE_MS) drive(0, 0);\n`,
      libs: builtin ? ['BluetoothSerial (ESP32 core)'] : avrSoft ? ['SoftwareSerial (built in)'] : [],
    };
  }

  if (type === 'maze_solver') {
    const walls = sensorPins(wiring, 'WALL_SENSOR_');
    return {
      includes: '',
      decls: `const int WALL_LEFT = ${pinLiteral(walls[0] ?? 'A0', f)};\nconst int WALL_FRONT = ${pinLiteral(walls[1] ?? 'A1', f)};\nconst int WALL_RIGHT = ${pinLiteral(walls[2] ?? 'A2', f)};\nconst int WALL_NEAR = ${f === 'avr' ? 450 : 1800}; // calibrate against your maze walls\n`,
      setup: '',
      fns: 'bool wall(int pin) { return analogRead(pin) > WALL_NEAR; }\n',
      loop: `  // Left-hand rule: keep a wall on the left.\n  if (!wall(WALL_LEFT)) { drive(MAX_PWM / 3, MAX_PWM * 2 / 3); }\n  else if (!wall(WALL_FRONT)) { drive(MAX_PWM / 2, MAX_PWM / 2); }\n  else { drive(MAX_PWM / 2, -MAX_PWM / 2); }\n  delay(10);\n`,
      libs: [],
    };
  }

  if (type === 'fire_fighter') {
    const flames = sensorPins(wiring, 'FLAME_SENSOR_');
    return {
      includes: dist.includes,
      decls: `const int FLAME_PIN = ${pinLiteral(flames[0] ?? 'A0', f)};\nconst int FLAME_NEAR = ${f === 'avr' ? 300 : 1200}; // lower reading = stronger flame on most IR modules\n${dist.decls}`,
      setup: dist.setup,
      fns: dist.fn,
      loop: `  int flame = analogRead(FLAME_PIN);\n  if (flame < FLAME_NEAR) {\n    drive(0, 0);\n    Serial.println("Flame detected - trigger the pump/fan here (MOSFET + flyback diode)");\n  } else if (readDistanceCm() < 20) {\n    drive(MAX_PWM / 2, -MAX_PWM / 2);\n  } else {\n    drive(MAX_PWM / 2, MAX_PWM / 2);\n  }\n  delay(20);\n`,
      libs: dist.libs,
    };
  }

  // Obstacle avoider and the generic wheeled default.
  const servo = items.find((i) => i.role === 'servo') && wiring.pin_map.SERVO1;
  const servoLib = f === 'esp32' ? 'ESP32Servo' : 'Servo';
  return {
    includes: `${dist.includes}${servo ? `#include <${servoLib}.h>\n` : ''}`,
    decls: `${dist.decls}const float STOP_CM = 20.0;\n${servo ? `Servo scanner;\nconst int SCAN_SERVO_PIN = ${pinLiteral(wiring.pin_map.SERVO1, f)};\n` : ''}`,
    setup: `${dist.setup}${servo ? '  scanner.attach(SCAN_SERVO_PIN);\n  scanner.write(90);\n' : ''}`,
    fns: `${dist.fn}${servo ? `\nfloat lookAt(int angle) { scanner.write(angle); delay(250); return readDistanceCm(); }\n` : ''}`,
    loop: servo
      ? `  if (readDistanceCm() > STOP_CM) { drive(MAX_PWM * 7 / 10, MAX_PWM * 7 / 10); delay(30); return; }\n  drive(0, 0);\n  float left = lookAt(160), right = lookAt(20);\n  scanner.write(90);\n  drive(-MAX_PWM / 2, -MAX_PWM / 2); delay(250);\n  if (left > right) drive(-MAX_PWM / 2, MAX_PWM / 2); else drive(MAX_PWM / 2, -MAX_PWM / 2);\n  delay(350);\n`
      : `  float d = readDistanceCm();\n  if (d < STOP_CM) {\n    drive(-MAX_PWM / 2, -MAX_PWM / 2); delay(250);\n    drive(MAX_PWM / 2, -MAX_PWM / 2); delay(350);\n  } else {\n    drive(MAX_PWM * 7 / 10, MAX_PWM * 7 / 10);\n  }\n  delay(30);\n`,
    libs: [...dist.libs, ...(servo ? [servoLib] : [])],
  };
}

function pythonForLinux(robotName: string, type: RobotType, wiring: Wiring): CodeFile {
  const P = (k: string, fallback: string) => pinLiteral(wiring.pin_map[k] ?? fallback, 'linux');
  const content = `#!/usr/bin/env python3
"""Starter control script for ${robotName} (${type}) generated by Albayraq.
Pins are BCM numbers and match the exported wiring schematic."""
from time import sleep
from gpiozero import Motor, DistanceSensor

left = Motor(forward=${P('LEFT_IN1', 'GPIO5')}, backward=${P('LEFT_IN2', 'GPIO6')}, enable=${P('LEFT_PWM', 'GPIO12')})
right = Motor(forward=${P('RIGHT_IN1', 'GPIO16')}, backward=${P('RIGHT_IN2', 'GPIO20')}, enable=${P('RIGHT_PWM', 'GPIO13')})
MAX = ${(wiring.max_motor_pwm_percent / 100).toFixed(2)}

try:
    sensor = DistanceSensor(echo=${P('DISTANCE_SENSOR_ECHO', 'GPIO24')}, trigger=${P('DISTANCE_SENSOR_TRIG', 'GPIO23')})
except Exception:
    sensor = None


def drive(l: float, r: float) -> None:
    for motor, v in ((left, l), (right, r)):
        v = max(-MAX, min(MAX, v))
        motor.forward(v) if v >= 0 else motor.backward(-v)


while True:
    if sensor and sensor.distance < 0.2:
        drive(-0.5, -0.5); sleep(0.25)
        drive(0.5, -0.5); sleep(0.35)
    else:
        drive(0.6, 0.6)
    sleep(0.03)
`;
  return {
    filename: `${slug(robotName)}.py`,
    language: 'python',
    content,
    libraries: ['gpiozero'],
    upload_steps: ['Copy the script to the Pi', 'Run: python3 ' + `${slug(robotName)}.py`],
  };
}

function betaflightSetup(robotName: string, items: QuoteItem[]): CodeFile {
  const battery = items.find((i) => i.role === 'battery');
  const cells = battery?.model.match(/^(\d)S/)?.[1] ?? '4';
  const content = `# ${robotName} — Betaflight setup generated by Albayraq
# Paste into Betaflight Configurator → CLI, then type "save".
# Props OFF until motor order and direction are verified.

# Receiver: ExpressLRS on UART2 (CRSF)
serial 1 64 115200 57600 0 115200
set serialrx_provider = CRSF
feature RX_SERIAL

# ESC protocol
set motor_pwm_protocol = DSHOT600
set dshot_bidir = ON

# Battery: ${cells}S
set vbat_min_cell_voltage = 330
set vbat_warning_cell_voltage = 350
set vbat_max_cell_voltage = 430

# Safety
set small_angle = 25
set failsafe_procedure = DROP

save
`;
  return {
    filename: `${slug(robotName)}-betaflight.txt`,
    language: 'cpp',
    content,
    libraries: ['Betaflight 4.5+'],
    upload_steps: [
      'Flash Betaflight 4.5+ to the flight controller with Betaflight Configurator',
      'Open the CLI tab, paste this file, press Enter',
      'Bind the ExpressLRS receiver, then check Receiver and Motors tabs with props off',
    ],
  };
}

function armCode(robotName: string, items: QuoteItem[], wiring: Wiring): CodeFile {
  const servo = items.find((i) => i.role === 'servo');
  const joints = servo?.quantity ?? 4;
  const viaPca = items.some((i) => i.model === 'PCA9685');
  const f = wiring.family;
  const pins = Object.entries(wiring.pin_map)
    .filter(([k]) => k.startsWith('SERVO'))
    .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
    .map(([, v]) => pinLiteral(v, f));
  const lib = f === 'esp32' ? 'ESP32Servo' : 'Servo';
  const content = viaPca
    ? `/*
 * ${robotName} — starter firmware generated by Albayraq
 * ${joints} servos on a PCA9685 (I2C ${wiring.pin_map.I2C_SDA}/${wiring.pin_map.I2C_SCL}).
 * Serial commands: "J<joint> <angle>"  e.g.  J0 90   ·   "HOME" returns all joints to 90°.
 */
#include <Wire.h>
#include <Adafruit_PWMServoDriver.h>

Adafruit_PWMServoDriver pca = Adafruit_PWMServoDriver(0x40);
const int JOINTS = ${joints};
const int SERVO_MIN = 110;   // pulse for 0°   (calibrate per servo)
const int SERVO_MAX = 500;   // pulse for 180°
int angles[JOINTS];

void setJoint(int j, int angle) {
  angle = constrain(angle, 0, 180);
  // Move gradually to keep current spikes on the 5 V rail low.
  int step = angle > angles[j] ? 1 : -1;
  while (angles[j] != angle) {
    angles[j] += step;
    pca.setPWM(j, 0, map(angles[j], 0, 180, SERVO_MIN, SERVO_MAX));
    delay(8);
  }
}

void setup() {
  Serial.begin(115200);
  Wire.begin();
  pca.begin();
  pca.setPWMFreq(50);
  for (int j = 0; j < JOINTS; j++) { angles[j] = 90; pca.setPWM(j, 0, map(90, 0, 180, SERVO_MIN, SERVO_MAX)); }
  Serial.println("${robotName} ready: J<joint> <angle>");
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (line == "HOME") { for (int j = 0; j < JOINTS; j++) setJoint(j, 90); return; }
  if (line.startsWith("J")) {
    int space = line.indexOf(' ');
    int j = line.substring(1, space).toInt();
    int a = line.substring(space + 1).toInt();
    if (j >= 0 && j < JOINTS) setJoint(j, a);
  }
}
`
    : `/*
 * ${robotName} — starter firmware generated by Albayraq
 * Serial commands: "J<joint> <angle>"  e.g.  J0 90
 */
#include <${lib}.h>
const int JOINTS = ${pins.length};
const int PINS[JOINTS] = {${pins.join(', ')}};
Servo joints[JOINTS];

void setup() {
  Serial.begin(115200);
  for (int j = 0; j < JOINTS; j++) { joints[j].attach(PINS[j]); joints[j].write(90); }
}

void loop() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  int space = line.indexOf(' ');
  int j = line.substring(1, space).toInt();
  int a = constrain(line.substring(space + 1).toInt(), 0, 180);
  if (j >= 0 && j < JOINTS) joints[j].write(a);
}
`;
  return {
    filename: `${slug(robotName)}.ino`,
    language: 'cpp',
    content,
    libraries: viaPca ? ['Adafruit PWM Servo Driver', 'Wire (built in)'] : [lib],
    upload_steps: ['Arduino IDE → select your board and port', `Library Manager → install ${viaPca ? 'Adafruit PWM Servo Driver' : lib}`, 'Upload, open Serial Monitor at 115200, send J0 90'],
  };
}

export function generateCode(robotName: string, type: RobotType, items: QuoteItem[], wiring: Wiring | null, features: string[] = []): CodeFile | null {
  if (!wiring) return null;
  if (wiring.family === 'fc') return betaflightSetup(robotName, items);
  if (type === 'smart_device' && wiring.family !== 'linux') return deviceCode(robotName, items, wiring, features);
  if (!items.some((i) => i.role === 'motor_driver') && items.some((i) => i.role === 'servo') && wiring.family !== 'linux') {
    return armCode(robotName, items, wiring);
  }
  if (wiring.family === 'linux') return pythonForLinux(robotName, type, wiring);
  const driverItem = items.find((i) => i.role === 'motor_driver');
  if (!driverItem) {
    return {
      filename: `${slug(robotName)}.ino`,
      language: 'cpp',
      content: `// ${robotName}: no wheeled drive in this design.\n// Pin map from the Albayraq wiring:\n${Object.entries(wiring.pin_map).map(([k, v]) => `//   ${k} -> ${v}`).join('\n')}\n\nvoid setup() { Serial.begin(115200); }\nvoid loop() { delay(1000); }\n`,
      libraries: [],
      upload_steps: ['Open in Arduino IDE', 'Select your board and port', 'Upload'],
    };
  }
  const motors = motorBlock(wiring, driverItem.model);
  const b = behaviour(type, items, wiring);
  const board = {
    avr: 'Arduino Nano / Uno (Board: "Arduino Nano", Processor: ATmega328P)',
    esp32: 'ESP32 Dev Module (ESP32 Arduino core 3.x)',
    pico: 'Raspberry Pi Pico W (Earle Philhower arduino-pico core)',
    stm32: 'Generic STM32F4 / BlackPill F411CE (STM32duino core)',
    linux: '',
    fc: '',
  }[wiring.family];

  // Optional pump (watering / fire-fighting): driven through a MOSFET module.
  const pumpKey = Object.keys(wiring.pin_map).find((k) => k.startsWith('PUMP'));
  if (pumpKey) {
    b.decls += `const int PUMP_PIN = ${pinLiteral(wiring.pin_map[pumpKey], wiring.family)}; // MOSFET module input\n`;
    b.setup += '  pinMode(PUMP_PIN, OUTPUT);\n  digitalWrite(PUMP_PIN, LOW);\n';
    b.fns += `\n// Run the pump for a fixed time (watering a pot, or spraying a flame).\nvoid pumpFor(unsigned long ms) {\n  digitalWrite(PUMP_PIN, HIGH);\n  delay(ms);\n  digitalWrite(PUMP_PIN, LOW);\n}\n`;
    b.loop = `  // Send "W" over USB serial to water for 2 seconds.\n  if (Serial.available() && Serial.read() == 'W') pumpFor(2000);\n${b.loop}`;
  }
  const content = `/*
 * ${robotName} — starter firmware generated by Albayraq
 * Robot type: ${type.replace(/_/g, ' ')}
 * Board: ${board}
 * Pins below match the exported wiring schematic exactly.
 * This is a starting point: calibrate thresholds on the real robot.${items.some((i) => i.unverified) ? `\n *\n * Parts outside the verified catalog (check their datasheets):\n${items.filter((i) => i.unverified).map((i) => ` *   - ${i.name}: ${i.spec_guess ? `${i.spec_guess.iface.toUpperCase()}, pins ${Object.entries(wiring.pin_map).filter(([k]) => k.startsWith(i.model.replace(/[^A-Za-z0-9]/g, '_').toUpperCase())).map(([k, v]) => `${k}=${v}`).join(', ') || 'shared bus'}` : 'not wired'}`).join('\n')}` : ''}
 */
${b.includes}
// ---- Drive ----
${motors.decls}
// ---- Sensors & behaviour ----
${b.decls}
${motors.fn}
${b.fns}
void setup() {
  Serial.begin(115200);
${motors.setup}${b.setup}  drive(0, 0);
  Serial.println("${robotName} ready");
}

void loop() {
${b.loop}}
`;
  return {
    filename: `${slug(robotName)}.ino`,
    language: 'cpp',
    content,
    libraries: b.libs,
    upload_steps: [
      `Arduino IDE → Tools → Board: ${board}`,
      ...(b.libs.length ? [`Library Manager → install: ${b.libs.join(', ')}`] : []),
      'Disconnect the motor battery, plug in USB, upload',
      'Reconnect the battery with the wheels off the table for the first test',
    ],
  };
}
