import type { ReactNode } from 'react';
import { Globe, Plus } from 'lucide-react';
import { Logo } from '@/src/components/brand/Logo';
import { useDocumentLanguage, useLang } from '@/src/lib/i18n';

export function AppShell({ onNavigate, children, showNew = true }: { onNavigate: (path: string) => void; children: ReactNode; showNew?: boolean }) {
  const { lang, setLang } = useLang();
  useDocumentLanguage(lang);
  const ar = lang === 'ar';
  return (
    <div className="min-h-dvh text-ink" dir={ar ? 'rtl' : 'ltr'}>
      <header className="sticky top-0 z-40 border-b border-signal/[0.12] bg-canvas/80 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer" aria-label={ar ? 'الرئيسية' : 'Home'}>
            <Logo />
          </button>
          <div className="flex items-center gap-2">
            <span className="font-tech hidden items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-[11px] text-muted md:inline-flex" dir="ltr">
              <span className="led" />
              AGENT · ONLINE
            </span>
            {showNew ? (
              <button
                type="button"
                onClick={() => onNavigate('/agent')}
                className="btn-glow inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-signal px-3.5 py-2 text-sm font-semibold text-signal-ink cursor-pointer"
              >
                <Plus className="size-4" />
                <span className="hidden min-[400px]:inline">{ar ? 'طلب جديد' : 'New request'}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setLang(ar ? 'en' : 'ar')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 px-3 py-2 text-sm text-muted hover:text-ink cursor-pointer"
            >
              <Globe className="size-4" />
              <span className="hidden sm:inline">{ar ? 'English' : 'عربي'}</span>
              <span className="sm:hidden">{ar ? 'EN' : 'ع'}</span>
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
