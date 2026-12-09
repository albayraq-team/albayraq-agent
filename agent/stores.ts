// Tool 1 — store & spec search.
//
// Live prices come from official distributor APIs: Mouser, DigiKey and
// Farnell/element14 (each needs its own free key). Every part also carries a "market estimate":
// the typical price of the module, named as an estimate and never as a
// store's price. AliExpress, Alibaba and Amazon have no public price API, so
// they get a labelled estimate and a search link. Every request has a short
// timeout; on any failure the tool says so and keeps the estimate, so a slow
// API never blocks the agent.
//
// The WooCommerce/Shopify readers below are kept for a shop that wants to
// plug in its own online store later; they are not used by default.

import { STORE_META, round } from '../src/lib/planner.ts';
import type { StoreName, StoreOffer } from '../src/types.ts';

export const LIVE_STORES: StoreName[] = [];
/** Live distributor APIs: their prices are real (in-stock, with a product link). */
export const LIVE_APIS: StoreName[] = ['mouser', 'digikey', 'farnell'];
export const DEFAULT_AGENT_STORES: StoreName[] = ['market', 'mouser', 'digikey', 'farnell', 'aliexpress', 'alibaba', 'amazon'];

export function farnellEnabled(): boolean {
  const key = process.env.FARNELL_API_KEY;
  return Boolean(key && key.trim().length >= 20);
}

export function digikeyEnabled(): boolean {
  return Boolean(process.env.DIGIKEY_CLIENT_ID && process.env.DIGIKEY_CLIENT_SECRET);
}

export function mouserEnabled(): boolean {
  const key = process.env.MOUSER_API_KEY;
  return Boolean(key && key.trim().length >= 20);
}

// ---------------------------------------------------------------------------
// External tool: exchange rate (open.er-api.com, free, no key). JOD is pegged
// to the dollar, so the fallback is the official 0.709 peg.
// ---------------------------------------------------------------------------
let fxCache: { at: number; usdToJod: number; source: string } | null = null;

export async function usdToJod(): Promise<{ rate: number; source: string }> {
  if (fxCache && Date.now() - fxCache.at < 12 * 3600 * 1000) return { rate: fxCache.usdToJod, source: fxCache.source };
  try {
    const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD', 'application/json');
    const data = (await res.json()) as { rates?: Record<string, number>; time_last_update_utc?: string };
    const rate = Number(data.rates?.JOD);
    if (rate > 0.5 && rate < 1) {
      fxCache = { at: Date.now(), usdToJod: rate, source: `open.er-api.com (${data.time_last_update_utc ?? 'today'})` };
      return { rate, source: fxCache.source };
    }
  } catch {
    // fall through to the peg
  }
  return { rate: 0.709, source: 'official JOD peg (0.709)' };
}

// ---------------------------------------------------------------------------
// External tool: Mouser Search API (official, key-based). Real price breaks,
// stock and datasheet links for the parts Mouser carries.
// ---------------------------------------------------------------------------
export interface MouserHit {
  mpn: string;
  manufacturer: string;
  description: string;
  price_usd: number;
  stock: number;
  url: string;
  datasheet: string | null;
}

const mouserCache = new Map<string, { at: number; hits: MouserHit[] }>();

