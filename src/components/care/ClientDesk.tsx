'use client';
import { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { desk, field, textLink, localDay } from '@/lib/clientDesk';
import { Controls } from './Connections';
import { Tile } from './DirectoryLogo';

const invitation = z.object({
  id: z.string().uuid(),
  email: z.string().nullable(),
  expires: z.string(),
  state: z.string(),
});
const patient = z.object({
  id: z.string().uuid(),
  version: z.string().uuid(),
  name: z.string(),
  species: z.string(),
  client: z.string().nullable(),
  portrait: z.string().nullable(),
  since: z.string(),
  last_visit: z.string().nullable(),
  service: z.boolean(),
  missing: z.string().nullable(),
  due: z.string().nullable(),
  history: z.array(z.object({ visited: z.string(), service: z.string() })).nullable(),
});
type Pet = z.infer<typeof patient>;
const quiet = 'text-sm text-stone-600 dark:text-stone-300';

const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Johannesburg' }).format(new Date());

function Share({ invite, cancel }: { invite: z.infer<typeof invitation>; cancel: () => void }) {
  const [msg, set] = useState('');
  const url = location.origin + '/connect#' + invite.id;
  return (
    <div className="grid items-center gap-4 pb-4 sm:grid-cols-[auto_1fr]">
      <QRCodeSVG
        data-testid="connection-code"
        title="Private connection invitation"
        value={url}
        size={156}
        marginSize={4}
      />
      <div className="min-w-0">
        <p>
          Only the invited email can connect one pet. Share privately or let the owner scan here.
          Beacon does not send an email.
        </p>
        <input
          aria-label="Private connection link"
          readOnly
          className={field}
          value={url}
          onFocus={(e) => e.target.select()}
        />
        <div className="flex flex-wrap items-center gap-4">
          <button
            className={textLink}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                set('Link copied.');
              } catch {
                set('Select and copy the link above.');
              }
            }}
          >
            Copy link
          </button>
          <button
            className="min-h-11 underline"
            onClick={() => {
              if (confirm('Cancel this invitation?')) cancel();
            }}
          >
            Cancel invitation
          </button>
        </div>
        <p role="status">{msg}</p>
      </div>
    </div>
  );
}

function Detail({
  pet,
  active,
  back,
  notify,
}: {
  pet: Pet;
  active: boolean;
  back: () => void;
  notify: (msg: string) => void;
}) {
  const [busy, wait] = useState(false);
  return (
    <article className="space-y-4 text-sm">
      <button className={textLink} onClick={back}>
        ← All connected pets
      </button>
      <div className="flex items-center gap-3">
        <Tile name={pet.name} pixels={pet.portrait ?? undefined} />
        <div className="min-w-0 break-words">
          <h3 className="text-xl font-bold">{pet.name}</h3>
          {pet.species} · {pet.client || 'Owner name not shared'}
        </div>
      </div>
      <p>Connected {localDay(pet.since)} · Identity only</p>
      <section className="rounded-2xl bg-white dark:bg-stone-900 p-4">
        <h3 className="text-lg font-bold">Visits at this business</h3>
        <p className={quiet}>Latest 20 staff entries · Private to this business</p>
        {pet.history?.length ? (
          pet.history.map((v) => (
            <div
              className="flex justify-between border-t border-stone-200 dark:border-stone-700 py-2"
              key={v.visited + v.service}
            >
              <strong>{v.service}</strong>
              <time className="font-semibold text-base" dateTime={v.visited}>
                {localDay(v.visited)}
              </time>
            </div>
          ))
        ) : (
          <p className={quiet}>No visits logged here yet.</p>
        )}
        {active && (
          <form
            className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              wait(true);
              try {
                const ok = await desk(z.boolean().nullable(), 'visit', {
                  id: pet.id,
                  version: pet.version,
                  day: String(data.get('date')),
                  service: String(data.get('service')),
                });
                notify(
                  ok
                    ? 'Visit logged.'
                    : 'Visit not logged. Check for a duplicate, expired access or changed permissions.',
                );
              } catch {
                notify('Check history before retrying.');
              } finally {
                wait(false);
              }
            }}
          >
            <label className="min-w-0">
              Visit date
              <input
                name="date"
                type="date"
                lang="en-ZA"
                required
                className={field}
                defaultValue={today()}
                max={today()}
                min={new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Johannesburg' }).format(
                  new Date(pet.since),
                )}
              />
            </label>
            <label>
              Service
              <select className={field} name="service">
                {['Consultation', 'Grooming', 'Boarding', 'Daycare', 'Other'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <Button disabled={busy} type="submit">
              Log visit
            </Button>
          </form>
        )}
      </section>
      <Controls row={pet} canPost={active} done={notify} />
    </article>
  );
}

