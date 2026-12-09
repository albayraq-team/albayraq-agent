// Pictorial wiring view: every module drawn the way it looks on the bench
// (Arduino Nano, L298N, HC-SR04, TT motor, battery pack…) with its pins in
// their real order, and the numbered, colour-coded wires running from pin to
// pin. Same wire numbers and colours as the schematic and the wiring guide.

import type { Wiring, WiringNode } from './engine.ts';
import { numberWires, type NumberedWire } from './wiringview.ts';

type Side = 'top' | 'bottom' | 'left' | 'right';
interface Pin {
  x: number;
  y: number;
  side: Side;
}
interface Art {
  w: number;
  h: number;
  body: string;
  pins: Record<string, Pin>;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const t = (x: number, y: number, s: string, size = 9, fill = '#fff', anchor = 'middle', extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-family="ui-monospace,Menlo,Consolas,monospace" ${extra}>${esc(s)}</text>`;

function board(w: number, h: number, fill: string, rx = 6): string {
  const hole = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="4.2" fill="#f1f3f5" stroke="#ced4da" stroke-width="1.2"/>`;
  return `<rect x="1" y="3" width="${w}" height="${h}" rx="${rx}" fill="#000" opacity=".18"/>
<rect width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="rgba(0,0,0,.35)"/>
<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="${rx - 1}" fill="none" stroke="rgba(255,255,255,.18)"/>
${w > 90 && h > 55 ? hole(9, 9) + hole(w - 9, 9) + hole(9, h - 9) + hole(w - 9, h - 9) : ''}`;
}

function chip(x: number, y: number, w: number, h: number, label = ''): string {
  let legs = '';
  for (let i = 4; i < w - 2; i += 5) legs += `<rect x="${x + i}" y="${y - 2}" width="2" height="2" fill="#adb5bd"/><rect x="${x + i}" y="${y + h}" width="2" height="2" fill="#adb5bd"/>`;
  return `${legs}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="#212529"/>${label ? t(x + w / 2, y + h / 2 + 3, label, 7, '#868e96') : ''}`;
}

/** A row of header pins along one edge, labels inside the board. */
function header(names: string[], x0: number, y: number, pitch: number, side: Side, pins: Record<string, Pin>, labelColor = '#fff'): string {
  let out = `<rect x="${x0 - pitch / 2}" y="${y - 5}" width="${pitch * names.length}" height="10" rx="2" fill="#1a1a1a"/>`;
  names.forEach((n, i) => {
    const x = x0 + i * pitch;
    out += `<rect x="${x - 2.5}" y="${y - 2.5}" width="5" height="5" fill="#e9c46a" stroke="#a87b2a" stroke-width=".6"/>`;
    const rot = pitch < 26;
    const ly = side === 'top' ? y + 9 : y - 9;
    out += rot
      ? t(x + 3, ly, n, 7.5, labelColor, side === 'top' ? 'end' : 'start', `transform="rotate(-90 ${x + 3} ${ly})"`)
      : t(x, side === 'top' ? y + 16 : y - 10, n, 8, labelColor);
    if (!pins[n]) pins[n] = { x, y, side };
  });
  return out;
}

/** Vertical header (pins down a left/right edge). */
function vheader(names: string[], x: number, y0: number, pitch: number, side: Side, pins: Record<string, Pin>, labelColor = '#fff'): string {
  let out = `<rect x="${x - 5}" y="${y0 - pitch / 2}" width="10" height="${pitch * names.length}" rx="2" fill="#1a1a1a"/>`;
  names.forEach((n, i) => {
    const y = y0 + i * pitch;
    out += `<rect x="${x - 2.5}" y="${y - 2.5}" width="5" height="5" fill="#e9c46a" stroke="#a87b2a" stroke-width=".6"/>`;
    out += t(side === 'left' ? x + 9 : x - 9, y + 3, n, 7.5, labelColor, side === 'left' ? 'start' : 'end');
    if (!pins[n]) pins[n] = { x, y, side };
  });
  return out;
}

/** Blue screw terminal block. */
function terminal(names: string[], x0: number, y: number, side: Side, pins: Record<string, Pin>, vertical = false): string {
  const pitch = 20;
  let out = '';
  names.forEach((n, i) => {
    const x = vertical ? x0 : x0 + i * pitch;
    const yy = vertical ? y + i * pitch : y;
    out += `<rect x="${x - 9}" y="${yy - 9}" width="18" height="18" rx="2" fill="#1c7ed6" stroke="#0b4f8a"/><circle cx="${x}" cy="${yy}" r="5" fill="#ced4da" stroke="#868e96"/><path d="M${x - 3.5} ${yy} H${x + 3.5}" stroke="#495057" stroke-width="1.4"/>`;
    const lx = vertical ? (side === 'left' ? x + 14 : x - 14) : x;
    const ly = vertical ? yy + 3 : side === 'bottom' ? yy - 13 : yy + 19;
    out += t(lx, ly, n, 8, '#fff', vertical ? (side === 'left' ? 'start' : 'end') : 'middle');
    if (!pins[n]) pins[n] = { x, y: yy, side };
  });
  return out;
}

/** Wire leads (battery, motor, servo pigtail) ending in a connector pin. */
function lead(x1: number, y1: number, x2: number, y2: number, color: string): string {
  return `<path d="M${x1} ${y1} C${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}" fill="none" stroke="#212529" stroke-width="4" stroke-linecap="round"/><path d="M${x1} ${y1} C${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/>`;
}

function place(names: string[], known: string[]): { known: string[]; extra: string[] } {
  return { known, extra: names.filter((n) => !known.includes(n)) };
}

// ---------------------------------------------------------------------------
// Modules
// ---------------------------------------------------------------------------

const NANO_TOP = ['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND', 'RST', 'RX0', 'TX1'];
const NANO_BOTTOM = ['D13', '3V3', 'REF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST ', 'GND ', 'VIN'];
const PICO_TOP = ['GP0', 'GP1', 'GND', 'GP2', 'GP3', 'GP4', 'GP5', 'GND ', 'GP6', 'GP7', 'GP8', 'GP9', 'GND  ', 'GP10', 'GP11', 'GP12', 'GP13', 'GND   ', 'GP14', 'GP15'];
const PICO_BOTTOM = ['VBUS', 'VSYS', 'GND    ', '3V3_EN', '3V3', 'VREF', 'GP28', 'AGND', 'GP27', 'GP26', 'RUN', 'GP22', 'GND     ', 'GP21', 'GP20', 'GP19', 'GP18', 'GND      ', 'GP17', 'GP16'];
const ESP_TOP = ['EN', 'GPIO36', 'GPIO39', 'GPIO34', 'GPIO35', 'GPIO32', 'GPIO33', 'GPIO25', 'GPIO26', 'GPIO27', 'GPIO14', 'GPIO12', 'GPIO13', 'GND', 'VIN'];
const ESP_BOTTOM = ['GPIO23', 'GPIO22', 'GPIO1', 'GPIO3', 'GPIO21', 'GPIO19', 'GPIO18', 'GPIO5', 'GPIO17', 'GPIO16', 'GPIO4', 'GPIO2', 'GPIO15', 'GND ', '3V3'];

function controllerArt(node: WiringNode, used: string[]): Art {
  const m = node.model.toUpperCase();
  const pins: Record<string, Pin> = {};
  let top: string[];
  let bottom: string[];
  let fill: string;
  let name: string;
  let pitch = 18;
  if (m.includes('PICO')) {
    [top, bottom, fill, name, pitch] = [PICO_TOP, PICO_BOTTOM, '#1f7a3a', 'Pi Pico W', 16];
  } else if (m.includes('ESP32')) {
    [top, bottom, fill, name] = [ESP_TOP, ESP_BOTTOM, '#212529', 'ESP32'];
  } else if (m.includes('NANO') || m === 'OWNED' || used.some((p) => /^D\d+$/.test(p))) {
    [top, bottom, fill, name] = [NANO_TOP, NANO_BOTTOM, '#0b5fa5', m === 'OWNED' ? 'Arduino' : m.includes('UNO') ? 'Arduino Uno' : 'Arduino Nano'];
  } else {
    const power = used.filter((p) => /V|GND|3V3/.test(p) && !/^P[A-C]\d/.test(p));
    const sig = used.filter((p) => !power.includes(p));
    [top, bottom, fill, name] = [sig, power, m.includes('PILL') || m.includes('F411') ? '#212529' : '#2b5f3f', node.label.split(' ').slice(0, 2).join(' ')];
  }
  const alias: Record<string, string> = m.includes('PICO') ? { '5V': 'VSYS' } : m.includes('ESP32') ? { '5V': 'VIN' } : {};
  const all = [...top, ...bottom].map((x) => x.trim());
  const extra = used.filter((p) => !all.includes(alias[p] ?? p));
  // Drawn upright: the power/analog row faces left (battery and regulator),
  // the digital row faces right (motor driver).
  const n = Math.max(top.length, bottom.length + extra.length);
  const h = Math.max(240, n * pitch + 80);
  const w = 150;
  const y0 = 54;
  let body = board(w, h, fill, 8);
  body += `<rect x="${w / 2 - 13}" y="-14" width="26" height="26" rx="2" fill="#ced4da" stroke="#868e96"/><rect x="${w / 2 - 7}" y="-14" width="14" height="8" fill="#868e96"/>`;
  if (m.includes('ESP32')) {
    body += `<rect x="38" y="${h - 110}" width="74" height="80" rx="3" fill="#ced4da" stroke="#868e96"/>${t(75, h - 66, 'WROOM-32', 7, '#495057')}`;
  } else {
    body += chip(w / 2 - 20, h / 2 - 20, 40, 40, m.includes('PICO') ? 'RP2040' : 'MCU');
  }
  body += `<circle cx="${w / 2}" cy="34" r="3" fill="#69db7c"/>`;
  body += t(w / 2, h - 16, name, 9, '#ffffffcc', 'middle', 'font-weight="700"');
  body += vheader([...bottom.map((x) => x.trim()), ...extra], 12, y0, pitch, 'left', pins);
  body += vheader(top.map((x) => x.trim()), w - 12, y0, pitch, 'right', pins);
  for (const [from, to] of Object.entries(alias)) if (pins[to] && !pins[from]) pins[from] = pins[to];
  return { w, h, body, pins };
}

function driverArt(node: WiringNode, used: string[]): Art {
  const m = node.model.toUpperCase();
  const pins: Record<string, Pin> = {};
  if (m.includes('L298N')) {
    // Board turned a quarter: logic header and power terminal face the
    // controller (left), motor outputs face the motors (top and bottom).
    const w = 200;
    const h = 220;
    let body = board(w, h, '#c92a2a', 6);
    body += `<rect x="84" y="58" width="76" height="84" rx="3" fill="#212529"/>`;
    for (let i = 0; i < 9; i += 1) body += `<rect x="86" y="${61 + i * 9}" width="72" height="4.5" fill="#495057"/>`;
    body += chip(96, 152, 52, 20, 'L298N');
    body += terminal(['OUT1', 'OUT2'], 140, 18, 'top', pins);
    body += terminal(['OUT3', 'OUT4'], 140, h - 18, 'bottom', pins);
    body += terminal(['12V', 'GND', '5V'], 18, 26, 'left', pins, true);
    const logic = place(used, ['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB']);
    body += vheader([...logic.known, ...logic.extra.filter((p) => !pins[p])], 14, 106, 16, 'left', pins);
    body += t(122, 196, 'L298N', 9, '#ffffffcc', 'middle', 'font-weight="700"');
    return { w, h, body, pins };
  }
  // Small breakout (DRV8833 / TB6612) or a big one (BTS7960 / MDD10A).
  const big = /BTS|MDD/.test(m);
  const logic = used.filter((p) => /IN\d|PWM|DIR|EN|STBY/.test(p));
  const power = used.filter((p) => !logic.includes(p));
  const w = big ? 220 : 170;
  const h = Math.max(big ? 150 : 110, Math.max(logic.length, power.length) * 18 + 34);
  let body = board(w, h, big ? '#1864ab' : '#5f3dc4', 6);
  if (big) {
    body += `<rect x="${w / 2 - 40}" y="30" width="80" height="60" rx="3" fill="#212529"/>`;
    for (let i = 0; i < 9; i += 1) body += `<rect x="${w / 2 - 36 + i * 8}" y="32" width="4" height="56" fill="#495057"/>`;
  } else {
    body += chip(w / 2 - 18, h / 2 - 12, 36, 24, m.replace(/[^A-Z0-9]/g, '').slice(0, 8));
  }
  body += t(w / 2, h / 2 + (big ? 44 : 26), node.label, 8, '#ffffffcc', 'middle', 'font-weight="700"');
  body += vheader(logic, 12, 24, 18, 'left', pins);
  body += vheader(power, w - 12, 24, 18, 'right', pins);
  return { w, h: Math.max(h, Math.max(logic.length, power.length) * 18 + 30), body, pins };
}

function motorArt(node: WiringNode, used: string[]): Art {
  const m = node.model.toUpperCase();
  const pins: Record<string, Pin> = {};
  if (/KV/.test(m)) {
    const w = 120;
    const h = 110;
    let body = `<circle cx="70" cy="55" r="44" fill="#343a40" stroke="#212529" stroke-width="2"/><circle cx="70" cy="55" r="34" fill="#495057"/><circle cx="70" cy="55" r="7" fill="#ced4da"/>`;
    for (let i = 0; i < 6; i += 1) body += `<path d="M70 55 L${70 + 32 * Math.cos((i * Math.PI) / 3)} ${55 + 32 * Math.sin((i * Math.PI) / 3)}" stroke="#212529" stroke-width="5"/>`;
    body += lead(26, 55, 4, 55, '#868e96');
    pins[used[0] ?? 'A/B/C'] = { x: 4, y: 55, side: 'left' };
    body += t(70, 108, node.model, 8, '#495057');
    return { w, h, body, pins };
  }
  const tt = m.includes('TT');
  const w = 170;
  const h = 74;
  let body = '';
  if (tt) {
    body += `<rect x="62" y="6" width="100" height="62" rx="6" fill="#f4c430" stroke="#c9a227"/><circle cx="128" cy="37" r="10" fill="#fff" stroke="#adb5bd"/><rect x="124" y="27" width="8" height="20" fill="#f8f9fa"/>`;
    body += t(100, 62, 'TT 1:48', 8, '#7a5c00');
  } else {
    body += `<rect x="62" y="16" width="70" height="42" rx="4" fill="#adb5bd" stroke="#868e96"/><rect x="132" y="31" width="30" height="12" fill="#ced4da"/>`;
    body += t(97, 41, node.model, 7, '#343a40');
  }
  // motor can with two solder tabs on the left
  body += `<rect x="18" y="19" width="48" height="36" rx="16" fill="#ced4da" stroke="#868e96"/><rect x="22" y="23" width="40" height="28" rx="12" fill="#dee2e6"/>`;
  body += `<rect x="10" y="22" width="9" height="7" fill="#e9c46a" stroke="#a87b2a"/><rect x="10" y="45" width="9" height="7" fill="#e9c46a" stroke="#a87b2a"/>`;
  body += lead(10, 25, 0, 25, '#e03131') + lead(10, 48, 0, 48, '#212529');
  const plus = used.find((p) => p.includes('+')) ?? '+';
  const minus = used.find((p) => p !== plus) ?? '−';
  pins[plus] = { x: 0, y: 25, side: 'left' };
  pins[minus] = { x: 0, y: 48, side: 'left' };
  body += t(-2, 18, '+', 9, '#e03131', 'end') + t(-2, 60, '−', 9, '#212529', 'end');
  return { w, h, body, pins };
}

function batteryArt(node: WiringNode): Art {
  const m = node.model.toUpperCase();
  const pins: Record<string, Pin> = {};
  const w = 190;
  const h = 86;
  let body = '';
  if (m.includes('18650') || m.includes('AA')) {
    body += `<rect width="160" height="${h}" rx="6" fill="#212529"/>`;
    for (const y of [10, 46]) body += `<rect x="12" y="${y}" width="136" height="30" rx="14" fill="#1c7ed6"/><rect x="12" y="${y}" width="16" height="30" rx="6" fill="#adb5bd"/>${t(84, y + 19, m.includes('AA') ? 'AA 1.5V' : '18650 3.7V', 8, '#fff')}`;
  } else {
    body += `<rect width="160" height="${h}" rx="8" fill="#343a40" stroke="#212529"/><rect x="10" y="12" width="140" height="62" rx="4" fill="#f8f9fa"/>`;
    body += t(80, 36, node.model.replace(/-/g, ' '), 12, '#212529', 'middle', 'font-weight="700"');
    body += t(80, 56, 'LiPo', 10, '#e03131', 'middle', 'font-weight="700"');
  }
  body += lead(160, 30, w, 30, '#e03131') + lead(160, 58, w, 58, '#212529');
  body += `<rect x="${w - 4}" y="22" width="12" height="44" rx="2" fill="#fab005" stroke="#c88a00"/>`;
  pins['+'] = { x: w + 8, y: 30, side: 'right' };
  pins['−'] = { x: w + 8, y: 58, side: 'right' };
  pins['-'] = pins['−'];
  body += t(w + 12, 26, '+', 10, '#e03131', 'start') + t(w + 12, 70, '−', 10, '#212529', 'start');
  return { w: w + 10, h, body, pins };
}

function regulatorArt(node: WiringNode): Art {
  const m = node.model.toUpperCase();
  const pins: Record<string, Pin> = {};
  const w = 120;
  const h = 64;
  let body: string;
  if (m.includes('UBEC')) {
    body = `<rect x="20" y="10" width="80" height="44" rx="8" fill="#1a1a1a"/>${t(60, 36, 'UBEC 5V', 9, '#fff', 'middle', 'font-weight="700"')}`;
  } else {
    body = board(w, h, '#1971c2', 4);
    body += `<rect x="40" y="16" width="30" height="30" rx="3" fill="#212529"/>${t(55, 34, '22µH', 6, '#868e96')}<rect x="78" y="18" width="16" height="16" fill="#4dabf7" stroke="#1864ab"/><circle cx="86" cy="26" r="4" fill="#e9c46a"/>`;
    body += t(60, 58, m.includes('LM2596') ? 'LM2596' : 'MP1584', 7, '#ffffffcc');
  }
  for (const [n, x, y, side] of [['IN+', 6, 18, 'left'], ['IN−', 6, 46, 'left'], ['OUT+', w - 6, 18, 'right'], ['OUT−', w - 6, 46, 'right']] as const) {
    body += `<circle cx="${x}" cy="${y}" r="4.5" fill="#e9c46a" stroke="#a87b2a"/>`;
    body += t(side === 'left' ? x + 9 : x - 9, y + 3, n, 7, '#fff', side === 'left' ? 'start' : 'end');
    pins[n] = { x, y, side };
  }
  pins['IN-'] = pins['IN−'];
  pins['OUT-'] = pins['OUT−'];
  return { w, h, body, pins };
}

function sonarArt(used: string[]): Art {
  const pins: Record<string, Pin> = {};
  const w = 180;
  const h = 84;
  let body = board(w, h, '#1c7ed6', 4);
  for (const cx of [44, 136]) {
    body += `<circle cx="${cx}" cy="38" r="28" fill="#ced4da" stroke="#868e96" stroke-width="2"/><circle cx="${cx}" cy="38" r="21" fill="#495057"/>`;
    for (let i = -16; i <= 16; i += 4) body += `<path d="M${cx - 18} ${38 + i} H${cx + 18}" stroke="#343a40" stroke-width="1"/>`;
  }
  body += `<rect x="80" y="20" width="20" height="10" rx="4" fill="#adb5bd"/>${t(90, 56, 'HC-SR04', 7, '#fff')}`;
  body += header(place(used, ['VCC', 'TRIG', 'ECHO', 'GND']).known.concat(place(used, ['VCC', 'TRIG', 'ECHO', 'GND']).extra), 63, h - 6, 18, 'bottom', pins);
  return { w, h, body, pins };
}

function lineArrayArt(node: WiringNode, used: string[]): Art {
  const pins: Record<string, Pin> = {};
  const n = Math.max(5, used.filter((p) => /^(IR|S)\d/.test(p)).length || (node.model.includes('16') ? 8 : 5));
  const w = Math.max(200, used.length * 20 + 40, n * 30 + 30);
  const h = 70;
  let body = board(w, h, '#212529', 4);
  for (let i = 0; i < n; i += 1) {
    const x = 25 + i * ((w - 50) / Math.max(1, n - 1));
    body += `<circle cx="${x - 6}" cy="${h - 20}" r="5" fill="#1971c2"/><circle cx="${x + 6}" cy="${h - 20}" r="5" fill="#343a40" stroke="#868e96"/>`;
  }
  body += t(w / 2, h - 5, node.label, 7, '#ced4da');
  body += header(used, 30, 10, 20, 'top', pins);
  return { w, h, body, pins };
}

function servoArt(node: WiringNode, used: string[]): Art {
  const pins: Record<string, Pin> = {};
  const big = /MG996|DS32|ST32/.test(node.model.toUpperCase());
  const w = 170;
  const h = 80;
  let body = `<rect x="60" y="14" width="100" height="52" rx="4" fill="${big ? '#212529' : '#1c7ed6'}"/><rect x="52" y="30" width="116" height="10" rx="2" fill="${big ? '#343a40' : '#1864ab'}"/>`;
  body += `<circle cx="138" cy="26" r="12" fill="#f8f9fa" stroke="#adb5bd"/><rect x="106" y="21" width="56" height="10" rx="5" fill="#f8f9fa" stroke="#adb5bd"/>`;
  body += t(98, 60, node.model, 8, '#fff');
  // three-wire pigtail to a connector
  const colors = ['#7a4a1d', '#e03131', '#f08c00'];
  const order = ['GND', 'V+', 'SIG'];
  order.forEach((_, i) => {
    body += lead(60, 46 + i * 5, 22, 26 + i * 12, colors[i]);
  });
  body += `<rect x="6" y="18" width="16" height="40" rx="2" fill="#1a1a1a"/>`;
  order.forEach((p, i) => {
    const name = used.find((u) => u.toUpperCase() === p) ?? p;
    pins[name] = { x: 6, y: 26 + i * 12, side: 'left' };
    body += `<rect x="9" y="${23 + i * 12}" width="6" height="6" fill="#e9c46a"/>`;
  });
  return { w, h, body, pins };
}

function bluetoothArt(used: string[]): Art {
  const pins: Record<string, Pin> = {};
  const w = 150;
  const h = 70;
  let body = board(w, h, '#1864ab', 4);
  body += `<rect x="20" y="12" width="110" height="34" rx="2" fill="#2f9e44"/><path d="M98 18 h22 v6 h-18 v6 h18 v6 h-22" fill="none" stroke="#ffd43b" stroke-width="1.6"/>${chip(32, 20, 30, 18, 'BT')}`;
  body += t(75, 56, 'HC-05', 8, '#fff', 'middle', 'font-weight="700"');
  const p = place(used, ['VCC', 'GND', 'TXD', 'RXD']);
  body += header([...p.known, ...p.extra], 48, h - 6, 18, 'bottom', pins);
  return { w, h, body, pins };
}

function genericArt(node: WiringNode, used: string[]): Art {
  const pins: Record<string, Pin> = {};
  const role = node.role;
  const color =
    role === 'servo_driver' ? '#1864ab'
      : role === 'imu' ? '#5f3dc4'
        : role === 'flame_sensor' || role === 'wall_sensor' ? '#1c7ed6'
          : role === 'esc' || role === 'flight_controller' ? '#212529'
            : role === 'pump' ? '#495057'
              : role === 'encoders' ? '#2b8a3e'
                : '#364fc7';
  const pitch = 20;
  const w = Math.max(130, used.length * pitch + 40);
  const h = 76;
  let body = board(w, h, color, 5);
  // Name at the top, chip in the middle, pins at the bottom: nothing overlaps the pin labels.
  body += t(w / 2, 15, node.label.length > 26 ? node.model : node.label, 8, '#ffffffdd', 'middle', 'font-weight="700"');
  body += chip(w / 2 - 16, 21, 32, 18);
  body += header(used, 30, h - 8, pitch, 'bottom', pins);
  return { w, h, body, pins };
}

function fuseArt(used: string[]): Art {
  const pins: Record<string, Pin> = {};
  const w = 90;
  const h = 40;
  const body = `<rect x="12" y="8" width="66" height="24" rx="12" fill="#212529"/><rect x="30" y="12" width="30" height="16" rx="3" fill="#e03131"/>${t(45, 24, '5A', 8, '#fff', 'middle', 'font-weight="700"')}${lead(12, 20, 0, 20, '#e03131')}${lead(78, 20, 90, 20, '#e03131')}`;
  pins[used[0] ?? 'IN'] = { x: 0, y: 20, side: 'left' };
  pins[used[1] ?? 'OUT'] = { x: 90, y: 20, side: 'right' };
  return { w, h, body, pins };
}

function artFor(node: WiringNode | undefined, ref: string, used: string[]): Art {
  if (!node) return fuseArt(used);
  const m = node.model.toUpperCase();
  switch (node.role) {
    case 'controller':
      return controllerArt(node, used);
    case 'motor_driver':
      return driverArt(node, used);
    case 'drive_motor':
      return motorArt(node, used);
    case 'battery':
      return batteryArt(node);
    case 'regulator':
      return regulatorArt(node);
    case 'distance_sensor':
      return m.includes('SR04') ? sonarArt(used) : genericArt(node, used);
    case 'line_sensor':
      return m.includes('TCRT') || m.includes('QTR') ? lineArrayArt(node, used) : genericArt(node, used);
    case 'servo':
      return servoArt(node, used);
    case 'telemetry':
      return m.includes('HC-05') ? bluetoothArt(used) : genericArt(node, used);
    default:
      return ref === 'F1' ? fuseArt(used) : genericArt(node, used);
  }
}

// ---------------------------------------------------------------------------
// Layout and wires
// ---------------------------------------------------------------------------

type Group = 'power' | 'center' | 'driver' | 'motor' | 'top' | 'bottom';
function groupOf(node: WiringNode | undefined, ref: string): Group {
  if (!node) return 'power';
  if (['controller', 'flight_controller'].includes(node.role)) return 'center';
  if (['battery', 'regulator'].includes(node.role) || ref === 'F1') return 'power';
  if (['motor_driver', 'esc', 'servo_driver'].includes(node.role)) return 'driver';
  if (['drive_motor', 'servo', 'pump'].includes(node.role)) return 'motor';
  if (/sensor|imu|lidar|camera|encoders/.test(node.role)) return 'top';
  return 'bottom';
}

const NORMAL: Record<Side, [number, number]> = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };

export function renderPictorialSvg(title: string, subtitle: string, wiring: Wiring): string {
  const wires = numberWires(wiring);
  const refs = [...new Set(wiring.connections.flatMap((c) => [c.from_ref, c.to_ref]))];
  const usedPins = new Map<string, string[]>();
  for (const c of wiring.connections) {
    for (const [r, p] of [[c.from_ref, c.from_pin], [c.to_ref, c.to_pin]]) {
      const list = usedPins.get(r) ?? [];
      if (!list.includes(p)) list.push(p);
      usedPins.set(r, list);
    }
  }
  const nodeOf = (ref: string) => wiring.nodes.find((n) => n.ref === ref);
  const arts = new Map(refs.map((r) => [r, artFor(nodeOf(r), r, usedPins.get(r) ?? [])]));
  const groups: Record<Group, string[]> = { power: [], center: [], driver: [], motor: [], top: [], bottom: [] };
  for (const r of refs) groups[groupOf(nodeOf(r), r)].push(r);
  // battery first, then fuse, then regulator
  groups.power.sort((a, b) => (nodeOf(a)?.role === 'battery' ? -1 : 0) - (nodeOf(b)?.role === 'battery' ? -1 : 0) || (a === 'F1' ? -1 : 0) - (b === 'F1' ? -1 : 0));

  const GAP = 150;
  const VGAP = 46;
  const M = 50;
  const colW = (g: Group) => Math.max(0, ...groups[g].map((r) => arts.get(r)!.w));
  const colH = (g: Group) => groups[g].reduce((s, r) => s + arts.get(r)!.h, 0) + Math.max(0, groups[g].length - 1) * VGAP;
  const rowW = (g: Group) => groups[g].reduce((s, r) => s + arts.get(r)!.w, 0) + Math.max(0, groups[g].length - 1) * 60;
  const rowH = (g: Group) => Math.max(0, ...groups[g].map((r) => arts.get(r)!.h));

  const pos = new Map<string, { x: number; y: number }>();
  const topH = groups.top.length ? rowH('top') + GAP * 0.8 : 0;
  const bandY = M + 70 + topH;
  const bandH = Math.max(colH('power'), colH('center'), colH('driver'), colH('motor'), 140);
  const xPower = M + 20;
  const xCenter = xPower + colW('power') + (groups.power.length ? GAP : 0);
  const xDriver = xCenter + colW('center') + GAP;
  const xMotor = xDriver + colW('driver') + (groups.driver.length ? GAP : 0);
  const stack = (g: Group, x: number) => {
    let y = bandY + (bandH - colH(g)) / 2;
    for (const r of groups[g]) {
      pos.set(r, { x, y });
      y += arts.get(r)!.h + VGAP;
    }
  };
  stack('power', xPower);
  stack('center', xCenter);
  stack('driver', xDriver);
  stack('motor', xMotor);
  const mainRight = xMotor + colW('motor');
  const spread = (g: Group, y: number) => {
    const total = rowW(g);
    let x = Math.max(M, xCenter + colW('center') / 2 - total / 2);
    for (const r of groups[g]) {
      pos.set(r, { x, y: y + (rowH(g) - arts.get(r)!.h) });
      x += arts.get(r)!.w + 60;
    }
  };
  spread('top', M + 70);
  const bottomY = bandY + bandH + GAP * 0.8;
  spread('bottom', bottomY);
  const W = Math.max(mainRight, ...[...pos].map(([r, p]) => p.x + arts.get(r)!.w)) + M + 20;
  const H = (groups.bottom.length ? bottomY + rowH('bottom') : bandY + bandH) + M + 30;

  const anchor = (ref: string, pin: string): { x: number; y: number; side: Side } | null => {
    const a = arts.get(ref);
    const p = pos.get(ref);
    if (!a || !p) return null;
    const pp = a.pins[pin] ?? a.pins[pin.trim()];
    if (!pp) return { x: p.x + a.w / 2, y: p.y + a.h / 2, side: 'bottom' };
    return { x: p.x + pp.x, y: p.y + pp.y, side: pp.side };
  };

  const modulesSvg = refs
    .map((r) => {
      const a = arts.get(r)!;
      const p = pos.get(r)!;
      const node = nodeOf(r);
      const caption = node ? `${r} · ${node.label}` : r === 'F1' ? 'F1 · fuse / switch' : r;
      return `<g class="module" transform="translate(${p.x} ${p.y})">${a.body}${t(a.w / 2, -10, caption, 10, '#343a40', 'middle', 'font-weight="600"')}</g>`;
    })
    .join('\n');

  const wireSvg = (w: NumberedWire) => {
    const a = anchor(w.from_ref, w.from_pin);
    const b = anchor(w.to_ref, w.to_pin);
    if (!a || !b) return '';
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const k = Math.max(40, Math.min(170, d * 0.42));
    const [ax, ay] = NORMAL[a.side];
    const [bx, by] = NORMAL[b.side];
    const path = `M${a.x} ${a.y} C${a.x + ax * k} ${a.y + ay * k}, ${b.x + bx * k} ${b.y + by * k}, ${b.x} ${b.y}`;
    // Badge somewhere along the middle of the wire, staggered so neighbouring
    // wires do not stack their numbers on top of each other.
    const u = 0.5 + ((w.id % 5) - 2) * 0.08;
    const v = 1 - u;
    const bez = (p0: number, p1: number, p2: number, p3: number) => v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3;
    const mx = bez(a.x, a.x + ax * k, b.x + bx * k, b.x);
    const my = bez(a.y, a.y + ay * k, b.y + by * k, b.y);
    const light = w.color === '#fab005' || w.color === '#66d9e8';
    return `<g class="wire w-${w.id}"><title>${esc(`${w.id}: ${w.from_ref}.${w.from_pin} → ${w.to_ref}.${w.to_pin} (${w.net})`)}</title>
<path d="${path}" fill="none" stroke="#1a1a1a" stroke-opacity=".55" stroke-width="5.5" stroke-linecap="round"/>
<path d="${path}" fill="none" stroke="${w.color}" stroke-width="3.4" stroke-linecap="round"/>
<path d="${path}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1" stroke-linecap="round" transform="translate(-0.8 -0.8)"/>
<circle cx="${a.x}" cy="${a.y}" r="3.6" fill="${w.color}" stroke="#1a1a1a"/><circle cx="${b.x}" cy="${b.y}" r="3.6" fill="${w.color}" stroke="#1a1a1a"/>
<circle cx="${mx}" cy="${my}" r="9" fill="${w.color}" stroke="#fff" stroke-width="1.6"/>${t(mx, my + 3.2, String(w.id), 9, light ? '#212529' : '#fff', 'middle', 'font-weight="700"')}</g>`;
  };

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W)}" height="${Math.round(H)}" viewBox="0 0 ${Math.round(W)} ${Math.round(H)}" font-family="ui-monospace,Menlo,Consolas,monospace">
<defs><pattern id="mat" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#dcd6cf"/></pattern></defs>
<rect width="100%" height="100%" fill="#f7f3ee"/><rect width="100%" height="100%" fill="url(#mat)"/>
${t(M, 36, title, 16, '#18070e', 'start', 'font-weight="700"')}
${t(M, 56, subtitle, 10, '#868e96', 'start')}
${modulesSvg}
${wires.map(wireSvg).join('\n')}
</svg>`;
}
