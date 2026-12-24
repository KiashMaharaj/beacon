'use client';

import { useEffect, type ReactNode } from 'react';
import { loginPath } from '@/lib/destinations';
import { useRouter } from 'next/navigation';
import { useBeacon } from '@/lib/store';
import Loading from '@/app/loading';

/** Ensures the user has completed onboarding before viewing in-app screens. */
export function Guard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { ready, signedIn } = useBeacon();

  useEffect(() => {
    if (ready && !signedIn) router.replace(loginPath(location.pathname));
  }, [ready, signedIn, router]);

  if (!ready || !signedIn) {
    return <Loading />;
  }
  return <>{children}</>;
}
