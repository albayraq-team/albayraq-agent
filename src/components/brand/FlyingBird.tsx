import { cn } from '@/src/lib/utils';

/**
 * The Albayraq bird in flight: the wing is a separate layer that flaps around
 * its root while the bird glides over moving circuit traces.
 */
export function FlyingBird({ size = 120, className, scene = true }: { size?: number; className?: string; scene?: boolean }) {
  return (
    <div className={cn('bird-scene relative isolate', className)} style={{ width: size * 2.2, height: size * 1.25 }} aria-hidden="true">
      {scene ? (
        <>
          <div className="bird-traces absolute inset-0 -z-10" />
          <span className="bird-streak absolute h-px w-16 bg-gradient-to-l from-transparent via-signal/70 to-transparent" style={{ top: '38%' }} />
          <span className="bird-streak absolute h-px w-24 bg-gradient-to-l from-transparent via-signal/50 to-transparent" style={{ top: '62%', animationDelay: '-0.6s' }} />
          <span className="bird-streak absolute h-px w-10 bg-gradient-to-l from-transparent via-white/50 to-transparent" style={{ top: '50%', animationDelay: '-1.1s' }} />
        </>
      ) : null}
      <div className="bird-glide absolute start-1/2 top-1/2" style={{ width: size, height: size, marginTop: -size / 2, marginInlineStart: -size / 2 }}>
        <img src="/brand/bird-body.webp" alt="" className="absolute inset-0 h-full w-full drop-shadow-[0_6px_18px_rgba(255,207,148,0.35)]" draggable={false} />
        <img src="/brand/bird-wing.webp" alt="" className="bird-wing absolute inset-0 h-full w-full drop-shadow-[0_6px_18px_rgba(255,207,148,0.35)]" draggable={false} />
      </div>
    </div>
  );
}
