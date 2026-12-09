// Everything a builder needs to compile the starter code: the board package,
// each library with its official source, the Library Manager name, ready-to-copy
// install commands, and a PlatformIO project file.

import type { ControllerFamily } from './specs.ts';

export interface LibraryInfo {
  name: string;
  builtin: boolean;
  /** Name to search in Arduino IDE → Library Manager. */
  manager_name: string | null;
  url: string;
  pio: string | null;
  install: string | null;
  note_en: string;
  note_ar: string;
}

export interface BoardInfo {
  name: string;
  board_manager_url: string | null;
  core_install: string | null;
  fqbn: string | null;
  steps_en: string[];
  steps_ar: string[];
}

export interface Toolchain {
  board: BoardInfo;
  libraries: LibraryInfo[];
  platformio_ini: string | null;
  arduino_cli: string[];
}

const LIBS: Record<string, Omit<LibraryInfo, 'name'>> = {
  'QTRSensors (Pololu)': {
    builtin: false,
    manager_name: 'QTRSensors',
    url: 'https://github.com/pololu/qtr-sensors-arduino',
    pio: 'pololu/QTRSensors',
    install: 'arduino-cli lib install "QTRSensors"',
    note_en: 'Reads the QTR-8RC reflectance array (RC timing).',
    note_ar: 'لقراءة حساس الخط QTR-8RC.',
  },
  Adafruit_VL53L0X: {
    builtin: false,
    manager_name: 'Adafruit_VL53L0X',
    url: 'https://github.com/adafruit/Adafruit_VL53L0X',
    pio: 'adafruit/Adafruit_VL53L0X',
    install: 'arduino-cli lib install "Adafruit_VL53L0X"',
    note_en: 'Time-of-flight distance sensor over I²C.',
    note_ar: 'لحساس المسافة بالليزر VL53L0X.',
  },
  ESP32Servo: {
    builtin: false,
    manager_name: 'ESP32Servo',
    url: 'https://github.com/madhephaestus/ESP32Servo',
    pio: 'madhephaestus/ESP32Servo',
    install: 'arduino-cli lib install "ESP32Servo"',
    note_en: 'Servo control on ESP32 boards.',
    note_ar: 'لتحريك السيرفو على ESP32.',
  },
  Servo: {
    builtin: true,
    manager_name: 'Servo',
    url: 'https://github.com/arduino-libraries/Servo',
    pio: 'arduino-libraries/Servo',
    install: 'arduino-cli lib install "Servo"',
    note_en: 'Comes with the Arduino IDE.',
    note_ar: 'موجودة مع برنامج Arduino IDE.',
  },
  'Adafruit PWM Servo Driver': {
    builtin: false,
    manager_name: 'Adafruit PWM Servo Driver Library',
    url: 'https://github.com/adafruit/Adafruit-PWM-Servo-Driver-Library',
    pio: 'adafruit/Adafruit PWM Servo Driver Library',
    install: 'arduino-cli lib install "Adafruit PWM Servo Driver Library"',
    note_en: 'Drives up to 16 servos through the PCA9685 board.',
    note_ar: 'لتشغيل لحد 16 سيرفو عن طريق لوحة PCA9685.',
  },
  'BluetoothSerial (ESP32 core)': {
    builtin: true,
    manager_name: null,
    url: 'https://github.com/espressif/arduino-esp32/tree/master/libraries/BluetoothSerial',
    pio: null,
    install: null,
    note_en: 'Part of the ESP32 board package; nothing to install.',
    note_ar: 'جزء من حزمة لوحة ESP32، ما بدها تركيب.',
  },
  'SoftwareSerial (built in)': {
    builtin: true,
    manager_name: null,
    url: 'https://docs.arduino.cc/learn/built-in-libraries/software-serial/',
    pio: null,
    install: null,
    note_en: 'Part of the Arduino AVR core; used for the HC-05 so USB upload keeps working.',
    note_ar: 'جزء من حزمة Arduino AVR، بنستخدمها للبلوتوث HC-05 عشان رفع الكود بالـUSB يضل شغّال.',
  },
  'Wire (built in)': {
    builtin: true,
    manager_name: null,
    url: 'https://docs.arduino.cc/language-reference/en/functions/communication/wire/',
    pio: null,
    install: null,
    note_en: 'I²C, part of every Arduino board package.',
    note_ar: 'لاتصال I²C، موجودة مع كل حزم اللوحات.',
  },
  gpiozero: {
    builtin: true,
    manager_name: null,
    url: 'https://gpiozero.readthedocs.io',
    pio: null,
    install: 'sudo apt install python3-gpiozero',
    note_en: 'Pre-installed on Raspberry Pi OS.',
    note_ar: 'موجودة جاهزة على نظام Raspberry Pi OS.',
  },
  "DHT sensor library": { builtin: false, manager_name: "DHT sensor library", url: "https://github.com/adafruit/DHT-sensor-library", pio: "adafruit/DHT sensor library", install: "arduino-cli lib install \"DHT sensor library\"", note_en: "Reads DHT11 / DHT22 temperature and humidity.", note_ar: "لقراءة حساس الحرارة والرطوبة DHT." },
  "Adafruit Unified Sensor": { builtin: false, manager_name: "Adafruit Unified Sensor", url: "https://github.com/adafruit/Adafruit_Sensor", pio: "adafruit/Adafruit Unified Sensor", install: "arduino-cli lib install \"Adafruit Unified Sensor\"", note_en: "Needed by the DHT and BME280 libraries.", note_ar: "مطلوبة لمكتبات DHT وBME280." },
  "OneWire": { builtin: false, manager_name: "OneWire", url: "https://github.com/PaulStoffregen/OneWire", pio: "paulstoffregen/OneWire", install: "arduino-cli lib install \"OneWire\"", note_en: "1-Wire bus for the DS18B20 probe.", note_ar: "لناقل 1-Wire تبع حساس DS18B20." },
  "DallasTemperature": { builtin: false, manager_name: "DallasTemperature", url: "https://github.com/milesburton/Arduino-Temperature-Control-Library", pio: "milesburton/DallasTemperature", install: "arduino-cli lib install \"DallasTemperature\"", note_en: "Reads the DS18B20 waterproof probe.", note_ar: "لقراءة حساس الحرارة المقاوم للمي DS18B20." },
  "Adafruit SHT31 Library": { builtin: false, manager_name: "Adafruit SHT31 Library", url: "https://github.com/adafruit/Adafruit_SHT31", pio: "adafruit/Adafruit SHT31 Library", install: "arduino-cli lib install \"Adafruit SHT31 Library\"", note_en: "Temperature and humidity (SHT31).", note_ar: "للحرارة والرطوبة (SHT31)." },
  "Adafruit AHTX0": { builtin: false, manager_name: "Adafruit AHTX0", url: "https://github.com/adafruit/Adafruit_AHTX0", pio: "adafruit/Adafruit AHTX0", install: "arduino-cli lib install \"Adafruit AHTX0\"", note_en: "Temperature and humidity (AHT10/AHT20).", note_ar: "للحرارة والرطوبة (AHT20)." },
  "Adafruit BME280 Library": { builtin: false, manager_name: "Adafruit BME280 Library", url: "https://github.com/adafruit/Adafruit_BME280_Library", pio: "adafruit/Adafruit BME280 Library", install: "arduino-cli lib install \"Adafruit BME280 Library\"", note_en: "Temperature, humidity and pressure.", note_ar: "للحرارة والرطوبة والضغط الجوي." },
  "BH1750": { builtin: false, manager_name: "BH1750", url: "https://github.com/claws/BH1750", pio: "claws/BH1750", install: "arduino-cli lib install \"BH1750\"", note_en: "Light level in lux.", note_ar: "لقياس الإضاءة باللوكس." },
  "SparkFun MAX3010x Pulse and Proximity Sensor Library": { builtin: false, manager_name: "SparkFun MAX3010x Pulse and Proximity Sensor Library", url: "https://github.com/sparkfun/SparkFun_MAX3010x_Sensor_Library", pio: "sparkfun/SparkFun MAX3010x Pulse and Proximity Sensor Library", install: "arduino-cli lib install \"SparkFun MAX3010x Pulse and Proximity Sensor Library\"", note_en: "Heart rate from the MAX30102.", note_ar: "لقراءة النبض من MAX30102." },
  "HX711": { builtin: false, manager_name: "HX711", url: "https://github.com/bogde/HX711", pio: "bogde/HX711", install: "arduino-cli lib install \"HX711\"", note_en: "Reads the load cell amplifier.", note_ar: "لقراءة حساس الوزن HX711." },
  "Adafruit INA219": { builtin: false, manager_name: "Adafruit INA219", url: "https://github.com/adafruit/Adafruit_INA219", pio: "adafruit/Adafruit INA219", install: "arduino-cli lib install \"Adafruit INA219\"", note_en: "Current and voltage monitor.", note_ar: "لقياس التيار والجهد." },
  "TinyGPSPlus": { builtin: false, manager_name: "TinyGPSPlus", url: "https://github.com/mikalhart/TinyGPSPlus", pio: "mikalhart/TinyGPSPlus", install: "arduino-cli lib install \"TinyGPSPlus\"", note_en: "Decodes GPS sentences into latitude and longitude.", note_ar: "لتحويل بيانات الـ GPS لإحداثيات." },
  "Adafruit Fingerprint Sensor Library": { builtin: false, manager_name: "Adafruit Fingerprint Sensor Library", url: "https://github.com/adafruit/Adafruit-Fingerprint-Sensor-Library", pio: "adafruit/Adafruit Fingerprint Sensor Library", install: "arduino-cli lib install \"Adafruit Fingerprint Sensor Library\"", note_en: "AS608 / R307 fingerprint sensors (includes the enrol example).", note_ar: "لحساس البصمة، وفيها مثال تسجيل البصمات." },
  "MFRC522": { builtin: false, manager_name: "MFRC522", url: "https://github.com/miguelbalboa/rfid", pio: "miguelbalboa/MFRC522", install: "arduino-cli lib install \"MFRC522\"", note_en: "RC522 RFID card reader.", note_ar: "لقارئ البطاقات RC522." },
  "Keypad": { builtin: false, manager_name: "Keypad", url: "https://github.com/Chris--A/Keypad", pio: "chris--a/Keypad", install: "arduino-cli lib install \"Keypad\"", note_en: "Matrix keypads.", note_ar: "للوحة الأرقام." },
  "Adafruit NeoPixel": { builtin: false, manager_name: "Adafruit NeoPixel", url: "https://github.com/adafruit/Adafruit_NeoPixel", pio: "adafruit/Adafruit NeoPixel", install: "arduino-cli lib install \"Adafruit NeoPixel\"", note_en: "WS2812B addressable LEDs.", note_ar: "لشرائط الإضاءة WS2812B." },
  "LedControl": { builtin: false, manager_name: "LedControl", url: "https://github.com/wayoda/LedControl", pio: "wayoda/LedControl", install: "arduino-cli lib install \"LedControl\"", note_en: "MAX7219 LED matrix.", note_ar: "لمصفوفة الليدات MAX7219." },
  "Stepper": { builtin: true, manager_name: "Stepper", url: "https://github.com/arduino-libraries/Stepper", pio: "arduino-libraries/Stepper", install: "arduino-cli lib install \"Stepper\"", note_en: "Comes with the Arduino IDE.", note_ar: "موجودة مع Arduino IDE." },
  "DFRobotDFPlayerMini": { builtin: false, manager_name: "DFRobotDFPlayerMini", url: "https://github.com/DFRobot/DFRobotDFPlayerMini", pio: "dfrobot/DFRobotDFPlayerMini", install: "arduino-cli lib install \"DFRobotDFPlayerMini\"", note_en: "Plays MP3 files from the SD card.", note_ar: "لتشغيل ملفات MP3 من بطاقة الذاكرة." },
  "IRremote": { builtin: false, manager_name: "IRremote", url: "https://github.com/Arduino-IRremote/Arduino-IRremote", pio: "z3t0/IRremote", install: "arduino-cli lib install \"IRremote\"", note_en: "Reads TV-style IR remotes.", note_ar: "لقراءة الريموت." },
  "RTClib": { builtin: false, manager_name: "RTClib", url: "https://github.com/adafruit/RTClib", pio: "adafruit/RTClib", install: "arduino-cli lib install \"RTClib\"", note_en: "DS3231 real-time clock.", note_ar: "لساعة الوقت الحقيقي DS3231." },
  "Adafruit SSD1306": { builtin: false, manager_name: "Adafruit SSD1306", url: "https://github.com/adafruit/Adafruit_SSD1306", pio: "adafruit/Adafruit SSD1306", install: "arduino-cli lib install \"Adafruit SSD1306\"", note_en: "0.96\" OLED screens.", note_ar: "لشاشة OLED." },
  "Adafruit GFX Library": { builtin: false, manager_name: "Adafruit GFX Library", url: "https://github.com/adafruit/Adafruit-GFX-Library", pio: "adafruit/Adafruit GFX Library", install: "arduino-cli lib install \"Adafruit GFX Library\"", note_en: "Text and graphics for Adafruit screens.", note_ar: "للكتابة والرسم على الشاشات." },
  "LiquidCrystal I2C": { builtin: false, manager_name: "LiquidCrystal I2C", url: "https://github.com/johnrickman/LiquidCrystal_I2C", pio: "marcoschwartz/LiquidCrystal_I2C", install: "arduino-cli lib install \"LiquidCrystal I2C\"", note_en: "16\u00d72 / 20\u00d74 LCD with an I\u00b2C backpack.", note_ar: "لشاشة LCD مع I2C." },
  "TM1637": { builtin: false, manager_name: "TM1637", url: "https://github.com/avishorp/TM1637", pio: "smougenot/TM1637", install: "arduino-cli lib install \"TM1637\"", note_en: "4-digit seven-segment display.", note_ar: "لشاشة الأرقام الأربعة." },
  "Adafruit ILI9341": { builtin: false, manager_name: "Adafruit ILI9341", url: "https://github.com/adafruit/Adafruit_ILI9341", pio: "adafruit/Adafruit ILI9341", install: "arduino-cli lib install \"Adafruit ILI9341\"", note_en: "2.8\" colour TFT.", note_ar: "للشاشة الملونة 2.8 إنش." },
  "SPI (built in)": { builtin: true, manager_name: null, url: "https://docs.arduino.cc/language-reference/en/communication/SPI/", pio: null, install: null, note_en: "SPI bus, part of every board package.", note_ar: "لناقل SPI، موجودة مع كل حزم اللوحات." },
  "SD (built in)": { builtin: true, manager_name: null, url: "https://docs.arduino.cc/libraries/sd/", pio: null, install: null, note_en: "Memory-card logging, part of the board package.", note_ar: "لبطاقة الذاكرة، موجودة مع حزمة اللوحة." },
  "WiFi (ESP32 core)": { builtin: true, manager_name: null, url: "https://docs.espressif.com/projects/arduino-esp32/en/latest/api/wifi.html", pio: null, install: null, note_en: "Part of the ESP32 board package.", note_ar: "جزء من حزمة ESP32." },
  "WebServer (ESP32 core)": { builtin: true, manager_name: null, url: "https://github.com/espressif/arduino-esp32/tree/master/libraries/WebServer", pio: null, install: null, note_en: "Phone page served by the ESP32; part of the board package.", note_ar: "صفحة التحكم من التلفون، جزء من حزمة ESP32." },
  'Betaflight 4.5+': {
    builtin: false,
    manager_name: null,
    url: 'https://github.com/betaflight/betaflight-configurator/releases',
    pio: null,
    install: null,
    note_en: 'Install Betaflight Configurator on the PC, then flash the flight controller from it.',
    note_ar: 'نزّل برنامج Betaflight Configurator على الكمبيوتر وحمّل منه الفيرموير على متحكم الطيران.',
  },
};