export function ClientDesk({
  overview,
  active,
  inviting,
  close,
  openDirectory,
  settings,

  onAccess,
}: {
  overview: boolean;
  active: boolean;
  inviting: boolean;
  close: () => void;
  openDirectory: () => void;
  settings: () => void;

  onAccess: (v: boolean) => void;
}) {
  const [rows, set] = useState<Pet[]>(),
    [queue, inbox] = useState<z.infer<typeof invitation>[]>(),
    [error, fail] = useState(false),
    [msg, say] = useState(''),
    [tick, refresh] = useState(0),
    [selected, pick] = useState(''),
    [term, search] = useState(''),
    [filter, narrow] = useState(''),
    [sort, order] = useState(overview ? 'due' : 'name'),
    [page, go] = useState(0),
    [batch, next] = useState(0),
    [newId, show] = useState(''),
    [busy, wait] = useState(false);
  const query = JSON.stringify([term, filter, sort, page, batch, selected, tick]);
  const [loaded, mark] = useState('');
  function notify(message: string) {
    say(message);
    refresh((x) => x + 1);
  }
  useEffect(() => {
    let live = true,
      seq = 0;
    async function load() {
      const ticket = ++seq;
      if (document.hidden) {
        set(undefined);
        inbox(undefined);
        return;
      }
      try {
        const [list, invites] = await Promise.all([
          desk(
            z.array(patient).nullable(),
            'list',
            selected ? { id: selected } : { term, filter, sort, page },
          ),
          desk(z.array(invitation).nullable(), 'queue', { page: batch }),
        ]);
        if (!live || ticket !== seq) return;
        fail(false);
        mark(query);
        set(list ?? []);
        inbox(invites ?? undefined);
        onAccess(list !== null && invites !== null);
      } catch {
        if (live && ticket === seq) {
          set(undefined);
          inbox(undefined);
          fail(true);
          onAccess(false);
        }
      }
    }
    const timer = setTimeout(load, term ? 220 : 0);
    const poll = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('focus', load);
    return () => {
      live = false;
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('focus', load);
    };
  }, [query, selected, term, filter, sort, page, batch, onAccess]);
  const pending = queue?.filter((i) => i.state === 'Pending') ?? [];
  return (
    <section aria-label="Client directory" className="min-w-0 space-y-2 text-sm sm:space-y-3">
      {msg && (
        <p className="break-words font-semibold" role="status">
          {msg}
        </p>
      )}
      {error ? (
        <p role="alert">
          Directory unavailable.{' '}
          <button
            className={textLink}
            onClick={() => {
              fail(false);
              notify('');
            }}
          >
            Retry directory
          </button>
        </p>
      ) : !rows ? (
        <p role="status">Checking connections…</p>
      ) : !queue ? (
        <div className="rounded-xl bg-harbor-50 p-4 text-harbor-900">
          <strong>Build a connected client list</strong>
          <p>
            Match your listing in Settings. Once independently verified, invite clients by QR or
            private link, open a connected pet to log a visit and follow up when the owner opts in.
          </p>
          <button className={textLink + ' mr-4 dark:!text-harbor-800'} onClick={settings}>
            Check listing
          </button>
        </div>
      ) : (
        <>
          {inviting && (
            <form
              className="space-y-2 rounded-2xl bg-harbor-900 p-4 text-white"
              onSubmit={async (e) => {
                e.preventDefault();
                wait(true);
                const email = String(new FormData(e.currentTarget).get('email'));
                try {
                  const id = await desk(z.string().uuid().nullable(), 'create', { email });
                  if (!id) throw Error();
                  show(id);
                  next(0);
                  close();
                  notify('Invitation ready. Share the private link below.');
                } catch {
                  say('Could not invite. Check the email, pending invitations and daily limit.');
                } finally {
                  wait(false);
                }
              }}
            >
              <h3 className="text-lg font-bold">Invite a pet owner</h3>
              <p>
                One pet per invitation. Owners can join free and choose which pet and details to
                share.
              </p>
              <label className="block">
                Client email
                <input
                  className={field + ' bg-white text-stone-900'}
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                />
              </label>
              <div className="flex flex-wrap gap-4">
                <Button type="submit" variant="secondary" disabled={!active || busy}>
                  Create private link
                </Button>
                <button type="button" className="min-h-11 underline" onClick={close}>
                  Cancel
                </button>
              </div>
            </form>
          )}
          {(queue.length > 0 || batch > 0) && (
            <details
              key={newId}
              open={!!newId}
              className="rounded-xl bg-white shadow-sm dark:bg-stone-900 px-4"
            >
              <summary className="cursor-pointer py-3 font-semibold">
                Invitations ·{' '}
                {pending.length
                  ? Math.min(pending.length, 20) +
                    (queue.length > 20 && pending.length === 21 ? '+' : '') +
                    ' pending on this page'
                  : 'View status'}
              </summary>
              {queue.slice(0, 20).map((inv) => (
                <div
                  key={inv.id}
                  className="break-words border-t border-stone-200 dark:border-stone-700 py-2"
                >
                  {inv.email ? (
                    <details open={newId === inv.id}>
                      <summary className="cursor-pointer py-3">
                        {inv.email} · Pending until {localDay(inv.expires)}
                      </summary>
                      <Share
                        invite={inv}
                        cancel={async () => {
                          try {
                            if (!(await desk(z.boolean(), 'cancel', { id: inv.id }))) throw Error();
                            show('');
                            notify('Invitation cancelled.');
                          } catch {
                            notify('Could not cancel. Check status.');
                          }
                        }}
                      />
                    </details>
                  ) : (
                    <span>
                      {inv.state} · Link expiry {localDay(inv.expires)}
                    </span>
                  )}
                </div>
              ))}
              <Pages page={batch} set={next} more={queue.length > 20} />
            </details>
          )}
          {selected ? (
            loaded !== query ? (
              <p role="status">Checking access…</p>
            ) : rows[0] ? (
              <Detail
                pet={rows[0]}
                active={active}
                back={() => {
                  pick('');
                  say('');
                }}
                notify={notify}
              />
            ) : (
              <button className={textLink} onClick={() => pick('')}>
                Access ended · Back to directory
              </button>
            )
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold">
                  {overview ? 'Today · connected pets' : 'Clients & pets'}
                </h2>
                <button className={textLink} onClick={overview ? openDirectory : () => notify('')}>
                  {overview ? 'All clients →' : 'Refresh list'}
                </button>
              </div>
              {!overview && (
                <div className="grid grid-cols-2 gap-2 font-semibold md:grid-cols-[2fr_1fr_1fr]">
                  <label className="col-span-2 md:col-span-1">
                    Search
                    <input
                      className={field}
                      type="search"
                      maxLength={100}
                      value={term}
                      placeholder="Pet, owner or species"
                      onChange={(e) => {
                        search(e.target.value);
                        go(0);
                      }}
                    />
                  </label>
                  <label>
                    Filter
                    <select
                      className={field}
                      value={filter}
                      onChange={(e) => {
                        narrow(e.target.value);
                        go(0);
                      }}
                    >
                      <option value="">All pets</option>
                      <option value="new">No visits</option>
                      <option value="due">Date set</option>
                      <option value="eligible">No date yet</option>
                    </select>
                  </label>
                  <label>
                    Sort by
                    <select
                      className={field}
                      value={sort}
                      onChange={(e) => {
                        order(e.target.value);
                        go(0);
                      }}
                    >
                      <option value="name">Pet name</option>
                      <option value="recent">Last visit</option>
                      <option value="due">Next date</option>
                    </select>
                  </label>
                </div>
              )}
              {loaded !== query ? (
                <p role="status">Searching…</p>
              ) : !rows.length ? (
                <p className="py-4">
                  {term || filter
                    ? 'No matching pets.'
                    : page
                      ? 'End of list.'
                      : 'No connected pets yet. Invite a client, then share their private link or QR code.'}
                </p>
              ) : (
                <>
                  <div className="overflow-hidden rounded-2xl bg-white shadow-sm dark:bg-stone-900">
                    <div
                      aria-hidden
                      className="hidden grid-cols-[2fr_1fr_1fr] gap-3 bg-harbor-50 px-4 py-3 font-semibold text-harbor-900 sm:grid dark:bg-harbor-900 dark:text-white"
                    >
                      <span>Pet & owner</span>
                      <span>Last visit</span>
                      <span>Next service</span>
                    </div>
                    {rows.slice(0, overview ? 4 : 20).map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          pick(r.id);
                          say('');
                        }}
                        className="grid w-full grid-cols-2 items-center gap-x-3 gap-y-2 border-b border-stone-200 dark:border-stone-700 px-4 py-3 text-left last:border-0 hover:bg-harbor-100/40 focus-visible:ring-2 focus-visible:ring-harbor-800 dark:focus-visible:ring-harbor-100 focus-visible:ring-inset sm:grid-cols-[2fr_1fr_1fr] dark:hover:bg-white/10"
                      >
                        <span className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                          <Tile pixels={r.portrait ?? undefined} name={r.name} />
                          <span className="min-w-0 break-words">
                            <strong className="block text-lg leading-snug">{r.name}</strong>
                            {r.species} · {r.client || 'Owner not shared'}
                            {r.missing && (
                              <span className="block font-semibold">Owner reports missing</span>
                            )}
                          </span>
                        </span>
                        <span>
                          <span className={'block sm:sr-only ' + quiet}>Last visit</span>
                          {r.last_visit ? (
                            <time
                              dateTime={r.last_visit}
                              className="text-base font-bold tabular-nums"
                            >
                              {localDay(r.last_visit)}
                            </time>
                          ) : (
                            'None logged'
                          )}
                        </span>
                        <span>
                          <span className={'block sm:sr-only ' + quiet}>Next service</span>
                          {r.due ? (
                            <time
                              dateTime={r.due}
                              className="text-base font-bold tabular-nums text-harbor-800 dark:text-harbor-100"
                            >
                              {localDay(r.due)}
                            </time>
                          ) : r.service ? (
                            'No date set'
                          ) : (
                            'Reminders off'
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className={quiet}>
                    Visits logged here · service dates are reminders, not bookings.
                  </p>
                  {!overview && <Pages page={page} set={go} more={rows.length > 20} />}
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
function Pages({ page, set, more }: { page: number; set: (n: number) => void; more: boolean }) {
  return page || more ? (
    <div className="flex items-center justify-between">
      <button className={textLink} disabled={!page} onClick={() => set(page - 1)}>
        Previous page
      </button>
      {page + 1}
      <button className={textLink} disabled={!more} onClick={() => set(page + 1)}>
        Next page
      </button>
    </div>
  ) : null;
}
