import { useEffect, useSyncExternalStore } from 'react';

export type Lang = 'en' | 'ar';

const STORAGE_KEY = 'albayraq-lang';
const listeners = new Set<() => void>();
let current: Lang | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): Lang {
  if (current) return current;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {
    // fallback
  }
  return 'ar';
}

export function setLang(lang: Lang) {
  current = lang;
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore
  }
  listeners.forEach((listener) => listener());
}

function getServerSnapshot(): Lang {
  return 'ar';
}

export function useLang() {
  const lang = useSyncExternalStore<Lang>(subscribe, getSnapshot, getServerSnapshot);
  return { lang, setLang };
}

export function useDocumentLanguage(lang: Lang) {
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    return undefined;
  }, [lang]);
}