// Libraries the generated code includes even when the list above does not name them.
const ALWAYS: Partial<Record<ControllerFamily, string[]>> = {};

const BOARDS: Record<ControllerFamily, BoardInfo & { pio: string | null }> = {
  avr: {
    name: 'Arduino AVR Boards (Nano / Uno)',
    board_manager_url: null,
    core_install: 'arduino-cli core install arduino:avr',
    fqbn: 'arduino:avr:nano',
    steps_en: ['Arduino IDE → Tools → Board → Arduino AVR Boards → Arduino Nano', 'Tools → Processor → ATmega328P (try "Old Bootloader" if upload fails on a clone)'],
    steps_ar: ['Arduino IDE ← Tools ← Board ← Arduino AVR Boards ← Arduino Nano', 'Tools ← Processor ← ATmega328P (إذا ما رفع على نسخة صينية جرّب "Old Bootloader")'],
    pio: '[env:nano]\nplatform = atmelavr\nboard = nanoatmega328\nframework = arduino',
  },
  esp32: {
    name: 'ESP32 by Espressif Systems',
    board_manager_url: 'https://espressif.github.io/arduino-esp32/package_esp32_index.json',
    core_install: 'arduino-cli core install esp32:esp32 --additional-urls https://espressif.github.io/arduino-esp32/package_esp32_index.json',
    fqbn: 'esp32:esp32:esp32',
    steps_en: ['Arduino IDE → File → Preferences → Additional boards manager URLs → paste the URL below', 'Tools → Board → Boards Manager → install "esp32 by Espressif Systems"', 'Tools → Board → esp32 → ESP32 Dev Module'],
    steps_ar: ['Arduino IDE ← File ← Preferences ← Additional boards manager URLs ← الصق الرابط تحت', 'Tools ← Board ← Boards Manager ← ركّب "esp32 by Espressif Systems"', 'Tools ← Board ← esp32 ← ESP32 Dev Module'],
    pio: '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nframework = arduino',
  },
  pico: {
    name: 'Raspberry Pi Pico/RP2040 by Earle Philhower',
    board_manager_url: 'https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json',
    core_install: 'arduino-cli core install rp2040:rp2040 --additional-urls https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json',
    fqbn: 'rp2040:rp2040:rpipicow',
    steps_en: ['Arduino IDE → File → Preferences → Additional boards manager URLs → paste the URL below', 'Boards Manager → install "Raspberry Pi Pico/RP2040" by Earle Philhower', 'Tools → Board → Raspberry Pi Pico W; hold BOOTSEL while plugging in for the first upload'],
    steps_ar: ['Arduino IDE ← File ← Preferences ← Additional boards manager URLs ← الصق الرابط تحت', 'Boards Manager ← ركّب "Raspberry Pi Pico/RP2040" تبع Earle Philhower', 'Tools ← Board ← Raspberry Pi Pico W، وأول مرة اضغط زر BOOTSEL وإنت بتوصل الكيبل'],
    pio: '[env:pico]\nplatform = https://github.com/maxgerhardt/platform-raspberrypi.git\nboard = rpipicow\nframework = arduino\nboard_build.core = earlephilhower',
  },
  stm32: {
    name: 'STM32 MCU based boards (STM32duino)',
    board_manager_url: 'https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json',
    core_install: 'arduino-cli core install STMicroelectronics:stm32 --additional-urls https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json',
    fqbn: 'STMicroelectronics:stm32:GenF4',
    steps_en: ['Add the board manager URL below in File → Preferences', 'Boards Manager → install "STM32 MCU based boards"', 'Tools → Board → Generic STM32F4 series → Board part number: BlackPill F411CE; upload method: STM32CubeProgrammer (DFU)'],
    steps_ar: ['ضيف رابط اللوحات تحت من File ← Preferences', 'Boards Manager ← ركّب "STM32 MCU based boards"', 'Tools ← Board ← Generic STM32F4 series ← BlackPill F411CE، وطريقة الرفع STM32CubeProgrammer (DFU)'],
    pio: '[env:blackpill]\nplatform = ststm32\nboard = blackpill_f411ce\nframework = arduino\nupload_protocol = dfu',
  },
  linux: {
    name: 'Raspberry Pi OS (Python 3)',
    board_manager_url: null,
    core_install: null,
    fqbn: null,
    steps_en: ['Copy the .py file to the Pi', 'Run it with python3'],
    steps_ar: ['انسخ ملف الـpy على الـRaspberry Pi', 'شغّله بأمر python3'],
    pio: null,
  },
  fc: {
    name: 'Betaflight',
    board_manager_url: null,
    core_install: null,
    fqbn: null,
    steps_en: ['Install Betaflight Configurator', 'Flash the target that matches your flight controller', 'Open the CLI tab and paste the setup file'],
    steps_ar: ['نزّل Betaflight Configurator', 'حمّل الفيرموير المناسب لمتحكم الطيران', 'افتح تبويب CLI والصق ملف الإعدادات'],
    pio: null,
  },
};