export async function searchMouser(keyword: string): Promise<{ hits: MouserHit[]; error: string | null }> {
  if (!mouserEnabled()) return { hits: [], error: 'MOUSER_API_KEY not set' };
  const cached = mouserCache.get(keyword.toLowerCase());
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return { hits: cached.hits, error: null };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS + 2000);
  try {
    const res = await fetch(`https://api.mouser.com/api/v1/search/keyword?apiKey=${encodeURIComponent(process.env.MOUSER_API_KEY as string)}`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ SearchByKeywordRequest: { keyword, records: 10, startingRecord: 0, searchOptions: 'None', searchWithYourSignUpLanguage: 'false' } }),
    });
    if (!res.ok) return { hits: [], error: `mouser ${res.status}` };
    const data = (await res.json()) as Record<string, any>;
    const apiErrors = Array.isArray(data?.Errors) ? data.Errors.map((e: any) => e?.Message).filter(Boolean) : [];
    if (apiErrors.length) return { hits: [], error: `mouser: ${apiErrors.join('; ')}` };
    const parts: any[] = data?.SearchResults?.Parts ?? [];
    const hits: MouserHit[] = parts
      .map((p) => {
        const breaks: any[] = Array.isArray(p?.PriceBreaks) ? p.PriceBreaks : [];
        const first = breaks.find((b) => Number(b?.Quantity) === 1) ?? breaks[0];
        const price = first ? toNumber(String(first.Price).replace(',', '.')) : null;
        const currency = String(first?.Currency ?? 'USD').toUpperCase();
        const stock = Number(String(p?.AvailabilityInStock ?? p?.Availability ?? '0').replace(/[^0-9]/g, '')) || 0;
        if (price === null || currency !== 'USD') return null;
        return {
          mpn: String(p?.ManufacturerPartNumber ?? ''),
          manufacturer: String(p?.Manufacturer ?? ''),
          description: String(p?.Description ?? ''),
          price_usd: price,
          stock,
          url: String(p?.ProductDetailUrl ?? 'https://www.mouser.com'),
          datasheet: p?.DataSheetUrl ? String(p.DataSheetUrl) : null,
        };
      })
      .filter(Boolean) as MouserHit[];
    mouserCache.set(keyword.toLowerCase(), { at: Date.now(), hits });
    return { hits, error: hits.length ? null : 'mouser: no priced results' };
  } catch (err) {
    return { hits: [], error: `mouser: ${err instanceof Error ? err.message : String(err)}` };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// DigiKey Product Information API v4 (keyword search, OAuth2 client credentials).
// ---------------------------------------------------------------------------
let dkToken: { token: string; until: number } | null = null;
const digikeyCache = new Map<string, { at: number; hits: MouserHit[] }>();

async function digikeyAccessToken(): Promise<string> {
  if (dkToken && Date.now() < dkToken.until) return dkToken.token;
  const body = new URLSearchParams({ client_id: process.env.DIGIKEY_CLIENT_ID as string, client_secret: process.env.DIGIKEY_CLIENT_SECRET as string, grant_type: 'client_credentials' });
  const res = await fetch('https://api.digikey.com/v1/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  if (!res.ok) throw new Error(`token ${res.status}`);
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error('token: no access_token');
  dkToken = { token: data.access_token, until: Date.now() + Math.max(60, (data.expires_in ?? 600) - 60) * 1000 };
  return dkToken.token;
}

export async function searchDigiKey(keyword: string): Promise<{ hits: MouserHit[]; error: string | null }> {
  if (!digikeyEnabled()) return { hits: [], error: 'DIGIKEY_CLIENT_ID / DIGIKEY_CLIENT_SECRET not set' };
  const cached = digikeyCache.get(keyword.toLowerCase());
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return { hits: cached.hits, error: null };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS + 2000);
  try {
    const token = await digikeyAccessToken();
    const res = await fetch('https://api.digikey.com/products/v4/search/keyword', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'X-DIGIKEY-Client-Id': process.env.DIGIKEY_CLIENT_ID as string,
        'X-DIGIKEY-Locale-Currency': 'USD',
        'X-DIGIKEY-Locale-Site': 'US',
        'X-DIGIKEY-Locale-Language': 'en',
      },
      body: JSON.stringify({ Keywords: keyword, Limit: 10, Offset: 0 }),
    });
    if (res.status === 401) dkToken = null;
    if (!res.ok) return { hits: [], error: `digikey ${res.status}` };
    const data = (await res.json()) as Record<string, any>;
    const products: any[] = Array.isArray(data?.Products) ? data.Products : [];
    const hits: MouserHit[] = products
      .map((p) => {
        const variation = Array.isArray(p?.ProductVariations) ? p.ProductVariations[0] : null;
        const breaks: any[] = Array.isArray(variation?.StandardPricing) ? variation.StandardPricing : [];
        const one = breaks.find((b) => Number(b?.BreakQuantity) === 1) ?? breaks[0];
        const price = toNumber(p?.UnitPrice) ?? (one ? toNumber(one.UnitPrice) : null);
        if (price === null) return null;
        return {
          mpn: String(p?.ManufacturerProductNumber ?? ''),
          manufacturer: String(p?.Manufacturer?.Name ?? ''),
          description: String(p?.Description?.ProductDescription ?? p?.Description?.DetailedDescription ?? ''),
          price_usd: price,
          stock: Number(p?.QuantityAvailable ?? 0) || 0,
          url: String(p?.ProductUrl ?? 'https://www.digikey.com'),
          datasheet: p?.DatasheetUrl ? String(p.DatasheetUrl) : null,
        };
      })
      .filter(Boolean) as MouserHit[];
    digikeyCache.set(keyword.toLowerCase(), { at: Date.now(), hits });
    return { hits, error: hits.length ? null : 'digikey: no priced results' };
  } catch (err) {
    return { hits: [], error: `digikey: ${err instanceof Error ? err.message : String(err)}` };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Farnell / element14 Product Search API (REST, API key). The store is the
// export site by default (FARNELL_STORE to change it); prices come in the
// store's currency and are converted to USD before the usual USD→JOD step.
// ---------------------------------------------------------------------------
const farnellCache = new Map<string, { at: number; hits: MouserHit[] }>();
const TO_USD: Record<string, number> = { USD: 1, GBP: 1.27, EUR: 1.08 };

export async function searchFarnell(keyword: string): Promise<{ hits: MouserHit[]; error: string | null }> {
  if (!farnellEnabled()) return { hits: [], error: 'FARNELL_API_KEY not set' };
  const cached = farnellCache.get(keyword.toLowerCase());
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return { hits: cached.hits, error: null };
  const store = process.env.FARNELL_STORE || 'export.farnell.com';
  const currency = (process.env.FARNELL_CURRENCY || 'USD').toUpperCase();
  const params = new URLSearchParams({
    term: `any:${keyword}`,
    'storeInfo.id': store,
    'resultsSettings.offset': '0',
    'resultsSettings.numberOfResults': '10',
    'resultsSettings.responseGroup': 'large',
    'callInfo.responseDataFormat': 'JSON',
    'callInfo.omitXmlSchema': '1',
    'callInfo.apiKey': process.env.FARNELL_API_KEY as string,
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS + 2000);
  try {
    const res = await fetch(`https://api.element14.com/catalog/products?${params}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return { hits: [], error: `farnell ${res.status}` };
    const data = (await res.json()) as Record<string, any>;
    const products: any[] = data?.keywordSearchReturn?.products ?? data?.manufacturerPartNumberSearchReturn?.products ?? [];
    const rate = TO_USD[currency] ?? 1;
    const hits: MouserHit[] = products
      .map((p) => {
        const prices: any[] = Array.isArray(p?.prices) ? p.prices : [];
        const one = prices.find((b) => Number(b?.from) <= 1) ?? prices[0];
        const cost = one ? toNumber(one.cost) : null;
        if (cost === null) return null;
        const sku = String(p?.sku ?? '');
        return {
          mpn: String(p?.translatedManufacturerPartNumber ?? p?.manufacturerPartNumber ?? sku),
          manufacturer: String(p?.brandName ?? p?.vendorName ?? ''),
          description: String(p?.displayName ?? ''),
          price_usd: round(cost * rate, 2),
          stock: Number(p?.stock?.level ?? p?.inv ?? 0) || 0,
          url: String(p?.productURL ?? `https://${store}/search?st=${encodeURIComponent(sku)}`),
          datasheet: Array.isArray(p?.datasheets) && p.datasheets[0]?.url ? String(p.datasheets[0].url) : null,
        };
      })
      .filter(Boolean) as MouserHit[];
    farnellCache.set(keyword.toLowerCase(), { at: Date.now(), hits });
    return { hits, error: hits.length ? null : 'farnell: no priced results' };
  } catch (err) {
    return { hits: [], error: `farnell: ${err instanceof Error ? err.message : String(err)}` };
  } finally {
    clearTimeout(timer);
  }
}

