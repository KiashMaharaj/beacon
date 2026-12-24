'use client';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { getBrowserClient } from '@/lib/supabase/client';
import { packetSchema, type RequestRow } from '@/lib/intake';
import type { Pet } from '@/lib/care';
type State = { place?: string; title: string; date?: string; decision?: string };
type Suggestion = { id: string; pet: string; business: string; proposed: string };
export function Pending() {
  const [list, set] = useState<Suggestion[]>([]);
  useEffect(() => {
    let active = true;
    const client = getBrowserClient();
    if (client?.rpc)
      void client.rpc('care_followup', { op: 'pending' }).then(({ data }) => {
        if (active && Array.isArray(data)) set(data as Suggestion[]);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <>
      {list.map((x) => (
        <Link
          className="block text-sm underline py-2 break-words"
          key={x.id}
          href={'/requests#' + x.id}
        >
          {x.business} suggested {x.proposed} for {x.pet} · Review date →
        </Link>
      ))}
    </>
  );
}
const button = 'font-bold underline underline-offset-4 min-h-11 mr-4 disabled:opacity-50';
export function Followup({
  request,
  business,
  pets,
}: {
  request: RequestRow;
  business: boolean;
  pets: Pet[];
}) {
  const [state, set] = useState<State>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(false),
    [date, pick] = useState(''),
    [pet, select] = useState('');
  const target = request.id;
  useEffect(() => {
    let active = true;
    const client = getBrowserClient();
    if (client?.rpc)
      void client.rpc('care_followup', { op: 'read', target }).then(({ data, error }) => {
        if (active) {
          if (error) fail(true);
          else set(data as State);
        }
      });
    return () => {
      active = false;
    };
  }, [target]);
  async function send(op: string) {
    if (busy) return;
    wait(true);
    fail(false);
    try {
      const reply = await getBrowserClient()?.rpc('care_followup', {
        op,
        target,
        proposed_day: date || state?.date || undefined,
        pet_id: pet || undefined,
      });
      if (!reply?.data || reply.error) throw Error();
      set(reply.data as State);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  const packet = packetSchema.safeParse(request.packet);
  const eligible = pets.filter(
    (p) => packet.success && packet.data.pet === p.name + ' · ' + p.species,
  );
  if (!state?.place || (!business && !state.date))
    return error ? <p role="status">Follow-ups unavailable. Refresh to retry.</p> : null;
  return (
    <fieldset disabled={busy} className="border-t pt-3 text-sm min-w-0">
      <legend className="font-bold pr-2">
        {state.title} {state.date && ' · ' + state.date}
      </legend>
      {state.decision ? (
        <p>
          Suggestion {state.decision}.{' '}
          {pet && state.decision === 'accepted' && (
            <Link className={button} href={'/care?pet=' + pet + '#upcoming'}>
              View timeline
            </Link>
          )}
        </p>
      ) : (
        <>
          <p>
            Verified Beacon provider · Suggested date only. No booking or automatic practice sync.
            The business can see the decision.
          </p>
          {business ? (
            state.date ? (
              <button className={button} onClick={() => send('withdraw')}>
                Withdraw suggestion
              </button>
            ) : (
              <>
                <label>
                  Suggest a follow-up
                  <input
                    className="block border bg-transparent p-2 my-2"
                    type="date"
                    value={date}
                    onChange={(e) => pick(e.target.value)}
                  />
                </label>
                <button className={button} disabled={!date} onClick={() => send('propose')}>
                  Suggest date
                </button>
              </>
            )
          ) : (
            <>
              <p>Keep a private copy on your timeline even if you revoke this request.</p>
              {eligible.length ? (
                <label>
                  Choose pet
                  <select
                    className="block w-full p-2 border dark:bg-stone-900"
                    value={pet}
                    onChange={(e) => select(e.target.value)}
                  >
                    <option value="">Select matching pet</option>
                    {eligible.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.species} {p.breed} {p.birth} · {p.id.slice(-6)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p>No matching pet name and species. Check your pet profile.</p>
              )}
              <button className={button} disabled={!pet} onClick={() => send('accept')}>
                Add to timeline
              </button>
              <button className={button} onClick={() => send('decline')}>
                Decline date
              </button>
            </>
          )}
        </>
      )}
      {busy && <p role="status">Saving…</p>}
      {error && (
        <p role="alert">
          Could not save. Check for a duplicate, a past date or expired access and reload.
        </p>
      )}
    </fieldset>
  );
}