const UNO: BoardInfo & { pio: string | null } = {
  name: 'Arduino AVR Boards (Uno)',
  board_manager_url: null,
  core_install: 'arduino-cli core install arduino:avr',
  fqbn: 'arduino:avr:uno',
  steps_en: ['Arduino IDE → Tools → Board → Arduino AVR Boards → Arduino Uno', 'Tools → Port → pick the COM / USB port that appears when you plug the board in'],
  steps_ar: ['Arduino IDE ← Tools ← Board ← Arduino AVR Boards ← Arduino Uno', 'Tools ← Port ← اختار المنفذ اللي بيطلع لما توصل اللوحة'],
  pio: '[env:uno]\nplatform = atmelavr\nboard = uno\nframework = arduino',
};

export function buildToolchain(family: ControllerFamily, libraryNames: string[], sketchDir: string, controllerModel?: string): Toolchain {
  const names = [...new Set([...libraryNames, ...(ALWAYS[family] ?? [])])];
  const libraries: LibraryInfo[] = names.map((name) => {
    const info = LIBS[name];
    return info
      ? { name, ...info }
      : { name, builtin: false, manager_name: name, url: `https://www.arduino.cc/reference/en/libraries/`, pio: null, install: `arduino-cli lib install "${name}"`, note_en: '', note_ar: '' };
  });
  const board = family === 'avr' && controllerModel === 'UNO-R3' ? UNO : BOARDS[family];
  const deps = libraries.filter((l) => l.pio && !l.builtin).map((l) => l.pio as string);
  const platformio_ini = board.pio
    ? `; PlatformIO project for the Albayraq starter code\n[platformio]\nsrc_dir = ${sketchDir}\n\n${board.pio}\nmonitor_speed = 115200${deps.length ? `\nlib_deps =\n${deps.map((d) => `  ${d}`).join('\n')}` : ''}\n`
    : null;
  const arduino_cli = [
    ...(board.core_install ? [board.core_install] : []),
    ...libraries.filter((l) => l.install && !l.builtin).map((l) => l.install as string),
    ...(board.fqbn ? [`arduino-cli compile --fqbn ${board.fqbn} ${sketchDir}`, `arduino-cli upload -p <PORT> --fqbn ${board.fqbn} ${sketchDir}`] : []),
  ];
  const { pio: _pio, ...boardInfo } = board;
  void _pio;
  return { board: boardInfo, libraries, platformio_ini, arduino_cli };
}