// What to ask Mouser for each catalog part: the board/module people actually buy.
const MOUSER_QUERY: Record<string, string> = {
  'NANO-R3': 'A000005',
  'ESP32-DEVKIT': 'ESP32-DEVKITC-32E',
  'PICO-W': 'SC0918',
  'F411-BLACK-PILL': 'STM32F411 development board',
  'PI-5-4GB': 'SC1111',
  L298N: 'L298N motor driver board',
  TB6612FNG: 'TB6612FNG breakout',
  DRV8833: 'DRV8833 motor driver breakout',
  BTS7960: 'BTS7960',
  'HC-SR04': 'HC-SR04 ultrasonic',
  VL53L0X: 'VL53L0X breakout',
  MPU6050: 'MPU-6050 breakout',
  BNO085: 'BNO085 breakout',
  'QTR-8RC': 'QTR-8RC',
  PCA9685: 'PCA9685 servo driver',
  SG90: 'micro servo SG90',
  MG996R: 'MG996R servo',
  'HC-05': 'HC-05 bluetooth module',
  'N20-6V-200': 'micro metal gearmotor 6V',
  'TT-1:48': 'DC gearbox motor TT 200RPM',
  'LM2596-5V': 'LM2596 buck converter module',
  MP1584: 'MP1584 step-down module',
  'ESP32-CAM': 'ESP32-CAM',
  'TF-LUNA': 'TF-Luna',
};

