'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getBrowserClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { normal, type Venue } from '@/lib/discovery';
import type { RequestRow } from '@/lib/intake';

type State = {
  owner?: boolean;
  provider?: boolean;
  points?: number;
  verified?: string;
  suggestion?: string;
  eligible?: boolean;
  offered?: string;
  confirmed?: string;
  cancelled?: string;
  accepted?: boolean;
  reminded?: string;
};
export function useNetwork(target?: string) {
  const [state, setState] = useState<State>();
  const [error, fail] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    const client = getBrowserClient();
    if (!client?.rpc) fail(true);
    else
      void client
        .rpc('care_network', { op: target ? 'read' : 'settings', target })
        .then(({ data, error }) => {
          if (live) {
            if (error || !data || Array.isArray(data)) fail(true);
            else setState(data as State);
          }
        });
    return () => {
      live = false;
    };
  }, [target]);
  async function act(op: string, choice?: string) {
    if (busy) return;
    setBusy(true);
    fail(false);
    try {
      const result = await getBrowserClient()?.rpc('care_network', { op, target, choice });
      if (!result?.data || result.error) throw Error();
      setState(result.data as State);
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  }
  return { state, act, busy, error };
}
const warning = (
  <p role="alert" className="text-sm">
    Visit tools unavailable. Refresh to check access, timing and account status.
  </p>
);
export function NetworkSettings({ business = false }: { business?: boolean }) {
  const { state, act, busy, error } = useNetwork();
  const [places, setPlaces] = useState<Venue[]>([]);
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState(false);
  useEffect(() => {
    if (!search || places.length) return;
    const ctrl = new AbortController();
    fetch('/places.json', { signal: ctrl.signal })
      .then((r) => r.json())
      .then((p) => setPlaces(p))
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [search, places.length]);
  if (!state) return error ? warning : null;
  const key = business ? 'provider' : 'owner';
  const points = state.points ?? 0;
  const selected = places.find((v) => v[0] === state.suggestion);
  return (
    <section className="my-2 space-y-3 rounded-2xl border border-harbor-100 p-4 text-sm dark:border-stone-700">
      <h2 className="font-bold">
        {business ? 'Discover & visit points' : 'Visit points · ' + points + ' earned'}
      </h2>
      {business && (
        <>
          <p>
            {state.verified
              ? 'Verified Beacon listing · ' + state.verified
              : state.suggestion
                ? 'Private suggestion · Awaiting independent review'
                : 'No verified listing yet'}
          </p>
          <details onToggle={(e) => setSearch(e.currentTarget.open)}>
            <summary className="font-semibold">Match a directory listing</summary>
            <p>
              Suggest your own location for review. This never grants ownership or changes the
              public directory.
            </p>
            {selected && (
              <p role="status" className="py-2 font-bold">
                Suggested · {selected[1]} · {selected[5]}
              </p>
            )}
            <Input
              aria-label="Find business"
              placeholder="Business name or area"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={80}
            />
            {failed ? (
              <p role="alert">Directory unavailable</p>
            ) : !places.length ? (
              <p>Loading places…</p>
            ) : normal(query).length >= 3 ? (
              (() => {
                const matches = places
                  .filter(
                    (v) =>
                      !['Parks', 'Dog parks'].includes(v[4]) &&
                      normal(v[1] + ' ' + v[5]).includes(normal(query)),
                  )
                  .slice(0, 6);
                return matches.length ? (
                  matches.map((v) => (
                    <button
                      className="block min-h-12 w-full border-b py-2 text-left"
                      key={v[0]}
                      disabled={busy}
                      onClick={() => void act('suggest', v[0])}
                    >
                      Suggest {v[1]} · {v[5]}
                    </button>
                  ))
                ) : (
                  <p>No matching listings. You can still use the inbox.</p>
                );
              })()
            ) : (
              <p>Type at least three characters.</p>
            )}
            {state.suggestion && (
              <button
                className="min-h-11 underline"
                disabled={busy}
                onClick={() => void act('suggest', '')}
              >
                Withdraw suggestion
              </button>
            )}
          </details>
        </>
      )}
      <label className="flex min-h-11 items-center gap-3 font-bold">
        <input
          className="h-5 w-5"
          type="checkbox"
          disabled={busy}
          checked={!!state[key]}
          onChange={(e) => void act(key, String(e.target.checked))}
        />
        {business ? 'Participate in visit points' : 'Join visit points'}
      </label>
      <p>
        {business
          ? 'Your participation is shown only on an independently linked listing. Mark attendance after review.'
          : 'Confirm visits in My requests across participating verified businesses.'}{' '}
        One point per reviewed visit request. Opting out stops new credits. Cancelling a visit or
        deleting its request removes its point. No cash value or discounts.
      </p>
      {!business && (
        <Link className="inline-flex min-h-11 items-center font-bold underline" href="/requests">
          My requests →
        </Link>
      )}
      {error && warning}
    </section>
  );
}
export function Visit({ request, business }: { request: RequestRow; business: boolean }) {
  const { state: s, act, busy, error } = useNetwork(request.id);
  if (!s) return error ? warning : null;
  const pending = ['Requested', 'Needs information'].includes(request.stage);
  const active = Date.parse(request.expires_at) > Date.now();
  return (
    <div className="space-y-2 text-sm">
      {s.reminded && pending && (
        <p role="status">Reminder from provider · {new Date(s.reminded).toLocaleString('en-ZA')}</p>
      )}
      {pending && active && business && s.accepted && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy || (!!s.reminded && Date.now() - Date.parse(s.reminded) < 86400000)}
          onClick={() => void act('remind')}
        >
          Send in-app reminder
        </Button>
      )}
      {pending && business && s.accepted && <p>Once per 24 hours, visible in My requests.</p>}
      {s.cancelled ? (
        <p role="status">Visit cancelled · No point</p>
      ) : s.offered ? (
        <div className="space-y-2">
          <p role="status">
            {s.confirmed
              ? 'Confirmed visit · 1 point'
              : 'Visit reported · Awaiting owner confirmation'}{' '}
            · {s.offered}
          </p>
          {!business && !s.confirmed && s.eligible && active && (
            <>
              <p>
                Only confirm if you attended.{' '}
                <Link href="/profile" className="underline">
                  Join visit points in More
                </Link>{' '}
                first.
              </p>
              <Button disabled={busy} onClick={() => void act('confirm')}>
                Confirm I attended
              </Button>
            </>
          )}
          <button
            disabled={busy}
            className="block py-3 underline"
            onClick={() => {
              if (confirm('Cancel this visit and remove any point permanently?'))
                void act('cancel');
            }}
          >
            Cancel visit
          </button>
        </div>
      ) : (
        business &&
        s.eligible &&
        active && (
          <Button
            disabled={busy}
            onClick={() => {
              if (
                confirm('Confirm this visit took place today and has not been counted elsewhere?')
              )
                void act('offer');
            }}
          >
            Record today’s visit
          </Button>
        )
      )}
      {error && warning}
    </div>
  );
}
