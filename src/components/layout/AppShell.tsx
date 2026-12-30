'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { LogoMark } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { Back } from './Back';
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
  back?: boolean | (() => void);
  showNav?: boolean;
  action?: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const path = usePathname() || '/';
  const parent = path.match(/^([/]pets[/][a-f0-9-]{36})[/](edit|sighting)$/i)?.[1];
  const fallback =
    parent ||
    (path.startsWith('/pets/')
      ? '/community'
      : path.startsWith('/report/')
        ? '/report'
        : ['/providers', '/requests', '/rewards', '/alerts', '/admin'].includes(path)
          ? '/profile'
          : '/home');
  const secondary =
    back ??
    [
      '/care',
      '/alerts',
      '/providers',
      '/requests',
      '/rewards',
      '/admin',
      '/report',
      '/planner',
      '/nearby',
    ].includes(path);

  return (
    <div
      className={cn(
        'beacon-app mx-auto flex min-h-dvh w-full flex-col',
        showNav ? 'max-w-6xl' : 'max-w-lg',
      )}
    >
      <header className="sticky top-0 z-30 flex bg-cream-50 dark:bg-stone-950 items-center gap-2 px-4 sm:px-5 py-2 lg:py-4">
        {secondary ? (
          <Back fallback={fallback} onBack={typeof back === 'function' ? back : undefined} />
        ) : (
          <Link href="/" aria-label="Beacon landing page" className="inline-flex">
            <LogoMark className="-ml-2 h-11 w-11" />
          </Link>
        )}

        {title ? (
          <h1 className="min-w-0 flex-1 break-words font-display text-xl font-extrabold text-ink dark:text-cream-50">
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
          'mx-auto min-w-0 w-full flex-1 px-4 pb-28 sm:px-5',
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
