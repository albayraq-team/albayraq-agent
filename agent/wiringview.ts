// Wiring presentation: numbered, colour-coded wires routed in clean lanes, plus
// an ordered, bilingual wiring guide. Each wire keeps the same number and
// colour in the diagram, the table and the step list, so a builder can follow
// "wire 7, blue" from one end to the other.

import type { Connection, Wiring } from './engine.ts';

export interface NumberedWire extends Connection {
  id: number;
  color: string;
  color_name_en: string;
  color_name_ar: string;
}

export interface WiringStep {
  title_ar: string;
  title_en: string;
  wires: number[];
  tip_ar: string;
  tip_en: string;
}

const SIGNAL_COLORS: Array<[string, string, string]> = [
  ['#1c7ed6', 'blue', 'أزرق'],
  ['#2f9e44', 'green', 'أخضر'],
  ['#ae3ec9', 'purple', 'بنفسجي'],
  ['#f59f00', 'yellow', 'أصفر'],
  ['#0c8599', 'teal', 'تركوازي'],
  ['#e64980', 'pink', 'زهري'],
  ['#5c7cfa', 'indigo', 'نيلي'],
  ['#74b816', 'lime', 'ليموني'],
  ['#868e96', 'grey', 'رمادي'],
  ['#d9480f', 'brown', 'بني'],
  ['#7048e8', 'violet', 'بنفسجي غامق'],
  ['#66d9e8', 'cyan', 'سماوي'],
];

function wireColor(c: Connection, signalIndex: () => number): [string, string, string] {
  const net = c.net.toUpperCase();
  if (c.kind === 'ground' || net === 'GND') return ['#212529', 'black', 'أسود'];
  if (c.kind === 'power') {
    if (net.startsWith('VBAT')) return ['#e03131', 'red', 'أحمر'];
    if (net.includes('3V3')) return ['#f08c00', 'orange', 'برتقالي'];
    return ['#ff6b6b', 'light red', 'أحمر فاتح'];
  }
  if (c.kind === 'motor') return net.endsWith('_A') || net.includes('PHASES') ? ['#c2255c', 'dark red', 'خمري'] : ['#495057', 'dark grey', 'رمادي غامق'];
  if (net.includes('SDA')) return ['#1971c2', 'blue', 'أزرق'];
  if (net.includes('SCL')) return ['#fab005', 'yellow', 'أصفر'];
  return SIGNAL_COLORS[signalIndex() % SIGNAL_COLORS.length];
}

export function numberWires(wiring: Wiring): NumberedWire[] {
  let s = 0;
  const next = () => s++;
  // Order: power, ground, motor, then signals, so numbers follow build order.
  const order = (c: Connection) => ({ power: 0, ground: 1, motor: 2, bus: 3, signal: 4 })[c.kind] ?? 5;
  return wiring.connections
    .map((c, i) => ({ c, i }))
    .sort((a, b) => order(a.c) - order(b.c) || a.i - b.i)
    .map(({ c }, idx) => {
      const [color, en, ar] = wireColor(c, next);
      return { ...c, id: idx + 1, color, color_name_en: en, color_name_ar: ar };
    });
}

