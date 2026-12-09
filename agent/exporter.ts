// Tool 2 — quote & design exporter. Runs only after the owner approves.
// Produces the customer quote package: parts list with store links (CSV),
// wiring schematic (SVG + CSV), starter code, a formatted cost report (HTML),
// and one ZIP holding all of them.

import { SEARCH_LINK_STORES, STORE_META, storeSearchLinks } from '../src/lib/planner.ts';
import { guideMarkdown } from './buildguide.ts';
import { renderPictorialSvg } from './pictorial.ts';
import { chassisDxf, chassisScad, expectedCuts, layoutSheet, readDxf, readScad } from './cad.ts';
import zlib from 'node:zlib';
import { customerQuote, getDesign, recordVerification, type AgentRun } from './orchestrator.ts';
import { chassisStl } from './mechanical.ts';
import { checkMesh, parseStl } from './geometry.ts';
import { renderWiringSvg } from './wiringview.ts';
import { renderAssemblySvg, renderAssemblyPng } from './render.ts';
import { librariesMarkdown } from './libraries.ts';
import { robotLabel } from '../src/lib/labels.ts';
import type { Connection, Wiring } from './engine.ts';

export interface ExportFile {
  filename: string;
  contentType: string;
  body: Buffer;
}

export const EXPORT_KINDS = ['quote-csv', 'wiring-svg', 'wiring-picture', 'wiring-csv', 'code', 'chassis-stl', 'chassis-dxf', 'chassis-scad', 'robot-render', 'report-html', 'package-zip'] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'robot';
}

function baseName(run: AgentRun): string {
  return `albayraq-${slug(run.robot_name)}-${run.id.slice(0, 8)}`;
}

