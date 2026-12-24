'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { LogoMark } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { BottomNav } from './BottomNav';

/**
 * Mobile-first phone-frame shell used by all in-app screens.
 */
export function AppShell({
  children,
  title,
  back,
  showNav = true,
  action,
  wide = false,
  className,
}: {
  children: ReactNode;
  title?: string;
  back?: boolean;
  showNav?: boolean;
  action?: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const router = useRouter();

  return (
    <div
      className={cn('beacon-app mx-auto flex min-h-dvh w-full flex-col', showNav ? 'max-w-6xl' : 'max-w-lg')}
    >
      <header className="sticky top-0 z-30 flex bg-cream-50 dark:bg-stone-950 items-center gap-2 px-4 py-2 lg:py-4">
        {back ? (
          <button
            onClick={() => router.back()}
            aria-label="Go back"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/60 bg-white/70 text-ink-soft shadow-soft transition hover:scale-105 dark:border-stone-700 dark:bg-stone-800/70 dark:text-cream-50"
          >
            <ArrowLeftIcon className="h-6 w-6" />
          </button>
        ) : (
          <Link href="/" aria-label="Beacon landing page" className="inline-flex">
            <LogoMark className="-ml-2 h-11 w-11" />
          </Link>
        )}

        {title ? (
          <h1 className="flex-1 truncate font-display text-xl font-extrabold text-ink dark:text-cream-50">
            {title}
          </h1>
        ) : (
          <span className="flex-1 font-display text-lg font-extrabold tracking-tight text-ink dark:text-cream-50">
            Beacon
          </span>
        )}

        {showNav && <BottomNav />}
        {action}
        <ThemeToggle />
      </header>

      <main
        className={cn(
          'mx-auto w-full flex-1 px-4 pb-28 sm:px-5',
          wide ? 'max-w-6xl' : 'max-w-xl',
          showNav && 'pb-32 lg:pb-12',
          className,
        )}
      >
        {children}
      </main>
    </div>
  );
}