function mouserRelevant(hit: MouserHit, model: string, name: string): boolean {
  const text = `${hit.mpn} ${hit.description}`.toLowerCase().replace(/[^a-z0-9 ]/g, '');
  const tokens = [model, ...name.split(/\s+/)]
    .map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter((t) => t.length >= 3 && !['generic', 'module', 'array', 'dual', 'board'].includes(t));
  return tokens.some((t) => text.includes(t)) || hit.mpn.toLowerCase() === (MOUSER_QUERY[model] ?? '').toLowerCase();
}

const LIVE_HOSTS: Partial<Record<StoreName, string>> = {
  mikroelectron: 'https://mikroelectron.com',
  waslleh: 'https://waslleh.com',
};

const USER_AGENT = 'AlbayraqQuoteAgent/1.0 (+https://albayraq-robotics-studio.onrender.com)';
const REQUEST_TIMEOUT_MS = Number(process.env.STORE_TIMEOUT_MS ?? 4500);
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const LIVE_ENABLED = process.env.LIVE_STORE_SEARCH !== 'off';

export interface LiveHit {
  title: string;
  price_jod: number;
  url: string;
  in_stock: boolean | null;
  method: 'woocommerce' | 'shopify' | 'jsonld' | 'html';
}

export interface SearchResult {
  query: string;
  offers: StoreOffer[];
  live_hits: number;
  errors: string[];
}

const cache = new Map<string, { at: number; hits: LiveHit[] }>();

