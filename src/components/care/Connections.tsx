'use client';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Link from 'next/link';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { getBrowserClient } from '@/lib/supabase/client';
import type { Pet } from '@/lib/care';
import type { Json } from '@/lib/database.types';

const details = z.object({
  place: z.string(),
  business: z.string(),
  sector: z.string(),
});
const summary = z.object({
  name: z.string(),
  species: z.string(),
  since: z.string(),
  id: z.string().uuid(),
  version: z.string().uuid(),
  service: z.boolean(),
  missing: z.string().nullable(),
  due: z.string().nullable(),
});
const mine = summary.merge(details).extend({ id: z.string(), client:z.string().optional(),shared_photo:z.boolean().optional(), active: z.boolean() });
type Row = z.infer<typeof mine> | z.infer<typeof summary>;
const panel = 'my-4 rounded-2xl border border-current/15 p-4 space-y-3 text-sm break-words';
async function call(
  op: string,
  target: string | null = null,
  pet: string | null = null,
  consent: Json = null,
  pg = 0,
) {
  const result = await getBrowserClient()?.rpc('pet_connections', {
    op,
    target,
    pet,
    consent,
    pg,
  });
  if (!result || result.error) throw Error();
  return result.data;
}
export function Offer({ id, pets }: { id: string; pets?: Pet[] }) {
  const [info, set] = useState<z.infer<typeof details>>();
  const [chosen, choose] = useState('');
  const [checked, check] = useState(false);
  const [state, status] = useState('');
  useEffect(() => {
    let active = true;
    call(pets ? 'review' : 'offer', id)
      .then((data) => {
        if (active) set(details.safeParse(data).data);
      })
      .catch(() => {
        if (active) status('offline');
      });
    return () => {
      active = false;
    };
  }, [id, pets]);
  if (state === 'offline')
    return <p role="status">Connections unavailable. Reopen this request to retry.</p>;
  if (!info) return null;
  if (!pets)
    return (
      <div className="text-center">
        <QRCodeSVG
          data-testid="invite-qr"
          className="mx-auto h-auto max-w-full"
          size={196}
          marginSize={4}
          level="M"
          title="Scan invitation"
          value={location.origin + '/invite#' + id}
        />
        <p>
          Private invitation · {info.business}. Only the invited email can accept, once, before
          expiry. Scanning shares nothing.
        </p>
      </div>
    );
  if (state === 'done')
    return (
      <p role="status">
        Pet linked.{' '}
        <Link className="underline" href="/providers">
          My providers
        </Link>
      </p>
    );
  const pet = pets.find((p) => p.id === chosen);
  return (
    <div className={panel}>
      <h3 className="font-bold">Connect with {info.business} · optional</h3>
      <p>
        Verified listing · {info.sector}. Link one pet per invitation. Linking shares only a
        snapshot of their name and species until you unlink in My providers. Record packs expire
        separately.
      </p>
      {!pets.length ? (
        <p>Save a pet below to connect.</p>
      ) : (
        <>
          <label className="block">
            Pet to link
            <select
              className="block w-full rounded-xl bg-transparent p-3"
              value={chosen}
              disabled={state === 'busy'}
              onChange={(e) => {
                choose(e.target.value);
                check(false);
              }}
            >
              <option value="">Choose a pet</option>
              {pets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.species}
                </option>
              ))}
            </select>
          </label>
          {pet && (
            <>
              <label className="flex gap-3 py-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => check(e.target.checked)}
                />
                Show {pet.name} ({pet.species}) to {info.business} until I unlink.
              </label>
              <Button
                type="button"
                disabled={!checked || state === 'busy'}
                onClick={async () => {
                  status('busy');
                  try {
                    if (
                      (await call('link', id, pet.id, {
                        ...info,
                        name: pet.name,
                        species: pet.species,
                      })) === true
                    ) {
                      status('done');
                      return;
                    }
                  } catch {}
                  check(false);
                  status('failed');
                }}
              >
                Link pet
              </Button>
            </>
          )}
          {state === 'failed' && (
            <p role="alert">
              Could not link. Check My providers for an existing link or reopen the request.
            </p>
          )}
        </>
      )}
    </div>
  );
}
export function Connections({
  snapshot,
  provider = false,
  followups = false,
  canPost = true,
}: {
  snapshot?: () => void;
  provider?: boolean;
  followups?: boolean;
  canPost?: boolean;
}) {
  const [query, find] = useState('');
  const [rows, set] = useState<Row[]>([]);
  const [page, go] = useState(0);
  const [count, refresh] = useState(0);
  const [phase, status] = useState('loading');
  const [message, say] = useState('');
  useEffect(() => {
    let current = true,
      busy = false;
    async function load() {
      if (busy) return;
      busy = true;
      try {
        const data = await call(provider ? 'roster' : 'mine', null, null, null, page);
        const list = provider ? summary.array().parse(data) : mine.array().parse(data);
        if (current) {
          set(list);
          status('ready');
        }
      } catch {
        if (current) {
          set([]);
          status('error');
        }
      } finally {
        busy = false;
      }
    }
    load();
    const poll = setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    window.addEventListener('focus', load);
    return () => {
      current = false;
      clearInterval(poll);
      window.removeEventListener('focus', load);
    };
  }, [provider, page, count]);
  function reload(n: number) {
    set([]);
    go(n);
    status('loading');
    refresh((x) => x + 1);
  }
  if (provider && snapshot) {
    if (phase === 'error')
      return (
        <button className="min-h-11 text-left underline" onClick={() => reload(0)}>
          Connections unavailable · Retry
        </button>
      );
    if (!rows.length) return null;
    const recent = rows.slice(0, 25);
    const dates = recent.filter((r) => r.due).sort((a, b) => a.due!.localeCompare(b.due!));
    const focus = dates.length ? dates : recent;
    return (
      <section className="space-y-2 rounded-2xl border border-current/15 p-4">
        <h3 className="font-bold">
          {dates.length ? 'Upcoming service dates' : 'Recently linked pets'}
        </h3>
        {rows.length > 25 && <p>From the latest 25 connections</p>}
        {focus.slice(0, 3).map((r) => (
          <div
            key={r.id}
            className="flex flex-wrap justify-between gap-1 border-t border-current/10 pt-2"
          >
            <strong className="break-all">{r.name}</strong>
            <span>{r.due || (r.service ? 'Reminders on' : 'Connected')}</span>
          </div>
        ))}
        <button className="min-h-11 font-bold underline" onClick={snapshot}>
          Manage service dates →
        </button>
      </section>
    );
  }
  const groups = new Map<string, Row[]>();
  for (const row of rows.slice(0, 25)) {
    if (
      provider &&
      ![row.name, row.species].join(' ').toLowerCase().includes(query.trim().toLowerCase())
    )
      continue;
    if (followups && !row.service && !row.due) continue;
    const key =
      'sector' in row
        ? row.sector
        : followups
          ? row.due
            ? 'Scheduled service dates'
            : 'Ready for a date'
          : 'Linked pets';
    groups.set(key, [...(groups.get(key) || []), row]);
  }
  return (
    <section className={panel}>
      <h2 className="text-base font-bold">
        {followups ? 'Service reminders' : provider ? 'Ongoing connections' : 'Connected pets'}
      </h2>
      {provider && rows.length > 0 && (
        <input
          type="search"
          aria-label="Search linked pets on this page"
          className="w-full rounded-xl border border-current/20 bg-transparent px-3 py-3"
          placeholder="Search linked pets on this page"
          value={query}
          onChange={(e) => find(e.target.value)}
        />
      )}
      {followups ? (
        <p>
          Only owners who opted in appear here. Agree a date first. Owners can stop reminders in My
          providers.
        </p>
      ) : (
        <p>
          Connections share a saved pet name and species. Direct links also share your chosen display name and any approved thumbnail. Service reminders and missing status require
          separate permission.{' '}
          {provider ? (
            'Record access is separate.'
          ) : (
            <>
              Unlinking leaves timed shares unchanged.{' '}
              <Link href="/requests" className="underline">
                Review expiry or revoke record packs
              </Link>
            </>
          )}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {phase === 'loading' ? (
        <p role="status">Loading connections…</p>
      ) : phase === 'error' ? (
        <p role="alert">Connections unavailable.</p>
      ) : rows.length && !groups.size ? (
        <p>{query ? 'No matching pets on this page.' : 'No opted-in pets on this page.'}</p>
      ) : !rows.length ? (
        <p>
          {page
            ? 'End of list.'
            : provider
              ? 'No linked pets yet.'
              : 'Open a verified provider’s invitation and select a pet to connect.'}
        </p>
      ) : (
        Array.from(groups, ([key, list]) => (
          <div key={key}>
            <h3 className="font-bold">{key}</h3>
            {list.map((r) => (
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-t border-current/10 py-3"
                key={r.id}
              >
                <div className="min-w-0">
                  {'business' in r && (
                    <p className="font-semibold">
                      {r.business}
                      {!r.active && ' · access paused'}
                    </p>
                  )}
                  <p>
                    {r.name} · {r.species} · since {new Date(r.since).toLocaleDateString('en-ZA')}
                  </p>
                </div>
                {'client' in r && r.client && <p>Also shared: {r.client}{r.shared_photo?' and a small photo':''}. Unlink to stop access.</p>}
                <Controls
                  row={r}
                  canPost={canPost}
                  done={(message) => {
                    say(message);
                    reload(page);
                  }}
                />
                {'business' in r && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (
                        !confirm(
                          'Unlink ' +
                            r.name +
                            ' from ' +
                            r.business +
                            '? Revoke any shared records separately in My record requests.',
                        )
                      )
                        return;
                      try {
                        if ((await call('unlink', r.id)) !== true) throw Error();
                        say('Pet unlinked.');
                      } catch {
                        say('Could not confirm unlinking. Check the list and retry.');
                      }
                      reload(0);
                    }}
                  >
                    Unlink
                  </Button>
                )}
              </div>
            ))}
          </div>
        ))
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" onClick={() => reload(page)}>
          Refresh connections
        </Button>
        {!!page && (
          <Button size="sm" onClick={() => reload(page - 1)}>
            Earlier
          </Button>
        )}
        {rows.length > 25 && (
          <Button size="sm" onClick={() => reload(page + 1)}>
            More connections
          </Button>
        )}
      </div>
    </section>
  );
}

export function Controls({
  row,
  done,
  canPost,
}: {
  row: Row;
  canPost: boolean;
  done: (m: string) => void;
}) {
  const [date, set] = useState('');
  const [busy, wait] = useState(false);
  const owner = 'business' in row;
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Africa/Johannesburg',
  }).format(new Date());
  async function act(op: string) {
    if (
      (op === 'missing' || op === 'disconnect') &&
      !confirm(
        op === 'missing'
          ? 'Tell this business your pet is missing for seven days? This private flag creates no public report.'
          : 'End this connection? Separate record shares keep their current expiry.',
      )
    )
      return;
    wait(true);
    try {
      const ok = await call(op, row.id, null, {
        version: row.version,
        ...(op === 'send' ? { due: date } : {}),
      });
      if (ok !== true) throw Error();
      done(
        op === 'send'
          ? 'Posted in My providers. No message was sent outside Beacon.'
          : 'Connection updated.',
      );
    } catch {
      done('Unable to update. Check the latest permissions, date and reminder limits.');
    } finally {
      wait(false);
    }
  }
  return (
    <div className="w-full space-y-2">
      {row.missing && (
        <p className="font-bold text-orange-800 dark:text-orange-200">
          Owner reports missing · until {new Date(row.missing).toLocaleDateString('en-ZA')}
        </p>
      )}
      {row.due && (
        <div className="rounded-xl bg-harbor-50 px-3 py-2 text-harbor-900">
          <strong>Service follow-up · {row.due}</strong>
          <p>
            {owner ? 'Check in with the business.' : 'Posted in My providers.'} No appointment is
            booked.
          </p>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            className="!text-harbor-900 hover:!bg-harbor-100"
            onClick={() => act(owner ? 'dismiss' : 'withdraw')}
          >
            {owner ? 'Dismiss reminder' : 'Withdraw reminder'}
          </Button>
        </div>
      )}
      {!owner && !row.due && (
        <section className="space-y-2 rounded-xl bg-stone-100 p-3 dark:bg-stone-900">
          <h4 className="font-bold">Service follow-up</h4>
          {!row.service ? (
            <p>The owner can allow service reminders in My providers → Sharing preferences.</p>
          ) : !canPost ? (
            <p>Posting is paused. Check your plan in Settings.</p>
          ) : (
            <fieldset className="space-y-2" disabled={busy}>
              <label className="block">
                Follow-up date (South Africa)
                <input
                  className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-current/20 bg-transparent px-2"
                  type="date"
                  value={date}
                  min={today}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
              <p>
                In-app only · within 90 days. One per pet each week, up
                to 20 per business per day.
              </p>
              <Button size="sm" disabled={!date || date < today} onClick={() => act('send')}>
                Post service reminder
              </Button>
            </fieldset>
          )}
        </section>
      )}
      <details>
        <summary className="cursor-pointer py-3 font-semibold">
          {owner ? 'Sharing preferences · reminders ' + (row.service ? 'on' : 'off') : 'Manage connection'}
        </summary>
        <fieldset disabled={busy} className="space-y-3">
          {owner ? (
            <>
              <p>
                Allow in-app service dates here only. No offers or emails. Turning this off clears
                any pending date.
              </p>
              <Button
                size="sm"
                disabled={!row.active && !row.service}
                onClick={() => act(row.service ? 'disable' : 'enable')}
              >
                {row.service ? 'Stop reminders' : 'Allow service reminders'}
              </Button>
              <p>
                Share a temporary missing status with this provider only. No address, contact
                details or public post.
              </p>
              <Button
                size="sm"
                variant="ghost"
                disabled={!row.active && !row.missing}
                onClick={() => act(row.missing ? 'clear' : 'missing')}
              >
                {row.missing ? 'Clear missing status' : 'Share missing status'}
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" onClick={() => act('disconnect')}>
                End connection
              </Button>
            </>
          )}
        </fieldset>
      </details>
    </div>
  );
}
