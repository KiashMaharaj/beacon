'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getBrowserClient } from '@/lib/supabase/client';
import { day, type Pet } from '@/lib/care';
import { localDay, textLink } from '@/lib/clientDesk';
import type { Json } from '@/lib/database.types';

export const enabled = process.env.NEXT_PUBLIC_PET_FAMILY === '1';
export async function family<T>(op: string, args: Json = {}) {
  const response = await getBrowserClient()?.rpc('pet_family', { op, args });
  if (!response || response.error || !response.data) throw Error('Unavailable');
  return response.data as T;
}

type Shared = {
  id: string;
  name: string;
  species: string;
  next: string | null;
  last: string | null;
};
export function FamilyStrip({
  pet,
  planner,
  history,
  onShared,
}: {
  onShared?: (shared: boolean) => void;
  pet?: Pet;
  planner?: boolean;
  history?: boolean;
}) {
  const [rows, set] = useState<Shared[]>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (!enabled || !getBrowserClient()) return;
    let version = 0;
    function refresh() {
      const request = ++version;
      if (document.hidden) {
        set(undefined);
        return;
      }
      family<Shared[]>('list')
        .then((items) => {
          if (request === version) {
            set(items);
            fail(false);
            onShared?.(items.length > 0);
          }
        })
        .catch(() => {
          if (request === version) {
            set(undefined);
            fail(true);
          }
        });
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      version++;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [onShared]);
  if (!enabled || !getBrowserClient() || (!pet && !rows?.length && !failed)) return null;
  return (
    <section
      aria-label="Pet Family"
      className="rounded-2xl bg-harbor-100/60 px-4 dark:bg-harbor-900"
    >
      {pet && (
        <Link className={textLink + ' max-w-full break-words'} href={'/family?pet=' + pet.id}>
          Family · {pet.name} →
        </Link>
      )}
      {!!rows?.length && <h2 className="pt-3 text-sm font-bold">Shared with you · Family</h2>}
      {rows?.map((p) => {
        const date = history ? p.last : p.next;
        return (
          <Link
            key={p.id}
            className="flex min-h-14 items-center justify-between gap-3 py-3 text-sm"
            href={'/family?link=' + p.id}
          >
            <strong className="min-w-0 break-words">
              {p.name} · {p.species}
            </strong>
            <span className="shrink-0">
              {date
                ? (history
                    ? 'Given '
                    : date < day()
                      ? 'Overdue '
                      : date === day()
                        ? 'Today · '
                        : 'Due ') + localDay(date)
                : planner
                  ? 'View timeline'
                  : 'Caregiver'}{' '}
              →
            </span>
          </Link>
        );
      })}
      {failed && (
        <p className="py-2 text-sm" role="alert">
          Family unavailable.{' '}
          <button className={textLink} onClick={() => location.reload()}>
            Retry
          </button>
        </p>
      )}
    </section>
  );
}