async function fetchWithTimeout(url: string, accept: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT, Accept: accept, 'Accept-Language': 'en,ar;q=0.8' },
      redirect: 'follow',
    });
  } finally {
    clearTimeout(timer);
  }
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(String(value).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function tryWooCommerce(host: string, query: string): Promise<LiveHit[]> {
  const url = `${host}/wp-json/wc/store/v1/products?search=${encodeURIComponent(query)}&per_page=8`;
  const res = await fetchWithTimeout(url, 'application/json');
  if (!res.ok) throw new Error(`woocommerce ${res.status}`);
  const data = (await res.json()) as Array<Record<string, any>>;
  if (!Array.isArray(data)) throw new Error('woocommerce: not a list');
  return data
    .map((p) => {
      const minor = Number(p?.prices?.currency_minor_unit ?? 2);
      const raw = toNumber(p?.prices?.price);
      const currency = String(p?.prices?.currency_code ?? 'JOD').toUpperCase();
      if (raw === null) return null;
      let price = raw / 10 ** minor;
      if (currency === 'USD') price *= 0.709;
      return {
        title: String(p?.name ?? '').replace(/<[^>]+>/g, ''),
        price_jod: round(price, 2),
        url: String(p?.permalink ?? host),
        in_stock: typeof p?.is_in_stock === 'boolean' ? p.is_in_stock : null,
        method: 'woocommerce' as const,
      };
    })
    .filter(Boolean) as LiveHit[];
}

async function tryShopify(host: string, query: string): Promise<LiveHit[]> {
  const url = `${host}/search/suggest.json?q=${encodeURIComponent(query)}&resources[type]=product&resources[limit]=8`;
  const res = await fetchWithTimeout(url, 'application/json');
  if (!res.ok) throw new Error(`shopify ${res.status}`);
  const data = (await res.json()) as Record<string, any>;
  const products = data?.resources?.results?.products;
  if (!Array.isArray(products)) throw new Error('shopify: no products');
  return products
    .map((p: Record<string, any>) => {
      const price = toNumber(p?.price);
      if (price === null) return null;
      const href = String(p?.url ?? '');
      return {
        title: String(p?.title ?? ''),
        price_jod: round(price, 2),
        url: href.startsWith('http') ? href : `${host}${href}`,
        in_stock: typeof p?.available === 'boolean' ? p.available : null,
        method: 'shopify' as const,
      };
    })
    .filter(Boolean) as LiveHit[];
}

function collectJsonLdProducts(node: unknown, out: Array<Record<string, any>>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    node.forEach((n) => collectJsonLdProducts(n, out));
    return;
  }
  const obj = node as Record<string, any>;
  const type = obj['@type'];
  if (type === 'Product' || (Array.isArray(type) && type.includes('Product'))) out.push(obj);
  for (const key of ['@graph', 'itemListElement', 'item', 'mainEntity']) {
    if (obj[key]) collectJsonLdProducts(obj[key], out);
  }
}

const decodeEntities = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&nbsp;/g, ' ')
    .trim();

/**
 * Read the standard WooCommerce product grid from a public search page:
 * <li class="product ... instock|outofstock"> with a title, a link and
 * <span class="woocommerce-Price-amount">. The last amount in a card is the
 * current price (sale price comes after the struck-through one).
 */
export function parseWooListing(html: string, host: string): LiveHit[] {
  const hits: LiveHit[] = [];
  const parts = html.split(/<li[^>]+class="([^"]*\bproduct\b[^"]*)"/i);
  // split with a capture group gives [before, class1, body1, class2, body2, ...]
  for (let p = 1; p + 1 < parts.length; p += 2) {
    const classAttr = parts[p];
    const card = parts[p + 1].split(/<\/li>/i)[0];
    const title =
      card.match(/class="[^"]*woocommerce-loop-product__title[^"]*"[^>]*>([\s\S]*?)<\/h\d>/i)?.[1] ??
      card.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i)?.[1];
    const href = card.match(/href="([^"]+)"/i)?.[1];
    const amounts = [...card.matchAll(/woocommerce-Price-amount[^>]*>(?:<bdi>([\s\S]*?)<\/bdi>|([\s\S]*?)<\/span>)/gi)]
      .map((m) => toNumber(decodeEntities(m[1] ?? m[2] ?? '').replace(/,/g, '')))
      .filter((n): n is number => n !== null);
    if (!title || !amounts.length) continue;
    hits.push({
      title: decodeEntities(title),
      price_jod: round(amounts[amounts.length - 1], 2),
      url: href ? (href.startsWith('http') ? href : `${host}${href}`) : host,
      in_stock: /outofstock/i.test(classAttr) ? false : /instock/i.test(classAttr) ? true : null,
      method: 'html',
    });
  }
  return hits;
}