const csvCell = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const escapeHtml = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export function quoteCsv(run: AgentRun): string {
  const rows: unknown[][] = [
    ['#', 'Role', 'Part', 'Model', 'Qty to buy', 'Unit JOD', 'Line JOD', 'Store', 'Price source', 'Stock', 'Link', ...SEARCH_LINK_STORES.map((st) => `Search ${STORE_META[st].label}`)],
  ];
  run.items.filter((i) => !i.virtual).forEach((item, idx) => {
    rows.push([
      idx + 1,
      item.role,
      item.name,
      item.model,
      item.purchase_quantity,
      item.unit_jod.toFixed(2),
      item.line_jod.toFixed(2),
      item.owned ? 'Customer-owned' : item.offer?.label ?? '',
      item.price_source,
      item.offer?.availability ?? '',
      item.offer?.product_url ?? '',
      ...storeSearchLinks(item.name, item.model).map((l) => l.url),
    ]);
  });
  rows.push([]);
  rows.push(['', '', 'Total (JOD)', '', '', '', run.totals.parts_jod.toFixed(2)]);
  rows.push(['', '', 'Budget (JOD)', '', '', '', (run.budget_jod ?? 0).toFixed(2)]);
  rows.push(['', '', 'Headroom (JOD)', '', '', '', run.totals.headroom_jod.toFixed(2)]);
  if (run.mode === 'shop' && run.shop && (run.shop.labor_jod || run.shop.margin_pct)) {
    const q = customerQuote(run);
    rows.push([]);
    rows.push(['', '', `Reference: ${run.shop.customer_name || '—'}`]);
    rows.push(['', '', `Shop margin ${run.shop.margin_pct}% (JOD)`, '', '', '', q.margin_jod.toFixed(2)]);
    rows.push(['', '', 'Assembly / labour (JOD)', '', '', '', q.labor_jod.toFixed(2)]);
    rows.push(['', '', 'Customer price (JOD)', '', '', '', q.total_jod.toFixed(2)]);
    rows.push(['', '', `Valid for ${run.shop.valid_days} days`]);
  }
  rows.push([]);
  rows.push(['', '', `${run.mode === 'maker' ? 'Approved by the builder' : 'Approved by the shop owner'} on ${run.approval?.at ?? '—'}. Prices are estimates until confirmed with each store. No order has been placed.`]);
  // BOM so Excel opens Arabic text correctly.
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function wiringCsv(wiring: Wiring): string {
  const rows: unknown[][] = [['Net', 'From', 'From pin', 'To', 'To pin', 'Kind', 'Note']];
  for (const c of wiring.connections) rows.push([c.net, c.from_ref, c.from_pin, c.to_ref, c.to_pin, c.kind, c.note ?? '']);
  rows.push([]);
  rows.push(['Pin map']);
  for (const [k, v] of Object.entries(wiring.pin_map)) rows.push([k, v]);
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Concept render of the assembled robot built from the chosen parts. */
export function robotRenderSvg(run: AgentRun, size: { width?: number; height?: number } = {}): string | null {
  const design = getDesign(run.id);
  if (!design) return null;
  return renderAssemblySvg(design, {
    ...size,
    title: run.robot_type === 'smart_device' && run.robot_label ? `${run.robot_label} · ${run.robot_name}` : `${robotLabel(run.robot_type, 'ar')} · ${robotLabel(run.robot_type, 'en')}`,
    subtitle: `${design.plate.length_mm} × ${design.plate.width_mm} mm ${design.family === 'enclosure' ? 'box' : 'deck'} · ${run.items.length} parts · ${run.totals.parts_jod.toFixed(2)} JD`,
  });
}

const thumbs = new Map<string, Buffer | null>();
/**
 * Small transparent picture of one quoted part, cut from the 3-D assembly
 * (the same shapes the design uses). Null when the part is not drawn there
 * (a breadboard kit, an adapter).
 */
export function partThumbPng(run: AgentRun, itemId: string): Buffer | null {
  const design = getDesign(run.id);
  const item = run.items.find((i) => i.id === itemId);
  if (!design || !item) return null;
  const key = `${run.id}:${run.trace.length}:${itemId}`;
  if (thumbs.has(key)) return thumbs.get(key)!;
  const parts = design.assembly.filter((p) => !p.printed && (p.name === item.name || p.name.startsWith(`${item.name} `) || (p.role === item.role && ['drive_motor', 'wheels', 'battery', 'chassis', 'servo'].includes(item.role))));
  const png = parts.length ? renderAssemblyPng({ ...design, assembly: parts }, { width: 160, height: 120, transparent: true, yaw: -2.4, pitch: 0.6 }) : null;
  if (thumbs.size > 400) thumbs.delete(thumbs.keys().next().value!);
  thumbs.set(key, png);
  return png;
}

/** High-resolution picture (PNG, 1800 × 1200; sized to stay well inside a 512 MB server) of the assembled robot or device. */
export function robotRenderPng(run: AgentRun, size: 'full' | 'preview' = 'full'): Buffer | null {
  const design = getDesign(run.id);
  if (!design) return null;
  return renderAssemblyPng(design, size === 'full' ? { width: 1800, height: 1200 } : { width: 1200, height: 800 });
}

/** Pin-level schematic with numbered, colour-coded wires (see wiringview.ts). */
export function wiringSvg(run: AgentRun, wiring: Wiring): string {
  const status = run.approval?.decision === 'approved' ? `approved ${run.approval.at.slice(0, 10)}` : 'draft, waiting for approval';
  return renderWiringSvg(
    `${run.robot_name} — wiring`,
    `${wiring.controller_label} · ${wiring.logic_v} V logic · ${wiring.connections.length} wires · Albayraq, ${status}. Hover a wire for details; check every module's datasheet before power-on.`,
    wiring,
  );
}

/** Pictorial wiring: modules drawn as they look, wires pin to pin. */
export function wiringPictureSvg(run: AgentRun, wiring: Wiring): string {
  return renderPictorialSvg(
    `${run.robot_name} — wiring picture`,
    `${wiring.controller_label} · ${wiring.connections.length} wires · numbers and colours match the wiring steps · Albayraq`,
    wiring,
  );
}

export function reportHtml(run: AgentRun): string {
  const status = (s: string) => ({ pass: '✓', warn: '!', fail: '✗' })[s] ?? s;
  const statusColor = (s: string) => ({ pass: '#2b8a3e', warn: '#e67700', fail: '#c92a2a' })[s] ?? '#495057';
  const rows = run.items
    .filter((i) => !i.virtual)
    .map(
      (i, idx) => `<tr><td>${idx + 1}</td><td><b>${escapeHtml(i.name)}</b><br><span class="muted">${escapeHtml(i.model)} · ${escapeHtml(i.role)}</span>${i.added_by_agent ? `<br><span class="agent">${escapeHtml(i.added_by_agent)}</span>` : ''}<br><span class="muted">${storeSearchLinks(i.name, i.model).map((l) => `<a href="${escapeHtml(l.url)}">${escapeHtml(l.label)}</a>`).join(' · ')}</span>${i.unverified ? `<br><span class="agent" style="color:#b45309">⚠ مواصفات غير مؤكدة، طابقها مع الداتاشيت / specs not verified${i.datasheet ? ` · <a href="${escapeHtml(i.datasheet)}">datasheet</a>` : ''}</span>` : ''}</td><td class="num">${i.purchase_quantity}</td><td class="num">${i.unit_jod.toFixed(2)}</td><td class="num"><b>${i.line_jod.toFixed(2)}</b></td><td>${i.owned ? 'عند الزبون / owned' : i.offer ? `<a href="${escapeHtml(i.offer.product_url)}">${escapeHtml(i.offer.store === 'market' ? 'سعر السوق / market' : i.offer.label)}</a>` : '—'}<br><span class="tag ${i.price_source}">${i.price_source === 'live' ? 'سعر مباشر / live' : i.price_source === 'owned' ? 'owned' : 'تقديري / estimate'}</span></td></tr>`,
    )
    .join('');
  const checks = run.checks
    .map((c) => `<li><span class="st" style="background:${statusColor(c.status)}">${status(c.status)}</span><b>${escapeHtml(c.title_ar)}</b> — ${escapeHtml(c.detail_ar)}<br><span class="muted" dir="ltr">${escapeHtml(c.title_en)}: ${escapeHtml(c.detail_en)}</span></li>`)
    .join('');
  const over = run.totals.parts_jod > (run.budget_jod ?? 0);
  return `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(run.robot_name)} — عرض سعر</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body{font-family:"Cairo","Segoe UI",Tahoma,Arial,sans-serif;color:#212529;margin:0;background:#f8f9fa}
.page{max-width:900px;margin:24px auto;background:#fff;padding:36px 40px;border:1px solid #e9ecef}
h1{margin:0 0 4px;font-size:24px;color:#18070e}h2{font-size:16px;margin:28px 0 10px;border-bottom:2px solid #FFCF94;padding-bottom:4px}
.muted{color:#868e96;font-size:12px}.agent{color:#7048e8;font-size:11px}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:8px 6px;border-bottom:1px solid #e9ecef;text-align:right;vertical-align:top}th{background:#18070e;color:#FFCF94;font-weight:600}
.num{text-align:left;font-variant-numeric:tabular-nums;white-space:nowrap}
.tag{display:inline-block;font-size:10px;padding:1px 6px;border-radius:8px;background:#f1f3f5;margin-top:2px}.tag.live{background:#d3f9d8;color:#2b8a3e}
.totals{display:flex;gap:12px;margin-top:14px}.totals div{flex:1;border:1px solid #e9ecef;padding:10px 12px;border-radius:6px}.totals b{display:block;font-size:20px}
.over{color:#c92a2a}.ok{color:#2b8a3e}
ul.checks{list-style:none;padding:0;font-size:13px}ul.checks li{margin:0 0 10px}.st{display:inline-block;width:18px;height:18px;border-radius:9px;color:#fff;text-align:center;font-size:12px;line-height:18px;margin-left:8px}
.stamp{border:2px solid #2b8a3e;color:#2b8a3e;padding:8px 14px;display:inline-block;border-radius:6px;font-weight:700}
.request{background:#fff9db;border-right:4px solid #FFCF94;padding:10px 14px;font-size:15px}
footer{margin-top:28px;font-size:11px;color:#868e96;line-height:1.7}
@media print{body{background:#fff}.page{border:0;margin:0}}
</style></head><body><div class="page">
<div class="muted">${run.shop?.shop_name ? `<b style="color:#18070e;font-size:15px">${escapeHtml(run.shop.shop_name)}</b>${run.shop.shop_phone ? ` · <span dir="ltr">${escapeHtml(run.shop.shop_phone)}</span>` : ''} · ` : ''}Albayraq · البيرق — ${run.mode === 'maker' ? 'قائمة مشروع ودليل تجميع' : 'عرض سعر وتصميم هندسي'}</div>
<h1>${escapeHtml(run.robot_name)}</h1>
<div class="muted">${run.mode === 'maker' ? 'رقم القائمة' : 'رقم العرض'} ${escapeHtml(run.id.slice(0, 8).toUpperCase())} · ${escapeHtml(new Date(run.created_at).toLocaleDateString('en-GB'))}${run.mode === 'shop' && run.shop?.customer_name ? ` · المرجع: <b>${escapeHtml(run.shop.customer_name)}</b>` : ''}${run.mode === 'shop' && run.shop ? ` · صالح لمدة ${run.shop.valid_days} أيام` : ''}</div>
<h2>${run.mode === 'maker' ? 'الطلب' : 'طلب الزبون'}</h2><div class="request">${escapeHtml(run.messages.filter((m) => m.from === 'owner').map((m) => m.text).join(' — '))}</div>
<h2>قائمة القطع</h2>
<table><thead><tr><th>#</th><th>القطعة</th><th>الكمية</th><th>سعر الوحدة (د.أ)</th><th>المجموع (د.أ)</th><th>المتجر</th></tr></thead><tbody>${rows}</tbody></table>
<div class="totals"><div>المجموع<b class="${over ? 'over' : 'ok'}">${run.totals.parts_jod.toFixed(2)} د.أ</b></div><div>الميزانية<b>${(run.budget_jod ?? 0).toFixed(2)} د.أ</b></div><div>${over ? 'الزيادة' : 'المتبقي'}<b class="${over ? 'over' : 'ok'}">${Math.abs(run.totals.headroom_jod).toFixed(2)} د.أ</b></div></div>
${(() => {
  if (run.mode !== 'shop' || !run.shop || !(run.shop.labor_jod || run.shop.margin_pct)) return '';
  const q = customerQuote(run);
  return `<h2>السعر للزبون</h2><table><tbody><tr><td>القطع</td><td class="num">${q.parts_jod.toFixed(2)} د.أ</td></tr><tr><td>هامش المحل (${run.shop.margin_pct}%)</td><td class="num">${q.margin_jod.toFixed(2)} د.أ</td></tr><tr><td>التركيب والبرمجة</td><td class="num">${q.labor_jod.toFixed(2)} د.أ</td></tr><tr><td><b>السعر النهائي للزبون</b></td><td class="num"><b style="font-size:18px">${q.total_jod.toFixed(2)} د.أ</b></td></tr></tbody></table>`;
})()}
<p class="muted">${run.totals.live_priced} أسعار مباشرة من متاجر محلية · ${run.totals.estimated} تقديرية · ${run.totals.owned} قطع عند الزبون</p>
<h2>فحوصات التوافق</h2><ul class="checks">${checks}</ul>
${run.wiring ? `<h2>التوصيل والكود</h2><p>الكنترولر: <b>${escapeHtml(run.wiring.controller_label)}</b> (منطق ${run.wiring.logic_v} فولت) · ${run.wiring.connections.length} توصيلة · ملف الكود: <b dir="ltr">${escapeHtml(run.code?.filename ?? '—')}</b></p><ul class="muted">${run.wiring.notes.map((n) => `<li dir="ltr">${escapeHtml(n)}</li>`).join('')}</ul>` : ''}
${(() => { const svg = robotRenderSvg(run, { width: 1000, height: 620 }); return svg ? `<h2>شكل الروبوت المتوقع</h2><img alt="robot" style="width:100%;border-radius:8px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">` : ''; })()}
${run.mechanical ? `<h2>الهيكل المطبوع</h2><p>صفيحة ${run.mechanical.plate.length_mm} × ${run.mechanical.plate.width_mm} ملم · ${run.mechanical.print.weight_g} غرام ${run.mechanical.print.material} · حوالي ${run.mechanical.print.hours} ساعة طباعة · تكلفة الطباعة التقديرية ${run.mechanical.print.cost_jod.toFixed(2)} د.أ</p><ul class="muted">${run.mechanical.notes_ar.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>${run.mechanical.checks?.length ? `<h3>فحوصات التصميم</h3><ul>${run.mechanical.checks.map((c) => `<li>${c.status === 'ok' ? '✓' : c.status === 'warn' ? '⚠' : '•'} <b>${escapeHtml(c.label_ar)}</b>: ${escapeHtml(c.value_ar)}</li>`).join('')}</ul>` : ''}` : ''}
${run.build_guide ? `<h2>دليل التجميع</h2><p>الصعوبة: <b>${run.build_guide.difficulty_ar}</b> · الوقت المتوقع: <b>${run.build_guide.hours} ساعة</b></p><p class="muted">الأدوات: ${run.build_guide.tools.map((t) => escapeHtml(t.ar)).join('، ')}</p><ol style="font-size:13px;line-height:1.8">${run.build_guide.steps.map((st) => `<li><b>${escapeHtml(st.title_ar)}</b> — ${escapeHtml(st.detail_ar)}</li>`).join('')}</ol><h2>الأمان</h2><ul style="font-size:13px">${run.build_guide.safety.map((x) => `<li>${escapeHtml(x.ar)}</li>`).join('')}</ul>` : ''}
<h2>الموافقة</h2>
<div class="stamp">✓ تمت الموافقة ${run.mode === 'maker' ? 'على القائمة' : 'من صاحب المحل'} · ${escapeHtml(run.approval?.at?.replace('T', ' ').slice(0, 16) ?? '')} UTC</div>
${run.approval?.note ? `<p>${escapeHtml(run.approval.note)}</p>` : ''}
<footer>الأسعار تقديرية لحد ما تتأكد مع كل متجر، والأسعار المحلية المباشرة مأخوذة وقت إعداد العرض. ما انعمل أي طلب شراء أو دفع. ${run.mode === 'maker' ? 'هذه القائمة جهّزها وكيل البيرق الذكي واعتمدها صاحب المشروع.' : 'هذا العرض جهّزه وكيل البيرق الذكي وراجعه ووافق عليه صاحب المحل.'}<br>
<span dir="ltr">Prices are estimates until confirmed with each store. No order or payment has been made. Prepared by the Albayraq agent and approved by ${run.mode === 'maker' ? 'the builder' : 'the shop owner'}.</span></footer>
</div></body></html>
`;
}

// ---------------------------------------------------------------------------
// Minimal ZIP writer (deflate), no dependencies.
// ---------------------------------------------------------------------------

function crc32(buf: Buffer): number {
  const fn = (zlib as unknown as { crc32?: (b: Buffer) => number }).crc32;
  if (fn) return fn(buf) >>> 0;
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

export function zip(files: Array<{ name: string; data: Buffer }>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const compressed = zlib.deflateRawSync(file.data);
    const crc = crc32(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(file.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + compressed.length;
  }
  const centralSize = centrals.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

export function buildExport(run: AgentRun, kind: ExportKind): ExportFile | null {
  const base = baseName(run);
  switch (kind) {
    case 'quote-csv':
      return { filename: `${base}-quote.csv`, contentType: 'text/csv; charset=utf-8', body: Buffer.from(quoteCsv(run), 'utf8') };
    case 'wiring-picture':
      return run.wiring ? { filename: `${base}-wiring-picture.svg`, contentType: 'image/svg+xml; charset=utf-8', body: Buffer.from(wiringPictureSvg(run, run.wiring), 'utf8') } : null;
    case 'wiring-csv':
      return run.wiring ? { filename: `${base}-wiring.csv`, contentType: 'text/csv; charset=utf-8', body: Buffer.from(wiringCsv(run.wiring), 'utf8') } : null;
    case 'wiring-svg':
      return run.wiring ? { filename: `${base}-schematic.svg`, contentType: 'image/svg+xml; charset=utf-8', body: Buffer.from(wiringSvg(run, run.wiring), 'utf8') } : null;
    case 'code':
      return run.code ? { filename: run.code.filename, contentType: 'text/plain; charset=utf-8', body: Buffer.from(run.code.content, 'utf8') } : null;
    case 'chassis-stl': {
      const design = getDesign(run.id);
      return design ? { filename: `${base}-chassis.stl`, contentType: 'model/stl', body: Buffer.from(chassisStl(slug(run.robot_name), design), 'utf8') } : null;
    }
    case 'chassis-dxf': {
      const design = getDesign(run.id);
      return design?.flat.length ? { filename: `${base}-laser-cut.dxf`, contentType: 'application/dxf', body: Buffer.from(chassisDxf(run.robot_name, design), 'utf8') } : null;
    }
    case 'chassis-scad': {
      const design = getDesign(run.id);
      return design?.flat.length ? { filename: `${base}-chassis.scad`, contentType: 'text/plain; charset=utf-8', body: Buffer.from(chassisScad(run.robot_name, design), 'utf8') } : null;
    }
    case 'robot-render': {
      const png = robotRenderPng(run);
      return png ? { filename: `${base}-picture.png`, contentType: 'image/png', body: png } : null;
    }
    case 'report-html':
      return { filename: `${base}-cost-report.html`, contentType: 'text/html; charset=utf-8', body: Buffer.from(reportHtml(run), 'utf8') };
    case 'package-zip': {
      const parts = (['quote-csv', 'wiring-svg', 'wiring-csv', 'code', 'chassis-stl', 'robot-render', 'report-html', 'wiring-picture', 'chassis-dxf', 'chassis-scad'] as ExportKind[])
        .map((k) => buildExport(run, k))
        .filter(Boolean) as ExportFile[];
      const readme = `Albayraq quote package — ${run.robot_name}\nQuote ${run.id}\nApproved by ${run.mode === 'maker' ? 'the builder' : 'the shop owner'}: ${run.approval?.at}\n\nFiles:\n${parts.map((p) => `- ${p.filename}`).join('\n')}\n\nPrices are estimates until confirmed with each store. No order or payment was made.\n${run.code?.toolchain ? '\nBoard package and libraries: see LIBRARIES.md (Arduino IDE) or open the folder in PlatformIO (platformio.ini).\n' : ''}${run.code ? `\nUpload steps:\n${run.code.upload_steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n` : ''}${parts.some((p) => p.filename.endsWith('.dxf')) ? '\nChassis, three ways:\n- *-chassis.stl: print as is (PLA, 30% infill).\n- *-laser-cut.dxf: cut from 3 mm acrylic or plywood. Units are mm. Cut layer CUT_INNER (holes) first, then CUT_OUTER (outlines). Numbers and the parts list are on layer LABELS (engrave or hide). Use M3 brass standoffs and screws instead of the printed standoffs.\n- *-chassis.scad: open in OpenSCAD (free), change thickness, hole size, standoffs or deck length at the top, press F6, then export a new STL.\n' : ''}${run.mechanical?.checks?.length ? `\nDesign checks:\n${run.mechanical.checks.map((c) => `${c.status === 'ok' ? '[ok]  ' : c.status === 'warn' ? '[!]   ' : '[info]'} ${c.label_en}: ${c.value_en}`).join('\n')}\n` : ''}`;
      const files = parts.map((p) => {
        // Arduino IDE wants each sketch inside a folder with the same name.
        if (p.filename.endsWith('.ino')) return { name: `${p.filename.replace(/\.ino$/, '')}/${p.filename}`, data: p.body };
        return { name: p.filename, data: p.body };
      });
      if (run.build_guide) files.push({ name: 'BUILD_GUIDE.md', data: Buffer.from(guideMarkdown(run.robot_name, run.build_guide), 'utf8') });
      const tc = run.code?.toolchain;
      if (tc) {
        files.push({ name: 'LIBRARIES.md', data: Buffer.from(librariesMarkdown(tc, run.code!.filename), 'utf8') });
        if (tc.platformio_ini) files.push({ name: 'platformio.ini', data: Buffer.from(tc.platformio_ini, 'utf8') });
      }
      const body = zip([...files, { name: 'README.txt', data: Buffer.from(readme, 'utf8') }]);
      return { filename: `${base}-package.zip`, contentType: 'application/zip', body };
    }
  }
}

// ---------------------------------------------------------------------------
// Verify the action: rebuild the package, re-open every file and check it
// says what the approved quote says.
// ---------------------------------------------------------------------------

export interface VerifyResult {
  ok: boolean;
  checks: Array<{ file: string; ok: boolean; detail: string }>;
}

function readZip(buf: Buffer): Array<{ name: string; data: Buffer; crcOk: boolean }> {
  const out: Array<{ name: string; data: Buffer; crcOk: boolean }> = [];
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) return out;
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i += 1) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    const lNameLen = buf.readUInt16LE(local + 26);
    const lExtra = buf.readUInt16LE(local + 28);
    const start = local + 30 + lNameLen + lExtra;
    const data = zlib.inflateRawSync(buf.subarray(start, start + csize));
    out.push({ name, data, crcOk: crc32(data) === crc });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

export function verifyPackage(run: AgentRun): VerifyResult {
  const checks: VerifyResult['checks'] = [];
  const add = (file: string, ok: boolean, detail: string) => checks.push({ file, ok, detail });
  const pkg = buildExport(run, 'package-zip');
  if (!pkg) {
    add('package', false, 'package could not be built');
    return { ok: false, checks };
  }
  const entries = readZip(pkg.body);
  const tc = run.code?.toolchain;
  const expected = (['quote-csv', 'wiring-svg', 'wiring-csv', 'code', 'chassis-stl', 'robot-render', 'report-html', 'wiring-picture', 'chassis-dxf', 'chassis-scad'] as ExportKind[]).filter((k) => buildExport(run, k)).length + 1 + (run.build_guide ? 1 : 0) + (tc ? 1 + (tc.platformio_ini ? 1 : 0) : 0);
  add(pkg.filename, entries.length === expected && entries.every((x) => x.crcOk), `${entries.length}/${expected} files, CRC ${entries.every((x) => x.crcOk) ? 'ok' : 'MISMATCH'}`);
  const byExt = (re: RegExp) => entries.find((x) => re.test(x.name));

  const csv = byExt(/-quote\.csv$/);
  if (csv) {
    const rows = csv.data.toString('utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => /^\d+,/.test(l));
    const sum = rows.reduce((s, l) => {
      const cells = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '')) ?? [];
      return s + Number(cells[6] ?? 0);
    }, 0);
    const listed = run.items.filter((i) => !i.virtual).length; // built-in features are not bought
    const ok = rows.length === listed && Math.abs(sum - run.totals.parts_jod) < 0.02;
    add(csv.name, ok, `${rows.length}/${listed} parts, total ${sum.toFixed(2)} vs ${run.totals.parts_jod.toFixed(2)} JD`);
  }
  const stl = byExt(/\.stl$/);
  if (stl) {
    const text = stl.data.toString('utf8');
    const facets = (text.match(/facet normal/g) ?? []).length;
    const vertices = (text.match(/vertex /g) ?? []).length;
    const xs = [...text.matchAll(/vertex (-?[\d.]+) (-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[1]));
    const span = xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
    const plate = run.mechanical?.plate.length_mm ?? 0;
    // Re-read the file the way a slicer does: every edge must meet its opposite edge, normals outwards.
    const mc = checkMesh(parseStl(text));
    add(stl.name, facets > 0 && vertices === facets * 3 && span + 1 >= Math.min(plate / 2, 100) && mc.watertight && mc.degenerate === 0, `${facets} triangles, ${mc.watertight ? 'closed' : `${mc.open_edges} open edges`}, ${mc.volume_cm3.toFixed(1)} cm³`);
  }
  const design = getDesign(run.id);
  const dxf = byExt(/\.dxf$/);
  if (dxf && design) {
    const d = readDxf(dxf.data.toString('utf8'));
    const want = expectedCuts(design);
    const sheet = layoutSheet(design.flat);
    const ok = d.finite && d.closed_polylines === want.polylines && d.circles === want.circles && ['CUT_INNER', 'CUT_OUTER'].every((l) => d.layers.includes(l)) && d.max_x <= sheet.width && d.max_y <= sheet.height;
    add(dxf.name, ok, `${d.closed_polylines}/${want.polylines} closed outlines, ${d.circles}/${want.circles} circles, sheet ${sheet.width}×${sheet.height} mm${sheet.fits_bed ? '' : ' (larger than 600×400 bed)'}`);
  }
  const scad = byExt(/\.scad$/);
  if (scad && design) {
    const sc = readScad(scad.data.toString('utf8'));
    const wantMods = design.flat.length;
    const ok = sc.balanced && sc.modules_defined.length === wantMods && sc.modules_called.length === wantMods && ['thickness', 'm3_hole', 'extra_length'].every((p) => sc.parameters.includes(p));
    add(scad.name, ok, `${sc.modules_called.length}/${wantMods} parts, ${sc.parameters.length} editable parameters, ${sc.m3_holes} M3 holes`);
  }
  const pic = byExt(/-picture\.png$/);
  if (pic) {
    const sig = pic.data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
    const w = sig ? pic.data.readUInt32BE(16) : 0;
    const h = sig ? pic.data.readUInt32BE(20) : 0;
    add(pic.name, sig && w >= 1200 && h >= 800, `PNG ${w} × ${h}`);
  }
  const code = entries.find((x) => /\.(ino|py|txt)$/.test(x.name) && x.name !== 'README.txt');
  if (code && run.wiring) {
    const body = code.data.toString('utf8');
    const literal = (pin: string) => pin.replace(/^(D|GPIO|GP)(?=\d)/, '');
    const motorPins = Object.entries(run.wiring.pin_map).filter(([k]) => /^(LEFT|RIGHT)_/.test(k));
    const missing = motorPins.filter(([, v]) => !new RegExp(`=\\s*${literal(v)}\\b`).test(body)).map(([k]) => k);
    add(code.name, missing.length === 0, missing.length ? `pins missing in code: ${missing.join(', ')}` : `${motorPins.length} drive pins match the wiring`);
  }
  const svg = byExt(/\.svg$/);
  if (svg && run.wiring) {
    const paths = (svg.data.toString('utf8').match(/<path /g) ?? []).length;
    add(svg.name, paths > 0, `${paths} wires drawn for ${run.wiring.connections.length} connections`);
  }
  const picture = byExt(/-wiring-picture\.svg$/);
  if (picture && run.wiring) {
    const wires = (picture.data.toString('utf8').match(/class="wire w-/g) ?? []).length;
    add(picture.name, wires === run.wiring.connections.length, `${wires}/${run.wiring.connections.length} wires drawn pin to pin`);
  }
  const guide = entries.find((x) => x.name === 'BUILD_GUIDE.md');
  if (run.build_guide) {
    const n = guide ? (guide.data.toString('utf8').match(/^\d+\. \*\*/gm) ?? []).length : 0;
    add('BUILD_GUIDE.md', n === run.build_guide.steps.length, `${n}/${run.build_guide.steps.length} assembly steps, ${run.build_guide.shopping.length} store groups`);
  }
  const report = byExt(/\.html$/);
  if (report) {
    const html = report.data.toString('utf8');
    add(report.name, html.includes(run.totals.parts_jod.toFixed(2)) && html.includes('تمت الموافقة'), 'total and approval stamp present');
  }
  const ok = checks.every((c) => c.ok);
  recordVerification(run, ok, checks.map((c) => `${c.ok ? '✓' : '✗'} ${c.file}: ${c.detail}`));
  return { ok, checks };
}
