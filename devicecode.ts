// Firmware for electronics projects (smart_device): one Arduino sketch built
// from a snippet per module. Pins come from the agent's wiring, so the code
// and the schematic always agree. The sketch reads every sensor, shows the
// readings (Serial, screen, phone page), and applies simple rules that tie
// sensors to outputs: hazard → alarmOn, dry soil → pump, right card or finger →
// unlock, hot → fan, dark → light.

import type { QuoteItem, Wiring } from './engine.ts';
import { PERIPHERALS } from './specs.ts';
import type { CodeFile } from './codegen.ts';

interface Block {
  includes: string[];
  libs: string[];
  decls: string[];
  setup: string[];
  read: string[];
  /** Readings to print and show: [label, C expression, unit]. */
  show: Array<[string, string, string]>;
}

const lit = (pin: string, family: Wiring['family']): string => {
  if (family === 'avr') return pin.startsWith('A') ? pin : pin.replace(/^D/, '');
  if (family === 'esp32') return pin.replace(/^GPIO/, '');
  if (family === 'pico') return pin.replace(/^GP/, '');
  return pin;
};

function slug(name: string): string {
  return name.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'albayraq_project';
}

export function deviceCode(projectName: string, items: QuoteItem[], wiring: Wiring, features: string[] = []): CodeFile {
  const f = wiring.family;
  const pin = (key: string): string | null => (wiring.pin_map[key] ? lit(wiring.pin_map[key], f) : null);
  const byPrefix = (prefix: string) =>
    Object.entries(wiring.pin_map)
      .filter(([k]) => k.startsWith(prefix))
      .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
      .map(([, v]) => lit(v, f));
  const has = (model: string) => items.some((i) => i.model === model);
  const role = (r: string) => items.find((i) => i.role === r);
  const esp32 = f === 'esp32';
  const adcMax = f === 'avr' ? 1023 : 4095;
  const b: Block = { includes: [], libs: [], decls: [], setup: [], read: [], show: [] };
  const lib = (include: string, name?: string) => {
    if (!b.includes.includes(include)) b.includes.push(include);
    if (name && !b.libs.includes(name)) b.libs.push(name);
  };
  const hazards: string[] = []; // C conditions that mean "raise the alarmOn"
  const hazardText: string[] = [];
  let wireStarted = false;
  const wire = () => {
    lib('#include <Wire.h>', 'Wire (built in)');
    if (!wireStarted) b.setup.push('  Wire.begin();');
    wireStarted = true;
  };

  // ---- Serial modules: first on UART, second on UART2 (when the board has one)
  const uartItems = items.filter((i) => PERIPHERALS[i.model]?.iface === 'uart' && !(i.model === 'HC-05' && esp32));
  const ports = new Map<string, string>(); // model → port variable
  const uartBaud = (model: string) => (model === 'AS608' ? 57600 : ['NEO-6M', 'NEO-M8N', 'DFPLAYER'].includes(model) ? 9600 : 115200);
  const baudFor = (item: QuoteItem) => (item.unverified ? 9600 : uartBaud(item.model)); // most modules ship at 9600
  uartItems.slice(0, 2).forEach((item, k) => {
    const rx = pin(k ? 'UART2_RX' : 'UART_RX');
    const tx = pin(k ? 'UART2_TX' : 'UART_TX');
    if (!rx || !tx) return;
    const name = k ? 'modSerial2' : 'modSerial';
    const baud = baudFor(item);
    const selfBegins = item.model === 'AS608'; // finger.begin() opens the port
    if (f === 'avr') {
      lib('#include <SoftwareSerial.h>', 'SoftwareSerial (built in)');
      b.decls.push(`SoftwareSerial ${name}(${rx}, ${tx}); // RX, TX → ${item.name}`);
      if (!selfBegins) b.setup.push(`  ${name}.begin(${baud});`);
    } else if (f === 'esp32') {
      b.decls.push(`HardwareSerial& ${name} = ${k ? 'Serial1' : 'Serial2'}; // ${item.name}`);
      b.setup.push(`  ${name}.begin(${baud}, SERIAL_8N1, ${rx}, ${tx});`);
    } else if (f === 'pico') {
      b.decls.push(`SerialUART& ${name} = ${k ? 'Serial1' : 'Serial2'}; // ${item.name}`);
      b.setup.push(`  ${name}.setRX(${rx});\n  ${name}.setTX(${tx});${selfBegins ? '' : `\n  ${name}.begin(${baud});`}`);
    } else {
      b.decls.push(`HardwareSerial ${name}(${rx}, ${tx}); // ${item.name}`);
      if (!selfBegins) b.setup.push(`  ${name}.begin(${baud});`);
    }
    ports.set(item.model, name);
  });
  const onPort = (model: string) => ports.get(model) ?? null;

  // ---- Sensors ---------------------------------------------------------------
  for (const item of items) {
    const m = item.model;
    const key = item.role.toUpperCase();
    const a = (sig: string) => pin(`${key}_${sig}`);
    if (/^MQ-/.test(m) && a('AO')) {
      b.decls.push(`const int GAS_PIN = ${a('AO')};\nconst int GAS_LIMIT = 40; // % of full scale; tune in clean air, then near the source\nint gasPct = 0;`);
      b.read.push(`  gasPct = analogRead(GAS_PIN) * 100L / ${adcMax};`);
      b.show.push(['Gas', 'gasPct', '%']);
      hazards.push('gasPct > GAS_LIMIT');
      hazardText.push('gas');
      b.setup.push('  // MQ sensors need 2-3 minutes to warm up after power-on.');
    }
    if (m === 'GP2Y1010' && a('VO') && a('LED')) {
      b.decls.push(`const int DUST_VO = ${a('VO')}, DUST_LED = ${a('LED')};\nfloat dust = 0; // mg/m³`);
      b.setup.push('  pinMode(DUST_LED, OUTPUT);');
      b.read.push(`  digitalWrite(DUST_LED, LOW); delayMicroseconds(280);\n  int dustRaw = analogRead(DUST_VO); delayMicroseconds(40);\n  digitalWrite(DUST_LED, HIGH);\n  dust = max(0.0, 0.17 * (dustRaw * ${f === 'avr' ? '5.0' : '3.3'} / ${adcMax}) - 0.1);`);
      b.show.push(['Dust', 'dust', 'mg/m3']);
      hazards.push('dust > 0.3');
      hazardText.push('dust');
    }
    if ((m === 'DHT11' || m === 'DHT22') && a('DATA')) {
      lib('#include <DHT.h>', 'DHT sensor library');
      b.libs.includes('Adafruit Unified Sensor') || b.libs.push('Adafruit Unified Sensor');
      b.decls.push(`DHT dht(${a('DATA')}, ${m});\nfloat tempC = NAN, humidity = NAN;`);
      b.setup.push('  dht.begin();');
      b.read.push('  tempC = dht.readTemperature();\n  humidity = dht.readHumidity();');
      b.show.push(['Temp', 'tempC', 'C'], ['Humidity', 'humidity', '%']);
    }
    if (m === 'DS18B20' && a('DQ')) {
      lib('#include <OneWire.h>', 'OneWire');
      lib('#include <DallasTemperature.h>', 'DallasTemperature');
      b.decls.push(`OneWire oneWire(${a('DQ')});\nDallasTemperature probe(&oneWire);\nfloat tempC = NAN;`);
      b.setup.push('  probe.begin();');
      b.read.push('  probe.requestTemperatures();\n  tempC = probe.getTempCByIndex(0);');
      b.show.push(['Temp', 'tempC', 'C']);
    }
    if (m === 'BME280') {
      wire();
      lib('#include <Adafruit_BME280.h>', 'Adafruit BME280 Library');
      b.decls.push('Adafruit_BME280 bme;\nfloat tempC = NAN, humidity = NAN, pressure = NAN;');
      b.setup.push('  if (!bme.begin(0x76) && !bme.begin(0x77)) Serial.println("BME280 not found: check SDA/SCL");');
      b.read.push('  tempC = bme.readTemperature();\n  humidity = bme.readHumidity();\n  pressure = bme.readPressure() / 100.0F;');
      b.show.push(['Temp', 'tempC', 'C'], ['Humidity', 'humidity', '%'], ['Pressure', 'pressure', 'hPa']);
    }
    if (m === 'SHT31') {
      wire();
      lib('#include <Adafruit_SHT31.h>', 'Adafruit SHT31 Library');
      b.decls.push('Adafruit_SHT31 sht = Adafruit_SHT31();\nfloat tempC = NAN, humidity = NAN;');
      b.setup.push('  if (!sht.begin(0x44) && !sht.begin(0x45)) Serial.println("SHT31 not found: check SDA/SCL");');
      b.read.push('  tempC = sht.readTemperature();\n  humidity = sht.readHumidity();');
      b.show.push(['Temp', 'tempC', 'C'], ['Humidity', 'humidity', '%']);
    }
    if (m === 'AHT20') {
      wire();
      lib('#include <Adafruit_AHTX0.h>', 'Adafruit AHTX0');
      b.decls.push('Adafruit_AHTX0 aht;\nfloat tempC = NAN, humidity = NAN;');
      b.setup.push('  if (!aht.begin()) Serial.println("AHT20 not found: check SDA/SCL");');
      b.read.push('  sensors_event_t hum, tmp;\n  aht.getEvent(&hum, &tmp);\n  tempC = tmp.temperature;\n  humidity = hum.relative_humidity;');
      b.show.push(['Temp', 'tempC', 'C'], ['Humidity', 'humidity', '%']);
    }
    if (m === 'BH1750') {
      wire();
      lib('#include <BH1750.h>', 'BH1750');
      b.decls.push('BH1750 lightMeter;\nfloat lux = 0;');
      b.setup.push('  lightMeter.begin();');
      b.read.push('  lux = lightMeter.readLightLevel();');
      b.show.push(['Light', 'lux', 'lx']);
    }
    const analogPct = (sig: string, name: string, label: string, unit = '%', invert = false) => {
      const p = a(sig);
      if (!p) return;
      b.decls.push(`const int ${name}_PIN = ${p};\nint ${name.toLowerCase()} = 0;`);
      b.read.push(`  ${name.toLowerCase()} = ${invert ? '100 - ' : ''}analogRead(${name}_PIN) * 100L / ${adcMax};`);
      b.show.push([label, name.toLowerCase(), unit]);
    };
    if (m === 'LDR-MOD') analogPct('AO', 'LIGHT', 'Light', '%', true); // module reads high in the dark
    if (m === 'GUVA-S12SD') analogPct('OUT', 'UV', 'UV');
    if (m === 'KY-038' || m === 'MAX4466') analogPct(m === 'KY-038' ? 'AO' : 'OUT', 'SOUND', 'Sound');
    if (m === 'SOIL-CAP' || m === 'SOIL-RES') {
      const p = a(m === 'SOIL-CAP' ? 'AOUT' : 'AO');
      if (p) {
        b.decls.push(`const int SOIL_PIN = ${p};\nconst int SOIL_DRY = ${f === 'avr' ? 620 : 2900}, SOIL_WET = ${f === 'avr' ? 300 : 1300}; // calibrate: probe in air, then in water\nconst int SOIL_DRY_LIMIT = 35; // % moisture that means "water now"\nint soil = 0;`);
        b.read.push('  soil = constrain(map(analogRead(SOIL_PIN), SOIL_DRY, SOIL_WET, 0, 100), 0, 100);');
        b.show.push(['Soil', 'soil', '%']);
      }
    }
    if (m === 'RAIN-FC37') {
      analogPct('AO', 'RAIN', 'Rain', '%', true);
      hazards.push('rain > 50');
      hazardText.push('rain');
    }
    if (m === 'WATER-LEVEL') {
      analogPct('S', 'WATER', 'Water level');
      hazards.push('water > 30');
      hazardText.push('water');
    }
    if (m === 'FLOAT-SWITCH' && a('SW')) {
      b.decls.push(`const int FLOAT_PIN = ${a('SW')};\nbool tankFull = false;`);
      b.setup.push('  pinMode(FLOAT_PIN, INPUT_PULLUP);');
      b.read.push('  tankFull = digitalRead(FLOAT_PIN) == LOW; // switch closes when the float rises');
      b.show.push(['Tank full', 'tankFull', '']);
    }
    if (m === 'YF-S201' && a('PULSE')) {
      b.decls.push(`const int FLOW_PIN = ${a('PULSE')}; // must be an interrupt pin${f === 'avr' ? ' (D2 or D3 on Uno/Nano)' : ''}\nvolatile unsigned long flowPulses = 0;\nfloat flowLpm = 0;\nvoid IRAM_ATTR_FIX onFlowPulse() { flowPulses++; }`);
      b.setup.push('  pinMode(FLOW_PIN, INPUT_PULLUP);\n  attachInterrupt(digitalPinToInterrupt(FLOW_PIN), onFlowPulse, RISING);');
      b.read.push('  static unsigned long lastFlow = millis();\n  if (millis() - lastFlow >= 1000) {\n    noInterrupts(); unsigned long n = flowPulses; flowPulses = 0; interrupts();\n    flowLpm = n / 7.5; // YF-S201: 7.5 Hz per L/min\n    lastFlow = millis();\n  }');
      b.show.push(['Flow', 'flowLpm', 'L/min']);
    }
    if (m === 'PH-SENSOR' && a('PO')) {
      b.decls.push(`const int PH_PIN = ${a('PO')};\nfloat ph = 7;`);
      b.read.push(`  float phV = analogRead(PH_PIN) * ${f === 'avr' ? '5.0' : '5.0 /* through the 10k/20k divider: 3.3 V × 1.5 */'} / ${adcMax};\n  ph = 7 + (2.5 - phV) / 0.18; // calibrate with pH 7 and pH 4 buffers`);
      b.show.push(['pH', 'ph', '']);
    }
    if (m === 'TDS-SENSOR' && a('A')) {
      b.decls.push(`const int TDS_PIN = ${a('A')};\nfloat tds = 0; // ppm`);
      b.read.push(`  float tdsV = analogRead(TDS_PIN) * ${f === 'avr' ? '5.0' : '3.3'} / ${adcMax};\n  tds = (133.42 * tdsV * tdsV * tdsV - 255.86 * tdsV * tdsV + 857.39 * tdsV) * 0.5;`);
      b.show.push(['TDS', 'tds', 'ppm']);
    }
    if (m === 'HC-SR501' || m === 'RCWL-0516') {
      const p = a('OUT');
      if (p) {
        b.decls.push(`const int MOTION_PIN = ${p};\nbool motion = false;`);
        b.setup.push('  pinMode(MOTION_PIN, INPUT);');
        b.read.push('  motion = digitalRead(MOTION_PIN) == HIGH;');
        b.show.push(['Motion', 'motion', '']);
        hazards.push('motion');
        hazardText.push('motion');
      }
    }
    if (m === 'SW-420' && a('DO')) {
      b.decls.push(`const int VIB_PIN = ${a('DO')};\nbool shaking = false;`);
      b.setup.push('  pinMode(VIB_PIN, INPUT);');
      b.read.push('  shaking = digitalRead(VIB_PIN) == HIGH;');
      b.show.push(['Vibration', 'shaking', '']);
      hazards.push('shaking');
      hazardText.push('vibration');
    }
    if (m === 'TTP223' && a('SIG')) {
      b.decls.push(`const int TOUCH_PIN = ${a('SIG')};\nbool touched = false;`);
      b.setup.push('  pinMode(TOUCH_PIN, INPUT);');
      b.read.push('  touched = digitalRead(TOUCH_PIN) == HIGH;');
      b.show.push(['Touch', 'touched', '']);
    }
    if (m === 'FLAME-IR' && a('AO')) {
      b.decls.push(`const int FLAME_PIN = ${a('AO')};\nint flame = 0; // 100 = flame very close`);
      b.read.push(`  flame = 100 - analogRead(FLAME_PIN) * 100L / ${adcMax};`);
      b.show.push(['Flame', 'flame', '%']);
      hazards.push('flame > 60');
      hazardText.push('flame');
    }
    if ((m === 'HC-SR04' || m === 'JSN-SR04T') && a('TRIG') && a('ECHO')) {
      b.decls.push(`const int TRIG_PIN = ${a('TRIG')}, ECHO_PIN = ${a('ECHO')};\nfloat distanceCm = 999;`);
      b.setup.push('  pinMode(TRIG_PIN, OUTPUT);\n  pinMode(ECHO_PIN, INPUT);');
      b.read.push('  digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2);\n  digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10);\n  digitalWrite(TRIG_PIN, LOW);\n  long echo = pulseIn(ECHO_PIN, HIGH, 30000);\n  distanceCm = echo ? echo / 58.0 : 999;');
      b.show.push(['Distance', 'distanceCm', 'cm']);
    }
    if (m === 'TCS3200') {
      const s0 = a('S0'), s1 = a('S1'), s2 = a('S2'), s3 = a('S3'), out = a('OUT');
      if (s0 && s1 && s2 && s3 && out) {
        b.decls.push(`const int CS0 = ${s0}, CS1 = ${s1}, CS2 = ${s2}, CS3 = ${s3}, COUT = ${out};\nlong colR = 0, colG = 0, colB = 0;\nlong readColour(bool s2, bool s3) { digitalWrite(CS2, s2); digitalWrite(CS3, s3); return pulseIn(COUT, LOW, 50000); }`);
        b.setup.push('  pinMode(CS0, OUTPUT); pinMode(CS1, OUTPUT); pinMode(CS2, OUTPUT); pinMode(CS3, OUTPUT); pinMode(COUT, INPUT);\n  digitalWrite(CS0, HIGH); digitalWrite(CS1, LOW); // 20 % frequency scaling');
        b.read.push('  colR = readColour(LOW, LOW); colG = readColour(HIGH, HIGH); colB = readColour(LOW, HIGH); // lower = stronger');
        b.show.push(['R', 'colR', ''], ['G', 'colG', ''], ['B', 'colB', '']);
      }
    }
    if (m === 'MAX30102') {
      wire();
      lib('#include <MAX30105.h>', 'SparkFun MAX3010x Pulse and Proximity Sensor Library');
      lib('#include "heartRate.h"');
      b.decls.push('MAX30105 pulseSensor;\nfloat bpm = 0;\nunsigned long lastBeat = 0;');
      b.setup.push('  if (!pulseSensor.begin(Wire, I2C_SPEED_FAST)) Serial.println("MAX30102 not found");\n  pulseSensor.setup();\n  pulseSensor.setPulseAmplitudeRed(0x0A);');
      b.read.push('  long ir = pulseSensor.getIR();\n  if (ir > 50000 && checkForBeat(ir)) {\n    unsigned long now = millis();\n    float b2 = 60000.0 / (now - lastBeat);\n    lastBeat = now;\n    if (b2 > 30 && b2 < 220) bpm = bpm ? bpm * 0.7 + b2 * 0.3 : b2;\n  }\n  if (ir < 50000) bpm = 0; // no finger');
      b.show.push(['Pulse', 'bpm', 'bpm']);
    }
    if (m === 'PULSE-SENSOR' && a('SIG')) {
      b.decls.push(`const int PULSE_PIN = ${a('SIG')};\nfloat bpm = 0;\nunsigned long lastBeat = 0;\nbool aboveBeat = false;`);
      b.read.push(`  int pv = analogRead(PULSE_PIN);\n  if (!aboveBeat && pv > ${Math.round(adcMax * 0.6)}) {\n    unsigned long now = millis();\n    if (lastBeat && now - lastBeat > 300) bpm = 60000.0 / (now - lastBeat);\n    lastBeat = now;\n    aboveBeat = true;\n  } else if (pv < ${Math.round(adcMax * 0.5)}) aboveBeat = false;`);
      b.show.push(['Pulse', 'bpm', 'bpm']);
    }
    if (/^HX711/.test(m) && a('DT') && a('SCK')) {
      lib('#include <HX711.h>', 'HX711');
      b.decls.push(`HX711 scale;\nconst float SCALE_FACTOR = ${m === 'HX711-5KG' ? '420.0' : '21.0'}; // calibrate: put a known weight, divide reading by grams\nfloat grams = 0;`);
      b.setup.push(`  scale.begin(${a('DT')}, ${a('SCK')});\n  scale.set_scale(SCALE_FACTOR);\n  scale.tare(); // empty platform at power-on`);
      b.read.push('  if (scale.is_ready()) grams = scale.get_units(3);');
      b.show.push(['Weight', 'grams', 'g']);
    }
    if (m === 'ACS712-20A' && a('OUT')) {
      b.decls.push(`const int CURRENT_PIN = ${a('OUT')};\nfloat amps = 0;`);
      b.read.push(`  float cv = analogRead(CURRENT_PIN) * ${f === 'avr' ? '5.0' : '3.3 * 1.5 /* undo the divider */'} / ${adcMax};\n  amps = (cv - 2.5) / 0.100; // 20 A version: 100 mV per amp`);
      b.show.push(['Current', 'amps', 'A']);
    }
    if (m === 'INA219') {
      wire();
      lib('#include <Adafruit_INA219.h>', 'Adafruit INA219');
      b.decls.push('Adafruit_INA219 ina;\nfloat amps = 0, volts = 0;');
      b.setup.push('  ina.begin();');
      b.read.push('  amps = ina.getCurrent_mA() / 1000.0;\n  volts = ina.getBusVoltage_V();');
      b.show.push(['Current', 'amps', 'A'], ['Voltage', 'volts', 'V']);
    }
    if (m === 'JOYSTICK' && a('VRX') && a('VRY')) {
      b.decls.push(`const int JOY_X = ${a('VRX')}, JOY_Y = ${a('VRY')};\nint joyX = 0, joyY = 0;`);
      b.read.push(`  joyX = map(analogRead(JOY_X), 0, ${adcMax}, -100, 100);\n  joyY = map(analogRead(JOY_Y), 0, ${adcMax}, -100, 100);`);
      b.show.push(['Joy X', 'joyX', ''], ['Joy Y', 'joyY', '']);
    }
    if (m === 'GPS' || m === 'NEO-6M' || m === 'NEO-M8N') {
      lib('#include <TinyGPSPlus.h>', 'TinyGPSPlus');
      b.decls.push('TinyGPSPlus gps;\ndouble lat = 0, lng = 0;');
      const gp = onPort(m);
      if (gp) b.read.push(`  while (${gp}.available()) gps.encode(${gp}.read());\n  if (gps.location.isValid()) { lat = gps.location.lat(); lng = gps.location.lng(); }`);
      else b.read.push('  // GPS: wire it to a second serial port, then feed gps.encode() from it.');
      b.show.push(['Lat', 'lat', ''], ['Lng', 'lng', '']);
    }
  }

  // ---- Parts outside the verified catalog: generic reads, clearly marked -----
  for (const item of items.filter((i) => i.unverified)) {
    const tag = item.model.replace(/[^A-Za-z0-9]/g, '_').toUpperCase();
    const key = tag;
    const iface = item.spec_guess?.iface ?? 'unknown';
    b.decls.push(`// ${item.name}: NOT in the verified catalog. Wired as ${iface.toUpperCase()} from ${item.spec_source ?? 'a guess'}; check its datasheet${item.datasheet ? ` (${item.datasheet})` : ''}.`);
    const ao = pin(`${key}_AO`);
    const din = pin(`${key}_OUT`);
    const dout = pin(`${key}_IN`);
    if (ao) {
      b.decls.push(`const int ${tag}_PIN = ${ao};\nint ${tag.toLowerCase()} = 0;`);
      b.read.push(`  ${tag.toLowerCase()} = analogRead(${tag}_PIN); // raw reading; convert using the datasheet`);
      b.show.push([item.model, tag.toLowerCase(), '']);
    } else if (din) {
      b.decls.push(`const int ${tag}_PIN = ${din};\nbool ${tag.toLowerCase()} = false;`);
      b.setup.push(`  pinMode(${tag}_PIN, INPUT);`);
      b.read.push(`  ${tag.toLowerCase()} = digitalRead(${tag}_PIN);`);
      b.show.push([item.model, tag.toLowerCase(), '']);
    } else if (dout) {
      b.decls.push(`const int ${tag}_PIN = ${dout};`);
      b.setup.push(`  pinMode(${tag}_PIN, OUTPUT);`);
    } else if (iface === 'i2c') {
      wire();
      b.setup.push(`  // ${item.model}: install its library (search "${item.model}" in Library Manager) and start it here; it shares SDA/SCL.`);
    } else if (iface === 'uart') {
      const port = onPort(item.model);
      b.setup.push(`  // ${item.model}: talks over ${port ?? 'a serial port'}; send its commands from the datasheet${port ? ` with ${port}.print(...)` : ''}.`);
    } else {
      b.setup.push(`  // ${item.model}: interface unknown, so it is not wired; follow its datasheet.`);
    }
  }

  // ---- Access control: fingerprint, card, PIN --------------------------------
  const access: string[] = [];
  if (has('AS608')) {
    lib('#include <Adafruit_Fingerprint.h>', 'Adafruit Fingerprint Sensor Library');
    if (onPort('AS608')) {
      b.decls.push(`Adafruit_Fingerprint finger(&${onPort('AS608')});`);
      b.setup.push('  finger.begin(57600);\n  if (!finger.verifyPassword()) Serial.println("Fingerprint sensor not found");\n  // Enrol fingers once with: File → Examples → Adafruit Fingerprint → enroll');
      b.decls.push('bool fingerOk() {\n  if (finger.getImage() != FINGERPRINT_OK) return false;\n  if (finger.image2Tz() != FINGERPRINT_OK) return false;\n  return finger.fingerFastSearch() == FINGERPRINT_OK;\n}');
      access.push('fingerOk()');
    }
  }
  if (has('RC522') && pin('RFID_SDA(SS)') && pin('RFID_RST')) {
    lib('#include <SPI.h>', 'SPI (built in)');
    lib('#include <MFRC522.h>', 'MFRC522');
    b.decls.push(`MFRC522 rfid(${pin('RFID_SDA(SS)')}, ${pin('RFID_RST')});\n// Card UIDs allowed in (read yours from the Serial Monitor, then add it here).\nconst char* ALLOWED_CARDS[] = { "DE AD BE EF" };\nbool cardOk() {\n  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return false;\n  String uid;\n  for (byte i = 0; i < rfid.uid.size; i++) { if (i) uid += ' '; if (rfid.uid.uidByte[i] < 0x10) uid += '0'; uid += String(rfid.uid.uidByte[i], HEX); }\n  uid.toUpperCase();\n  Serial.print("Card: "); Serial.println(uid);\n  rfid.PICC_HaltA();\n  for (const char* ok : ALLOWED_CARDS) if (uid == ok) return true;\n  return false;\n}`);
    b.setup.push('  SPI.begin();\n  rfid.PCD_Init();');
    access.push('cardOk()');
  }
  if (has('KEYPAD-4X4')) {
    const rows = byPrefix('KEYPAD_R');
    const cols = byPrefix('KEYPAD_C');
    if (rows.length === 4 && cols.length === 4) {
      lib('#include <Keypad.h>', 'Keypad');
      b.decls.push(`const byte ROWS = 4, COLS = 4;\nchar KEYS[ROWS][COLS] = { {'1','2','3','A'}, {'4','5','6','B'}, {'7','8','9','C'}, {'*','0','#','D'} };\nbyte rowPins[ROWS] = { ${rows.join(', ')} };\nbyte colPins[COLS] = { ${cols.join(', ')} };\nKeypad keypad = Keypad(makeKeymap(KEYS), rowPins, colPins, ROWS, COLS);\nconst String PIN_CODE = "1234"; // change me\nString typed;\nbool codeOk() {\n  char k = keypad.getKey();\n  if (!k) return false;\n  if (k == '*') { typed = ""; return false; }\n  if (k != '#') { typed += k; return false; }\n  bool ok = typed == PIN_CODE;\n  typed = "";\n  return ok;\n}`);
      access.push('codeOk()');
    }
  }

  // ---- Outputs ---------------------------------------------------------------
  const out: string[] = [];
  const buzzer = pin('BUZZER_I/O');
  if (buzzer) {
    b.decls.push(`const int BUZZER_PIN = ${buzzer};`);
    b.setup.push('  pinMode(BUZZER_PIN, OUTPUT);');
    out.push(has('BUZZER-PASSIVE') ? 'void beep(bool on) { if (on) tone(BUZZER_PIN, 2000); else noTone(BUZZER_PIN); }' : 'void beep(bool on) { digitalWrite(BUZZER_PIN, on ? HIGH : LOW); }');
  } else out.push('void beep(bool on) { (void)on; }');
  const relays = byPrefix('RELAY_IN');
  if (relays.length) {
    b.decls.push(`const int RELAY_PINS[] = { ${relays.join(', ')} };\nconst int RELAY_COUNT = ${relays.length};\nconst int RELAY_ON = LOW, RELAY_OFF = HIGH; // most relay boards switch on a LOW input\nbool relayState[${relays.length}] = { false };`);
    b.setup.push('  for (int i = 0; i < RELAY_COUNT; i++) { pinMode(RELAY_PINS[i], OUTPUT); digitalWrite(RELAY_PINS[i], RELAY_OFF); }');
    out.push('void setRelay(int i, bool on) { if (i < 0 || i >= RELAY_COUNT) return; relayState[i] = on; digitalWrite(RELAY_PINS[i], on ? RELAY_ON : RELAY_OFF); }');
  }
  const mosfet = (key: string, name: string) => {
    const p = pin(key);
    if (!p) return false;
    b.decls.push(`const int ${name}_PIN = ${p};`);
    b.setup.push(`  pinMode(${name}_PIN, OUTPUT);\n  digitalWrite(${name}_PIN, LOW);`);
    return true;
  };
  const pumpPin = mosfet('PUMP_MOSFET_IN', 'PUMP');
  const fanPin = mosfet('FAN_MOSFET_IN', 'FAN');
  const vibPin = mosfet('VIBRATION_TRANSISTOR_IN', 'VIBRO');
  if (pin('LED_R') && pin('LED_G') && pin('LED_B')) {
    b.decls.push(`const int LED_R = ${pin('LED_R')}, LED_G = ${pin('LED_G')}, LED_B = ${pin('LED_B')};`);
    out.push('void status(bool alarmOn) { analogWrite(LED_R, alarmOn ? 255 : 0); analogWrite(LED_G, alarmOn ? 0 : 60); analogWrite(LED_B, 0); }');
  } else if (has('WS2812B-1M') && pin('LED_DIN')) {
    lib('#include <Adafruit_NeoPixel.h>', 'Adafruit NeoPixel');
    b.decls.push(`Adafruit_NeoPixel strip(60, ${pin('LED_DIN')}, NEO_GRB + NEO_KHZ800);`);
    b.setup.push('  strip.begin();\n  strip.setBrightness(60); // keeps the strip under ~1 A');
    out.push('void status(bool alarmOn) { strip.fill(alarmOn ? strip.Color(255, 0, 0) : strip.Color(0, 40, 0)); strip.show(); }');
  } else if (has('MAX7219') && pin('LED_DIN') && pin('LED_CS') && pin('LED_CLK')) {
    lib('#include <LedControl.h>', 'LedControl');
    b.decls.push(`LedControl matrix(${pin('LED_DIN')}, ${pin('LED_CLK')}, ${pin('LED_CS')}, 1);`);
    b.setup.push('  matrix.shutdown(0, false);\n  matrix.setIntensity(0, 4);');
    out.push('void status(bool alarmOn) { for (int r = 0; r < 8; r++) matrix.setRow(0, r, alarmOn ? 0xFF : (r == 3 || r == 4 ? 0x18 : 0)); }');
  } else out.push('void status(bool alarmOn) { (void)alarmOn; }');
  const servoPin = pin('SERVO1');
  if (servoPin) {
    lib(esp32 ? '#include <ESP32Servo.h>' : '#include <Servo.h>', esp32 ? 'ESP32Servo' : 'Servo');
    b.decls.push(`Servo servo;\nconst int SERVO_PIN = ${servoPin};`);
    b.setup.push('  servo.attach(SERVO_PIN);\n  servo.write(0);');
  }
  const stepIns = byPrefix('STEPPER_IN');
  if (stepIns.length === 4) {
    lib('#include <Stepper.h>', 'Stepper');
    b.decls.push(`Stepper stepper(2048, ${stepIns[0]}, ${stepIns[2]}, ${stepIns[1]}, ${stepIns[3]}); // IN1, IN3, IN2, IN4 order is correct for the 28BYJ-48`);
    b.setup.push('  stepper.setSpeed(12);');
  } else if (pin('STEPPER_STEP') && pin('STEPPER_DIR')) {
    b.decls.push(`const int STEP_PIN = ${pin('STEPPER_STEP')}, DIR_PIN = ${pin('STEPPER_DIR')};\nvoid stepperMove(long steps) { digitalWrite(DIR_PIN, steps > 0); for (long i = 0; i < labs(steps); i++) { digitalWrite(STEP_PIN, HIGH); delayMicroseconds(800); digitalWrite(STEP_PIN, LOW); delayMicroseconds(800); } }`);
    b.setup.push('  pinMode(STEP_PIN, OUTPUT);\n  pinMode(DIR_PIN, OUTPUT);');
  }
  const dfplayer = has('DFPLAYER') && onPort('DFPLAYER');
  if (dfplayer) {
    lib('#include <DFRobotDFPlayerMini.h>', 'DFRobotDFPlayerMini');
    b.decls.push('DFRobotDFPlayerMini player;');
    b.setup.push(`  if (player.begin(${onPort('DFPLAYER')})) player.volume(25); else Serial.println("DFPlayer: check the SD card (0001.mp3)");`);
  }
  const gsm = items.find((i) => i.role === 'gsm');
  if (gsm && onPort(gsm.model)) {
    const gp = onPort(gsm.model);
    b.decls.push(`const char* ALERT_PHONE = "+9627XXXXXXXX"; // the number that gets the SMS\nvoid sendSms(const String& text) {\n  ${gp}.println("AT+CMGF=1"); delay(300);\n  ${gp}.print("AT+CMGS=\\""); ${gp}.print(ALERT_PHONE); ${gp}.println("\\""); delay(300);\n  ${gp}.print(text); ${gp}.write(26); // Ctrl+Z sends\n  delay(3000);\n}`);
  }
  const irPin = pin('IR_REMOTE_OUT');
  if (irPin) {
    lib('#include <IRremote.hpp>', 'IRremote');
    b.setup.push(`  IrReceiver.begin(${irPin}, ENABLE_LED_FEEDBACK);`);
  }
  const buttons = byPrefix('BUTTON_BTN');
  if (buttons.length) {
    b.decls.push(`const int BUTTON_PINS[] = { ${buttons.join(', ')} };`);
    b.setup.push(`  for (int p : BUTTON_PINS) pinMode(p, INPUT_PULLUP);`);
  }
  // Clock and logger.
  if (has('DS3231')) {
    wire();
    lib('#include <RTClib.h>', 'RTClib');
    b.decls.push('RTC_DS3231 rtc;');
    b.setup.push('  if (!rtc.begin()) Serial.println("DS3231 not found");\n  if (rtc.lostPower()) rtc.adjust(DateTime(F(__DATE__), F(__TIME__)));');
  }
  const sdCs = pin('SD_CARD_CS');
  if (sdCs) {
    lib('#include <SPI.h>', 'SPI (built in)');
    lib('#include <SD.h>', 'SD (built in)');
    b.setup.push(`  if (!SD.begin(${sdCs})) Serial.println("SD card not found (format it FAT32)");`);
  }

  // ---- Display -----------------------------------------------------------------
  let display = '';
  if (has('OLED-096')) {
    wire();
    lib('#include <Adafruit_SSD1306.h>', 'Adafruit SSD1306');
    lib('#include <Adafruit_GFX.h>', 'Adafruit GFX Library');
    b.decls.push('Adafruit_SSD1306 oled(128, 64, &Wire, -1);');
    b.setup.push('  oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);\n  oled.setTextColor(SSD1306_WHITE);');
    display = '  oled.clearDisplay();\n  oled.setTextSize(1);\n  oled.setCursor(0, 0);\n  oled.println(alarmOn ? "!! ALARM !!" : "' + projectName.slice(0, 20).replace(/"/g, '') + '");\n' + b.show.slice(0, 6).map(([l, e, u]) => `  oled.print("${l}: "); oled.print(${e}); oled.println(" ${u}");`).join('\n') + '\n  oled.display();';
  } else if (has('LCD1602-I2C') || has('LCD2004-I2C')) {
    wire();
    lib('#include <LiquidCrystal_I2C.h>', 'LiquidCrystal I2C');
    const big = has('LCD2004-I2C');
    b.decls.push(`LiquidCrystal_I2C lcd(0x27, ${big ? '20, 4' : '16, 2'}); // try 0x3F if the screen stays blank`);
    b.setup.push('  lcd.init();\n  lcd.backlight();');
    const lines = b.show.slice(0, big ? 4 : 2);
    display = '  lcd.clear();\n' + (lines.length
      ? lines.map(([l, e, u], i) => `  lcd.setCursor(0, ${i}); lcd.print("${l.slice(0, 5)} "); lcd.print(${e}, 1); lcd.print("${u}");`).join('\n')
      : `  lcd.setCursor(0, 0); lcd.print(alarmOn ? "ALARM" : "Ready");`);
  } else if (has('TM1637') && pin('DISPLAY_CLK') && pin('DISPLAY_DIO')) {
    lib('#include <TM1637Display.h>', 'TM1637');
    b.decls.push(`TM1637Display seg(${pin('DISPLAY_CLK')}, ${pin('DISPLAY_DIO')});`);
    b.setup.push('  seg.setBrightness(5);');
    const main = b.show[0];
    display = main ? `  seg.showNumberDec((int)(${main[1]}));` : '  seg.showNumberDec(counter);';
  } else if (has('TFT-28') && pin('DISPLAY_CS') && pin('DISPLAY_DC')) {
    lib('#include <SPI.h>', 'SPI (built in)');
    lib('#include <Adafruit_ILI9341.h>', 'Adafruit ILI9341');
    lib('#include <Adafruit_GFX.h>', 'Adafruit GFX Library');
    b.decls.push(`Adafruit_ILI9341 tft(${pin('DISPLAY_CS')}, ${pin('DISPLAY_DC')}, ${pin('DISPLAY_RST') ?? -1});`);
    b.setup.push('  tft.begin();\n  tft.setRotation(1);\n  tft.setTextSize(2);');
    display = '  tft.fillScreen(alarmOn ? ILI9341_RED : ILI9341_BLACK);\n  tft.setCursor(10, 10);\n' + b.show.slice(0, 8).map(([l, e, u]) => `  tft.print("${l}: "); tft.print(${e}); tft.println(" ${u}");`).join('\n');
  }

  // ---- Rules -------------------------------------------------------------------
  const rules: string[] = [];
  const relayUse: string[] = [];
  const takeRelay = (what: string) => {
    if (!relays.length || relayUse.length >= relays.length) return -1;
    relayUse.push(what);
    return relayUse.length - 1;
  };
  const lockRelay = items.some((i) => i.role === 'lock') ? takeRelay('electric lock') : -1;
  const pumpRelay = !pumpPin && items.some((i) => i.role === 'pump') ? takeRelay('pump') : -1;
  const fanRelay = !fanPin && hazards.includes('gasPct > GAS_LIMIT') && items.some((i) => i.role === 'fan' || i.role === 'relay') ? takeRelay('extractor fan') : -1;
  const lampRelay = b.show.some(([l]) => l === 'Light') && relays.length && !relayUse.length ? takeRelay('lamp') : -1;

  if (hazards.length) {
    rules.push(`  alarmOn = ${hazards.join(' || ')};`);
    rules.push('  beep(alarmOn && (millis() / 300) % 2 == 0); // pulsing alarmOn');
    rules.push('  status(alarmOn);');
    if (vibPin) rules.push('  digitalWrite(VIBRO_PIN, alarmOn ? HIGH : LOW);');
    if (fanRelay >= 0) rules.push(`  setRelay(${fanRelay}, alarmOn); // ventilation while the alarmOn is on`);
    if (fanPin && hazards.includes('gasPct > GAS_LIMIT')) rules.push('  digitalWrite(FAN_PIN, alarmOn ? HIGH : LOW);');
    if (dfplayer) rules.push('  static bool spoke = false;\n  if (alarmOn && !spoke) player.play(1); // 0001.mp3 on the card\n  spoke = alarmOn;');
    if (gsm && onPort(gsm.model)) rules.push(`  static unsigned long lastSms = 0;\n  if (alarmOn && (lastSms == 0 || millis() - lastSms > 300000UL)) { sendSms("Alarm: ${hazardText.join('/')} detected${b.show.some(([l]) => l === 'Lat') ? ' at " + String(lat, 6) + "," + String(lng, 6) + "' : ''}"); lastSms = millis(); }`);
  } else {
    rules.push('  status(false);');
  }
  if (gsm && onPort(gsm.model) && b.show.some(([l]) => l === 'Lat') && !hazards.length) {
    rules.push('  // Text the location every 10 minutes once the GPS has a fix.\n  static unsigned long lastFix = 0;\n  if (gps.location.isValid() && (lastFix == 0 || millis() - lastFix > 600000UL)) {\n    sendSms("Location: https://maps.google.com/?q=" + String(lat, 6) + "," + String(lng, 6));\n    lastFix = millis();\n  }');
  }
  if (access.length) {
    const opener = lockRelay >= 0 ? `setRelay(${lockRelay}, true); delay(5000); setRelay(${lockRelay}, false);` : servoPin ? 'servo.write(90); delay(5000); servo.write(0);' : 'Serial.println("Access granted");';
    rules.push(`  if (${access.join(' || ')}) {\n    Serial.println("Access granted");\n    beep(true); delay(150); beep(false);\n    ${opener} // unlock for 5 s\n  }`);
  }
  if (b.show.some(([l]) => l === 'Soil')) {
    const on = pumpPin ? 'digitalWrite(PUMP_PIN, HIGH); delay(3000); digitalWrite(PUMP_PIN, LOW);' : pumpRelay >= 0 ? `setRelay(${pumpRelay}, true); delay(3000); setRelay(${pumpRelay}, false);` : 'Serial.println("Soil is dry: water now");';
    rules.push(`  static unsigned long lastWater = 0;\n  if (soil < SOIL_DRY_LIMIT && millis() - lastWater > 60000UL) { // at most once a minute\n    ${on}\n    lastWater = millis();\n  }`);
  }
  if (b.show.some(([l]) => l === 'Temp')) {
    if (fanPin && !hazards.includes('gasPct > GAS_LIMIT')) rules.push('  digitalWrite(FAN_PIN, tempC > 30 ? HIGH : LOW); // cool above 30 °C');
  }
  if (lampRelay >= 0) rules.push(`  setRelay(${lampRelay}, light > 70); // lamp on when it gets dark`);
  if (b.show.some(([l]) => l === 'Distance') && buzzer && !hazards.length && !access.length) {
    rules.push('  // Parking-style beeps: faster as something gets closer.\n  if (distanceCm < 100) { beep(true); delay(40); beep(false); delay(constrain((int)distanceCm * 8, 40, 800)); }');
  }
  if (stepIns.length === 4 || pin('STEPPER_STEP')) {
    rules.push(`  if (Serial.available() && Serial.peek() == 'S') { // send S to turn\n    Serial.read();\n    ${stepIns.length === 4 ? 'stepper.step(512); // quarter turn' : 'stepperMove(200); // one turn'}\n  }`);
  }
  // ---- DC motor through the motor driver ------------------------------------
  const mPwm = pin('LEFT_PWM'), mIn1 = pin('LEFT_IN1'), mIn2 = pin('LEFT_IN2'), mStby = pin('DRV_STBY');
  if (mIn1 && mIn2) {
    b.decls.push(`const int MOTOR_IN1 = ${mIn1}, MOTOR_IN2 = ${mIn2}${mPwm ? `, MOTOR_PWM = ${mPwm}` : ''};\nint motorSpeed = 0;      // 0 = stopped, 255 = full speed\nint motorSet = 170;      // speed used when switched on\nbool motorOn = false;`);
    b.setup.push(`  pinMode(MOTOR_IN1, OUTPUT); pinMode(MOTOR_IN2, OUTPUT);${mPwm ? ' pinMode(MOTOR_PWM, OUTPUT);' : ''}${mStby ? `\n  pinMode(${mStby}, OUTPUT); digitalWrite(${mStby}, HIGH); // driver awake` : ''}`);
    out.push(`void setMotor(int speed) {           // -255…255, negative runs it backwards\n  motorSpeed = constrain(speed, -255, 255);\n  digitalWrite(MOTOR_IN1, motorSpeed > 0);\n  digitalWrite(MOTOR_IN2, motorSpeed < 0);\n${mPwm ? '  analogWrite(MOTOR_PWM, abs(motorSpeed));' : '  // no speed pin: full speed whenever on'}\n}`);
    if (buttons.length) {
      rules.push(`  // Button 1: on/off. ${buttons.length > 1 ? 'Button 2: faster. ' : ''}${buttons.length > 2 ? 'Button 3: slower.' : ''}\n  if (digitalRead(BUTTON_PINS[0]) == LOW) { motorOn = !motorOn; delay(250); }${buttons.length > 1 ? '\n  if (digitalRead(BUTTON_PINS[1]) == LOW) { motorSet = min(255, motorSet + 40); delay(200); }' : ''}${buttons.length > 2 ? '\n  if (digitalRead(BUTTON_PINS[2]) == LOW) { motorSet = max(60, motorSet - 40); delay(200); }' : ''}\n  setMotor(motorOn ? motorSet : 0);`);
    } else if (hazards.length) {
      rules.push('  setMotor(alarmOn ? motorSet : 0); // runs while the sensor condition holds');
    } else {
      rules.push(`  // Serial Monitor: send a number from -255 to 255 to set the speed (0 stops).\n  if (Serial.available()) { long v = Serial.parseInt(); setMotor((int)v); }`);
    }
    b.show.push(['Motor', 'motorSpeed', '']);
  }
  // ---- Sun tracker: sweep the panel, park it where the light is strongest ----
  if (servoPin && items.some((i) => i.role === 'solar_panel') && b.decls.some((d) => d.includes('LIGHT_PIN'))) {
    b.decls.push('int panelAngle = 90;      // where the panel points now (0–180°)');
    b.setup.push('  servo.write(panelAngle);');
    out.push(`// Turn the panel through its range, reading the light sensor on the panel
// every 10°, then park it at the brightest angle.
int findSun() {
  int best = panelAngle, bestLight = -1;
  for (int a = 0; a <= 180; a += 10) {
    servo.write(a);
    delay(250);                       // let the servo settle
    int l = 100 - analogRead(LIGHT_PIN) * 100L / ${adcMax};
    if (l > bestLight) { bestLight = l; best = a; }
  }
  servo.write(best);
  return best;
}`);
    rules.push(`  static unsigned long lastScan = 0;
  if (lastScan == 0 || millis() - lastScan > 10UL * 60UL * 1000UL) { // every 10 minutes
    panelAngle = findSun();
    lastScan = millis();
  }`);
    b.show.push(['Panel', 'panelAngle', 'deg']);
  }
  if (irPin && relays.length) rules.push('  if (IrReceiver.decode()) {\n    int ch = IrReceiver.decodedIRData.command % RELAY_COUNT;\n    setRelay(ch, !relayState[ch]);\n    IrReceiver.resume();\n  }');
  if (buttons.length && relays.length) rules.push('  for (int i = 0; i < (int)(sizeof(BUTTON_PINS) / sizeof(int)) && i < RELAY_COUNT; i++) if (digitalRead(BUTTON_PINS[i]) == LOW) { setRelay(i, !relayState[i]); delay(250); }');
  if (sdCs) rules.push(`  static unsigned long lastLog = 0;\n  if (millis() - lastLog > 60000UL) {\n    File logFile = SD.open("/log.csv", FILE_WRITE);\n    if (logFile) { logFile.print(millis() / 1000); ${b.show.map(([, e]) => `logFile.print(','); logFile.print(${e});`).join(' ')} logFile.println(); logFile.close(); }\n    lastLog = millis();\n  }`);

  // ---- Phone page (ESP32 Wi-Fi) ---------------------------------------------
  // ---- Bluetooth: built into the ESP32, or an HC-05 on the serial port -------
  const btPort = features.includes('bluetooth') ? (esp32 ? 'SerialBT' : onPort('HC-05') ?? onPort('HC-06')) : null;
  if (btPort) {
    if (esp32) {
      lib('#include <BluetoothSerial.h>', 'BluetoothSerial (ESP32 core)');
      b.decls.push('BluetoothSerial SerialBT; // built into the ESP32, no module needed');
      b.setup.push(`  SerialBT.begin("${projectName.replace(/[^A-Za-z0-9 _-]/g, '').slice(0, 20) || 'Albayraq'}"); // pair from the phone, then open any Bluetooth terminal app`);
    }
    const fields = b.show.map(([l, e, u]) => `    ${btPort}.print("${l}: "); ${btPort}.print(${e}); ${btPort}.println(" ${u}");`).join('\n');
    rules.push(`  static unsigned long lastBt = 0;\n  if (millis() - lastBt > 2000) {          // readings to the phone every 2 s\n${fields || `    ${btPort}.println(alarmOn ? "ALARM" : "OK");`}\n    lastBt = millis();\n  }`);
    if (relays.length) rules.push(`  while (${btPort}.available()) {           // send 1, 2, 3… from the phone to switch a relay\n    char c = ${btPort}.read();\n    if (c >= '1' && c < '1' + RELAY_COUNT) setRelay(c - '1', !relayState[c - '1']);\n  }`);
  }

  const web = esp32 && features.includes('wifi');
  if (web) {
    lib('#include <WiFi.h>', 'WiFi (ESP32 core)');
    lib('#include <WebServer.h>', 'WebServer (ESP32 core)');
    b.decls.push('const char* WIFI_NAME = "YourWiFi";\nconst char* WIFI_PASS = "YourPassword";\nWebServer server(80);');
    const rows = b.show.map(([l, e, u]) => `  html += "<p><b>${l}</b>: " + String(${e}) + " ${u}</p>";`).join('\n');
    const relayHtml = relays.length ? '  for (int i = 0; i < RELAY_COUNT; i++) html += "<p><a href=\\"/toggle?ch=" + String(i) + "\\"><button>Switch " + String(i + 1) + ": " + (relayState[i] ? "ON" : "OFF") + "</button></a></p>";\n' : '';
    out.push(`void handleRoot() {\n  String html = "<meta name=viewport content='width=device-width'><meta http-equiv=refresh content=5><h2>${projectName.replace(/"/g, '')}</h2>";\n  html += alarmOn ? "<h3 style='color:red'>ALARM</h3>" : "<h3 style='color:green'>OK</h3>";\n${rows}\n${relayHtml}  server.send(200, "text/html", html);\n}`);
    if (relays.length) out.push('void handleToggle() {\n  int ch = server.arg("ch").toInt();\n  setRelay(ch, !relayState[ch]);\n  server.sendHeader("Location", "/");\n  server.send(303);\n}');
    b.setup.push(`  WiFi.begin(WIFI_NAME, WIFI_PASS);\n  Serial.print("Wi-Fi");\n  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) { delay(250); Serial.print('.'); }\n  Serial.println();\n  Serial.print("Open this on your phone: http://"); Serial.println(WiFi.localIP());\n  server.on("/", handleRoot);${relays.length ? '\n  server.on("/toggle", handleToggle);' : ''}\n  server.begin();`);
    rules.push('  server.handleClient();');
  }

  const printLine = b.show.length
    ? b.show.map(([l, e, u], i) => `    Serial.print("${i ? ' | ' : ''}${l}: "); Serial.print(${e}); Serial.print("${u}");`).join('\n') + '\n    Serial.println(alarmOn ? "  << ALARM" : "");'
    : '    Serial.println(alarmOn ? "ALARM" : "running");';
  const board = {
    avr: items.some((i) => i.model === 'NANO-R3') ? 'Arduino Nano (ATmega328P)' : 'Arduino Uno',
    esp32: 'ESP32 Dev Module (ESP32 Arduino core 3.x)',
    pico: 'Raspberry Pi Pico W (Earle Philhower arduino-pico core)',
    stm32: 'Generic STM32F4 / BlackPill F411CE (STM32duino core)',
    linux: '',
    fc: '',
  }[f];
  const decls = b.decls.join('\n').replace(/void IRAM_ATTR_FIX /g, esp32 ? 'void IRAM_ATTR ' : 'void ');
  const content = `/*
 * ${projectName} — starter firmware generated by Albayraq
 * Board: ${board}
 * Parts: ${items.filter((i) => !['power_supply', 'wiring_kit', 'controller', 'regulator'].includes(i.role)).map((i) => i.name).join(', ')}
 * Pins below match the exported wiring exactly.
 * Open Tools → Serial Monitor at 115200 baud to see the readings.
 * Thresholds are starting points: tune them on the real project.
 */
${b.includes.join('\n')}

bool alarmOn = false;
int counter = 0;
${decls}

${out.join('\n\n')}

void setup() {
  Serial.begin(115200);
${b.setup.join('\n')}
  Serial.println("${projectName.replace(/"/g, '')} ready");
}

void loop() {
${b.read.join('\n')}

${rules.join('\n')}

  static unsigned long lastShow = 0;
  if (millis() - lastShow > 1000) {
${printLine}
${display.split('\n').filter(Boolean).map((l) => `  ${l}`).join('\n')}
    lastShow = millis();
  }
  delay(20);
}
`;
  return {
    filename: `${slug(projectName)}.ino`,
    language: 'cpp',
    content: content.replace(/\n{3,}/g, '\n\n'),
    libraries: b.libs,
    upload_steps: [
      `Arduino IDE → Tools → Board: ${board}`,
      ...(b.libs.filter((l) => !/built in|core\)/.test(l)).length ? [`Library Manager → install: ${b.libs.filter((l) => !/built in|core\)/.test(l)).join(', ')}`] : []),
      ...(web ? ['Put your Wi-Fi name and password at the top of the file'] : []),
      'Plug in USB, upload, then open the Serial Monitor at 115200 baud',
      ...(relayUse.length ? [`Relay channels: ${relayUse.map((r, i) => `${i + 1} = ${r}`).join(', ')}`] : []),
    ],
  };
}