/** Single product page (search sometimes redirects straight to it). */
function parseWooSingle(html: string, url: string): LiveHit[] {
  const title = html.match(/<h1[^>]*class="[^"]*product_title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const summary = html.split(/class="[^"]*\bsummary\b/i)[1] ?? '';
  const amounts = [...summary.slice(0, 4000).matchAll(/woocommerce-Price-amount[^>]*>(?:<bdi>([\s\S]*?)<\/bdi>|([\s\S]*?)<\/span>)/gi)]
    .map((m) => toNumber(decodeEntities(m[1] ?? m[2] ?? '').replace(/,/g, '')))
    .filter((n): n is number => n !== null);
  if (!title || !amounts.length) return [];
  return [{
    title: decodeEntities(title),
    price_jod: round(amounts[amounts.length - 1], 2),
    url,
    in_stock: /class="[^"]*stock out-of-stock/i.test(html) ? false : /class="[^"]*stock in-stock/i.test(html) ? true : null,
    method: 'html',
  }];
}

async function tryJsonLd(host: string, searchUrl: string): Promise<LiveHit[]> {
  const res = await fetchWithTimeout(searchUrl, 'text/html');
  if (!res.ok) throw new Error(`html ${res.status}`);
  const html = await res.text();
  const listing = parseWooListing(html, host);
  if (listing.length) return listing;
  const single = parseWooSingle(html, res.url || searchUrl);
  if (single.length) return single;
  const products: Array<Record<string, any>> = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      collectJsonLdProducts(JSON.parse(m[1].trim()), products);
    } catch {
      // ignore malformed blocks
    }
  }
  const hits: LiveHit[] = [];
  for (const p of products) {
    const offer = Array.isArray(p.offers) ? p.offers[0] : p.offers;
    const price = toNumber(offer?.price ?? offer?.lowPrice);
    if (price === null) continue;
    const currency = String(offer?.priceCurrency ?? 'JOD').toUpperCase();
    const availability = String(offer?.availability ?? '');
    hits.push({
      title: String(p.name ?? ''),
      price_jod: round(currency === 'USD' ? price * 0.709 : price, 2),
      url: String(p.url ?? offer?.url ?? searchUrl).startsWith('http') ? String(p.url ?? offer?.url) : `${host}${p.url ?? ''}`,
      in_stock: availability ? /InStock|LimitedAvailability/i.test(availability) : null,
      method: 'jsonld',
    });
  }
  if (!hits.length) throw new Error('html: no products found on the search page');
  return hits;
}

/** Query one live store. Returns hits whose titles mention the model or name tokens. */
export async function searchLiveStore(
  store: StoreName,
  query: string,
  mustMatch: string[],
): Promise<{ hits: LiveHit[]; error: string | null }> {
  const host = LIVE_HOSTS[store];
  if (!host || !LIVE_ENABLED) return { hits: [], error: LIVE_ENABLED ? 'not a live store' : 'live search disabled' };
  const key = `${store}::${query.toLowerCase()}`;
  const cached = cache.get(key);
  let hits: LiveHit[] | null = cached && Date.now() - cached.at < CACHE_TTL_MS ? cached.hits : null;
  const errors: string[] = [];

  if (!hits) {
    const searchUrl = `${STORE_META[store].url}${encodeURIComponent(query)}`;
    const attempts: Array<() => Promise<LiveHit[]>> = [
      () => tryWooCommerce(host, query),
      () => tryShopify(host, query),
      () => tryJsonLd(host, searchUrl),
    ];
    for (const attempt of attempts) {
      try {
        const found = await attempt();
        hits = found;
        break;
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
    if (hits) cache.set(key, { at: Date.now(), hits });
  }

  if (!hits) return { hits: [], error: errors.join('; ') || 'no response' };
  const needles = mustMatch.map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, '')).filter((n) => n.length >= 3);
  const relevant = hits.filter((h) => {
    const title = h.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    return needles.length === 0 || needles.some((n) => title.includes(n));
  });
  return { hits: relevant, error: relevant.length ? null : 'no matching product' };
}

