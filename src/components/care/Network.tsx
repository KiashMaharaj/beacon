'use client';
import { useEffect, useState } from 'react';
import {BranchApplication} from './Branch'
import Link from 'next/link';
import { getBrowserClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';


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
  if (!state) return error ? warning : null;
  const key = business ? 'provider' : 'owner';

  return (
    <section className="my-2 space-y-3 rounded-2xl border border-harbor-100 p-4 text-sm dark:border-stone-700">
      <h2 className="font-bold">
        {business ? 'Discover & visits' : 'Visit settings'}
      </h2>
      {business && (
        <>
          <BranchApplication verified={state.verified}/>
          {state.suggestion&&<p>Your earlier private suggestion is saved. Submit a review request to confirm the branch. <button disabled={busy} onClick={()=>void act('suggest','')}>Withdraw suggestion</button></p>}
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
        Allow visit confirmations
      </label>
      <p>
        {business
          ? 'Verified businesses can record attendance after reviewing a request. The owner confirms the visit.'
          : 'Confirm attendance on reviewed requests from verified businesses.'}{' '}
        This optional setting is separate from rewards.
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
        <p role="status">Visit cancelled</p>
      ) : s.offered ? (
        <div className="space-y-2">
          <p role="status">
            {s.confirmed
              ? 'Confirmed visit'
              : 'Visit reported · Awaiting owner confirmation'}{' '}
            · {s.offered}
          </p>
          {!business && !s.confirmed && s.eligible && active && (
            <>
              <p>
                Only confirm if you attended.{' '}
                <Link href="/profile" className="underline">
                  Allow visit confirmations in More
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
              if (confirm('Permanently cancel this visit confirmation?'))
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
