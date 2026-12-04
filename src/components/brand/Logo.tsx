import { cn } from '@/src/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn('size-8 shrink-0', className)}
      fill="none"
    >
      <rect x="1" y="1" width="30" height="30" rx="2" fill="#18070e" stroke="rgba(255, 207, 148, 0.45)" />
      <path
        d="M6 6h5M6 6v5M26 6h-5M26 6v5M6 26h5M6 26v-5M26 26h-5M26 26v-5"
        stroke="#FFCF94"
        strokeWidth="1.1"
        strokeOpacity="0.65"
      />
      <image
        href="/brand/albayraq-mark.png"
        x="2"
        y="2"
        width="28"
        height="28"
        preserveAspectRatio="xMidYMid meet"
      />
    </svg>
  );
}

export function Logo({
  className,
  markClassName,
}: {
  className?: string;
  markClassName?: string;
}) {
  return (
    <span className={cn('group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0', className)}>
      <LogoMark
        className={cn(
          'transition-transform duration-200 group-hover:-rotate-3',
          markClassName,
        )}
      />
      <span className="inline-flex items-baseline gap-2">
        <span className="text-white text-[15px] font-semibold tracking-[-0.02em]">Albayraq</span>
        <span lang="ar" className="text-white text-[16px] font-semibold">
          البيرق
        </span>
      </span>
    </span>
  );
}