export function wiringGuide(wiring: Wiring): { wires: NumberedWire[]; steps: WiringStep[] } {
  const wires = numberWires(wiring);
  const ids = (pred: (w: NumberedWire) => boolean) => wires.filter(pred).map((w) => w.id);
  const isRegOrBattery = (w: NumberedWire) => /^(BT|F|VR)\d/.test(w.from_ref) && /^(BT|F|VR)\d/.test(w.to_ref);
  const steps: WiringStep[] = [];
  const push = (s: WiringStep) => s.wires.length && steps.push(s);

  push({
    title_ar: 'البطارية والفيوز ومنظم الجهد',
    title_en: 'Battery, fuse and regulator',
    wires: ids((w) => isRegOrBattery(w)),
    tip_ar: 'قبل ما توصل أي إشي ثاني: وصّل البطارية على المنظم، وظبّط مخرجه على 5.00 فولت بالملتيميتر.',
    tip_en: 'Before anything else: connect the battery to the regulator and set its output to 5.00 V with a multimeter.',
  });
  const hasDriver = wires.some((w) => /^(DRV|ESC)\d/.test(w.to_ref) || /^(DRV|ESC)\d/.test(w.from_ref));
  const hasWheels = wires.some((w) => w.kind === 'motor');
  push({
    title_ar: hasDriver ? 'تغذية المتحكم والدرايفر' : 'تغذية اللوحة',
    title_en: hasDriver ? 'Power to the controller and driver' : 'Power to the board',
    wires: ids((w) => (w.kind === 'power' || w.kind === 'ground') && !isRegOrBattery(w) && (/^(U|DRV|FC|ESC)\d/.test(w.to_ref) || /^(U|DRV|FC|ESC)\d/.test(w.from_ref)) && !/^(S|BTM|SV|PWM|RX|M)\d/.test(w.to_ref) && !/^(S|BTM|SV|PWM|RX)\d/.test(w.from_ref)),
    tip_ar: 'كل الأرضيات (GND) لازم تكون مشتركة. افحص ما في قصر بين 5V وGND قبل ما تشغّل.',
    tip_en: 'All grounds must be common. Check there is no short between 5V and GND before powering up.',
  });
  push({
    title_ar: 'المواتير',
    title_en: 'Motors',
    wires: ids((w) => w.kind === 'motor'),
    tip_ar: 'إذا ماتور دار بالعكس، بدّل سلكيه على الدرايفر. حط مكثف 100nF على أطراف كل ماتور.',
    tip_en: 'If a motor spins the wrong way, swap its two leads at the driver. Put a 100 nF capacitor across each motor.',
  });
  push({
    title_ar: 'إشارات التحكم بالمواتير',
    title_en: 'Motor control signals',
    wires: ids((w) => w.kind === 'signal' && /^(DRV|ESC)\d/.test(w.to_ref)),
    tip_ar: 'إذا الدرايفر L298N شيل جمبر ENA/ENB قبل ما توصل أسلاك الـPWM.',
    tip_en: 'On an L298N remove the ENA/ENB jumpers before connecting the PWM wires.',
  });
  push({
    title_ar: 'الحساسات والموديولات',
    title_en: 'Sensors and modules',
    wires: ids((w) => /^(S|BTM|SV|PWM|RX)\d/.test(w.to_ref) || /^(S|BTM|SV|PWM|RX)\d/.test(w.from_ref)),
    tip_ar: 'انتبه للأسلاك اللي عليها ملاحظة مقسّم جهد (1k/2k): بتحمي أطراف 3.3 فولت من 5 فولت.',
    tip_en: 'Watch the wires marked with a 1k/2k divider: it protects 3.3 V pins from 5 V signals.',
  });
  const used = new Set(steps.flatMap((s) => s.wires));
  push({
    title_ar: 'باقي التوصيلات',
    title_en: 'Remaining connections',
    wires: wires.filter((w) => !used.has(w.id)).map((w) => w.id),
    tip_ar: hasWheels ? 'راجع كل سلك مع الجدول قبل أول تشغيل، والعجلات مرفوعة عن الطاولة.' : 'راجع كل سلك مع الجدول قبل أول تشغيل.',
    tip_en: hasWheels ? 'Check every wire against the table before the first power-up, with the wheels off the table.' : 'Check every wire against the table before the first power-up.',
  });
  return { wires, steps };
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

interface Box {
  ref: string;
  label: string;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  left: string[]; // pin rows on the left edge
  right: string[];
}

const HEADER = 26;
const ROW = 17;

function columnOf(ref: string, role: string): number {
  if (/^(U|FC)\d/.test(ref)) return 1;
  if (/^(BT|F|VR)\d/.test(ref) || ['battery', 'regulator', 'fuse'].includes(role)) return 0;
  if (/^(DRV|ESC)\d/.test(ref) || role === 'motor_driver' || role === 'esc') return 2;
  if (/^(M|SV)\d/.test(ref) || ['drive_motor', 'servo'].includes(role)) return 3;
  return 0;
}

const BOX_COLORS: Record<number, string> = { 0: '#e7f5ff', 1: '#18070e', 2: '#fff0f6', 3: '#fff9db' };

/** Readable pin-level schematic with numbered, colour-coded, lane-routed wires. */
export function renderWiringSvg(title: string, subtitle: string, wiring: Wiring): string {
  const { wires } = wiringGuide(wiring);
  const nodes = new Map(wiring.nodes.map((n) => [n.ref, n]));
  if (wires.some((w) => w.from_ref === 'F1' || w.to_ref === 'F1')) nodes.set('F1', { ref: 'F1', role: 'fuse', label: 'Inline fuse 3–5 A', model: 'FUSE' });
  const refs = [...new Set(wires.flatMap((w) => [w.from_ref, w.to_ref]))].filter((r) => nodes.has(r));
  const col = (ref: string) => columnOf(ref, nodes.get(ref)?.role ?? '');

  // Which side of each box a wire end attaches to.
  const side = (ref: string, other: string): 'left' | 'right' => {
    const a = col(ref);
    const b = col(other);
    if (a === b) return a === 3 ? 'left' : 'right';
    return b > a ? 'right' : 'left';
  };
  const boxes = new Map<string, Box>();
  for (const ref of refs) {
    const n = nodes.get(ref)!;
    boxes.set(ref, { ref, label: n.label, col: col(ref), x: 0, y: 0, w: 0, h: 0, color: BOX_COLORS[col(ref)], left: [], right: [] });
  }
  const portKey = (ref: string, pin: string, s: 'left' | 'right') => `${ref}|${pin}|${s}`;
  for (const w of wires) {
    if (!boxes.has(w.from_ref) || !boxes.has(w.to_ref)) continue;
    const sa = side(w.from_ref, w.to_ref);
    const sb = side(w.to_ref, w.from_ref);
    const A = boxes.get(w.from_ref)!;
    const B = boxes.get(w.to_ref)!;
    if (!A[sa].includes(w.from_pin)) A[sa].push(w.from_pin);
    if (!B[sb].includes(w.to_pin)) B[sb].push(w.to_pin);
  }

  // Column geometry: lanes between columns grow with the wires that use them.
  const colW = [240, 215, 215, 230];
  const sameColLanes = [0, 0, 0, 0];
  const gapLanes = [0, 0, 0]; // gap i is between column i and i+1
  let corridor = 0;
  for (const w of wires) {
    if (!boxes.has(w.from_ref) || !boxes.has(w.to_ref)) continue;
    const a = col(w.from_ref);
    const b = col(w.to_ref);
    if (a === b) {
      if (a === 3) gapLanes[2] += 1;
      else gapLanes[a] += 1;
    } else {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      gapLanes[lo] += 1;
      if (hi - lo > 1) {
        gapLanes[hi - 1] += 1;
        corridor += 1;
      }
    }
  }
  void sameColLanes;
  const LANE = 7;
  const gapW = gapLanes.map((n) => Math.max(70, n * LANE + 40));
  const colX: number[] = [];
  let x = 30;
  for (let c = 0; c < 4; c += 1) {
    colX.push(x);
    x += colW[c] + (gapW[c] ?? 0);
  }
  const width = x + 10;
  const top = 92 + corridor * 6 + 14;

  const colY = [top, top, top, top];
  const order = (r: string) => (/^BT\d/.test(r) ? 0 : /^F\d/.test(r) ? 1 : /^VR\d/.test(r) ? 2 : 3);
  for (const ref of [...boxes.keys()].sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'en', { numeric: true }))) {
    const bx = boxes.get(ref)!;
    const rows = Math.max(bx.left.length, bx.right.length, 1);
    bx.w = colW[bx.col];
    bx.h = HEADER + rows * ROW + 8;
    bx.x = colX[bx.col];
    bx.y = colY[bx.col];
    colY[bx.col] += bx.h + 22;
  }
  const diagramBottom = Math.max(...colY);

  const portPoint = (ref: string, pin: string, s: 'left' | 'right') => {
    const bx = boxes.get(ref)!;
    const list = bx[s];
    const i = list.indexOf(pin);
    return { x: s === 'left' ? bx.x : bx.x + bx.w, y: bx.y + HEADER + 6 + i * ROW + ROW / 2 - 2 };
  };

  // Allocate lanes.
  const nextLane = gapLanes.map(() => 0);
  let nextCorr = 0;
  const laneX = (gap: number) => {
    const gx = colX[gap] + colW[gap];
    const x0 = gx + 20 + nextLane[gap] * LANE;
    nextLane[gap] += 1;
    return x0;
  };
  const paths: string[] = [];
  const badges: string[] = [];
  for (const w of wires) {
    if (!boxes.has(w.from_ref) || !boxes.has(w.to_ref)) continue;
    const sa = side(w.from_ref, w.to_ref);
    const sb = side(w.to_ref, w.from_ref);
    const p = portPoint(w.from_ref, w.from_pin, sa);
    const q = portPoint(w.to_ref, w.to_pin, sb);
    const a = col(w.from_ref);
    const b = col(w.to_ref);
    let d: string;
    if (a === b) {
      const gap = a === 3 ? 2 : a;
      const lx = laneX(gap);
      d = `M${p.x},${p.y} H${lx} V${q.y} H${q.x}`;
    } else if (Math.abs(a - b) === 1) {
      const lx = laneX(Math.min(a, b));
      d = `M${p.x},${p.y} H${lx} V${q.y} H${q.x}`;
    } else {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const [P, Q] = a < b ? [p, q] : [q, p];
      const l1 = laneX(lo);
      const l2 = laneX(hi - 1);
      const cy = 92 + nextCorr * 6;
      nextCorr += 1;
      d = `M${P.x},${P.y} H${l1} V${cy} H${l2} V${Q.y} H${Q.x}`;
      void hi;
    }
    const title = `${w.id}: ${w.from_ref}.${w.from_pin} → ${w.to_ref}.${w.to_pin} (${w.net})${w.note ? ` — ${w.note}` : ''}`;
    paths.push(
      `<g class="wire w-${w.id}"><title>${esc(title)}</title><path d="${d}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${w.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></g>`,
    );
    for (const [pt, s] of [[p, sa], [q, sb]] as Array<[{ x: number; y: number }, 'left' | 'right']>) {
      const bxp = s === 'left' ? pt.x - 11 : pt.x + 11;
      badges.push(
        `<g class="wire w-${w.id}"><circle cx="${bxp}" cy="${pt.y}" r="8" fill="${w.color}" stroke="#fff" stroke-width="1.5"/><text x="${bxp}" y="${pt.y + 3.5}" font-size="9" font-weight="700" fill="${w.color === '#fab005' || w.color === '#66d9e8' ? '#212529' : '#fff'}" text-anchor="middle">${w.id}</text></g>`,
      );
    }
  }

  const boxSvg = [...boxes.values()]
    .map((bx) => {
      const dark = bx.col === 1;
      const rows: string[] = [];
      const pinRow = (pin: string, i: number, s: 'left' | 'right') => {
        const y = bx.y + HEADER + 6 + i * ROW + ROW / 2 - 2;
        const px = s === 'left' ? bx.x : bx.x + bx.w;
        const tx = s === 'left' ? bx.x + 10 : bx.x + bx.w - 10;
        return `<rect x="${px - 3}" y="${y - 3}" width="6" height="6" fill="#adb5bd" stroke="#495057" stroke-width="0.8"/><text x="${tx}" y="${y + 3.5}" font-size="10.5" font-family="ui-monospace, Menlo, monospace" fill="${dark ? '#f8f9fa' : '#212529'}" text-anchor="${s === 'left' ? 'start' : 'end'}">${esc(pin)}</text>`;
      };
      bx.left.forEach((pin, i) => rows.push(pinRow(pin, i, 'left')));
      bx.right.forEach((pin, i) => rows.push(pinRow(pin, i, 'right')));
      const max = Math.floor((bx.w - 24) / 7) - bx.ref.length - 3;
      const name = bx.label.length > max ? `${bx.label.slice(0, max - 1)}…` : bx.label;
      return `<g><rect x="${bx.x}" y="${bx.y}" width="${bx.w}" height="${bx.h}" rx="7" fill="${dark ? '#2c0f1c' : '#fff'}" stroke="${dark ? '#FFCF94' : '#ced4da'}" stroke-width="1.4"/><rect x="${bx.x}" y="${bx.y}" width="${bx.w}" height="${HEADER}" rx="7" fill="${dark ? '#18070e' : bx.color}"/><text x="${bx.x + 10}" y="${bx.y + 17}" font-size="12" font-weight="700" fill="${dark ? '#FFCF94' : '#212529'}">${esc(bx.ref)} · ${esc(name)}</text>${rows.join('')}</g>`;
    })
    .join('\n');

  // Wire table under the diagram.
  const tableTop = diagramBottom + 10;
  const rowH = 18;
  const tableRows = wires
    .map((w, i) => {
      const y = tableTop + 30 + i * rowH;
      return `<g class="wire w-${w.id}"><circle cx="44" cy="${y - 4}" r="8" fill="${w.color}"/><text x="44" y="${y - 0.5}" font-size="9" font-weight="700" fill="${w.color === '#fab005' || w.color === '#66d9e8' ? '#212529' : '#fff'}" text-anchor="middle">${w.id}</text><text x="62" y="${y}" font-size="11" fill="#212529">${esc(w.color_name_en)}</text><text x="150" y="${y}" font-size="11" font-family="ui-monospace, Menlo, monospace" fill="#212529">${esc(`${w.from_ref}.${w.from_pin}`)}</text><text x="330" y="${y}" font-size="11" fill="#868e96">→</text><text x="350" y="${y}" font-size="11" font-family="ui-monospace, Menlo, monospace" fill="#212529">${esc(`${w.to_ref}.${w.to_pin}`)}</text><text x="540" y="${y}" font-size="11" fill="#495057">${esc(w.net)}</text><text x="690" y="${y}" font-size="11" fill="#c92a2a">${esc(w.note ?? '')}</text></g>`;
    })
    .join('');
  const height = tableTop + 40 + wires.length * rowH;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Helvetica, Arial, sans-serif">
<style>.wire{transition:opacity .15s}</style>
<rect width="100%" height="100%" fill="#f8f9fa"/>
<text x="30" y="36" font-size="20" font-weight="700" fill="#18070e">${esc(title)}</text>
<text x="30" y="58" font-size="12" fill="#495057">${esc(subtitle)}</text>
<g font-size="11" fill="#495057"><circle cx="36" cy="76" r="5" fill="#e03131"/><text x="46" y="80">battery +</text><circle cx="126" cy="76" r="5" fill="#ff6b6b"/><text x="136" y="80">5 V</text><circle cx="180" cy="76" r="5" fill="#212529"/><text x="190" y="80">GND</text><circle cx="242" cy="76" r="5" fill="#c2255c"/><text x="252" y="80">motor</text><text x="310" y="80">numbered circles = the same wire at both ends</text></g>
${paths.join('\n')}
${boxSvg}
${badges.join('\n')}
<line x1="30" y1="${tableTop}" x2="${width - 30}" y2="${tableTop}" stroke="#dee2e6"/>
<text x="30" y="${tableTop + 16}" font-size="12" font-weight="700" fill="#18070e">Wire list</text>
${tableRows}
</svg>
`;
}