export function librariesMarkdown(tc: Toolchain, codeFile: string): string {
  const lines = [
    `# Libraries and board setup / المكتبات وإعداد اللوحة`,
    '',
    `Code file / ملف الكود: \`${codeFile}\``,
    '',
    `## 1. Board / اللوحة: ${tc.board.name}`,
    ...tc.board.steps_ar.map((s, i) => `${i + 1}. ${s}`),
    '',
    ...tc.board.steps_en.map((s, i) => `${i + 1}. ${s}`),
    ...(tc.board.board_manager_url ? ['', `Boards manager URL: ${tc.board.board_manager_url}`] : []),
    '',
    '## 2. Libraries / المكتبات',
    ...(tc.libraries.length
      ? tc.libraries.map((l) => `- **${l.name}** — ${l.builtin ? 'built in / موجودة جاهزة' : `Library Manager: "${l.manager_name}"`} — ${l.url}${l.note_ar ? `\n  - ${l.note_ar} / ${l.note_en}` : ''}`)
      : ['- No extra libraries needed / ما في مكتبات إضافية.']),
    '',
    '## 3. Command line (optional) / سطر الأوامر (اختياري)',
    '```bash',
    ...tc.arduino_cli,
    '```',
    ...(tc.platformio_ini ? ['', 'PlatformIO: open this folder and press Build — `platformio.ini` is included.'] : []),
    '',
  ];
  return lines.join('\n');
}