function estimateOffer(store: StoreName, catalogPriceJod: number, query: string, reason: string): StoreOffer {
  const meta = STORE_META[store];
  return {
    store,
    label: meta.label,
    price_jod: Math.max(0.35, round(catalogPriceJod * meta.factor, 2)).toFixed(2),
    product_url: `${meta.url}${encodeURIComponent(query)}`,
    availability: 'unknown',
    is_estimate: true,
    note: reason,
  };
}

// Real manufacturer part numbers worth searching by model; everything else
// (catalog keys like "2S-2200" or "CHASSIS-2WD") is searched by its name.
const REAL_MODELS = /^(L298N|TB6612FNG|DRV8833|BTS7960|MDD10A|HC-SR04|VL53L0X|TF-LUNA|RPLIDAR-A1|TCRT5000|QTR-8RC|MPU6050|MPU9250|BNO085|ESP32-CAM|HC-05|NRF24L01|PCA9685|SG90|MG90S|MG996R|DS3218|ST3215|LM2596|MP1584|T200)/i;

export function searchQuery(part: { name: string; model: string }): string {
  const m = part.model.match(REAL_MODELS);
  if (m) return m[1].toUpperCase();
  return part.name.replace(/[()×]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Tool 1 entry point: price one part across the selected stores.
 * Live offers come first when found; every other store gets a labelled estimate.
 */
export async function searchPart(
  part: { name: string; model: string; manufacturer: string; priceJod: number },
  stores: StoreName[] = DEFAULT_AGENT_STORES,
): Promise<SearchResult> {
  const query = searchQuery(part);
  const mustMatch = [part.model.split('-')[0], ...part.name.split(/\s+/).filter((w) => /\d|[A-Z]{2,}/.test(w))];
  const errors: string[] = [];
  let liveHits = 0;

  const apiOn = (store: StoreName) => (store === 'mouser' ? mouserEnabled() : store === 'digikey' ? digikeyEnabled() : store === 'farnell' ? farnellEnabled() : true);
  const fx = stores.some((st) => LIVE_APIS.includes(st) && apiOn(st)) ? await usdToJod() : null;
  const offers = await Promise.all(
    stores.filter(apiOn).map(async (store): Promise<StoreOffer> => {
      if (store === 'market') {
        return {
          store,
          label: STORE_META.market.label,
          price_jod: Math.max(0.35, round(part.priceJod, 2)).toFixed(2),
          product_url: `${STORE_META.market.url}${encodeURIComponent(query)}`,
          availability: 'unknown',
          is_estimate: true,
          note: 'Market estimate: the typical price of this module. Not a quote from any store; confirm with your supplier.',
        };
      }
      if (store === 'mouser' || store === 'digikey' || store === 'farnell') {
        const label = STORE_META[store].label;
        const q = MOUSER_QUERY[part.model] ?? query;
        const { hits, error } = store === 'mouser' ? await searchMouser(q) : store === 'digikey' ? await searchDigiKey(q) : await searchFarnell(q);
        const relevant = hits.filter((h) => mouserRelevant(h, part.model, part.name)).sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || a.price_usd - b.price_usd);
        if (!relevant.length) {
          if (error) errors.push(`${label}: ${error}`);
          return { store, label, price_jod: '0.00', product_url: `${STORE_META[store].url}${encodeURIComponent(q)}`, availability: 'not_found', is_estimate: true, note: `${label}: no matching product for "${q}"${error ? ` (${error})` : ''}.` };
        }
        liveHits += 1;
        const best = relevant[0];
        return {
          store,
          label,
          price_jod: round(best.price_usd * (fx?.rate ?? 0.709), 2).toFixed(2),
          product_url: best.url,
          availability: best.stock > 0 ? 'in_stock' : 'out_of_stock',
          is_estimate: false,
          note: `Live from ${label} API: ${best.manufacturer} ${best.mpn}, $${best.price_usd.toFixed(2)} × ${(fx?.rate ?? 0.709).toFixed(3)} (${fx?.source ?? 'JOD peg'}), stock ${best.stock}. Excludes shipping and customs.${best.datasheet ? ` Datasheet: ${best.datasheet}` : ''}`,
        };
      }
      if (!LIVE_STORES.includes(store)) {
        return estimateOffer(store, part.priceJod, query, 'Estimate: this marketplace blocks automated price lookup. Open the link to confirm.');
      }
      const { hits, error } = await searchLiveStore(store, query, mustMatch);
      if (!hits.length) {
        if (error) errors.push(`${STORE_META[store].label}: ${error}`);
        return estimateOffer(store, part.priceJod, query, `Estimate: live lookup returned no match (${error ?? 'no data'}).`);
      }
      liveHits += 1;
      const best = hits
        .slice()
        .sort((a, b) => Number(b.in_stock !== false) - Number(a.in_stock !== false) || a.price_jod - b.price_jod)[0];
      return {
        store,
        label: STORE_META[store].label,
        price_jod: best.price_jod.toFixed(2),
        product_url: best.url,
        availability: best.in_stock === null ? 'unknown' : best.in_stock ? 'in_stock' : 'out_of_stock',
        is_estimate: false,
        note: `Live price from ${STORE_META[store].label} (${best.method}): "${best.title.slice(0, 80)}"`,
      };
    }),
  );

  return { query, offers: offers.filter((o) => o.availability !== 'not_found'), live_hits: liveHits, errors };
}

/**
 * Choose the offer the agent should quote:
 * 1. a live, in-stock distributor price (Mouser or DigiKey) when it is not far
 *    above the market estimate (genuine boards cost more than the clones a
 *    shop usually sells; a live price more than 30 % above the estimate is
 *    shown as an option, not quoted),
 * 2. otherwise the market estimate,
 * 3. otherwise the cheapest marketplace estimate.
 * Every other offer stays visible so the owner can switch per item.
 */
export function pickOffer(offers: StoreOffer[]): StoreOffer | null {
  const byPrice = (a: StoreOffer, b: StoreOffer) => Number(a.price_jod) - Number(b.price_jod);
  const market = offers.find((o) => o.store === 'market');
  const live = offers.filter((o) => LIVE_APIS.includes(o.store) && !o.is_estimate && o.availability === 'in_stock').sort(byPrice);
  if (live.length && (!market || Number(live[0].price_jod) <= Number(market.price_jod) * 1.3)) return live[0];
  if (market) return market;
  const local = offers.filter((o) => LIVE_STORES.includes(o.store) && !o.is_estimate && o.availability !== 'out_of_stock').sort(byPrice);
  if (local.length) return local[0];
  const rest = offers.filter((o) => !LIVE_APIS.includes(o.store) || !o.is_estimate);
  return rest.slice().sort(byPrice)[0] ?? null;
}

/** Diagnostic: what a store's public search page looks like from the server. */
export async function probeStore(store: StoreName, query: string) {
  const url = `${STORE_META[store].url}${encodeURIComponent(query)}`;
  try {
    const res = await fetchWithTimeout(url, 'text/html');
    const html = await res.text();
    const count = (re: RegExp) => (html.match(re) ?? []).length;
    return {
      url,
      status: res.status,
      final_url: res.url,
      bytes: html.length,
      title: html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim().slice(0, 120) ?? null,
      generator: html.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)/i)?.[1] ?? null,
      markers: {
        woocommerce: count(/woocommerce/gi),
        shopify: count(/shopify/gi),
        salla: count(/salla/gi),
        zid: count(/zid\.sa|zidship/gi),
        magento: count(/magento|mage\//gi),
        opencart: count(/route=product|opencart/gi),
        prestashop: count(/prestashop/gi),
        jsonld: count(/application\/ld\+json/gi),
        price_words: count(/price/gi),
        cloudflare: count(/cf-chl|cloudflare|challenge-platform/gi),
      },
      class_sample: [...new Set((html.match(/class="([^"]*(?:product|price)[^"]*)"/gi) ?? []).slice(0, 25))].slice(0, 15),
    };
  } catch (err) {
    return { url, error: err instanceof Error ? err.message : String(err) };
  }
}
