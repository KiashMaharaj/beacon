'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Guard } from '@/components/layout/Guard';
import { AppShell } from '@/components/layout/AppShell';
import { useNetwork } from '@/components/care/Network';
import { getBrowserClient } from '@/lib/supabase/client';
import { level } from '@/lib/rewards';
import { useBeacon } from '@/lib/store';
type Entry = { id: string; business: string; offered: string; service: string; cancelled: boolean };
const link = 'inline-flex items-center min-h-11 underline font-bold underline-offset-4';
function Progress() {
  const { state, busy, error, act } = useNetwork();
  const [page, set] = useState<Entry[]>(),
    [cursor, move] = useState<string>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    let current = true;
    set(undefined);
    fail(false);
    const client = getBrowserClient();
    if (!client?.rpc) fail(true);
    else
      void client.rpc('visit_history', { before_id: cursor }).then(({ data }) => {
        if (current) {
          if (Array.isArray(data)) set(data as Entry[]);
          else fail(true);
        }
      });
    return () => {
      current = false;
    };
  }, [cursor]);
  const points = state?.points ?? 0;
  const { name, next } = level(points);
  return (
    <AppShell title="Rewards">
      <div className="max-w-xl mx-auto space-y-5 text-sm">
        <p>Private milestones for visits you already need. No cash value, discounts or prizes.</p>
        {error && (
          <p role="alert">Could not update rewards. Check your confirmed account and refresh.</p>
        )}
        {state ? (
          <section className="space-y-3 rounded-2xl bg-harbor-800 p-5 text-white">
            <h2 className="text-lg font-bold">
              {name} · {points} {points === 1 ? 'point' : 'points'}
            </h2>
            <progress
              className="w-full accent-orange-300"
              aria-label="Progress to highest level"
              value={Math.min(points, 5)}
              max={5}
            />
            <p>Level 1 at 1 point · Level 2 at 3 · Level 3 at 5</p>
            <p>
              {next
                ? 'Next level at ' +
                  next +
                  (next === 1 ? ' point. No deadline.' : ' points. No deadline.')
                : 'Highest level reached.'}
            </p>
            <label className="flex items-center min-h-11 gap-3 font-bold">
              <input
                className="h-5 w-5"
                type="checkbox"
                checked={!!state.owner}
                disabled={busy}
                onChange={(e) => void act('owner', String(e.target.checked))}
              />
              Join visit points
            </label>
          </section>
        ) : (
          !error && <p role="status">Checking points…</p>
        )}
        <div>
          <h2 className="font-bold text-base">What counts?</h2>
          <p>
            When both sides opt in, a verified business can mark a visit on a reviewed request.
            Confirm you attended to earn one point for that request. Adding reminders earns nothing.
            Opting out stops new credits. Cancellation or deleting the request removes its point and
            can change your level.
          </p>
          <Link className={link} href="/requests">
            Review visits
          </Link>{' '}
          ·{' '}
          <Link className={link} href="/discover">
            Find providers
          </Link>
        </div>
        <section>
          <h2 className="text-base font-bold mb-2">Visit history</h2>
          {failed ? (
            <p role="status">History unavailable. Refresh to retry.</p>
          ) : !page ? (
            <p role="status">Loading visits…</p>
          ) : !page.length ? (
            <p>
              {cursor
                ? 'No older visits.'
                : 'No confirmed visits yet. Look for Visit points in Discover when planning routine care.'}
            </p>
          ) : (
            page.slice(0, 10).map((v) => (
              <div key={v.id} className="border-t py-3 break-words">
                <strong>{v.business}</strong> · {v.cancelled ? 'Reversed · 0 points' : '+1 point'}
                <p>
                  {v.offered} · {v.service}
                </p>
              </div>
            ))
          )}
          {cursor && (
            <button className={link + ' mr-4'} onClick={() => move(undefined)}>
              Latest
            </button>
          )}
          {page && page.length > 10 && (
            <button className={link} onClick={() => move(page[9].id)}>
              Older visits
            </button>
          )}
        </section>
      </div>
    </AppShell>
  );
}
function Account() {
  const { user } = useBeacon();
  return <Progress key={user?.id} />;
}
export default function Rewards() {
  return (
    <Guard>
      <Account />
    </Guard>
  );
}
