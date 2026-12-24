import { LogoMark } from '@/components/brand/Logo';
export default function Loading() {
  return (
    <div role="status" className="grid min-h-dvh place-items-center">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <span className="beacon-wait" aria-hidden>
          <LogoMark className="h-7 w-7" />
        </span>
        Loading Beacon…
      </div>
    </div>
  );
}
