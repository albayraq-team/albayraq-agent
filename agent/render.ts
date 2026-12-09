// Robot or device picture: the depth-buffer render (raster.ts) with the
// title and subtitle laid over it as SVG text. Used by the cost report.

import type { MechanicalDesign } from './mechanical.ts';
import { renderAssemblyPng } from './raster.ts';
export { renderAssemblyPng };

interface RenderOptions {
  width?: number;
  height?: number;
  yaw?: number;
  pitch?: number;
  printedOnly?: boolean;
  title?: string;
  subtitle?: string;
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export function renderAssemblySvg(design: MechanicalDesign, opts: RenderOptions = {}): string {
  const W = opts.width ?? 1200;
  const H = opts.height ?? 800;
  const top = opts.title ? 110 : 40;
  // The picture itself comes from the depth-buffer renderer at 1.5x the SVG
  // size (sharp on high-density screens); the SVG only adds the text.
  const png = renderAssemblyPng(design, { width: Math.round(W * 1.5), height: Math.round(H * 1.5), yaw: opts.yaw, pitch: opts.pitch, printedOnly: opts.printedOnly, top: top * 1.5 });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">
<image width="${W}" height="${H}" href="data:image/png;base64,${png.toString('base64')}" xlink:href="data:image/png;base64,${png.toString('base64')}"/>
${opts.title ? `<text x="36" y="52" font-size="26" font-weight="700" fill="#FFCF94">${esc(opts.title)}</text>` : ''}
${opts.subtitle ? `<text x="36" y="80" font-size="14" fill="#d6c7cd">${esc(opts.subtitle)}</text>` : ''}
<text x="${W - 36}" y="${H - 28}" font-size="12" fill="#99808a" text-anchor="end">Albayraq · concept render from the selected parts (printed parts in cream)</text>
</svg>
`;
}
