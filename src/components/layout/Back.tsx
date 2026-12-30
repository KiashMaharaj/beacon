'use client';
import Link from 'next/link';
import { ArrowLeftIcon } from '@/components/ui/icons';

export function Back({
  label,
  fallback = '/',
  onBack,
  disabled = false,
}: {
  label?: string;
  fallback?: string;
  onBack?: () => void;
  disabled?: boolean;
}) {
  const style =
    'beacon-back inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full text-sm font-semibold text-harbor-900 dark:text-harbor-100 focus-visible:outline focus-visible:outline-offset-2 ' +
    (label ? 'px-2' : 'bg-white dark:bg-stone-800');
  const content = (
    <>
      <ArrowLeftIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
      {label}
    </>
  );
  const name = label || 'Go back';
  if (onBack)
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onBack}
        className={style}
        aria-label={name}
      >
        {content}
      </button>
    );
  return (
    <Link
      replace
      href={fallback}
      className={style}
      aria-label={name}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
          return;
        const nav = (
          window as unknown as {
            navigation?: {
              currentEntry?: { index: number };
              entries(): { url?: string; sameDocument: boolean }[];
            };
          }
        ).navigation;
        const previous = nav?.currentEntry && nav.entries()[nav.currentEntry.index - 1];
        if (!previous?.sameDocument || !previous.url) return;
        const url = new URL(previous.url);
        if (url.origin !== location.origin || url.pathname === location.pathname || url.hash)
          return;
        if (
          !/^\/(?:home|business|profile|care|community|discover|providers|requests|planner|alerts|nearby|for-business|pets\/[a-f0-9-]{36})?$/.test(
            url.pathname,
          )
        )
          return;
        event.preventDefault();
        window.history.back();
      }}
    >
      {content}
    </Link>
  );
}
