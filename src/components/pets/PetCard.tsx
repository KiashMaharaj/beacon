'use client';
import { useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import type { PetReport } from '@/lib/types';
import { formatDistance } from '@/lib/geo';
import { speciesLabel, timeMissing } from '@/lib/format';
import { PetPhoto } from './PetPhoto';
import { StatusBadge } from './StatusBadge';
import { ShareButton } from './ShareButton';
import { ClockIcon, MapPinIcon } from '@/components/ui/icons';

export function PetCard({
  report,
  className,
  priority,
  preview,
  compact = false,
}: {
  compact?: boolean;
  priority?: boolean;
  preview?: string | null;
  report: PetReport;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const title =
    report.name ??
    (report.kind === 'found'
      ? `Found ${speciesLabel(report.species).toLowerCase()}`
      : 'Unnamed pet');
  const photo = (
    <PetPhoto
      key={attempt}
      priority={priority}
      onFailure={() => preview && !attempt ? retry(1) : setFailed(true)}
      photoUrl={attempt === 0 && preview !== undefined ? preview : report.photoUrl?.startsWith('/api/report-photo/') && !report.photoUrl.includes('?')
        ? report.photoUrl + '?view=card' : report.photoUrl}
      species={report.species}
      alt={title}
      rounded="rounded-none"
      className="transition-transform duration-500 group-hover:scale-105"
    />
  );
  if (compact) {
    const missing = report.kind === 'missing';
    return (
      <article className="flex min-w-0 items-center gap-2">
        <Link
          href={`/pets/${report.id}`}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-2 focus-visible:ring-2 focus-visible:ring-harbor-500"
        >
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl">{photo}</div>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 text-xs">
              <span className={missing ? 'font-bold text-orange-800 dark:text-orange-200' : 'font-bold text-harbor-800 dark:text-harbor-100'}>
                {missing ? 'Missing' : 'Found'}
              </span>
              <span>{speciesLabel(report.species)}</span>
            </p>
            <h3 className="truncate text-base font-bold">{title}</h3>
            <p className="truncate text-sm text-ink-soft dark:text-stone-300">
              {report.location?.label || 'Area unavailable'}
            </p>
          </div>
        </Link>
        {failed && report.photoUrl && (
          <button
            type="button"
            aria-label={'Retry photo for ' + title}
            className="min-h-11 text-sm font-bold underline"
            onClick={() => { setFailed(false); retry(n => n + 1); }}
          >
            Retry
          </button>
        )}
        <ShareButton report={report} className="shrink-0 bg-harbor-50 text-harbor-900 hover:bg-harbor-100 focus-visible:ring-harbor-500 dark:bg-white/10 dark:text-white dark:hover:bg-white/20" />
      </article>
    );
  }
  return (
    <div className={cn('relative h-full', className)}>
      <Link
        href={`/pets/${report.id}`}
        className={cn(
          'group flex h-full w-full flex-col overflow-hidden rounded-4xl border border-white/60 bg-white/80 shadow-card backdrop-blur-sm transition-all duration-300',
          'hover:-translate-y-1 hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-beacon-400',
          'dark:border-stone-800 dark:bg-stone-900/70',
        )}
      >
        <div className="relative aspect-[4/3] shrink-0 overflow-hidden">
          {photo}
          <div className="absolute left-2.5 top-2.5">
            <StatusBadge report={report} overlay />
          </div>
          {report.distanceKm != null && (
            <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-1 text-xs font-semibold text-white backdrop-blur">
              <MapPinIcon className="h-3 w-3" />
              {formatDistance(report.distanceKm)}
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 font-display text-lg font-bold text-ink dark:text-cream-50">
              {title}
            </h3>
            <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-ink-muted dark:bg-stone-800 dark:text-stone-400">
              {speciesLabel(report.species)}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-1 text-sm text-ink-muted dark:text-stone-400">
            {[report.breed, report.colour].filter(Boolean).join(' · ') || 'Details inside'}
          </p>

          <div className="mt-auto flex min-h-[1.25rem] flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-[13px] text-ink-muted dark:text-stone-300">
            {report.location?.label && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPinIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{report.location.label}</span>
              </span>
            )}
            {report.status !== 'reunited' && report.lastSeenAt && (
              <span className="inline-flex shrink-0 items-center gap-1">
                <ClockIcon className="h-3.5 w-3.5" />
                {timeMissing(report.lastSeenAt)}
              </span>
            )}
          </div>
        </div>
      </Link>
      {failed && report.photoUrl && (
        <button
          type="button"
          aria-label={'Retry photo for ' + title}
          className="absolute left-1/2 top-9 min-h-11 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-3 text-xs font-bold text-harbor-900 shadow"
          onClick={() => {
            setFailed(false);
            retry((n) => n + 1);
          }}
        >
          Retry photo
        </button>
      )}

      {/* Overlay share control (sibling of the link so it isn't nested interactive) */}
      <ShareButton report={report} className="absolute right-2.5 top-2.5 z-10" />
    </div>
  );
}
