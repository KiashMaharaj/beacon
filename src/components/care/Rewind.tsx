'use client';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { getBrowserClient } from '@/lib/supabase/client';
const visits = z.array(
  z.object({
    id: z.string(),
    service: z.string(),
    business: z.string(),
    confirmed: z.string(),
    cancelled: z.boolean(),
  }),
);
export function Rewind() {
  const [cursor, set] = useState<string[]>([]);
  const [data, show] = useState<z.infer<typeof visits>>();
  const [error, fail] = useState(false);
  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const result = await getBrowserClient()?.rpc(
          'visit_history',
          cursor.length ? { before_id: cursor[cursor.length - 1] } : {},
        );
        if (!result || result.error) throw Error();
        if (current) show(visits.parse(result.data));
      } catch {
        if (current) fail(true);
      }
    }
    load();
    return () => {
      current = false;
    };
  }, [cursor]);
  function change(next: string[]) {
    show(undefined);
    fail(false);
    set(next);
  }
  const confirmed = data?.slice(0, 10).filter((r) => !r.cancelled);
  return (
    <section className="my-4 space-y-3 rounded-2xl bg-harbor-50 p-4 text-sm text-harbor-900">
      <h2 className="text-base font-bold">Pet Rewind · private</h2>
      <p>
        Household visits by confirmation date. Removed shares may no longer
        appear.
      </p>
      {error ? (
        <button
          className="min-h-11 underline"
          onClick={() => change([...cursor])}
        >
          Visits unavailable. Retry
        </button>
      ) : !confirmed ? (
        <p role="status">Loading visits…</p>
      ) : !confirmed.length ? (
        <p>No confirmed visits on this page.</p>
      ) : (
        <>
          <strong>
            {confirmed.length} confirmed on this page
          </strong>
          {confirmed.map((r) => (
            <p
              key={r.id}
              className="break-words border-t border-current/15 pt-2"
            >
              {new Date(r.confirmed).toLocaleDateString('en-ZA')} · {r.business}{' '}
              · {r.service}
            </p>
          ))}
        </>
      )}
      {!!cursor.length && (
        <button
          className="mr-4 min-h-11 underline"
          onClick={() => change(cursor.slice(0, -1))}
        >
          Newer visits
        </button>
      )}
      {data && data.length > 10 && (
        <button
          className="min-h-11 underline"
          onClick={() => change([...cursor, data[9].id])}
        >
          Older visits
        </button>
      )}
    </section>
  );
}
