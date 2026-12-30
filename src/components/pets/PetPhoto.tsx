'use client';
import { useState } from 'react';
import { getBrowserClient } from '@/lib/supabase/client';
import { loginPath } from '@/lib/destinations';
import { cn } from '@/lib/cn';
import type { Species } from '@/lib/types';
import { SpeciesIllustration } from '@/components/illustrations/Pets';

// An image error alone says nothing about access. Confirm with Auth before
// prompting a member, sharing the check across simultaneously failing cards.
let checking: Promise<void> | undefined;
function checkPhotoSession(src: string) {
  const path = location.pathname;
  if (!src.startsWith('/api/report-photo/') ||
      !['/community', '/nearby', '/home', '/profile'].includes(path) || checking) return;
  const client = getBrowserClient();
  if (!client) return;
  checking = (async () => {
    const { error } = await client.auth.getUser();
    if (error?.name !== 'AuthSessionMissingError' && error?.code !== 'session_not_found') return;
    // Supabase clears invalid sessions. Do not log out another device or
    // redirect over a concurrent sign-in or a different page.
    const { data } = await client.auth.getSession();
    if (!data.session && location.pathname === path)
      location.replace(loginPath(path) + '&reason=session');
  })().catch(() => { /* Offline or unavailable: keep the ordinary photo retry. */ })
    .finally(() => { checking = undefined; });
}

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
          checkPhotoSession(src);
        }}
        className={cn(
          'absolute inset-0 h-full w-full object-cover',
          state !== 'ready' && 'opacity-0',
        )}
      />
    </>
  );
}
