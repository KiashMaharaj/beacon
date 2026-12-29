'use client';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import type { Species } from '@/lib/types';
import { SpeciesIllustration } from '@/components/illustrations/Pets';

const speciesBg: Record<Species, string> = {
  dog: 'from-beacon-100 to-amber-200 dark:from-beacon-500/20 dark:to-amber-500/10',
  cat: 'from-harbor-100 to-teal-200 dark:from-harbor-500/20 dark:to-teal-500/10',
  other: 'from-stone-100 to-stone-200 dark:from-stone-700/40 dark:to-stone-800/40',
};

/** Renders a pet photo, or an original species illustration when no photo exists. */
export function PetPhoto({
  priority = false,
  onFailure,
  photoUrl,
  species,
  alt,
  className,
  rounded = 'rounded-3xl',
  illoClassName,
}: {
  priority?: boolean;
  onFailure?: () => void;
  photoUrl?: string | null;
  species: Species;
  alt: string;
  className?: string;
  rounded?: string;
  illoClassName?: string;
}) {
  return (
    <div
      className={cn(
        'relative overflow-hidden flex h-full w-full items-center justify-center bg-gradient-to-br',
        speciesBg[species],
        rounded,
        className,
      )}
      role="img"
      aria-label={alt}
    >
      <SpeciesIllustration species={species} className={cn('h-1/2 w-1/2', illoClassName)} />
      {photoUrl && (
        <Picture key={photoUrl} src={photoUrl} priority={priority} onFailure={onFailure} />
      )}
    </div>
  );
}

function Picture({
  src,
  priority,
  onFailure,
}: {
  src: string;
  priority: boolean;
  onFailure?: () => void;
}) {
  const [state, set] = useState<'loading' | 'ready' | 'failed'>('loading');
  if (state === 'failed') return null;
  return (
    <>
      {state === 'loading' && (
        <span className="absolute inset-x-0 bottom-0 h-1 bg-white/60 motion-safe:animate-pulse" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        alt=""
        src={src}
        loading={priority ? 'eager' : 'lazy'}
        {...{ fetchpriority: priority ? 'high' : 'auto' }}
        decoding="async"
        onLoad={() => set('ready')}
        onError={() => {
          set('failed');
          onFailure?.();
        }}
        className={cn(
          'absolute inset-0 h-full w-full object-cover',
          state !== 'ready' && 'opacity-0',
        )}
      />
    </>
  );
}
