import { useSyncExternalStore } from 'react';

export type Mode = 'shop' | 'maker';

export interface ShopSettings {
  shop_name: string;
  shop_phone: string;
  labor_jod: number;
  margin_pct: number;
  valid_days: number;
}

export interface ShopLink {
  shop_name: string;
  shop_phone: string;
}

const MODE_KEY = 'albayraq-mode';
const SHOP_KEY = 'albayraq-shop-settings';
const LINK_KEY = 'albayraq-shop-link';

const read = <T,>(store: Storage | undefined, key: string, fallback: T): T => {
  try {
    const raw = store?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (store: Storage | undefined, key: string, value: unknown) => {
  try {
    store?.setItem(key, JSON.stringify(value));
  } catch {
    // storage may be unavailable (private mode, embedded frame)
  }
};
const local = typeof window !== 'undefined' ? window.localStorage : undefined;
const session = typeof window !== 'undefined' ? window.sessionStorage : undefined;

// A customer link from a shop looks like /?shop=Name&phone=9627...  It switches
// the site to "build it myself" mode and remembers which shop sent them.
function initialLink(): ShopLink | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const name = params.get('shop');
  if (name) {
    const link = { shop_name: name.slice(0, 80), shop_phone: (params.get('phone') ?? '').replace(/[^\d+]/g, '').slice(0, 20) };
    write(session, LINK_KEY, link);
    return link;
  }
  return read<ShopLink | null>(session, LINK_KEY, null);
}

let link = initialLink();
let mode: Mode = (() => {
  if (typeof window === 'undefined') return 'shop';
  const p = new URLSearchParams(window.location.search).get('mode');
  if (p === 'maker' || p === 'shop') return p;
  if (link) return 'maker';
  return read<Mode>(local, MODE_KEY, 'shop');
})();
let settings: ShopSettings = read<ShopSettings>(local, SHOP_KEY, { shop_name: '', shop_phone: '', labor_jod: 0, margin_pct: 0, valid_days: 7 });

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function setMode(next: Mode) {
  mode = next;
  write(local, MODE_KEY, next);
  emit();
}

export function setShopSettings(next: Partial<ShopSettings>) {
  settings = { ...settings, ...next };
  write(local, SHOP_KEY, settings);
  emit();
}

export const isEmbedded = () => typeof window !== 'undefined' && (new URLSearchParams(window.location.search).has('embed') || window.self !== window.top);

export function useMode(): Mode {
  return useSyncExternalStore(subscribe, () => mode, () => 'shop');
}
export function useShopSettings(): ShopSettings {
  return useSyncExternalStore(subscribe, () => settings, () => settings);
}
export function useShopLink(): ShopLink | null {
  return useSyncExternalStore(subscribe, () => link, () => null);
}

export function customerLink(s: ShopSettings, embed = false): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const q = new URLSearchParams({ shop: s.shop_name || 'Shop' });
  if (s.shop_phone) q.set('phone', s.shop_phone);
  if (embed) q.set('embed', '1');
  return `${origin}/?${q.toString()}`;
}

/** Profile chips on the request box (maker mode). */
export type Experience = 'beginner' | 'some' | 'pro';
